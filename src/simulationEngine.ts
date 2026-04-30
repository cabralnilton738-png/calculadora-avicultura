import { ProductionParams, SimulationResult, WeeklyData, MonthlyData, PRODUCTION_CURVE, FEED_CURVE, LIGHT_PROGRAM, PavilionResult } from "./types";
import { addWeeks, startOfMonth } from "date-fns";

export function runSimulation(params: ProductionParams): SimulationResult {
  const pavilions: PavilionResult[] = [];
  const totalWeeks = params.planningYears * 52;
  
  const growthWeeks = 17; // 17 semanas de cria/recria (aprox 4 meses)
  const totalCycleWeeks = Math.round(params.cycleMonths * 4.345); 
  const productionWeeks = totalCycleWeeks - growthWeeks;
  const gapWeeks = 2; // 15 dias de vazio sanitário
  const staggerWeeks = Math.round(params.staggerMonths * 4.345); // Converter meses para semanas

  const rearingWeekly: any[] = [];
  
  // Initialize rearing house tracking
  for (let w = 1; w <= totalWeeks; w++) {
    rearingWeekly.push({
      week: w,
      date: addWeeks(new Date(), w - 1),
      birds: 0,
      feed: 0,
      water: 0,
      batchId: null,
      targetPavilion: null
    });
  }

  // Simulate each pavilion
  for (let p = 1; p <= params.pavilions; p++) {
    const weekly: WeeklyData[] = [];
    const monthly: MonthlyData[] = [];
    
    // Stagger starts: Pav 1 at 0, Pav 2 at staggerWeeks, etc.
    const startOffset = (p - 1) * staggerWeeks; 
    
    let currentBirds = params.initialBirds[p - 1] || 0;
    let startDate = addWeeks(new Date(), 0);

    for (let w = 1; w <= totalWeeks; w++) {
      const date = addWeeks(startDate, w - 1);
      const relWeek = w - startOffset;

      if (relWeek <= 0) {
        weekly.push({
          week: w, cycleWeek: 0, date, birdsAlive: 0, mortality: 0, eggProduction: 0, feedConsumption: 0,
          waterConsumption: 0, lightHours: 0,
          cycle: 0, phase: 'Vazio', pavilion: p,
          feedCost: 0, waterCost: 0, revenue: 0
        });
        continue;
      }

      const cycleLength = totalCycleWeeks + gapWeeks;
      let weekInThisCycle: number;
      let currentCycle: number;

      if (!params.hasRearingHouse) {
        // If no rearing house, EVERY cycle starts at the user-defined initialAge
        const initialAge = params.initialAgeWeeks[p - 1] || 1;
        const stayDuration = totalCycleWeeks - initialAge + 1;
        const fullCycleDuration = stayDuration + gapWeeks;
        
        const weekInCycle = ((relWeek - 1) % fullCycleDuration) + 1;
        currentCycle = Math.floor((relWeek - 1) / fullCycleDuration) + 1;
        
        if (weekInCycle <= stayDuration) {
          weekInThisCycle = initialAge + weekInCycle - 1;
        } else {
          weekInThisCycle = totalCycleWeeks + (weekInCycle - stayDuration); // Gap weeks (101, 102...)
        }
      } else {
        // With rearing house, cycles always start from week 1 in the pavilion (after 17 weeks in rearing)
        weekInThisCycle = ((relWeek - 1) % cycleLength) + 1;
        currentCycle = Math.floor((relWeek - 1) / cycleLength) + 1;
      }

      if (weekInThisCycle > totalCycleWeeks) {
        // Sanitary gap
        weekly.push({
          week: w, cycleWeek: weekInThisCycle, date, birdsAlive: 0, mortality: 0, eggProduction: 0, feedConsumption: 0,
          waterConsumption: 0, lightHours: 0,
          cycle: currentCycle, phase: 'Vazio', pavilion: p,
          feedCost: 0, waterCost: 0, revenue: 0
        });
        currentBirds = params.initialBirds[p - 1] || 0; // Reset for next cycle
        continue;
      }

      const birdAge = weekInThisCycle;
      const isRearing = birdAge <= growthWeeks;
      
      let phase: 'Arranque' | 'Crescimento' | 'Recria' | 'Transferência' | 'Início de Produção' | 'Produção' | 'Vazio';
      
      if (currentCycle === 1 && relWeek === 1 && !params.hasRearingHouse) {
        // Respect initial phase choice for the very first week if no rearing house
        const initialPhase = params.initialPhase[p - 1];
        if (initialPhase === 'Cria') phase = birdAge <= 3 ? 'Arranque' : 'Crescimento';
        else if (initialPhase === 'Recria') phase = 'Recria';
        else if (initialPhase === 'Postura') phase = 'Produção';
        else phase = isRearing ? (birdAge <= 3 ? 'Arranque' : (birdAge <= 9 ? 'Crescimento' : 'Recria')) : 'Produção';
      } else {
        phase = isRearing ? (birdAge <= 3 ? 'Arranque' : (birdAge <= 9 ? 'Crescimento' : 'Recria')) : 'Produção';
      }

      // Calculate phase-specific daily mortality rates
      const criaWeeks = 9;
      const recriaWeeks = 8;
      const prodWeeks = (params.cycleMonths * 4.33) - 17; // Approximate production weeks

      const dailyRateCria = 1 - Math.pow(1 - params.mortalityRates.cria / 100, 1 / (criaWeeks * 7));
      const dailyRateRecria = 1 - Math.pow(1 - params.mortalityRates.recria / 100, 1 / (recriaWeeks * 7));
      const dailyRateProd = 1 - Math.pow(1 - params.mortalityRates.producao / 100, 1 / (productionWeeks * 7));

      // Mortality rate based on phase
      let dailyRate = dailyRateProd;
      if (birdAge <= 9) dailyRate = dailyRateCria;
      else if (birdAge <= 17) dailyRate = dailyRateRecria;

      const deadBirds = Math.min(currentBirds, Math.round(currentBirds * dailyRate * 7)); 
      currentBirds -= deadBirds;

      const isProducing = birdAge > 18;
      const prodRate = isProducing ? (PRODUCTION_CURVE[birdAge] || 90) / 100 : 0;
      const eggsProduced = currentBirds * prodRate * 7;
      
      const feedPerBirdDay = (FEED_CURVE[birdAge] || 115) / 1000;
      const totalFeedKg = currentBirds * feedPerBirdDay * 7;

      const waterPerBirdDay = feedPerBirdDay * 2; 
      const totalWaterL = currentBirds * waterPerBirdDay * 7;

      // Financial Calculations
      let feedPrice = 0;
      if (phase === 'Arranque') feedPrice = params.financial.feedPriceArranque;
      else if (phase === 'Crescimento') feedPrice = params.financial.feedPriceCrescimento;
      else if (phase === 'Recria') feedPrice = params.financial.feedPriceRecria;
      else if (phase === 'Produção' || phase === 'Início de Produção' || phase === 'Transferência') feedPrice = params.financial.feedPriceProducao;

      const feedCost = totalFeedKg * feedPrice;
      const waterCost = totalWaterL * params.financial.waterPrice;
      const marketableEggs = eggsProduced * (params.marketablePercent / 100);
      const revenue = (marketableEggs / params.financial.eggsPerPallet) * params.financial.eggPricePerPallet;

      if (isRearing && params.hasRearingHouse) {
        // Add to rearing house data if separate house exists
        const rWeek = rearingWeekly[w - 1];
        if (rWeek) {
          rWeek.birds = currentBirds;
          rWeek.feed += totalFeedKg;
          rWeek.water += totalWaterL;
          rWeek.feedCost = (rWeek.feedCost || 0) + feedCost;
          rWeek.waterCost = (rWeek.waterCost || 0) + waterCost;
          rWeek.batchId = `${p}-${currentCycle}`;
          rWeek.targetPavilion = p;
        }
      }

      weekly.push({
        week: w, cycleWeek: weekInThisCycle, date, 
        birdsAlive: (isRearing && params.hasRearingHouse) ? 0 : currentBirds, 
        mortality: deadBirds, eggProduction: eggsProduced,
        feedConsumption: totalFeedKg, waterConsumption: totalWaterL,
        feedCost, waterCost, revenue,
        lightHours: LIGHT_PROGRAM[birdAge] || 16,
        cycle: currentCycle, phase, pavilion: p
      });
    }

    // Aggregate Monthly for this pavilion
    let currentMonth: MonthlyData | null = null;
    let weekCountInMonth = 0;
    let totalAgeInMonth = 0;

    weekly.forEach(w => {
      const mDate = startOfMonth(w.date);
      const monthIdx = mDate.getMonth() + 1;
      const yearIdx = mDate.getFullYear();

      if (!currentMonth || currentMonth.month !== monthIdx || currentMonth.year !== yearIdx) {
        if (currentMonth) {
          if (weekCountInMonth > 0) currentMonth.averageAgeWeeks = Math.round(totalAgeInMonth / weekCountInMonth);
          monthly.push(currentMonth);
        }
        currentMonth = {
          month: monthIdx,
          year: yearIdx,
          eggProduction: 0,
          feedConsumption: 0,
          waterConsumption: 0,
          feedCost: 0,
          waterCost: 0,
          revenue: 0,
          pavilion: p,
          averageAgeWeeks: 0
        };
        weekCountInMonth = 0;
        totalAgeInMonth = 0;
      }
      currentMonth.eggProduction += w.eggProduction;
      currentMonth.feedConsumption += w.feedConsumption;
      currentMonth.waterConsumption += w.waterConsumption;
      currentMonth.feedCost += w.feedCost;
      currentMonth.waterCost += w.waterCost;
      currentMonth.revenue += w.revenue;
      
      if (w.birdsAlive > 0) {
        weekCountInMonth++;
        totalAgeInMonth += w.cycleWeek;
      }
    });
    if (currentMonth) {
      if (weekCountInMonth > 0) currentMonth.averageAgeWeeks = Math.round(totalAgeInMonth / weekCountInMonth);
      monthly.push(currentMonth);
    }

    pavilions.push({ id: p, weekly, monthly });
  }

  // Aggregate Combined Monthly
  const combinedMonthly: MonthlyData[] = [];
  const monthMap = new Map<string, { data: MonthlyData, ageSum: number, ageCount: number }>();

  pavilions.forEach(pav => {
    pav.monthly.forEach(m => {
      const key = `${m.year}-${m.month}`;
      const existing = monthMap.get(key);
      if (existing) {
        existing.data.eggProduction += m.eggProduction;
        existing.data.feedConsumption += m.feedConsumption;
        existing.data.waterConsumption += m.waterConsumption;
        existing.data.feedCost += m.feedCost;
        existing.data.waterCost += m.waterCost;
        existing.data.revenue += m.revenue;
        if (m.averageAgeWeeks && m.averageAgeWeeks > 0) {
          existing.ageSum += m.averageAgeWeeks;
          existing.ageCount++;
        }
      } else {
        monthMap.set(key, { 
          data: { ...m, pavilion: undefined },
          ageSum: m.averageAgeWeeks || 0,
          ageCount: (m.averageAgeWeeks && m.averageAgeWeeks > 0) ? 1 : 0
        });
      }
    });
  });

  Array.from(monthMap.values())
    .sort((a, b) => (a.data.year * 12 + a.data.month) - (b.data.year * 12 + b.data.month))
    .forEach((item, index) => {
      item.data.planningMonth = index + 1;
      if (item.ageCount > 0) {
        item.data.averageAgeWeeks = Math.round(item.ageSum / item.ageCount);
      }
      combinedMonthly.push(item.data);
    });

  const summary = {
    totalEggs: combinedMonthly.reduce((sum, m) => sum + m.eggProduction, 0),
    totalFeed: combinedMonthly.reduce((sum, m) => sum + m.feedConsumption, 0),
    totalWater: combinedMonthly.reduce((sum, m) => sum + m.waterConsumption, 0),
    totalFeedCost: combinedMonthly.reduce((sum, m) => sum + m.feedCost, 0),
    totalWaterCost: combinedMonthly.reduce((sum, m) => sum + m.waterCost, 0),
    totalRevenue: combinedMonthly.reduce((sum, m) => sum + m.revenue, 0),
    cyclesCount: pavilions.length > 0 && pavilions[0].weekly.length > 0 
      ? Math.max(...pavilions.map(p => p.weekly.length > 0 ? p.weekly[p.weekly.length-1].cycle : 0))
      : 0
  };

  return { pavilions, rearingHouse: { weekly: rearingWeekly }, combinedMonthly, summary, params };
}
