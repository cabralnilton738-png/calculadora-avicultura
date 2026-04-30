import { useState, useMemo, ChangeEvent } from 'react';
import { 
  LayoutDashboard, 
  Bird, 
  Egg, 
  Beef, 
  Calendar, 
  Sun, 
  DollarSign, 
  RefreshCcw, 
  FileText, 
  Download, 
  Upload,
  ChevronRight,
  Settings,
  AlertCircle,
  Users,
  CalendarDays,
  Copy,
  Check
} from 'lucide-react';
import { addWeeks, format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, addMonths, startOfYear, addYears, differenceInWeeks } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { 
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, ReferenceLine 
} from 'recharts';
import { runSimulation } from './simulationEngine';
import { ProductionParams } from './types';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import GestaoEfetivo from './components/GestaoEfetivo';

function CopyTableButton({ headers, rows, label }: { headers: string[], rows: any[][], label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      const table = document.createElement('table');
      table.style.borderCollapse = 'collapse';
      table.style.width = '100%';
      
      const thead = table.createTHead();
      const hRow = thead.insertRow();
      headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        th.style.border = '1px solid #ccc';
        th.style.padding = '8px';
        th.style.backgroundColor = '#f4f4f4';
        th.style.textAlign = 'left';
        hRow.appendChild(th);
      });
      
      const tbody = table.createTBody();
      rows.forEach(r => {
        const bRow = tbody.insertRow();
        r.forEach(val => {
          const td = bRow.insertCell();
          td.textContent = String(val);
          td.style.border = '1px solid #ccc';
          td.style.padding = '8px';
        });
      });
      
      const html = table.outerHTML;
      const text = [headers.join('\t'), ...rows.map(r => r.join('\t'))].join('\n');
      
      const blobHtml = new Blob([html], { type: 'text/html' });
      const blobText = new Blob([text], { type: 'text/plain' });
      const data = [new ClipboardItem({ 'text/html': blobHtml, 'text/plain': blobText })];
      
      await navigator.clipboard.write(data);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Falha ao copiar:', err);
    }
  };

  return (
    <div className="flex justify-end mb-2">
      <button
        onClick={handleCopy}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
          copied 
          ? 'bg-emerald-100 text-emerald-700' 
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        }`}
      >
        {copied ? (
          <>
            <Check size={14} />
            <span>Copiado!</span>
          </>
        ) : (
          <>
            <Copy size={14} />
            <span>Copiar {label || 'Tabela'}</span>
          </>
        )}
      </button>
    </div>
  );
}

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'resumo', label: 'Resumo Geral', icon: FileText },
  { id: 'gestao_efetivo', label: 'Gestão de Efetivo', icon: Users },
  { id: 'plantel', label: 'Plantel', icon: Bird },
  { id: 'producao', label: 'Produção', icon: Egg },
  { id: 'racao', label: 'Ração', icon: Beef },
  { id: 'agua', label: 'Água', icon: Download },
  { id: 'mensal', label: 'Mensal/Anual', icon: Calendar },
  { id: 'luz', label: 'Progr. Luz', icon: Sun },
  { id: 'substituicao', label: 'Substituição', icon: RefreshCcw },
  { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSetupComplete, setIsSetupComplete] = useState(false);
  const [params, setParams] = useState<ProductionParams>({
    initialBirds: [1080, 1080, 1080],
    pavilions: 3,
    cycleMonths: 23, // ≈ 100 semanas
    sanitaryGapDays: 15,
    planningYears: 5,
    mortalityRates: {
      cria: 5,
      recria: 3,
      producao: 10
    },
    hasRearingHouse: true,
    initialAgeWeeks: [1, 1, 1],
    initialPhase: ['Cria', 'Cria', 'Cria'],
    staggerMonths: 6,
    marketablePercent: 97,
    financial: {
      feedPriceArranque: 0,
      feedPriceCrescimento: 66,
      feedPriceRecria: 64,
      feedPriceProducao: 66,
      waterPrice: 1.25,
      eggPricePerPallet: 500,
      eggsPerPallet: 30,
    }
  });

  const [selectedPavilion, setSelectedPavilion] = useState<number>(1);

  const results = useMemo(() => runSimulation(params), [params]);

  const activePavilionData = useMemo(() => {
    if (!results || !results.pavilions || results.pavilions.length === 0) return null;
    if (selectedPavilion !== 0) {
      return results.pavilions.find(p => p.id === selectedPavilion) || results.pavilions[0];
    }

    // Consolidated view for other tabs
    const maxWeeks = Math.max(...results.pavilions.map((p: any) => p.weekly.length));
    const consolidatedWeekly: any[] = [];
    for (let i = 0; i < maxWeeks; i++) {
      const weekData: any = {
        week: i + 1,
        date: results.pavilions[0].weekly[i]?.date || new Date(),
        birdsAlive: 0,
        mortality: 0,
        eggProduction: 0,
        feedConsumption: 0,
        waterConsumption: 0,
        lightHours: 0,
        cycle: 1,
        phase: 'Produção',
        pavilion: 0
      };
      results.pavilions.forEach((p: any) => {
        const w = p.weekly[i];
        if (w) {
          weekData.birdsAlive += w.birdsAlive;
          weekData.mortality += w.mortality;
          weekData.eggProduction += w.eggProduction;
          weekData.feedConsumption += w.feedConsumption;
          weekData.waterConsumption += w.waterConsumption;
          weekData.lightHours = Math.max(weekData.lightHours, w.lightHours);
        }
      });
      consolidatedWeekly.push(weekData);
    }
    return { id: 0, weekly: consolidatedWeekly, monthly: results.combinedMonthly };
  }, [results, selectedPavilion]);

  const isConsolidated = selectedPavilion === 0;
  
  const firstCycleWeeks = useMemo(() => {
    if (!activePavilionData || !activePavilionData.weekly) return [];
    if (!isConsolidated) {
      return activePavilionData.weekly.filter((w: any) => w.cycle === 1 && w.phase !== 'Vazio');
    }
    
    const totalCycleWeeks = Math.round(params.cycleMonths * 4.345);
    const staggerWeeks = Math.round(params.staggerMonths * 4.345);
    const alignedWeekly: any[] = [];
    for (let w = 1; w <= totalCycleWeeks; w++) {
      const entry = {
        week: w,
        eggProduction: 0,
        feedConsumption: 0,
        waterConsumption: 0,
        birdsAlive: 0,
        revenue: 0,
        feedCost: 0,
        waterCost: 0,
        phase: 'Produção'
      };
      results.pavilions.forEach((p: any, pIdx: number) => {
        const startOffset = results.params?.hasRearingHouse ? pIdx * staggerWeeks : 0;
        const weekData = p.weekly.find((wd: any) => wd.week === w + startOffset && wd.cycle === 1);
        if (weekData) {
          entry.eggProduction += weekData.eggProduction;
          entry.feedConsumption += weekData.feedConsumption;
          entry.waterConsumption += weekData.waterConsumption;
          entry.birdsAlive += weekData.birdsAlive;
          entry.revenue += weekData.revenue;
          entry.feedCost += weekData.feedCost;
          entry.waterCost += weekData.waterCost;
          entry.phase = weekData.phase;
        }
      });
      alignedWeekly.push(entry);
    }
    return alignedWeekly.filter(w => w.phase !== 'Vazio');
  }, [activePavilionData, isConsolidated, results.pavilions, results.params]);

  const initialBirds = isConsolidated 
    ? params.initialBirds.reduce((a, b) => a + b, 0) 
    : (params.initialBirds[selectedPavilion - 1] || 1);

  const totalEggsCycle = firstCycleWeeks.reduce((sum: number, w: any) => sum + w.eggProduction, 0);
  const totalFeedKgCycle = firstCycleWeeks.reduce((sum: number, w: any) => sum + w.feedConsumption, 0);
  const totalRevenueCycle = firstCycleWeeks.reduce((sum: number, w: any) => sum + w.revenue, 0);
  const totalFeedCostCycle = firstCycleWeeks.reduce((sum: number, w: any) => sum + w.feedCost, 0);
  const totalWaterCostCycle = firstCycleWeeks.reduce((sum: number, w: any) => sum + w.waterCost, 0);
  const productionCycleWeeks = 100;
  
  // Compounded mortality calculation per phase
  const totalCycleMortality = (1 - (1 - params.mortalityRates.cria / 100) * (1 - params.mortalityRates.recria / 100) * (1 - params.mortalityRates.producao / 100)) * 100;
  
  const effectiveBirds = Math.round(initialBirds * (1 - totalCycleMortality / 100));
  const totalMarketableEggs = Math.round(totalEggsCycle * (params.marketablePercent / 100));

  // CA Calculations (kg feed / pallet of 30 eggs)
  const caTecnica = totalEggsCycle > 0 ? (totalFeedKgCycle / (totalEggsCycle / 30)) : 0;
  const caComercial = totalMarketableEggs > 0 ? (totalFeedKgCycle / (totalMarketableEggs / 30)) : 0;

  const cycleParams = [
    { parametro: 'Número inicial de aves alojadas', valor: initialBirds.toLocaleString(), unidade: 'Aves' },
    { parametro: 'Mortalidade Cria', valor: params.mortalityRates.cria.toString(), unidade: '%' },
    { parametro: 'Viabilidade Cria', valor: (100 - params.mortalityRates.cria).toString(), unidade: '%' },
    { parametro: 'Mortalidade Recria', valor: params.mortalityRates.recria.toString(), unidade: '%' },
    { parametro: 'Viabilidade Recria', valor: (100 - params.mortalityRates.recria).toString(), unidade: '%' },
    { parametro: 'Mortalidade Produção', valor: params.mortalityRates.producao.toString(), unidade: '%' },
    { parametro: 'Viabilidade Produção', valor: (100 - params.mortalityRates.producao).toString(), unidade: '%' },
    { parametro: 'Taxa média de mortalidade (Ciclo)', valor: totalCycleMortality.toFixed(2), unidade: '%' },
    { parametro: 'Viabilidade Total (Ciclo)', valor: (100 - totalCycleMortality).toFixed(2), unidade: '%' },
    { parametro: 'Número efetivo de aves após mortalidade', valor: effectiveBirds.toLocaleString(), unidade: 'Aves' },
    { parametro: 'Ciclo de produção', valor: Math.round(params.cycleMonths * 4.345).toString(), unidade: 'semanas' },
    { parametro: 'Produção média de ovos por ciclo', valor: Math.round(totalEggsCycle).toLocaleString(), unidade: 'Unidades' },
    { parametro: 'Percentual de ovos comercializáveis', valor: params.marketablePercent.toString(), unidade: '%' },
    { parametro: 'Total de ovos comercializáveis', valor: totalMarketableEggs.toLocaleString(), unidade: 'Unidades' },
    { parametro: 'Conversão Alimentar Técnica', valor: caTecnica.toFixed(3), unidade: 'kg/palete (30 ovos)' },
    { parametro: 'Conversão Alimentar Comercial', valor: caComercial.toFixed(3), unidade: 'kg/palete (30 ovos)' },
    { parametro: 'Receita Estimada por Ciclo', valor: totalRevenueCycle.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unidade: 'CVE' },
    { parametro: 'Custo Ração por Ciclo', valor: totalFeedCostCycle.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unidade: 'CVE' },
    { parametro: 'Margem Bruta por Ciclo', valor: (totalRevenueCycle - totalFeedCostCycle - totalWaterCostCycle).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unidade: 'CVE' },
  ];

  if (!isSetupComplete) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full">
          <div className="flex items-center gap-3 text-emerald-600 mb-6">
            <Bird size={32} strokeWidth={2.5} />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Configuração Inicial</h1>
          </div>
          
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Quantos pavilhões?</label>
                <input 
                  type="number" 
                  min="1"
                  max="10"
                  value={params.pavilions}
                  onChange={(e) => {
                    const count = Math.max(1, Number(e.target.value));
                    const newBirds = [...params.initialBirds];
                    const newAges = [...params.initialAgeWeeks];
                    const newPhases = [...params.initialPhase];
                    if (count > newBirds.length) {
                      for (let i = newBirds.length; i < count; i++) {
                        newBirds.push(1080);
                        newAges.push(1);
                        newPhases.push('Cria');
                      }
                    } else {
                      newBirds.length = count;
                      newAges.length = count;
                      newPhases.length = count;
                    }
                    setParams({...params, pavilions: count, initialBirds: newBirds, initialAgeWeeks: newAges, initialPhase: newPhases});
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Anos de Planeamento?</label>
                <input 
                  type="number" 
                  min="1"
                  max="10"
                  value={params.planningYears}
                  onChange={(e) => setParams({...params, planningYears: Math.max(1, Number(e.target.value))})}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Ovos Comercializáveis (%)</label>
                <input 
                  type="number" 
                  min="1"
                  max="100"
                  value={params.marketablePercent}
                  onChange={(e) => setParams({...params, marketablePercent: Number(e.target.value)})}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Duração do Ciclo (Semanas)</label>
                <input 
                  type="number" 
                  min="40"
                  max="150"
                  value={Math.round(params.cycleMonths * 4.345)}
                  onChange={(e) => {
                    const weeks = Number(e.target.value);
                    setParams({...params, cycleMonths: weeks / 4.345});
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
            </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Intervalo entre Lotes (Meses)?</label>
              <div className="flex items-center gap-3">
                <input 
                  type="number" 
                  min="0"
                  max="24"
                  value={params.staggerMonths}
                  onChange={(e) => setParams({...params, staggerMonths: Math.max(0, Number(e.target.value))})}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <span className="text-sm font-medium text-slate-500 whitespace-nowrap">Meses de diferença</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Define o tempo de espera para iniciar o próximo pavilhão, garantindo produção contínua.</p>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Mortalidade Cria (%)</label>
                <input 
                  type="number" 
                  value={params.mortalityRates.cria}
                  onChange={(e) => setParams({...params, mortalityRates: {...params.mortalityRates, cria: Number(e.target.value)}})}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <p className="text-[10px] text-slate-400 mt-1">Ref: Viabilidade 96-98%</p>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Mortalidade Recria (%)</label>
                <input 
                  type="number" 
                  value={params.mortalityRates.recria}
                  onChange={(e) => setParams({...params, mortalityRates: {...params.mortalityRates, recria: Number(e.target.value)}})}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <p className="text-[10px] text-slate-400 mt-1">Ref: Viabilidade 96-98%</p>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Mortalidade Produção (%)</label>
                <input 
                  type="number" 
                  value={params.mortalityRates.producao}
                  onChange={(e) => setParams({...params, mortalityRates: {...params.mortalityRates, producao: Number(e.target.value)}})}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <p className="text-[10px] text-slate-400 mt-1">Ref: Viabilidade 90-95%</p>
              </div>
            </div>

            <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
              <label className="block text-sm font-bold text-slate-700">Aves por Pavilhão:</label>
              {Array.from({ length: params.pavilions }, (_, i) => (
                <div key={i} className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-400">PAVILHÃO {i + 1}</span>
                    <div className="flex items-center gap-2">
                      <input 
                        type="number" 
                        value={params.initialBirds[i] || 0}
                        onChange={(e) => {
                          const newBirds = [...params.initialBirds];
                          newBirds[i] = Number(e.target.value);
                          setParams({...params, initialBirds: newBirds});
                        }}
                        className="w-24 bg-white border border-slate-200 rounded-lg px-3 py-1 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                      />
                      <span className="text-xs font-bold text-slate-500">Galinhas</span>
                    </div>
                  </div>
                  
                  {!params.hasRearingHouse && (
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Fase Atual</label>
                        <select 
                          value={params.initialPhase[i]}
                          onChange={(e) => {
                            const newPhases = [...params.initialPhase];
                            newPhases[i] = e.target.value;
                            setParams({...params, initialPhase: newPhases});
                          }}
                          className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                        >
                          <option value="Cria">Cria</option>
                          <option value="Recria">Recria</option>
                          <option value="Produção">Produção</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">Semanas de Vida</label>
                        <input 
                          type="number" 
                          min="1"
                          max="100"
                          value={params.initialAgeWeeks[i]}
                          onChange={(e) => {
                            const newAges = [...params.initialAgeWeeks];
                            newAges[i] = Number(e.target.value);
                            setParams({...params, initialAgeWeeks: newAges});
                          }}
                          className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-bold text-emerald-900">Galpão de Cria/Recria Separado?</label>
                  <p className="text-[10px] text-emerald-700">Se "Não", a recria ocorre no próprio pavilhão.</p>
                </div>
                <button 
                  onClick={() => setParams({...params, hasRearingHouse: !params.hasRearingHouse})}
                  className={`w-12 h-6 rounded-full transition-all relative ${params.hasRearingHouse ? 'bg-emerald-600' : 'bg-slate-300'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${params.hasRearingHouse ? 'left-7' : 'left-1'}`} />
                </button>
              </div>
            </div>
            
            <button 
              onClick={() => setIsSetupComplete(true)}
              className="w-full bg-emerald-600 text-white py-4 rounded-xl font-bold text-lg shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 transition-all"
            >
              Iniciar Planeamento
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleImportExcel = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws) as any[];
      
      if (data.length > 0) {
        const firstRow = data[0];
        const birds = firstRow.Galinhas || firstRow.Plantel || firstRow.initialBirds;
        if (birds) setParams(prev => ({ ...prev, initialBirds: [Number(birds), Number(birds), Number(birds)] }));
      }
    };
    reader.readAsBinaryString(file);
  };

  const exportToExcel = () => {
    if (!results || !results.pavilions || results.pavilions.length === 0 || !results.pavilions[0].weekly || results.pavilions[0].weekly.length === 0) return;
    const wb = XLSX.utils.book_new();
    
    // 1. Resumo Geral Sheet
    // Calculate consolidated cycle metrics specifically for export to ensure they match "Consolidado" view regardless of UI state
    const totalCycleWeeks = Math.round(params.cycleMonths * 4.345);
    const staggerWeeks = Math.round(params.staggerMonths * 4.345);
    const alignedWeekly: any[] = [];
    for (let w = 1; w <= totalCycleWeeks; w++) {
      const entry = {
        eggProduction: 0,
        feedConsumption: 0,
        revenue: 0,
        feedCost: 0,
        waterCost: 0,
        phase: 'Produção'
      };
      results.pavilions.forEach((p: any, pIdx: number) => {
        const startOffset = params.hasRearingHouse ? pIdx * staggerWeeks : 0;
        const weekData = p.weekly.find((wd: any) => wd.week === w + startOffset && wd.cycle === 1);
        if (weekData) {
          entry.eggProduction += weekData.eggProduction;
          entry.feedConsumption += weekData.feedConsumption;
          entry.revenue += weekData.revenue;
          entry.feedCost += weekData.feedCost;
          entry.waterCost += weekData.waterCost;
          entry.phase = weekData.phase;
        }
      });
      alignedWeekly.push(entry);
    }
    const consolidatedFirstCycle = alignedWeekly.filter(w => w.phase !== 'Vazio');
    const totalInitialBirds = params.initialBirds.reduce((a, b) => a + b, 0);
    const avgBirdsPerLot = Math.round(totalInitialBirds / params.pavilions);
    const totalEggsCycle = consolidatedFirstCycle.reduce((sum: number, w: any) => sum + w.eggProduction, 0);
    const totalFeedKgCycle = consolidatedFirstCycle.reduce((sum: number, w: any) => sum + w.feedConsumption, 0);
    const totalRevenueCycle = consolidatedFirstCycle.reduce((sum: number, w: any) => sum + w.revenue, 0);
    const totalFeedCostCycle = consolidatedFirstCycle.reduce((sum: number, w: any) => sum + w.feedCost, 0);
    const totalWaterCostCycle = consolidatedFirstCycle.reduce((sum: number, w: any) => sum + w.waterCost, 0);
    const totalMarketableEggsCycle = Math.round(totalEggsCycle * (params.marketablePercent / 100));
    
    const exportCATecnica = totalEggsCycle > 0 ? (totalFeedKgCycle / (totalEggsCycle / 30)) : 0;
    const exportCAComercial = totalMarketableEggsCycle > 0 ? (totalFeedKgCycle / (totalMarketableEggsCycle / 30)) : 0;

    const exportCycleParams = [
      { parametro: 'Número inicial de aves alojadas', valor: totalInitialBirds.toLocaleString(), unidade: 'Aves' },
      { parametro: 'Mortalidade Cria', valor: params.mortalityRates.cria.toString(), unidade: '%' },
      { parametro: 'Viabilidade Cria', valor: (100 - params.mortalityRates.cria).toString(), unidade: '%' },
      { parametro: 'Mortalidade Recria', valor: params.mortalityRates.recria.toString(), unidade: '%' },
      { parametro: 'Viabilidade Recria', valor: (100 - params.mortalityRates.recria).toString(), unidade: '%' },
      { parametro: 'Mortalidade Produção', valor: params.mortalityRates.producao.toString(), unidade: '%' },
      { parametro: 'Viabilidade Produção', valor: (100 - params.mortalityRates.producao).toString(), unidade: '%' },
      { parametro: 'Taxa média de mortalidade (Ciclo)', valor: totalCycleMortality.toFixed(2), unidade: '%' },
      { parametro: 'Viabilidade Total (Ciclo)', valor: (100 - totalCycleMortality).toFixed(2), unidade: '%' },
      { parametro: 'Número efetivo de aves após mortalidade', valor: Math.round(totalInitialBirds * (1 - totalCycleMortality / 100)).toLocaleString(), unidade: 'Aves' },
      { parametro: 'Ciclo de produção', valor: totalCycleWeeks.toString(), unidade: 'semanas' },
      { parametro: 'Produção média de ovos por ciclo', valor: Math.round(totalEggsCycle).toLocaleString(), unidade: 'Unidades' },
      { parametro: 'Percentual de ovos comercializáveis', valor: params.marketablePercent.toString(), unidade: '%' },
      { parametro: 'Total de ovos comercializáveis', valor: totalMarketableEggsCycle.toLocaleString(), unidade: 'Unidades' },
      { parametro: 'Conversão Alimentar Técnica', valor: exportCATecnica.toFixed(3), unidade: 'kg/palete (30 ovos)' },
      { parametro: 'Conversão Alimentar Comercial', valor: exportCAComercial.toFixed(3), unidade: 'kg/palete (30 ovos)' },
      { parametro: 'Receita Estimada por Ciclo', valor: totalRevenueCycle.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unidade: 'CVE' },
      { parametro: 'Custo Ração por Ciclo', valor: totalFeedCostCycle.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unidade: 'CVE' },
      { parametro: 'Margem Bruta por Ciclo', valor: (totalRevenueCycle - totalFeedCostCycle - totalWaterCostCycle).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unidade: 'CVE' },
    ];

    const totalEggs = results.summary.totalEggs;
    const commercialEggs = totalEggs * (params.marketablePercent / 100);

    const wsSummary = XLSX.utils.aoa_to_sheet([
      ["PROGENE - Melhoramento Genético Animal | NIF: 293895392"],
      ["Fazenda, prédio farmácia 1º andar | 3564551 / 5826085 | progenecomercial@gmail.com"],
      ["", ""],
      [`PLANO DE PRODUÇÃO AVICULTURA DE POSTURA HORIZONTE ${params.planningYears} ANOS`, ""],
      ["", ""]
    ]);

    // Table 2: ESTIMATIVA DE PRODUÇÃO POR CICLO PRODUTIVO
    const table2 = [
      ["ESTIMATIVA DE PRODUÇÃO POR CICLO PRODUTIVO"],
      ["Parâmetro", "Valor", "Unidade"],
      ...exportCycleParams.map(p => [p.parametro, p.valor, p.unidade])
    ];
    XLSX.utils.sheet_add_aoa(wsSummary, table2, { origin: "A7" });

    // Consolidado Table (Top Right)
    const consolidado = [
      [`Consolidado em ${params.planningYears} anos`],
      ["Métrica", "Valor Total"],
      ["Total de Ovos Produzidos", Math.round(results.summary.totalEggs).toLocaleString()],
      ["Consumo Total de Ração (kg)", Math.round(results.summary.totalFeed).toLocaleString()],
      ["Consumo Total de Água (L)", Math.round(results.summary.totalWater).toLocaleString()]
    ];
    XLSX.utils.sheet_add_aoa(wsSummary, consolidado, { origin: "F7" });

    // Desempenho Table (Middle Right)
    const desempenho = [
      ["DESEMPENHO POR PAVILHÃO"],
      ["Pavilhão", "Total Ovos"]
    ];
    results.pavilions.forEach(p => {
      if (!p.weekly) return;
      const pTotalEggs = p.weekly.reduce((sum, w) => sum + w.eggProduction, 0);
      desempenho.push([`Pavilhão ${p.id}`, Math.round(pTotalEggs).toLocaleString()]);
    });
    XLSX.utils.sheet_add_aoa(wsSummary, desempenho, { origin: "F14" });

    // Yellow Table (Bottom Right)
    const yellowTable = [
      ["Categoria", "Indicador", "Valor", "Unidade"],
      ["Capacidade", "Número inicial de aves alojadas", totalInitialBirds.toLocaleString(), "Aves"],
      ["", "Número de lotes", params.pavilions, "Unidades"],
      ["", "Número de aves por lote", avgBirdsPerLot.toLocaleString(), "Aves"],
      ["", "", "", ""],
      ["Cria/ Recria na propriedade", !params.hasRearingHouse ? "Sim" : "Não"],
      ["Idade de entrada de animal no lote", `${params.initialAgeWeeks[0]} semanas`],
      ["% de Mortalidade aplicada na Cria", `${params.mortalityRates.cria}%`],
      ["Viabilidade Cria", `${100 - params.mortalityRates.cria}%`],
      ["% de Mortalidade aplicada na Recria", `${params.mortalityRates.recria}%`],
      ["Viabilidade Recria", `${100 - params.mortalityRates.recria}%`],
      ["% de Mortalidade aplicada na Produção", `${params.mortalityRates.producao}%`],
      ["Viabilidade Produção", `${100 - params.mortalityRates.producao}%`],
      ["Viabilidade Total (Ciclo)", `${(100 - totalCycleMortality).toFixed(2)}%`],
      ["Periodo de recria na Propriedade/ Semanas", params.hasRearingHouse ? 0 : (18 - params.initialAgeWeeks[0])],
      ["", ""],
      ["PRODUCAO", "", "", ""],
      ["Duração do ciclo produtivo", totalCycleWeeks, "Semanas"],
      ["Produção total de ovos (" + params.planningYears + " anos)", Math.round(totalEggs).toLocaleString(), "Unidades"],
      ["Percentual de ovos comercializáveis", params.marketablePercent, "%"],
      ["Total de ovos comercializáveis (" + params.planningYears + " anos)", Math.round(commercialEggs).toLocaleString(), "Unidades"],
      ["Conversão Alimentar Técnica (Ciclo)", exportCATecnica.toFixed(3), "kg/palete (30 ovos)"],
      ["Conversão Alimentar Comercial (Ciclo)", exportCAComercial.toFixed(3), "kg/palete (30 ovos)"]
    ];
    XLSX.utils.sheet_add_aoa(wsSummary, yellowTable, { origin: "F22" });

    // Text Notes (Left)
    const notes = [
      ["Ao longo do horizonte de " + params.planningYears + " anos, é possível realizar aproximadamente " + Math.round(params.planningYears / 2) + ""],
      ["ciclos completos de produção, considerando a duração média de cada ciclo"],
      ["produtivo (incluindo fase de recria, postura e descarte do lote). Essa projeção"],
      ["permite uma visão estratégica da capacidade produtiva ao longo do tempo,"],
      ["facilitando o planeamento técnico, económico e operacional do sistema de"],
      ["produção."],
      [""],
      [params.hasRearingHouse ? 
        "A fase de cria e recria é realizada em galpão separado (Rearing House), sendo que as frangas" : 
        (!params.hasRearingHouse && params.initialAgeWeeks[0] > 1 ? 
          "As frangas são adquiridas já com aproximadamente " + params.initialAgeWeeks[0] + " semanas de idade e" :
          "A fase de cria e recria é realizada integralmente nos próprios pavilhões de produção,")
      ],
      [params.hasRearingHouse ? 
        "são transferidas para os pavilhões de produção após a 17ª semana." : 
        (!params.hasRearingHouse && params.initialAgeWeeks[0] > 1 ? 
          "introduzidas diretamente no sistema produtivo." :
          "garantindo o controle total do ciclo de vida das aves.")
      ],
      ["Essa estratégia permite otimizar o uso das instalações e focar na eficiência da fase de produção."],
      [""],
      ["O intervalo entre lotes é de " + params.staggerMonths + " meses, possibilitando uma gestão adequada da"],
      ["reposição de aves, limpeza das instalações e preparação para o novo ciclo de"],
      ["produção."]
    ];
    XLSX.utils.sheet_add_aoa(wsSummary, notes, { origin: "A22" });

    // Set column widths for summary
    wsSummary['!cols'] = [
      { wch: 35 }, // A
      { wch: 25 }, // B
      { wch: 15 }, // C
      { wch: 15 }, // D
      { wch: 5 },  // E (Spacer)
      { wch: 35 }, // F
      { wch: 20 }, // G
      { wch: 15 }  // H
    ];

    XLSX.utils.book_append_sheet(wb, wsSummary, "Resumo_Geral");

    // 2. Consumo Mensal Combinado Sheet
    const monthlyData = results.combinedMonthly.map(m => ({
      "Mês de Planeamento": m.planningMonth,
      "Mês": m.month,
      "Ano": m.year,
      "Idade Média (Semanas)": m.averageAgeWeeks || "-",
      "Produção (Ovos)": Math.round(m.eggProduction),
      "Ração (kg)": Math.round(m.feedConsumption),
      "Água (L)": Math.round(m.waterConsumption),
      "Receita (CVE)": m.revenue.toFixed(2),
      "Custo Ração (CVE)": m.feedCost.toFixed(2),
      "Custo Água (CVE)": m.waterCost.toFixed(2),
      "Margem (CVE)": (m.revenue - m.feedCost - m.waterCost).toFixed(2)
    }));
    const wsMonthly = XLSX.utils.json_to_sheet(monthlyData);

    // Add summary table at the end of Consumo_Mensal_Combinado
    const monthlySummaryRows = [
      [],
      [`Resumo de Producao e Consumo ${params.planningYears} Anos`],
      ["Produção (Ovos)", "Ração (kg)", "Água (L)", "CA Técnica Ciclo (kg/palete)", "CA Comercial Ciclo (kg/palete)"],
      [
        Math.round(results.summary.totalEggs).toLocaleString(),
        Math.round(results.summary.totalFeed).toLocaleString(),
        Math.round(results.summary.totalWater).toLocaleString(),
        exportCATecnica.toFixed(3),
        exportCAComercial.toFixed(3)
      ]
    ];
    XLSX.utils.sheet_add_aoa(wsMonthly, monthlySummaryRows, { origin: -1 });

    XLSX.utils.book_append_sheet(wb, wsMonthly, "Consumo_Mensal_Combinado");

    // 3. Consumo Semanal Combinado Sheet
    const combinedWeekly = results.pavilions[0].weekly.map((w, i) => {
      const totalFeed = results.pavilions.reduce((sum, p) => sum + p.weekly[i].feedConsumption, 0);
      const totalWater = results.pavilions.reduce((sum, p) => sum + p.weekly[i].waterConsumption, 0);
      const totalEggs = results.pavilions.reduce((sum, p) => sum + p.weekly[i].eggProduction, 0);
      return {
        "Semana de Projeto": w.week,
        "Data": w.date.toLocaleDateString(),
        "Total Ovos": Math.round(totalEggs),
        "Total Ração (kg)": Math.round(totalFeed),
        "Total Água (L)": Math.round(totalWater)
      };
    });
    const wsWeekly = XLSX.utils.json_to_sheet(combinedWeekly);
    XLSX.utils.book_append_sheet(wb, wsWeekly, "Consumo_Semanal_Combinado");

    // 4. Pavilion Sheets
    results.pavilions.forEach(p => {
      if (!p.weekly) return;
      const pTotalEggs = p.weekly.reduce((sum, w) => sum + w.eggProduction, 0);
      const pTotalFeed = p.weekly.reduce((sum, w) => sum + w.feedConsumption, 0);
      const pTotalWater = p.weekly.reduce((sum, w) => sum + w.waterConsumption, 0);

      const data = p.weekly.map(w => ({
        "Semana": w.cycleWeek,
        "Data": w.date.toLocaleDateString(),
        "Fase": w.phase,
        "Aves Ativas": w.birdsAlive,
        "Mortalidade": w.mortality,
        "Produção (Ovos)": Math.round(w.eggProduction),
        "Ração (kg)": Math.round(w.feedConsumption),
        "Água (L)": Math.round(w.waterConsumption),
        "Luz (h)": w.lightHours
      }));

      const ws = XLSX.utils.json_to_sheet(data);

      // Add Monthly Production Table for this Pavilion
      const monthlyHeader = [
        [],
        [`PRODUCAO MENSAL HORIZONTE ${params.planningYears} ANOS`],
        ["Mês/Ano", "Produção de Ovos", "Ração (kg)", "Água (L)"]
      ];
      const monthlyRows = p.monthly.map((m: any, idx: number) => [
        `M${idx + 1}`,
        Math.round(m.eggProduction),
        Math.round(m.feedConsumption),
        Math.round(m.waterConsumption)
      ]);

      XLSX.utils.sheet_add_aoa(ws, [...monthlyHeader, ...monthlyRows], { origin: -1 });

      // Calculations for Summary Tables
      const criaPhases = ['Arranque', 'Crescimento'];
      const recriaPhases = ['Recria'];
      const productionPhases = ['Produção', 'Início de Produção', 'Transferência'];

      // 1. Ciclo de Produção (Cycle 1)
      const cycle1Data = p.weekly.filter((w: any) => w.cycle === 1);
      const pTotalEggsCycle = cycle1Data.reduce((sum: number, w: any) => sum + w.eggProduction, 0);
      
      const pRacaoCriaCycle = cycle1Data.reduce((sum: number, w: any) => sum + (criaPhases.includes(w.phase) ? w.feedConsumption : 0), 0);
      
      const pRacao03Cycle = cycle1Data.reduce((sum: number, w: any) => sum + (recriaPhases.includes(w.phase) ? w.feedConsumption : 0), 0);
      const pRacao04Cycle = cycle1Data.reduce((sum: number, w: any) => sum + (productionPhases.includes(w.phase) ? w.feedConsumption : 0), 0);
      const pTotalWaterCycle = cycle1Data.reduce((sum: number, w: any) => sum + w.waterConsumption, 0);

      // 2. Full Horizon
      const pTotalEggsHorizon = p.weekly.reduce((sum: number, w: any) => sum + w.eggProduction, 0);
      const pTotalFeedHorizon = p.weekly.reduce((sum: number, w: any) => sum + w.feedConsumption, 0);
      
      const pRacaoCriaHorizon = p.weekly.reduce((sum: number, w: any) => sum + (criaPhases.includes(w.phase) ? w.feedConsumption : 0), 0);
      
      const pRacao03Horizon = p.weekly.reduce((sum: number, w: any) => sum + (recriaPhases.includes(w.phase) ? w.feedConsumption : 0), 0);
      const pRacao04Horizon = p.weekly.reduce((sum: number, w: any) => sum + (productionPhases.includes(w.phase) ? w.feedConsumption : 0), 0);
      const pTotalWaterHorizon = p.weekly.reduce((sum: number, w: any) => sum + w.waterConsumption, 0);
      const numCycles = Math.max(...p.weekly.map((w: any) => w.cycle));

      const pTotalMarketableCycle = pTotalEggsCycle * (params.marketablePercent / 100);
      const pTotalFeedCycle = pRacaoCriaCycle + pRacao03Cycle + pRacao04Cycle;
      const pCATecnicaCycle = pTotalEggsCycle > 0 ? (pTotalFeedCycle / (pTotalEggsCycle / 30)) : 0;
      const pCAComercialCycle = pTotalMarketableCycle > 0 ? (pTotalFeedCycle / (pTotalMarketableCycle / 30)) : 0;

      // Add summary tables at the end of each pavilion sheet
      const summaryRows = [
        [],
        [`TABELA RESUMO - ( PAVILHÃO ${p.id})/ ciclo de producao`],
        ["Métrica", "Valor Total"],
        ["Total de Ovos Produzidos", Math.round(pTotalEggsCycle).toLocaleString()],
        ["Consumo de Ração Cria (Ração 01/02)", Math.round(pRacaoCriaCycle).toLocaleString()],
        ["Consumo de Racao 03", Math.round(pRacao03Cycle).toLocaleString()],
        ["Consumo de Racao 04", Math.round(pRacao04Cycle).toLocaleString()],
        ["Consumo Total de Água (L)", Math.round(pTotalWaterCycle).toLocaleString()],
        ["Conversão Alimentar Técnica", pCATecnicaCycle.toFixed(3), "kg/palete (30 ovos)"],
        ["Conversão Alimentar Comercial", pCAComercialCycle.toFixed(3), "kg/palete (30 ovos)"],
        [],
        [`TABELA RESUMO - ( PAVILHÃO ${p.id}) ${params.planningYears} Anos`],
        ["Métrica", "Valor Total"],
        [`Total de Ovos Produzidos (${params.planningYears} anos)`, Math.round(pTotalEggsHorizon).toLocaleString()],
        ["Consumo Total de Ração (kg)", Math.round(pTotalFeedHorizon).toLocaleString()],
        ["Consumo de Ração Cria (Ração 01/02)", Math.round(pRacaoCriaHorizon).toLocaleString()],
        ["Consumo de Racao 03", Math.round(pRacao03Horizon).toLocaleString()],
        ["Consumo de Racao 04", Math.round(pRacao04Horizon).toLocaleString()],
        ["Consumo Total de Água (L)", Math.round(pTotalWaterHorizon).toLocaleString()],
        ["Ciclo Produtivo", `${numCycles} ciclos`]
      ];

      XLSX.utils.sheet_add_aoa(ws, summaryRows, { origin: -1 });

      // Set column widths for pavilion sheets
      ws['!cols'] = [
        { wch: 10 }, // Semana
        { wch: 12 }, // Data
        { wch: 15 }, // Fase
        { wch: 12 }, // Aves Ativas
        { wch: 12 }, // Mortalidade
        { wch: 15 }, // Produção
        { wch: 12 }, // Ração
        { wch: 12 }, // Água
        { wch: 10 }  // Luz
      ];

      XLSX.utils.book_append_sheet(wb, ws, `Pavilhao_${p.id}`);
    });

    XLSX.writeFile(wb, "Avicontrol_Pro_Relatorio_Completo.xlsx");
  };

  const exportToPDF = () => {
    if (!activePavilionData || !activePavilionData.weekly) return;
    const doc = new jsPDF();
    
    // Header with Company Info
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text("PROGENE - Melhoramento Genético Animal | NIF: 293895392", 14, 10);
    doc.text("Fazenda, prédio farmácia 1º andar | 3564551 / 5826085 | progenecomercial@gmail.com", 14, 15);
    
    doc.setDrawColor(200);
    doc.line(14, 18, 196, 18);

    const title = `Plano de produção avicultura de postura horizonte ${params.planningYears} Anos`;
    const subtitle = activePavilionData.id === 0 ? "Visão Consolidada" : "Pavilhão " + activePavilionData.id;
    
    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text(title, 14, 28);
    doc.setFontSize(12);
    doc.text(subtitle, 14, 35);
    
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Data do Relatório: ${new Date().toLocaleDateString()}`, 14, 42);
    doc.text(`Cria/Recria: ${params.hasRearingHouse ? "Galpão Separado" : "No Próprio Pavilhão"}`, 14, 47);
    doc.text(`Intervalo entre Lotes: ${params.staggerMonths} Meses`, 14, 52);

    // Weekly Data Table
    autoTable(doc, {
      startY: 60,
      head: [['Semana', 'Data', 'Fase', 'Aves', 'Mortalidade', 'Ovos', 'Ração (kg)', 'Água (L)']],
      body: activePavilionData.weekly.map(w => [
        w.cycleWeek, 
        w.date.toLocaleDateString(),
        w.phase,
        w.birdsAlive.toLocaleString(), 
        w.mortality.toLocaleString(),
        Math.round(w.eggProduction).toLocaleString(), 
        Math.round(w.feedConsumption).toLocaleString(),
        Math.round(w.waterConsumption).toLocaleString()
      ]),
      styles: { fontSize: 7 },
      headStyles: { fillColor: [16, 185, 129] }, // Emerald-600
    });

    // Summary Table at the end
    const pTotalEggs = activePavilionData.weekly.reduce((sum: number, w: any) => sum + w.eggProduction, 0);
    const pTotalFeed = activePavilionData.weekly.reduce((sum: number, w: any) => sum + w.feedConsumption, 0);
    const pTotalWater = activePavilionData.weekly.reduce((sum: number, w: any) => sum + w.waterConsumption, 0);

    const finalY = (doc as any).lastAutoTable.finalY || 30;
    
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text("ESTIMATIVA DE PRODUÇÃO POR CICLO (TABELA 2)", 14, finalY + 15);

    autoTable(doc, {
      startY: finalY + 20,
      head: [['Parâmetro', 'Valor', 'Unidade']],
      body: cycleParams.map(p => [p.parametro, p.valor, p.unidade]),
      theme: 'grid',
      headStyles: { fillColor: [51, 65, 85] },
      styles: { fontSize: 8 },
    });

    const nextY = (doc as any).lastAutoTable.finalY || finalY + 60;

    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text("TABELA RESUMO - " + (activePavilionData.id === 0 ? "CONSOLIDADO" : "PAVILHÃO " + activePavilionData.id), 14, nextY + 15);

    autoTable(doc, {
      startY: nextY + 20,
      head: [['Métrica', 'Valor Total']],
      body: [
        ['Total de Ovos Produzidos', Math.round(pTotalEggs).toLocaleString()],
        ['Consumo Total de Ração (kg)', Math.round(pTotalFeed).toLocaleString()],
        ['Consumo Total de Água (L)', Math.round(pTotalWater).toLocaleString()],
        ['Receita Total (CVE)', activePavilionData.weekly.reduce((sum: number, w: any) => sum + w.revenue, 0).toLocaleString(undefined, { minimumFractionDigits: 2 })],
        ['Custo Ração (CVE)', activePavilionData.weekly.reduce((sum: number, w: any) => sum + w.feedCost, 0).toLocaleString(undefined, { minimumFractionDigits: 2 })],
        ['Margem Bruta (CVE)', (activePavilionData.weekly.reduce((sum: number, w: any) => sum + w.revenue - w.feedCost - w.waterCost, 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })],
      ],
      theme: 'grid',
      headStyles: { fillColor: [51, 65, 85] }, // Slate-700
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 80 },
        1: { halign: 'right' }
      }
    });

    doc.addPage();
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text("Consumo Mensal - " + (activePavilionData.id === 0 ? "Consolidado" : "Pavilhão " + activePavilionData.id), 14, 15);

    autoTable(doc, {
      startY: 20,
      head: [['Mês Plan.', 'Mês/Ano', 'Idade (Sem.)', 'Produção Ovos', 'Ração (kg)', 'Água (L)']],
      body: activePavilionData.monthly.map(m => [
        m.planningMonth || '-',
        `${m.month}/${m.year}`,
        m.averageAgeWeeks || '-',
        Math.round(m.eggProduction).toLocaleString(),
        Math.round(m.feedConsumption).toLocaleString(),
        Math.round(m.waterConsumption).toLocaleString()
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [51, 65, 85] },
    });

    doc.save(`Avicontrol_Pro_Relatorio_Pavilhao_${activePavilionData.id}.pdf`);
  };

  const exportCombinedPDF = () => {
    if (!results || !results.pavilions || results.pavilions.length === 0 || !results.pavilions[0].weekly || results.pavilions[0].weekly.length === 0) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`Avicontrol Pro - Relatório Consolidado (${params.planningYears} Anos)`, 14, 15);
    doc.setFontSize(10);
    doc.text(`Data do Relatório: ${new Date().toLocaleDateString()}`, 14, 22);
    doc.text(`Cria/Recria: ${params.hasRearingHouse ? "Galpão Separado" : "No Próprio Pavilhão"}`, 14, 27);

    doc.setFontSize(14);
    doc.text("Consumo Mensal Combinado", 14, 40);

    autoTable(doc, {
      startY: 45,
      head: [['Mês/Ano', 'Produção Ovos', 'Ração (kg)', 'Água (L)']],
      body: results.combinedMonthly.map(m => [
        `${m.month}/${m.year}`,
        Math.round(m.eggProduction).toLocaleString(),
        Math.round(m.feedConsumption).toLocaleString(),
        Math.round(m.waterConsumption).toLocaleString()
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [51, 65, 85] },
    });

    doc.addPage();
    doc.setFontSize(14);
    doc.text("Consumo Semanal Combinado", 14, 15);

    const combinedWeekly = results.pavilions[0].weekly.map((w, i) => {
      const totalFeed = results.pavilions.reduce((sum, p) => sum + p.weekly[i].feedConsumption, 0);
      const totalWater = results.pavilions.reduce((sum, p) => sum + p.weekly[i].waterConsumption, 0);
      const totalEggs = results.pavilions.reduce((sum, p) => sum + p.weekly[i].eggProduction, 0);
      return [
        w.week,
        w.date.toLocaleDateString(),
        Math.round(totalEggs).toLocaleString(),
        Math.round(totalFeed).toLocaleString(),
        Math.round(totalWater).toLocaleString()
      ];
    });

    autoTable(doc, {
      startY: 20,
      head: [['Semana', 'Data', 'Total Ovos', 'Total Ração (kg)', 'Total Água (L)']],
      body: combinedWeekly,
      styles: { fontSize: 7 },
      headStyles: { fillColor: [16, 185, 129] },
    });

    doc.save(`Avicontrol_Pro_Relatorio_Consolidado.pdf`);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-slate-800 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col sticky top-0 h-screen">
        <div className="p-6 border-b border-slate-100">
          <div className="flex items-center gap-2 text-emerald-600 mb-1">
            <Bird size={28} strokeWidth={2.5} />
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Avicontrol <span className="text-emerald-600">Pro</span></h1>
          </div>
          <p className="text-[10px] uppercase tracking-widest font-semibold text-slate-400">Planeamento Inteligente</p>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group ${
                activeTab === tab.id 
                ? 'bg-emerald-50 text-emerald-700 shadow-sm' 
                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <tab.icon size={20} className={activeTab === tab.id ? 'text-emerald-600' : 'text-slate-400 group-hover:text-slate-600'} />
              <span className="text-sm font-medium">{tab.label}</span>
              {activeTab === tab.id && <ChevronRight size={16} className="ml-auto opacity-50" />}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl text-slate-500">
            <Settings size={20} />
            <span className="text-sm font-medium">Configurações</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-20 bg-white border-b border-slate-200 px-8 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-6">
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Pavilhões</span>
              <div className="flex items-center gap-2">
                <input 
                  type="number" 
                  min="1"
                  max="10"
                  value={params.pavilions}
                  onChange={(e) => {
                    const count = Math.max(1, Number(e.target.value));
                    const newBirds = [...params.initialBirds];
                    if (count > newBirds.length) {
                      for (let i = newBirds.length; i < count; i++) {
                        newBirds.push(newBirds[0] || 1080);
                      }
                    } else {
                      newBirds.length = count;
                    }
                    setParams({...params, pavilions: count, initialBirds: newBirds});
                    if (selectedPavilion > count) setSelectedPavilion(1);
                  }}
                  className="w-16 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Plantel Inicial</span>
              <div className="flex items-center gap-3">
                <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                  <button
                    onClick={() => setSelectedPavilion(0)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                      selectedPavilion === 0 
                      ? 'bg-white text-emerald-600 shadow-sm' 
                      : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Consolidado
                  </button>
                  <div className="w-px h-4 bg-slate-200 mx-1 self-center" />
                  {Array.from({ length: params.pavilions }, (_, i) => i + 1).map(id => (
                    <button
                      key={id}
                      onClick={() => setSelectedPavilion(id)}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                        selectedPavilion === id 
                        ? 'bg-white text-emerald-600 shadow-sm' 
                        : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      P{id}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    value={selectedPavilion === 0 
                      ? params.initialBirds.reduce((a, b) => a + b, 0) 
                      : (params.initialBirds[selectedPavilion - 1] || 0)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      const newBirds = [...params.initialBirds];
                      if (selectedPavilion === 0) {
                        const total = params.initialBirds.reduce((a, b) => a + b, 0) || 1;
                        const ratio = val / total;
                        params.initialBirds.forEach((b, i) => {
                          newBirds[i] = Math.round(b * ratio);
                        });
                      } else {
                        newBirds[selectedPavilion - 1] = val;
                      }
                      setParams({...params, initialBirds: newBirds});
                    }}
                    className="w-24 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  />
                  <span className="text-sm font-medium text-slate-500">Galinhas</span>
                </div>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Mortalidade (C/R/P)</span>
              <div className="flex items-center gap-1">
                <input 
                  type="number" 
                  value={params.mortalityRates.cria}
                  onChange={(e) => setParams({...params, mortalityRates: {...params.mortalityRates, cria: Number(e.target.value)}})}
                  className="w-12 bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <span className="text-[10px] text-slate-400">/</span>
                <input 
                  type="number" 
                  value={params.mortalityRates.recria}
                  onChange={(e) => setParams({...params, mortalityRates: {...params.mortalityRates, recria: Number(e.target.value)}})}
                  className="w-12 bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <span className="text-[10px] text-slate-400">/</span>
                <input 
                  type="number" 
                  value={params.mortalityRates.producao}
                  onChange={(e) => setParams({...params, mortalityRates: {...params.mortalityRates, producao: Number(e.target.value)}})}
                  className="w-12 bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
                <span className="text-xs font-medium text-slate-500">%</span>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cria/Recria</span>
              <button 
                onClick={() => setParams({...params, hasRearingHouse: !params.hasRearingHouse})}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  params.hasRearingHouse 
                  ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' 
                  : 'bg-amber-100 text-amber-700 border border-amber-200'
                }`}
              >
                {params.hasRearingHouse ? 'Galpão Separado' : 'No Pavilhão'}
              </button>
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Ciclo</span>
              <span className="text-lg font-bold text-slate-900">{Math.round(params.cycleMonths * 4.345)} Sem</span>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Horizonte</span>
              <span className="text-lg font-bold text-slate-900">{params.planningYears} Anos</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer">
              <Upload size={18} />
              Importar Excel
              <input type="file" accept=".xlsx, .xls" onChange={handleImportExcel} className="hidden" />
            </label>
            <button onClick={exportToExcel} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors">
              <Download size={18} />
              Excel
            </button>
            <button onClick={exportToPDF} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors">
              <FileText size={18} />
              PDF Pavilhão
            </button>
            <button onClick={exportCombinedPDF} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 rounded-xl text-sm font-semibold text-white hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 transition-all">
              <FileText size={18} />
              Relatório Consolidado PDF
            </button>
          </div>
        </header>

        {/* Content Area */}
        <div className="p-8 overflow-y-auto">
          <div className="mb-6 flex items-center gap-4">
            <span className="text-sm font-bold text-slate-400 uppercase tracking-wider">Filtrar por Pavilhão:</span>
            <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
              {Array.from({ length: params.pavilions }, (_, i) => i + 1).map(id => (
                <button
                  key={id}
                  onClick={() => setSelectedPavilion(id)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                    selectedPavilion === id 
                    ? 'bg-emerald-600 text-white shadow-md' 
                    : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Pavilhão {id}
                </button>
              ))}
            </div>
          </div>

          {results.pavilions.length > 0 ? (
            <>
              {activeTab === 'dashboard' && <Dashboard results={results} params={params} selectedPavilion={selectedPavilion} cycleParams={cycleParams} />}
              {activeTab === 'resumo' && <ResumoGeral results={results} />}
              {activeTab === 'gestao_efetivo' && <GestaoEfetivo results={results} params={params} />}
              {activeTab === 'plantel' && activePavilionData && <Plantel results={activePavilionData} params={params} />}
              {activeTab === 'producao' && activePavilionData && <Producao results={activePavilionData} />}
              {activeTab === 'racao' && activePavilionData && <Racao results={activePavilionData} />}
              {activeTab === 'agua' && activePavilionData && <Agua results={activePavilionData} />}
              {activeTab === 'mensal' && <Mensal results={results} />}
              {activeTab === 'luz' && activePavilionData && <Luz results={activePavilionData} />}
              {activeTab === 'substituicao' && <Substituicao allResults={results} />}
              {activeTab === 'financeiro' && <Financeiro params={params} setParams={setParams} results={results} />}
            </>
          ) : (
            <div className="flex items-center justify-center h-64 bg-white rounded-3xl border border-slate-200 shadow-sm">
              <div className="text-center">
                <Bird className="mx-auto text-slate-300 mb-4" size={48} />
                <p className="text-slate-500 font-medium">Nenhum pavilhão configurado ou erro na simulação.</p>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function ResumoGeral({ results }: { results: any }) {
  if (!results || !results.pavilions) return null;
  return (
    <div className="space-y-8">
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileText className="text-emerald-600" size={20} />
            Resumo Geral da Operação ({results.params?.planningYears} Anos)
          </h3>
          <CopyTableButton 
            label="Resumo" 
            headers={['Pavilhão', 'Total Ovos', 'Consumo Ração (kg)']} 
            rows={[
              ...results.pavilions.map((p: any) => [
                `Pavilhão ${p.id}`, 
                Math.round(p.weekly.reduce((sum: number, w: any) => sum + w.eggProduction, 0)).toLocaleString(),
                Math.round(p.weekly.reduce((sum: number, w: any) => sum + w.feedConsumption, 0)).toLocaleString()
              ]),
              ['Total Geral', Math.round(results.summary.totalEggs).toLocaleString(), Math.round(results.summary.totalFeed).toLocaleString()]
            ]} 
          />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Configuração de Cria/Recria</p>
            <p className="text-lg font-black text-slate-900">{results.params?.hasRearingHouse ? 'Galpão Separado' : 'No Próprio Pavilhão'}</p>
          </div>
          <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-100">
            <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">Produção Total</p>
            <p className="text-2xl font-black text-slate-900">{Math.round(results.summary.totalEggs).toLocaleString()} <span className="text-sm font-normal text-slate-500">Ovos</span></p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-100">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Pavilhão</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Total Ovos</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Consumo Ração (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.pavilions.map((p: any) => {
                if (!p.weekly) return null;
                const pTotalEggs = p.weekly.reduce((sum: number, w: any) => sum + w.eggProduction, 0);
                const pTotalFeed = p.weekly.reduce((sum: number, w: any) => sum + w.feedConsumption, 0);
                
                return (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4 text-sm font-bold text-slate-700">Pavilhão {p.id}</td>
                    <td className="p-4 text-sm text-slate-600">{Math.round(pTotalEggs).toLocaleString()}</td>
                    <td className="p-4 text-sm text-slate-600">{Math.round(pTotalFeed).toLocaleString()}</td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50 font-black">
                <td className="p-4 text-sm text-slate-900 uppercase">Total Geral</td>
                <td className="p-4 text-sm text-slate-900">{Math.round(results.summary.totalEggs).toLocaleString()}</td>
                <td className="p-4 text-sm text-slate-900">{Math.round(results.summary.totalFeed).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Dashboard({ results, params, selectedPavilion, cycleParams }: { results: any, params: ProductionParams, selectedPavilion: number, cycleParams: any[] }) {
  const isConsolidated = selectedPavilion === 0;
  const activePavilion = results.pavilions.find((p: any) => p.id === selectedPavilion) || results.pavilions[0];
  
  if (!activePavilion || !activePavilion.weekly) return null;

  const initialBirds = isConsolidated 
    ? params.initialBirds.reduce((a, b) => a + b, 0) 
    : (params.initialBirds[selectedPavilion - 1] || 1);
  
  const zooParams = [
    { conceito: 'Viabilidade', quantidade: '94', unidade: '%' },
    { conceito: 'Idade com 50% de postura', quantidade: '144', unidade: 'dias' },
    { conceito: 'Pico de postura', quantidade: '96', unidade: '%' },
    { conceito: 'Peso médio do ovo', quantidade: '62,9', unidade: 'g' },
    { conceito: 'Número de ovos por ave alojada', quantidade: '420', unidade: '' },
    { conceito: 'Massa de ovos por ave alojada', quantidade: '25,7', unidade: 'kg' },
    { conceito: 'Consumo médio diário de ração', quantidade: '111', unidade: 'g' },
    { conceito: 'Taxa de conversão', quantidade: '2,15', unidade: 'kg/kg' },
    { conceito: 'Peso corporal em gramas', quantidade: '2015', unidade: 'g' },
  ];

  const alerts = results.pavilions.map((p: any) => {
    if (!p.weekly || p.weekly.length === 0) return null;
    const staggerWeeks = Math.round(params.staggerMonths * 4.345);
    const totalCycleWeeks = Math.round(params.cycleMonths * 4.345);
    const startOffset = (p.id - 1) * staggerWeeks;
    const today = new Date();
    const currentWeekData = p.weekly.find((w: any) => w.date.getTime() >= today.getTime()) || p.weekly[0];
    
    const relWeek = currentWeekData.week - startOffset;
    if (relWeek <= 0) {
      const arrivalDate = addWeeks(new Date(), -relWeek + 1);
      return {
        pavilion: p.id,
        exitDate: arrivalDate,
        weeksLeft: -relWeek + 1,
        status: 'Aguardando',
        label: 'Chegada do lote em:'
      };
    }

    const gapWeeks = 2;
    const cycleLength = totalCycleWeeks + gapWeeks; 
    const weekInCycle = ((relWeek - 1) % cycleLength) + 1;
    const weeksToExit = Math.max(0, totalCycleWeeks - weekInCycle);
    const exitDate = addWeeks(currentWeekData.date, weeksToExit);

    return {
      pavilion: p.id,
      exitDate,
      weeksLeft: weeksToExit,
      status: weeksToExit < 4 ? 'Crítico' : weeksToExit < 12 ? 'Atenção' : 'Normal',
      label: 'Saída do lote prevista em:'
    };
  });

  const birdsFactor = initialBirds / 1000;
  const equipmentData = {
    water: [
      { label: 'Bebedouro infantil (unidades)', w02: Math.ceil(17 * birdsFactor), w216: '-', prod: '-' },
      { label: 'Bebedouro automático (unidades)', w02: '-', w216: Math.ceil(13 * birdsFactor), prod: Math.ceil(13 * birdsFactor) },
    ],
    feed: [
      { label: 'Comedouro bandeja (unidades)', w02: Math.ceil(20 * birdsFactor), w216: '-', prod: '-' },
      { label: 'Comedouro circular (unidades)', w02: '-', w216: Math.ceil(18 * birdsFactor), prod: Math.ceil(18 * birdsFactor) },
    ]
  };

  const cycleSummary = {
    cria: [
      { age: '1ª Semana', feed: 84 * birdsFactor, water: 168 * birdsFactor },
      { age: '2ª Semanas', feed: 126 * birdsFactor, water: 252 * birdsFactor },
      { age: '3ª Semanas', feed: 182 * birdsFactor, water: 364 * birdsFactor },
      { age: '4ª Semanas', feed: 231 * birdsFactor, water: 461 * birdsFactor },
      { age: '5ª Semanas', feed: 265 * birdsFactor, water: 531 * birdsFactor },
      { age: '6ª Semanas', feed: 300 * birdsFactor, water: 600 * birdsFactor },
      { age: '7ª Semanas', feed: 328 * birdsFactor, water: 656 * birdsFactor },
    ],
    recria: [
      { age: '8ª Semanas', feed: 356 * birdsFactor, water: 711 * birdsFactor },
      { age: '9ª Semanas', feed: 383 * birdsFactor, water: 767 * birdsFactor },
      { age: '10ª Semanas', feed: 411 * birdsFactor, water: 822 * birdsFactor },
      { age: '11ª Semanas', feed: 432 * birdsFactor, water: 864 * birdsFactor },
      { age: '12ª Semanas', feed: 452 * birdsFactor, water: 905 * birdsFactor },
      { age: '13ª Semanas', feed: 473 * birdsFactor, water: 946 * birdsFactor },
      { age: '14ª Semanas', feed: 494 * birdsFactor, water: 987 * birdsFactor },
      { age: '15ª Semanas', feed: 514 * birdsFactor, water: 1029 * birdsFactor },
      { age: '16ª Semanas', feed: 535 * birdsFactor, water: 1070 * birdsFactor },
      { age: '17ª Semanas', feed: 555 * birdsFactor, water: 1111 * birdsFactor },
      { age: '18ª Semanas', feed: 590 * birdsFactor, water: 1180 * birdsFactor },
    ],
    producao: [
      { age: '19ª a 25ª Semanas', feed: 4850 * birdsFactor, water: 9700 * birdsFactor },
      { age: '26ª a 100ª Semanas', feed: 61200 * birdsFactor, water: 122400 * birdsFactor },
    ],
    totals: {
      criaFeed: 1516 * birdsFactor,
      criaWater: 3032 * birdsFactor,
      recriaFeed: 5196 * birdsFactor,
      recriaWater: 10392 * birdsFactor,
      prodFeed: 66050 * birdsFactor,
      prodWater: 132100 * birdsFactor,
      cycleFeed: 72762 * birdsFactor,
      cycleWater: 145524 * birdsFactor
    }
  };

  const vaccinationData = [
    { age: '7 dias', vaccine: 'MA5+ Clone 30', mode: 'Água de bebida', baseQty: 1 },
    { age: '14 dias', vaccine: 'D78', mode: 'Água de bebida', baseQty: 1 },
    { age: '8 semanas', vaccine: 'MA5+ Clone 30', mode: 'Água de bebida', baseQty: 1 },
    { age: '9 semanas', vaccine: 'Hipaprox/Ae-Pox', mode: 'Membrana da asa', baseQty: 1 },
    { age: '13 semanas', vaccine: 'MA5+ Clone 30', mode: 'Água de bebida', baseQty: 1 },
    { age: '16 semanas', vaccine: 'IB + ND + EDS', mode: 'Injetável (no músculo da coxa ou peito)', baseQty: 1 },
  ];

  const densityData = [
    { fase: 'Cria 1ª Semana', densidade: 30, area: Math.ceil(initialBirds / 30) },
    { fase: 'Cria 2ª a 6ª semana', densidade: 20, area: Math.ceil(initialBirds / 20) },
    { fase: 'Recria- Densidade máxima', densidade: 12, area: Math.ceil(initialBirds / 12) },
    { fase: 'Recria- Densidade ideal', densidade: 9, area: Math.ceil(initialBirds / 9) },
    { fase: 'Produção- Piso (cama)', densidade: 5, area: Math.ceil(initialBirds / 5) },
  ];

  const stats = [
    { label: `Ovos Totais (${results.params?.planningYears} Anos)`, value: results.summary.totalEggs.toLocaleString(), unit: 'unid', color: 'emerald' },
    { label: `Ração Total (${results.params?.planningYears} Anos)`, value: (results.summary.totalFeed / 1000).toFixed(1), unit: 'ton', color: 'amber' },
    { label: `Água Total (${results.params?.planningYears} Anos)`, value: (results.summary.totalWater / 1000).toFixed(1), unit: 'm³', color: 'blue' },
  ];

  return (
    <div className="space-y-8 pb-12">
      {/* Alertas de Ciclo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {alerts.map((alert: any) => (
          <div key={alert.pavilion} className={`p-4 rounded-2xl border ${
            alert.status === 'Crítico' ? 'bg-rose-50 border-rose-200 text-rose-700' :
            alert.status === 'Atenção' ? 'bg-amber-50 border-amber-200 text-amber-700' :
            'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}>
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle size={18} />
              <span className="text-sm font-black uppercase tracking-wider">Pavilhão {alert.pavilion}</span>
            </div>
            <p className="text-xs font-medium opacity-80">{alert.label}</p>
            <p className="text-lg font-black">{alert.exitDate.toLocaleDateString()}</p>
            <p className="text-[10px] font-bold uppercase mt-1">{alert.weeksLeft} semanas restantes</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, i) => (
          <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">{stat.label}</p>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900">{stat.value}</span>
              <span className="text-sm font-bold text-slate-400">{stat.unit}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        <div className="xl:col-span-1 space-y-8">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden p-4">
            <CopyTableButton 
              label="Tabela 1" 
              headers={['Conceito', 'Quantidade', 'Unidade']} 
              rows={zooParams.map(p => [p.conceito, p.quantidade, p.unidade])} 
            />
            <div className="flex bg-[#8B4513] text-white rounded-t-xl overflow-hidden">
              <div className="flex-1 p-4 font-bold text-sm">Conceito</div>
              <div className="w-24 p-4 font-bold text-sm text-center border-l border-white/20">Quantidade</div>
              <div className="w-20 p-4 font-bold text-sm text-center border-l border-white/20">Unidade</div>
            </div>
            <div className="divide-y divide-slate-100 border-x border-b border-slate-100 rounded-b-xl overflow-hidden">
              {zooParams.map((param, idx) => (
                <div key={idx} className={`flex items-center ${idx % 2 === 1 ? 'bg-[#FDF2E9]' : 'bg-white'}`}>
                  <div className="flex-1 p-4 text-sm font-medium text-slate-700">{param.conceito}</div>
                  <div className="w-24 p-4 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{param.quantidade}</div>
                  <div className="w-20 p-4 text-sm font-medium text-slate-500 text-center border-l border-slate-100">{param.unidade}</div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
              Tabela 1 - Parâmetros zootécnicos
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden p-4">
            <CopyTableButton 
              label="Tabela 2" 
              headers={['Parâmetro', 'Valor', 'Unidade']} 
              rows={cycleParams.map(p => [p.parametro, p.valor, p.unidade])} 
            />
            <div className="flex bg-[#8b4513] text-white rounded-t-xl overflow-hidden">
              <div className="flex-1 p-4 text-xs font-black uppercase tracking-widest">Parâmetro</div>
              <div className="w-24 p-4 text-xs font-black uppercase tracking-widest text-center border-l border-white/10">Valor</div>
              <div className="w-32 p-4 text-xs font-black uppercase tracking-widest text-center border-l border-white/10">Unidade</div>
            </div>
            <div className="divide-y divide-slate-100 border-x border-b border-slate-100 rounded-b-xl overflow-hidden">
              {cycleParams.map((param, i) => (
                <div key={i} className={`flex ${i % 2 === 0 ? 'bg-white' : 'bg-[#fff5f0]'}`}>
                  <div className="flex-1 p-4 text-sm font-medium text-slate-700">{param.parametro}</div>
                  <div className="w-24 p-4 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{param.valor}</div>
                  <div className="w-32 p-4 text-sm font-medium text-slate-500 text-center border-l border-slate-100">{param.unidade}</div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
              Tabela 2 - Estimativa de produção por ciclo produtivo
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden p-4">
            <CopyTableButton 
              label="Tabela 3" 
              headers={['Fase', 'Aves/m²', 'Área (m²)']} 
              rows={densityData.map(p => [p.fase, p.densidade, p.area])} 
            />
            <div className="flex bg-[#8b4513] text-white rounded-t-xl overflow-hidden">
              <div className="flex-1 p-4 text-xs font-black uppercase tracking-widest">Fase</div>
              <div className="w-24 p-4 text-xs font-black uppercase tracking-widest text-center border-l border-white/10">Aves/m²</div>
              <div className="w-24 p-4 text-xs font-black uppercase tracking-widest text-center border-l border-white/10">Área (m²)</div>
            </div>
            <div className="divide-y divide-slate-100 border-x border-b border-slate-100 rounded-b-xl overflow-hidden">
              {densityData.map((row, i) => (
                <div key={i} className={`flex items-center ${i % 2 === 1 ? 'bg-[#fff5f0]' : 'bg-white'}`}>
                  <div className="flex-1 p-4 text-[11px] font-medium text-slate-700 leading-tight">{row.fase}</div>
                  <div className="w-24 p-4 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.densidade}</div>
                  <div className="w-24 p-4 text-sm font-bold text-[#8b4513] text-center border-l border-slate-100">{row.area}</div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
              Tabela 3 - Densidade das aves por m² e área necessária
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mt-8 p-4">
            <CopyTableButton 
              label="Tabela 4" 
              headers={['Métrica', '0 – 2 Semanas', '2 – 16 Semanas', 'Produção']} 
              rows={[
                ...equipmentData.water.map(r => [r.label, r.w02, r.w216, r.prod]),
                ...equipmentData.feed.map(r => [r.label, r.w02, r.w216, r.prod])
              ]} 
            />
            <div className="grid grid-cols-4 bg-[#8b4513] text-white rounded-t-xl overflow-hidden">
              <div className="col-span-1 p-3 text-[10px] font-black uppercase tracking-widest flex items-center">Idade (Semanas)</div>
              <div className="p-3 text-[10px] font-black uppercase tracking-widest text-center border-l border-white/10">0 – 2</div>
              <div className="p-3 text-[10px] font-black uppercase tracking-widest text-center border-l border-white/10">2 – 16</div>
              <div className="p-3 text-[10px] font-black uppercase tracking-widest text-center border-l border-white/10">Produção</div>
            </div>
            
            <div className="bg-[#fff5f0] p-2 text-[10px] font-bold text-[#8b4513] text-center uppercase tracking-widest border-y border-slate-100">
              Fornecimento de água
            </div>
            <div className="divide-y divide-slate-100">
              {equipmentData.water.map((row, i) => (
                <div key={i} className="grid grid-cols-4 items-center">
                  <div className="col-span-1 p-3 text-[11px] font-medium text-slate-700 leading-tight">{row.label}</div>
                  <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.w02}</div>
                  <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.w216}</div>
                  <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.prod}</div>
                </div>
              ))}
            </div>

            <div className="bg-[#fff5f0] p-2 text-[10px] font-bold text-[#8b4513] text-center uppercase tracking-widest border-y border-slate-100">
              Fornecimento de ração
            </div>
            <div className="divide-y divide-slate-100">
              {equipmentData.feed.map((row, i) => (
                <div key={i} className="grid grid-cols-4 items-center">
                  <div className="col-span-1 p-3 text-[11px] font-medium text-slate-700 leading-tight">{row.label}</div>
                  <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.w02}</div>
                  <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.w216}</div>
                  <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{row.prod}</div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
              Tabela 4 - Quantidade de Bebedouros e Comedouros por fase de idade das aves
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mt-8 p-4">
            <CopyTableButton 
              label="Tabela 7" 
              headers={['Idade', 'Consumo Ração (kg)', 'Fase', 'Tipo de Ração', 'Consumo Água (L)']} 
              rows={[
                ...cycleSummary.cria.map(r => [r.age, Math.round(r.feed), 'CRIA', 'Ração para pintas poedeiras (01N)', Math.round(r.water)]),
                ['TOTAL CRIA', Math.round(cycleSummary.totals.criaFeed), '', '', Math.round(cycleSummary.totals.criaWater)],
                ...cycleSummary.recria.map(r => [r.age, Math.round(r.feed), 'RECRIA', 'Ração para frangas poedeiras (03)', Math.round(r.water)]),
                ['TOTAL RECRIA', Math.round(cycleSummary.totals.recriaFeed), '', '', Math.round(cycleSummary.totals.recriaWater)],
                ...cycleSummary.producao.map(r => [r.age, Math.round(r.feed), 'PRODUÇÃO', 'Ração para galinhas poedeiras (04)', Math.round(r.water)]),
                ['TOTAL PRODUÇÃO', Math.round(cycleSummary.totals.prodFeed), '', '', Math.round(cycleSummary.totals.prodWater)],
                ['TOTAL / CICLO', Math.round(cycleSummary.totals.cycleFeed), '', '', Math.round(cycleSummary.totals.cycleWater)]
              ]} 
            />
            <div className="bg-[#8b4513] p-4 flex justify-between items-center text-white rounded-t-xl overflow-hidden">
              <span className="text-xs font-black uppercase tracking-widest">Nº DE AVES</span>
              <span className="text-sm font-bold">{initialBirds.toLocaleString()}</span>
            </div>
            <div className="grid grid-cols-5 bg-[#8b4513] text-white text-[10px] font-black uppercase tracking-widest border-t border-white/10">
              <div className="p-3">Idade</div>
              <div className="p-3 text-center border-l border-white/10">Consumo Ração (kg)</div>
              <div className="p-3 text-center border-l border-white/10">Fase</div>
              <div className="p-3 text-center border-l border-white/10">Tipo de Ração</div>
              <div className="p-3 text-center border-l border-white/10">Consumo Água (L)</div>
            </div>

            {/* CRIA */}
            <div className="relative">
              <div className="divide-y divide-slate-100">
                {cycleSummary.cria.map((row, i) => (
                  <div key={i} className="grid grid-cols-5 items-center">
                    <div className="p-3 text-[11px] font-medium text-slate-700">{row.age}</div>
                    <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{Math.round(row.feed).toLocaleString()}</div>
                    {i === 0 && (
                      <div className="absolute top-0 bottom-0 left-[40%] w-[20%] flex items-center justify-center bg-[#fff5f0] border-l border-slate-100 text-xs font-black text-[#8b4513] z-10">
                        CRIA
                      </div>
                    )}
                    {i === 0 && (
                      <div className="absolute top-0 bottom-0 left-[60%] w-[20%] flex items-center justify-center bg-white border-l border-slate-100 text-[10px] font-medium text-slate-600 text-center px-2 z-10">
                        Ração para pintas poedeiras (01N)
                      </div>
                    )}
                    <div className="col-start-5 p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{Math.round(row.water).toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-5 bg-[#fff5f0] border-y border-slate-100">
                <div className="p-3 text-[10px] font-black text-[#8b4513] uppercase">TOTAL</div>
                <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-200">{Math.round(cycleSummary.totals.criaFeed).toLocaleString()} kg</div>
                <div className="col-span-2 border-l border-slate-200"></div>
                <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-200">{Math.round(cycleSummary.totals.criaWater).toLocaleString()} L</div>
              </div>
            </div>

            {/* RECRIA */}
            <div className="relative">
              <div className="divide-y divide-slate-100">
                {cycleSummary.recria.map((row, i) => (
                  <div key={i} className="grid grid-cols-5 items-center">
                    <div className="p-3 text-[11px] font-medium text-slate-700">{row.age}</div>
                    <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{Math.round(row.feed).toLocaleString()}</div>
                    {i === 0 && (
                      <div className="absolute top-0 bottom-0 left-[40%] w-[20%] flex items-center justify-center bg-[#fff5f0] border-l border-slate-100 text-xs font-black text-[#8b4513] z-10">
                        RECRIA
                      </div>
                    )}
                    {i === 0 && (
                      <div className="absolute top-0 bottom-0 left-[60%] w-[20%] flex items-center justify-center bg-white border-l border-slate-100 text-[10px] font-medium text-slate-600 text-center px-2 z-10">
                        Ração para frangas poedeiras (03)
                      </div>
                    )}
                    <div className="col-start-5 p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{Math.round(row.water).toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-5 bg-[#fff5f0] border-y border-slate-100">
                <div className="p-3 text-[10px] font-black text-[#8b4513] uppercase">TOTAL</div>
                <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-200">{Math.round(cycleSummary.totals.recriaFeed).toLocaleString()} kg</div>
                <div className="col-span-2 border-l border-slate-200"></div>
                <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-200">{Math.round(cycleSummary.totals.recriaWater).toLocaleString()} L</div>
              </div>
            </div>

            {/* PRODUÇÃO */}
            <div className="relative">
              <div className="divide-y divide-slate-100">
                {cycleSummary.producao.map((row, i) => (
                  <div key={i} className="grid grid-cols-5 items-center">
                    <div className="p-3 text-[11px] font-medium text-slate-700">{row.age}</div>
                    <div className="p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{Math.round(row.feed).toLocaleString()}</div>
                    {i === 0 && (
                      <div className="absolute top-0 bottom-0 left-[40%] w-[20%] flex items-center justify-center bg-[#fff5f0] border-l border-slate-100 text-xs font-black text-[#8b4513] z-10">
                        PRODUÇÃO
                      </div>
                    )}
                    {i === 0 && (
                      <div className="absolute top-0 bottom-0 left-[60%] w-[20%] flex items-center justify-center bg-white border-l border-slate-100 text-[10px] font-medium text-slate-600 text-center px-2 z-10">
                        Ração para galinhas poedeiras (04)
                      </div>
                    )}
                    <div className="col-start-5 p-3 text-sm font-bold text-slate-900 text-center border-l border-slate-100">{Math.round(row.water).toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-5 bg-[#fff5f0] border-y border-slate-100">
                <div className="p-3 text-[10px] font-black text-[#8b4513] uppercase">TOTAL</div>
                <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-200">{Math.round(cycleSummary.totals.prodFeed).toLocaleString()} kg</div>
                <div className="col-span-2 border-l border-slate-200"></div>
                <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-200">{Math.round(cycleSummary.totals.prodWater).toLocaleString()} L</div>
              </div>
            </div>

            <div className="grid grid-cols-5 bg-[#8b4513] text-white p-4 items-center">
              <div className="col-span-1 text-[10px] font-black uppercase tracking-widest">TOTAL / CICLO</div>
              <div className="col-span-2 text-sm font-black text-center">{Math.round(cycleSummary.totals.cycleFeed).toLocaleString()} kg/ciclo</div>
              <div className="col-span-2 text-sm font-black text-center border-l border-white/10">{Math.round(cycleSummary.totals.cycleWater).toLocaleString()} L/ciclo</div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
              Tabela 7 - Quantidade de consumo de ração e água por ciclo de produção (100 semanas)
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mt-8 p-6">
            <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest mb-4 flex items-center gap-2">
              <RefreshCcw size={16} className="text-emerald-600" />
              Logística de Cria e Recria
            </h4>
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                <p className="text-xs font-bold text-emerald-800 mb-1">Galpão de Cria/Recria (Independente)</p>
                <p className="text-[10px] text-emerald-600 leading-relaxed">
                  As aves permanecem 14 semanas (transferência aos 4 meses) neste galpão antes de irem para os pavilhões de produção. 
                  O ciclo é contínuo com 15 dias de vazio sanitário entre lotes.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Intervalo entre Pavilhões</p>
                  <p className="text-sm font-black text-slate-700">6 Meses</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Idade de Reforma</p>
                  <p className="text-sm font-black text-slate-700">100 semanas</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mt-8 p-4">
            <CopyTableButton 
              label="Vacinação" 
              headers={['Idade', 'Vacina', 'Modo de Administração', 'Quantidade (Ampolas)']} 
              rows={vaccinationData.map(v => [v.age, v.vaccine, v.mode, Math.ceil(initialBirds/1000) * v.baseQty])} 
            />
            <div className="grid grid-cols-4 bg-[#8b4513] text-white text-[10px] font-black uppercase tracking-widest rounded-t-xl overflow-hidden">
              <div className="p-3">IDADE</div>
              <div className="p-3 border-l border-white/10">VACINA</div>
              <div className="p-3 border-l border-white/10">MODO DE ADMINISTRAÇÃO</div>
              <div className="p-3 text-center border-l border-white/10">QUANTIDADE (AMPOLAS)</div>
            </div>
            <div className="divide-y divide-slate-100 border-x border-b border-slate-100 rounded-b-xl overflow-hidden">
              {vaccinationData.map((row, i) => (
                <div key={i} className={`grid grid-cols-4 items-center ${i % 2 === 1 ? 'bg-[#fff5f0]' : 'bg-white'}`}>
                  <div className="p-3 text-[11px] font-medium text-slate-700">{row.age}</div>
                  <div className="p-3 text-[11px] font-bold text-slate-900 border-l border-slate-100">{row.vaccine}</div>
                  <div className="p-3 text-[11px] text-slate-600 border-l border-slate-100">{row.mode}</div>
                  <div className="p-3 text-sm font-black text-[#8b4513] text-center border-l border-slate-100">
                    {Math.ceil(row.baseQty * (initialBirds / 1000))}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 italic text-[10px] text-slate-400 text-center">
              Tabela 10 - Plano de vacinação das frangas (Cálculo: 1 ampola/1000 aves)
            </div>
          </div>
        </div>

        <div className="xl:col-span-2 space-y-8">
          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-6">Produção Mensal Combinada</h3>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={results.combinedMonthly}>
                  <defs>
                    <linearGradient id="colorEggs" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="month" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fontSize: 10, fill: '#94a3b8'}} 
                    interval={2}
                    label={{ value: 'Meses (1-60)', position: 'insideBottom', offset: -5 }}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    labelFormatter={(value, payload) => {
                      if (payload && payload.length > 0) {
                        const item = payload[0].payload;
                        return `Mês ${value} / Ano ${Math.floor((results.combinedMonthly.indexOf(item)) / 12) + 1}`;
                      }
                      return value;
                    }}
                  />
                  <Area type="monotone" dataKey="eggProduction" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEggs)" />
                  {[13, 25, 37, 49].map(m => (
                    <ReferenceLine key={m} x={m} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: `Ano ${Math.floor((m-1)/12) + 1}`, position: 'top', fill: '#94a3b8', fontSize: 10 }} />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Plantel({ results, params }: { results: any, params: ProductionParams }) {
  if (!results || !results.weekly) return null;
  const initialBirds = results.id === 0 
    ? params.initialBirds.reduce((a, b) => a + b, 0) 
    : (params.initialBirds[results.id - 1] || 0);
  const today = new Date();
  const currentWeekData = results.weekly.find((w: any) => w.date.getTime() >= today.getTime()) || results.weekly[0];
  const totalMortality = results.weekly.reduce((sum: number, w: any) => sum + w.mortality, 0);
  const survivalRate = initialBirds > 0 ? ((initialBirds - totalMortality) / initialBirds) * 100 : 0;

  return (
    <div className="space-y-8">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
              <Bird size={20} />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Aves Iniciais</span>
          </div>
          <p className="text-2xl font-black text-slate-900">{initialBirds.toLocaleString()}</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
              <Sun size={20} />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Aves Atuais</span>
          </div>
          <p className="text-2xl font-black text-slate-900">{currentWeekData.birdsAlive.toLocaleString()}</p>
          <p className="text-[10px] font-medium text-slate-400 mt-1">Estimativa p/ hoje</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-rose-50 rounded-lg text-rose-600">
              <AlertCircle size={20} />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Mortalidade Total</span>
          </div>
          <p className="text-2xl font-black text-slate-900">{totalMortality.toLocaleString()}</p>
          <p className="text-[10px] font-medium text-slate-400 mt-1">Acumulado 5 anos</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-amber-50 rounded-lg text-amber-600">
              <RefreshCcw size={20} />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Taxa de Sobrevivência</span>
          </div>
          <p className="text-2xl font-black text-slate-900">{survivalRate.toFixed(1)}%</p>
          <p className="text-[10px] font-medium text-slate-400 mt-1">Final do período</p>
        </div>
      </div>

      {/* Evolution Chart */}
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-6">Curva de Evolução do Plantel</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={results.weekly}>
              <defs>
                <linearGradient id="colorBirds" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="week" interval={12} tick={{fontSize: 10}} />
              <YAxis tick={{fontSize: 10}} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
              />
              <Area type="monotone" dataKey="birdsAlive" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorBirds)" name="Aves Vivas" />
              {[53, 105, 157, 209].map(w => (
                <ReferenceLine key={w} x={w} stroke="#94a3b8" strokeDasharray="5 5" />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/30">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Histórico Semanal</h3>
            <p className="text-xs text-slate-500">Detalhamento da evolução do lote ao longo do tempo</p>
          </div>
          <span className="px-3 py-1 bg-white border border-slate-200 text-slate-600 text-[10px] font-bold rounded-lg uppercase shadow-sm">
            {results.id === 0 ? 'Consolidado' : `Pavilhão ${results.id}`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50">
                <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Ano</th>
                <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Semana</th>
                <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Fase</th>
                <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Aves Vivas</th>
                <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Mortalidade</th>
                <th className="p-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.weekly.map((w: any) => {
                const year = Math.floor((w.week - 1) / 52) + 1;
                const isYearStart = (w.week - 1) % 52 === 0;
                const isCurrentWeek = w.date.getTime() >= today.getTime() && w.date.getTime() < today.getTime() + 604800000;
                
                return (
                  <tr key={w.week} className={`hover:bg-slate-50 transition-colors ${isYearStart ? 'border-t-2 border-emerald-100' : ''} ${isCurrentWeek ? 'bg-emerald-50/50' : ''}`}>
                    <td className="p-4">
                      {isYearStart && (
                        <span className="px-2 py-1 bg-slate-900 text-white text-[10px] font-black rounded uppercase">
                          Ano {year}
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{w.cycleWeek}</span>
                        {isCurrentWeek && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>}
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        w.phase === 'Arranque' ? 'bg-blue-100 text-blue-700' : 
                        w.phase === 'Crescimento' ? 'bg-cyan-100 text-cyan-700' : 
                        w.phase === 'Recria' ? 'bg-indigo-100 text-indigo-700' : 
                        w.phase === 'Produção' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {w.phase}
                      </span>
                    </td>
                    <td className="p-4 text-sm font-medium text-slate-600">
                      {w.birdsAlive > 0 ? w.birdsAlive.toLocaleString() : '-'}
                    </td>
                    <td className="p-4 text-sm font-bold text-rose-500">
                      {w.mortality > 0 ? `-${w.mortality}` : '0'}
                    </td>
                    <td className="p-4">
                      {w.phase === 'Vazio' ? (
                        <span className="text-[10px] font-bold text-slate-400 italic">Vazio Sanitário</span>
                      ) : w.birdsAlive > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <div className="w-1 h-1 rounded-full bg-emerald-500"></div>
                          <span className="text-[10px] font-bold text-emerald-600 uppercase">Ativo</span>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-300 uppercase">Inativo</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Producao({ results }: { results: any }) {
  if (!results || !results.weekly) return null;
  const initialBirds = results.id === 0 
    ? results.weekly[0]?.birdsAlive || 1 
    : results.weekly[0]?.birdsAlive || 1; // This is actually already correct if we use the first week's birds
  const chartData = useMemo(() => {
    return results.weekly.map((w: any) => ({
      ...w,
      dailyProduction: w.eggProduction / 7,
      layingRate: w.birdsAlive > 0 ? ((w.eggProduction / 7) / w.birdsAlive) * 100 : 0
    }));
  }, [results.weekly]);

  return (
    <div className="space-y-8">
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Produção de Ovos e Taxa de Postura</h3>
            <p className="text-xs text-slate-500">Desempenho produtivo ao longo do ciclo - {results.id === 0 ? 'Consolidado' : `Pavilhão ${results.id}`}</p>
          </div>
          <div className="flex gap-4">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
              <span className="text-[10px] font-bold text-slate-600 uppercase">Produção Diária</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <span className="text-[10px] font-bold text-slate-600 uppercase">Taxa de Postura (%)</span>
            </div>
          </div>
        </div>

        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="colorProd" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="week" 
                tick={{fontSize: 10}}
                interval={12}
              />
              <YAxis yAxisId="left" tick={{fontSize: 10}} orientation="left" stroke="#10b981" />
              <YAxis yAxisId="right" tick={{fontSize: 10}} orientation="right" stroke="#3b82f6" domain={[0, 100]} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                formatter={(value: any, name: string) => [
                  name === 'layingRate' ? `${value.toFixed(1)}%` : Math.round(value).toLocaleString(),
                  name === 'layingRate' ? 'Taxa de Postura' : 'Produção Diária'
                ]}
              />
              <Area 
                yAxisId="left"
                type="monotone" 
                dataKey="dailyProduction" 
                stroke="#10b981" 
                strokeWidth={3} 
                fillOpacity={1} 
                fill="url(#colorProd)" 
                name="dailyProduction" 
              />
              <Area 
                yAxisId="right"
                type="monotone" 
                dataKey="layingRate" 
                stroke="#3b82f6" 
                strokeWidth={2} 
                fillOpacity={1} 
                fill="url(#colorRate)" 
                name="layingRate" 
              />
              {[53, 105, 157, 209].map(w => (
                <ReferenceLine 
                  key={w} 
                  x={w} 
                  yAxisId="left"
                  stroke="#94a3b8" 
                  strokeDasharray="5 5" 
                  label={{ value: `Ano ${Math.floor((w-1)/52) + 1}`, position: 'top', fill: '#94a3b8', fontSize: 10 }} 
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 overflow-hidden rounded-2xl border border-slate-100">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Ano</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Semana</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Fase</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Produção Diária</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Taxa Postura</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {chartData.map((w: any) => {
                const year = Math.floor((w.week - 1) / 52) + 1;
                const isYearStart = (w.week - 1) % 52 === 0;
                if (w.phase !== 'Produção' && w.phase !== 'Postura' && !isYearStart) return null;
                
                return (
                  <tr key={w.week} className={`hover:bg-slate-50 transition-colors ${isYearStart ? 'border-t-2 border-emerald-200' : ''}`}>
                    <td className="p-4">
                      {isYearStart && (
                        <span className="px-2 py-1 bg-emerald-600 text-white text-[10px] font-black rounded-md">
                          ANO {year}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-sm font-bold text-slate-700">{w.cycleWeek}</td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        (w.phase === 'Produção' || w.phase === 'Postura') ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {w.phase}
                      </span>
                    </td>
                    <td className="p-4 text-sm font-medium text-slate-600">
                      {w.dailyProduction > 0 ? Math.round(w.dailyProduction).toLocaleString() : '-'}
                    </td>
                    <td className="p-4 text-sm font-bold text-blue-600">
                      {w.layingRate > 0 ? `${w.layingRate.toFixed(1)}%` : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Racao({ results }: { results: any }) {
  if (!results || !results.weekly) return null;
  const firstCycleData = results.weekly.filter((w: any) => w.cycle === 1 && w.week <= 20).map((w: any) => ({
    ...w,
    dailyFeed: w.birdsAlive > 0 ? (w.feedConsumption * 1000 / 7 / w.birdsAlive) : 0
  }));

  return (
    <div className="space-y-8">
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Padrão de Consumo Diário de Ração (H&N Brown Nick)</h3>
            <p className="text-sm text-slate-500">Fase de Crescimento (Semanas 1 a 20)</p>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-700 rounded-xl border border-amber-100">
            <Beef className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">Manual Técnico</span>
          </div>
        </div>

        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={firstCycleData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="week" 
                label={{ value: 'Idade, em semanas', position: 'bottom', offset: 0, fontSize: 12, fill: '#64748b' }}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <YAxis 
                domain={[0, 100]} 
                ticks={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]}
                label={{ value: 'Consumo diário (g/ave)', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#64748b' }}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <Tooltip 
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                formatter={(value: number) => [`${value.toFixed(1)} g`, 'Consumo/Ave/Dia']}
              />
              <Bar 
                dataKey="dailyFeed" 
                fill="#8b4513" 
                radius={[4, 4, 0, 0]} 
                barSize={25}
                label={{ position: 'top', fontSize: 10, fill: '#8b4513', fontWeight: 'bold', formatter: (v: number) => Math.round(v) }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 p-4 bg-slate-50 rounded-2xl border border-slate-100 italic text-[10px] text-slate-400 text-center">
          Figura 30 - Padrão de consumo diário de ração (Adaptado do Manual H&N)
        </div>
      </div>

      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-6">Projeção de Consumo Total (kg/semana)</h3>
        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={results.weekly}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="week" interval={12} />
              <YAxis />
              <Tooltip />
              <Area type="monotone" dataKey="feedConsumption" stroke="#f59e0b" fill="#fef3c7" name="Ração (kg)" />
              {[53, 105, 157, 209].map(w => (
                <ReferenceLine key={w} x={w} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: `Ano ${Math.floor((w-1)/52) + 1}`, position: 'top', fill: '#94a3b8', fontSize: 10 }} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 overflow-hidden rounded-2xl border border-slate-100">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Ano</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Semana</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Fase</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Consumo (kg)</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">g/Ave/Dia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.weekly.map((w: any) => {
                const year = Math.floor((w.week - 1) / 52) + 1;
                const isYearStart = (w.week - 1) % 52 === 0;
                return (
                  <tr key={w.week} className={`hover:bg-slate-50 transition-colors ${isYearStart ? 'border-t-2 border-emerald-200' : ''}`}>
                    <td className="p-4">
                      {isYearStart && (
                        <span className="px-2 py-1 bg-emerald-600 text-white text-[10px] font-black rounded-md">
                          ANO {year}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-sm font-bold text-slate-900">{w.cycleWeek}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase ${
                        w.phase === 'Cria' ? 'bg-blue-100 text-blue-700' : 
                        w.phase === 'Recria' ? 'bg-amber-100 text-amber-700' : 
                        w.phase === 'Postura' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {w.phase}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-slate-600">{Math.round(w.feedConsumption).toLocaleString()} kg</td>
                    <td className="p-4 text-sm font-medium text-amber-600">
                      {w.birdsAlive > 0 ? (w.feedConsumption * 1000 / 7 / w.birdsAlive).toFixed(1) : 0}g
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Mensal({ results }: { results: any }) {
  if (!results || !results.combinedMonthly) return null;
  return (
    <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-slate-50">
            <th className="p-4 text-xs font-bold text-slate-400 uppercase">Mês/Ano</th>
            <th className="p-4 text-xs font-bold text-slate-400 uppercase">Produção Ovos</th>
            <th className="p-4 text-xs font-bold text-slate-400 uppercase">Ração (kg)</th>
            <th className="p-4 text-xs font-bold text-slate-400 uppercase">Água (L)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {results.combinedMonthly.map((m: any, i: number) => {
            const year = Math.floor(i / 12) + 1;
            const isYearStart = i % 12 === 0;
            return (
              <tr key={i} className={`hover:bg-slate-50 ${isYearStart ? 'border-t-2 border-emerald-200' : ''}`}>
                <td className="p-4 flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{m.month}/{m.year}</span>
                  {isYearStart && (
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-black rounded uppercase">
                      Ano {year}
                    </span>
                  )}
                </td>
                <td className="p-4 text-sm text-slate-600">{Math.round(m.eggProduction).toLocaleString()}</td>
                <td className="p-4 text-sm text-slate-600">{Math.round(m.feedConsumption).toLocaleString()} kg</td>
                <td className="p-4 text-sm text-slate-600">{Math.round(m.waterConsumption).toLocaleString()} L</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Luz({ results }: { results: any }) {
  if (!results || !results.weekly) return null;
  const firstCycleData = results.weekly.filter((w: any) => w.cycle === 1 && w.week <= 23);
  
  return (
    <div className="space-y-8">
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Programa de Iluminação (H&N Brown Nick)</h3>
            <p className="text-sm text-slate-500">Fase de Cria e Recria (Semanas 1 a 23)</p>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-700 rounded-xl border border-amber-100">
            <Sun className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">Manual Técnico</span>
          </div>
        </div>
        
        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={firstCycleData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="week" 
                label={{ value: 'Idade, semanas', position: 'bottom', offset: 0, fontSize: 12, fill: '#64748b' }}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <YAxis 
                domain={[0, 30]} 
                ticks={[0, 5, 10, 15, 20, 25, 30]}
                label={{ value: 'Horas de luz', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#64748b' }}
                tick={{ fontSize: 12, fill: '#64748b' }}
              />
              <Tooltip 
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                formatter={(value: number) => [`${value} horas`, 'Luz']}
              />
              <Bar 
                dataKey="lightHours" 
                fill="#fbbf24" 
                radius={[4, 4, 0, 0]} 
                barSize={20}
                label={{ position: 'top', fontSize: 10, fill: '#92400e', fontWeight: 'bold' }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 p-4 bg-slate-50 rounded-2xl border border-slate-100 italic text-[10px] text-slate-400 text-center">
          Figura 29 - Programa de iluminação para fase de cria e recria (Adaptado do Manual H&N)
        </div>
      </div>

      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-6">Projeção de Longo Prazo (Ciclo Completo)</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={results.weekly}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="week" interval={12} tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 24]} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="stepAfter" dataKey="lightHours" stroke="#fbbf24" strokeWidth={3} dot={false} />
              {[53, 105, 157, 209].map(w => (
                <ReferenceLine key={w} x={w} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: `Ano ${Math.floor((w-1)/52) + 1}`, position: 'top', fill: '#94a3b8', fontSize: 10 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function Agua({ results }: { results: any }) {
  if (!results || !results.weekly) return null;
  return (
    <div className="space-y-8">
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-6">Consumo de Água - {results.id === 0 ? 'Consolidado' : `Pavilhão ${results.id}`}</h3>
        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={results.weekly}>
              <defs>
                <linearGradient id="colorWater" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="week" interval={12} />
              <YAxis label={{ value: 'Litros/Semana', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              <Area type="monotone" dataKey="waterConsumption" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorWater)" name="Consumo (L)" />
              {[53, 105, 157, 209].map(w => (
                <ReferenceLine key={w} x={w} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: `Ano ${Math.floor((w-1)/52) + 1}`, position: 'top', fill: '#94a3b8', fontSize: 10 }} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 overflow-hidden rounded-2xl border border-slate-100">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Ano</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Semana</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Fase</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">Consumo (L)</th>
                <th className="p-4 text-xs font-bold text-slate-400 uppercase">ml/Ave/Dia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.weekly.map((w: any) => {
                const year = Math.floor((w.week - 1) / 52) + 1;
                const isYearStart = (w.week - 1) % 52 === 0;
                return (
                  <tr key={w.week} className={`hover:bg-slate-50 transition-colors ${isYearStart ? 'border-t-2 border-emerald-200' : ''}`}>
                    <td className="p-4">
                      {isYearStart && (
                        <span className="px-2 py-1 bg-emerald-600 text-white text-[10px] font-black rounded-md">
                          ANO {year}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-sm font-bold text-slate-900">{w.cycleWeek}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase ${
                        w.phase === 'Cria' ? 'bg-blue-100 text-blue-700' : 
                        w.phase === 'Recria' ? 'bg-amber-100 text-amber-700' : 
                        w.phase === 'Postura' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {w.phase}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-slate-600">{Math.round(w.waterConsumption).toLocaleString()} L</td>
                    <td className="p-4 text-sm font-medium text-blue-600">
                      {w.birdsAlive > 0 ? (w.waterConsumption * 1000 / 7 / w.birdsAlive).toFixed(1) : 0}ml
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CronogramaLotes({ allResults }: { allResults: any }) {
  const [selectedYear, setSelectedYear] = useState(0);
  if (!allResults || !allResults.pavilions || allResults.pavilions.length === 0 || !allResults.pavilions[0].weekly || allResults.pavilions[0].weekly.length === 0) return null;
  const startDate = useMemo(() => allResults.pavilions[0].weekly[0].date, [allResults]);

  const months = useMemo(() => {
    const baseDate = startOfYear(startDate);
    const yearStart = addYears(baseDate, selectedYear);
    return Array.from({ length: 12 }).map((_, i) => {
      const monthDate = addMonths(yearStart, i);
      return {
        date: monthDate,
        name: format(monthDate, 'MMMM', { locale: ptBR }),
        days: eachDayOfInterval({
          start: startOfMonth(monthDate),
          end: endOfMonth(monthDate)
        })
      };
    });
  }, [startDate, selectedYear]);

  const getDayStatus = (day: Date) => {
    const staggerWeeks = Math.round(allResults.params.staggerMonths * 4.345);
    return allResults.pavilions.map((p: any) => {
      const startOffset = (p.id - 1) * staggerWeeks;
      const weeksDiff = differenceInWeeks(day, startDate);
      const totalWeeks = weeksDiff - startOffset;
      
      if (totalWeeks < 0) return { pav: p.id, phase: 'Vazio', weekInCycle: 0, event: null };
      
      const cycleLength = 102;
      const weekInCycle = (totalWeeks % cycleLength) + 1;
      
      if (weekInCycle > 100) return { pav: p.id, phase: 'Vazio', weekInCycle, event: null };
      
      const phase = weekInCycle <= 17 ? 'Recria' : 'Produção';
      
      let event: 'arrival' | 'laying' | 'peak' | 'exit' | null = null;
      const dayOfWeek = day.getDay();
      if (dayOfWeek === startDate.getDay()) {
        if (weekInCycle === 1) event = 'arrival';
        else if (weekInCycle === 19) event = 'laying';
        else if (weekInCycle === 26) event = 'peak';
        else if (weekInCycle === 100) event = 'exit';
      }
      
      return { pav: p.id, phase, weekInCycle, event };
    });
  };

  const statusColors: any = {
    Produção: {
      1: 'bg-emerald-500',
      2: 'bg-blue-500',
      3: 'bg-amber-500'
    },
    Recria: {
      1: 'bg-emerald-300',
      2: 'bg-blue-300',
      3: 'bg-amber-300'
    },
    Vazio: 'bg-transparent'
  };

  const eventMarkers: any = {
    arrival: 'border-2 border-white ring-1 ring-emerald-600',
    laying: 'border-2 border-white ring-1 ring-blue-600',
    peak: 'border-2 border-white ring-1 ring-amber-600',
    exit: 'border-2 border-white ring-1 ring-red-600'
  };

  return (
    <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="text-emerald-600" size={20} />
            Cronograma de Lotes (Mapeamento de Pavilhões)
          </h3>
          <p className="text-sm text-slate-500">Visualização diária da ocupação e fases de cada pavilhão.</p>
        </div>
        
        <div className="flex bg-slate-100 p-1 rounded-xl">
          {[0, 1, 2, 3, 4].map(year => (
            <button
              key={year}
              onClick={() => setSelectedYear(year)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                selectedYear === year 
                ? 'bg-white text-emerald-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Ano {year + 1}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[900px]">
          {/* Calendar Header */}
          <div className="grid grid-cols-[120px_repeat(31,1fr)] gap-px bg-slate-200 border border-slate-200 rounded-t-xl overflow-hidden">
            <div className="bg-slate-50 p-2 text-[10px] font-black text-slate-400 uppercase text-center">Mês</div>
            {Array.from({ length: 31 }).map((_, i) => (
              <div key={i} className="bg-slate-50 p-2 text-[10px] font-black text-slate-400 uppercase text-center border-l border-slate-200">
                {i + 1}
              </div>
            ))}
          </div>

          {/* Calendar Body */}
          <div className="border-x border-b border-slate-200 rounded-b-xl overflow-hidden divide-y divide-slate-200">
            {months.map((month, mIdx) => (
              <div key={mIdx} className="grid grid-cols-[120px_repeat(31,1fr)] gap-px bg-slate-200">
                <div className="bg-slate-50 p-2 text-[10px] font-bold text-slate-600 uppercase flex items-center justify-center">
                  {month.name}
                </div>
                {Array.from({ length: 31 }).map((_, dIdx) => {
                  const dayNum = dIdx + 1;
                  const dayDate = month.days.find(d => d.getDate() === dayNum);
                  
                  if (!dayDate) {
                    return <div key={dIdx} className="bg-slate-100/50 h-12 border-l border-slate-200"></div>;
                  }

                  const statuses = getDayStatus(dayDate);
                  const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;

                  return (
                    <div 
                      key={dIdx} 
                      className={`h-12 border-l border-slate-200 relative flex flex-col justify-between p-0.5 ${
                        isWeekend ? 'bg-slate-50/50' : 'bg-white'
                      }`}
                    >
                      {statuses.map((s, sIdx) => {
                        const bgColor = s.phase === 'Vazio' ? 'bg-transparent' : statusColors[s.phase][s.pav];
                        return (
                          <div 
                            key={sIdx} 
                            className={`w-full h-[30%] rounded-[1px] ${bgColor} relative group cursor-help`}
                            title={`Pavilhão ${s.pav}: ${s.phase} (Semana ${s.weekInCycle})`}
                          >
                            {s.event && (
                              <div className={`absolute inset-0 flex items-center justify-center`}>
                                <div className={`w-1.5 h-1.5 rounded-full ${eventMarkers[s.event]}`}></div>
                              </div>
                            )}
                            <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 bg-slate-800 text-white text-[8px] py-1 px-2 rounded whitespace-nowrap z-50">
                              P{s.pav}: {s.phase} (S{s.weekInCycle}) {s.event ? `- ${s.event}` : ''}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-8 p-6 bg-slate-50 rounded-2xl border border-slate-100">
        <div className="space-y-4">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Fases de Produção (Cores do Gráfico)</p>
          <div className="flex flex-wrap gap-4">
            {allResults.pavilions.map((p: any, idx: number) => {
              const bgColors = ['bg-emerald-500', 'bg-blue-500', 'bg-amber-500', 'bg-red-500', 'bg-purple-500', 'bg-pink-500'];
              const recriaColors = ['bg-emerald-300', 'bg-blue-300', 'bg-amber-300', 'bg-red-300', 'bg-purple-300', 'bg-pink-300'];
              return (
                <div key={p.id} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-sm ${bgColors[idx % bgColors.length]}`}></div>
                    <span className="text-[10px] font-bold text-slate-600">Produção Pav {p.id}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-sm ${recriaColors[idx % recriaColors.length]}`}></div>
                    <span className="text-[10px] font-bold text-slate-600">Recria Pav {p.id}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Eventos Críticos</p>
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full ring-1 ring-emerald-600 bg-white"></div>
              <span className="text-[10px] font-bold text-slate-600">Chegada</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full ring-1 ring-blue-600 bg-white"></div>
              <span className="text-[10px] font-bold text-slate-600">Início Postura</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full ring-1 ring-amber-600 bg-white"></div>
              <span className="text-[10px] font-bold text-slate-600">Pico</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full ring-1 ring-red-600 bg-white"></div>
              <span className="text-[10px] font-bold text-slate-600">Reforma</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Substituicao({ allResults }: { allResults: any }) {
  if (!allResults || !allResults.pavilions || allResults.pavilions.length === 0 || !allResults.pavilions[0].weekly || allResults.pavilions[0].weekly.length === 0) return null;
  const chartData = useMemo(() => {
    const data: any[] = [];
    const weeks = allResults.pavilions[0].weekly.length;
    // Sample every 2 weeks for better visualization over 5 years
    for (let i = 0; i < weeks; i += 2) {
      const entry: any = { week: allResults.pavilions[0].weekly[i].week };
      allResults.pavilions.forEach((p: any) => {
        entry[`pavilion${p.id}`] = p.weekly[i].birdsAlive;
      });
      data.push(entry);
    }
    return data;
  }, [allResults]);

  return (
    <div className="space-y-8">
      <CronogramaLotes allResults={allResults} />
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Ciclos de Renovação Combinados</h3>
            <p className="text-sm text-slate-500">Visualização do plantel ativo em todos os pavilhões ao longo de 5 anos.</p>
          </div>
          <div className="flex gap-4">
            {allResults.pavilions.map((p: any, idx: number) => {
              const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
              return (
                <div key={p.id} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: colors[idx % colors.length] }}></div>
                  <span className="text-xs font-bold text-slate-600">Pav {p.id}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="h-[450px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="week" label={{ value: 'Semanas', position: 'insideBottomRight', offset: -10 }} interval={12} />
              <YAxis label={{ value: 'Aves', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              {allResults.pavilions.map((p: any, idx: number) => {
                const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
                return (
                  <Area 
                    key={p.id}
                    type="stepAfter" 
                    dataKey={`pavilion${p.id}`} 
                    stackId="1" 
                    stroke={colors[idx % colors.length]} 
                    fill={colors[idx % colors.length]} 
                    fillOpacity={0.6} 
                    name={`Pavilhão ${p.id}`} 
                  />
                );
              })}
              {[53, 105, 157, 209].map(w => (
                <ReferenceLine key={w} x={w} stroke="#94a3b8" strokeDasharray="5 5" label={{ value: `Ano ${Math.floor((w-1)/52) + 1}`, position: 'top', fill: '#94a3b8', fontSize: 10 }} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-8 p-6 bg-slate-50 rounded-2xl border border-slate-100">
          <h4 className="text-sm font-bold text-slate-900 mb-2">Estratégia de Rotação</h4>
          <p className="text-sm text-slate-600 leading-relaxed">
            O planeamento utiliza um início escalonado entre os pavilhões. Enquanto um pavilhão está em fase de recria ou vazio sanitário (15 dias), os outros garantem a continuidade da produção de ovos no mercado. Este ciclo de 5 anos assegura a sustentabilidade do negócio e o fluxo de caixa constante.
          </p>
        </div>
      </div>
    </div>
  );
}

function Financeiro({ params, setParams, results }: { params: ProductionParams, setParams: any, results: any }) {
  const updateFinancial = (field: string, value: number) => {
    setParams({
      ...params,
      financial: {
        ...params.financial,
        [field]: value
      }
    });
  };

  const totalCosts = results.summary.totalFeedCost + results.summary.totalWaterCost;
  const netMargin = results.summary.totalRevenue - totalCosts;

  return (
    <div className="space-y-8 pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Input Section */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
              <Settings className="text-emerald-600" size={20} />
              Configuração de Preços
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Preço Ração Arranque (CVE/kg)</label>
                <input 
                  type="number" 
                  value={params.financial.feedPriceArranque}
                  onChange={(e) => updateFinancial('feedPriceArranque', Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Preço Ração Crescimento (CVE/kg)</label>
                <input 
                  type="number" 
                  value={params.financial.feedPriceCrescimento}
                  onChange={(e) => updateFinancial('feedPriceCrescimento', Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Preço Ração Recria (CVE/kg)</label>
                <input 
                  type="number" 
                  value={params.financial.feedPriceRecria}
                  onChange={(e) => updateFinancial('feedPriceRecria', Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Preço Ração Produção (CVE/kg)</label>
                <input 
                  type="number" 
                  value={params.financial.feedPriceProducao}
                  onChange={(e) => updateFinancial('feedPriceProducao', Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Preço da Água (CVE/L)</label>
                <input 
                  type="number" 
                  step="0.01"
                  value={params.financial.waterPrice}
                  onChange={(e) => updateFinancial('waterPrice', Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div className="pt-4 border-t border-slate-100">
                <label className="block text-xs font-bold text-emerald-600 uppercase tracking-widest mb-2">Preço por Palete (30 Ovos)</label>
                <input 
                  type="number" 
                  value={params.financial.eggPricePerPallet}
                  onChange={(e) => updateFinancial('eggPricePerPallet', Number(e.target.value))}
                  className="w-full bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2 text-lg font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Results Section */}
        <div className="lg:col-span-2 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Receita Total Estimada</p>
              <p className="text-3xl font-black text-emerald-600">{results.summary.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })} CVE</p>
              <p className="text-[10px] text-slate-400 mt-1">Baseado em {Math.round(results.summary.totalEggs / 30).toLocaleString()} paletes</p>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Custo Total Operacional</p>
              <p className="text-3xl font-black text-rose-600">{totalCosts.toLocaleString(undefined, { minimumFractionDigits: 2 })} CVE</p>
              <p className="text-[10px] text-slate-400 mt-1">Ração: {results.summary.totalFeedCost.toLocaleString()} CVE | Água: {results.summary.totalWaterCost.toLocaleString()} CVE</p>
            </div>
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm md:col-span-2">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Margem Bruta (Lucro Estimado)</p>
              <p className={`text-4xl font-black ${netMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {netMargin.toLocaleString(undefined, { minimumFractionDigits: 2 })} CVE
              </p>
              <div className="mt-4 h-2 bg-slate-100 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-emerald-500 transition-all duration-1000" 
                  style={{ width: `${Math.min(100, Math.max(0, (netMargin / results.summary.totalRevenue) * 100))}%` }}
                />
              </div>
              <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest">
                Margem de Lucro: {((netMargin / results.summary.totalRevenue) * 100).toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 mb-6">Fluxo Financeiro Mensal</h3>
            <div className="h-[350px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={results.combinedMonthly}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="planningMonth" axisLine={false} tickLine={false} tick={{fontSize: 10}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10}} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: number) => [`${value.toLocaleString()} CVE`, '']}
                  />
                  <Legend />
                  <Bar dataKey="revenue" name="Receita" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="feedCost" name="Custo Ração" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
