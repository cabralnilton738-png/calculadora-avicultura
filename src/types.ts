export interface MortalityRates {
  cria: number;
  recria: number;
  producao: number;
}

export interface ProductionParams {
  initialBirds: number[];
  pavilions: number;
  cycleMonths: number;
  sanitaryGapDays: number;
  planningYears: number;
  mortalityRates: MortalityRates;
  hasRearingHouse: boolean;
  initialAgeWeeks: number[];
  initialPhase: string[];
  staggerMonths: number;
  marketablePercent: number;
  financial: FinancialParams;
}

export interface FinancialParams {
  feedPriceArranque: number;
  feedPriceCrescimento: number;
  feedPriceRecria: number;
  feedPriceProducao: number;
  waterPrice: number;
  eggPricePerPallet: number;
  eggsPerPallet: number;
}

export interface WeeklyData {
  week: number;
  cycleWeek: number;
  date: Date;
  birdsAlive: number;
  mortality: number;
  eggProduction: number;
  feedConsumption: number;
  waterConsumption: number;
  lightHours: number;
  cycle: number;
  phase: 'Arranque' | 'Crescimento' | 'Recria' | 'Transferência' | 'Início de Produção' | 'Produção' | 'Vazio';
  pavilion: number;
  feedCost: number;
  waterCost: number;
  revenue: number;
}

export interface MonthlyData {
  month: number;
  year: number;
  eggProduction: number;
  feedConsumption: number;
  waterConsumption: number;
  pavilion?: number;
  averageAgeWeeks?: number;
  planningMonth?: number;
  feedCost: number;
  waterCost: number;
  revenue: number;
}

export interface PavilionResult {
  id: number;
  weekly: WeeklyData[];
  monthly: MonthlyData[];
}

export interface RearingBatch {
  id: string;
  startWeek: number;
  endWeek: number;
  targetPavilion: number;
  birds: number;
}

export interface SimulationResult {
  pavilions: PavilionResult[];
  rearingHouse: {
    weekly: any[];
  };
  combinedMonthly: MonthlyData[];
  summary: {
    totalEggs: number;
    totalFeed: number;
    totalWater: number;
    totalFeedCost: number;
    totalWaterCost: number;
    totalRevenue: number;
    cyclesCount: number;
  };
  params: ProductionParams;
}

// Standards for H&N Brown Nick
// Age (weeks) -> Production Rate (%)
export const PRODUCTION_CURVE: Record<number, number> = {
  18: 0, 19: 10, 20: 45, 21: 67.6, 22: 81, 23: 89, 24: 92.4, 25: 93.7,
  26: 94.3, 27: 94.7, 28: 95.1, 29: 95.3, 30: 95.5, 31: 95.6, 32: 95.7,
  33: 95.7, 34: 95.7, 35: 95.6, 36: 95.5, 37: 95.4, 38: 95.3, 39: 95.2,
  40: 95.0, 45: 93.9, 50: 92.5, 55: 90.8, 60: 88.7, 65: 86.2, 70: 83.4,
  75: 80.3, 80: 76.8, 85: 72.9, 90: 68.7, 95: 64.2, 100: 59.2
};

// Age (weeks) -> Feed Consumption (g/bird/day)
export const FEED_CURVE: Record<number, number> = {
  1: 10, 2: 16, 3: 22, 4: 28, 5: 34, 6: 41, 7: 46, 8: 52, 9: 57,
  10: 61, 11: 64, 12: 66, 13: 67, 14: 69, 15: 71, 16: 74, 17: 78,
  18: 81, 19: 86, 20: 94, 21: 100, 22: 105, 23: 110, 24: 111
};

// Fill remaining weeks
for (let i = 25; i <= 150; i++) {
  if (!PRODUCTION_CURVE[i]) {
    const keys = Object.keys(PRODUCTION_CURVE).map(Number).sort((a, b) => a - b);
    const nextKey = keys.find(k => k > i);
    const prevKey = [...keys].reverse().find(k => k < i);
    
    if (prevKey && nextKey) {
      const range = nextKey - prevKey;
      const weight = (i - prevKey) / range;
      PRODUCTION_CURVE[i] = PRODUCTION_CURVE[prevKey] + (PRODUCTION_CURVE[nextKey] - PRODUCTION_CURVE[prevKey]) * weight;
    } else if (prevKey) {
      PRODUCTION_CURVE[i] = Math.max(0, PRODUCTION_CURVE[prevKey] - 0.5);
    }
  }
  if (!FEED_CURVE[i]) {
    FEED_CURVE[i] = 111; // Standard production consumption as requested by user
  }
}

// Light Program
export const LIGHT_PROGRAM: Record<number, number> = {
  1: 24, 2: 22, 3: 20, 4: 18, 5: 16, 6: 14, 
  7: 12, 8: 12, 9: 12, 10: 12, 11: 12, 12: 12, 13: 12, 14: 12, 15: 12, 16: 12, 17: 12,
  18: 14, 19: 16, 20: 17, 21: 17, 22: 17, 23: 17
};
for (let i = 24; i <= 150; i++) {
  LIGHT_PROGRAM[i] = 17;
}
