import React, { useMemo, useState } from 'react';
import { 
  ArrowRight, 
  Home, 
  Building2, 
  Calendar, 
  Droplets, 
  Beef, 
  AlertTriangle,
  Clock,
  RefreshCw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { format, addDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface GestaoEfetivoProps {
  results: any;
  params: any;
}

export default function GestaoEfetivo({ results, params }: GestaoEfetivoProps) {
  if (!results || !results.rearingHouse || !results.rearingHouse.weekly) return null;
  const rearingData = results.rearingHouse.weekly;
  const [showFullSchedule, setShowFullSchedule] = useState(false);
  const [phaseFilter, setPhaseFilter] = useState('all');
  
  // Current status logic
  const today = new Date();
  const currentWeekIdx = rearingData.findIndex((w: any) => w.date >= today);
  const currentWeek = rearingData[currentWeekIdx] || rearingData[0];
  
  const activeBatch = currentWeek.batchId;
  const birdsInRearing = currentWeek.birds;
  
  // Calculate next events
  const nextTransfer = useMemo(() => {
    for (let i = currentWeekIdx; i < rearingData.length; i++) {
      if (rearingData[i].birds > 0 && (rearingData[i+1]?.birds === 0 || i === rearingData.length - 1)) {
        return {
          date: rearingData[i].date,
          pavilion: rearingData[i].targetPavilion,
          weeksLeft: i - currentWeekIdx
        };
      }
    }
    return null;
  }, [rearingData, currentWeekIdx]);

  const consumptionData = useMemo(() => {
    // Group by year for the planning horizon
    const yearly = [];
    const years = params.planningYears || 5;
    for (let i = 0; i < years; i++) {
      const start = i * 52;
      const end = (i + 1) * 52;
      const yearWeeks = rearingData.slice(start, end);
      const pavWeeks = results.pavilions.flatMap((p: any) => (p.weekly || []).slice(start, end));
      
      yearly.push({
        year: `Ano ${i + 1}`,
        feed: (yearWeeks.reduce((s: number, w: any) => s + w.feed, 0) + pavWeeks.reduce((s: number, w: any) => s + w.feedConsumption, 0)) / 1000,
        water: (yearWeeks.reduce((s: number, w: any) => s + w.water, 0) + pavWeeks.reduce((s: number, w: any) => s + w.waterConsumption, 0)) / 1000,
      });
    }
    return yearly;
  }, [rearingData, results.pavilions]);

  const scheduleLimit = showFullSchedule ? rearingData.length : 52;

  const allEvents = useMemo(() => {
    const events: any[] = [];
    
    results.pavilions.forEach((p: any) => {
      if (!p.weekly) return;
      p.weekly.forEach((w: any, i: number) => {
        const prev = p.weekly[i-1];
        
        // Start of Cria (Week 1)
        if (w.cycle !== prev?.cycle && w.phase !== 'Vazio') {
           events.push({
             date: w.date,
             location: 'Cria/Recria',
             event: `Entrada Lote ${p.id}-${w.cycle}`,
             phase: 'Cria',
             status: 'Povoamento',
             batchId: `${p.id}-${w.cycle}`
           });
        }
        
        // Start of Recria (Week 10)
        if (prev && prev.phase === 'Crescimento' && w.phase === 'Recria') {
          events.push({
             date: w.date,
             location: 'Cria/Recria',
             event: `Início Recria Lote ${p.id}-${w.cycle}`,
             phase: 'Recria',
             status: 'Desenvolvimento',
             batchId: `${p.id}-${w.cycle}`
           });
        }

        // Start of Produção (Week 18)
        if (prev && prev.phase === 'Recria' && w.phase === 'Produção') {
          events.push({
             date: w.date,
             location: `Pavilhão ${p.id}`,
             event: `Transferência Lote ${p.id}-${w.cycle}`,
             phase: 'Produção',
             status: 'Início Produção',
             batchId: `${p.id}-${w.cycle}`
           });
        }

        // End of Produção (Week 100)
        if (prev && prev.phase === 'Produção' && w.phase === 'Vazio') {
          events.push({
             date: w.date,
             location: `Pavilhão ${p.id}`,
             event: `Início Vazio Sanitário (Pav. ${p.id})`,
             phase: 'Vazio',
             status: 'Vazio',
             batchId: null
           });
        }

        // End of Vazio (Next cycle start)
        if (prev && prev.phase === 'Vazio' && w.phase !== 'Vazio') {
          events.push({
             date: w.date,
             location: `Pavilhão ${p.id}`,
             event: `Fim Vazio Sanitário (Pav. ${p.id})`,
             phase: 'Vazio',
             status: 'Pronto',
             batchId: null
           });
        }
      });
    });

    return events.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [results]);

  const filteredEvents = useMemo(() => {
    let filtered = allEvents;
    
    if (phaseFilter !== 'all') {
      filtered = filtered.filter(ev => ev.phase.toLowerCase() === phaseFilter);
    }

    if (!showFullSchedule) {
      const oneYearFromNow = new Date(today);
      oneYearFromNow.setFullYear(today.getFullYear() + 1);
      filtered = filtered.filter(ev => ev.date >= today && ev.date <= oneYearFromNow);
    } else {
      filtered = filtered.filter(ev => ev.date >= today);
    }

    return filtered;
  }, [allEvents, phaseFilter, showFullSchedule, today]);

  return (
    <div className="space-y-8 pb-12">
      {/* Header Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
              <Home size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Galpão de Cria/Recria</h3>
              <p className="text-2xl font-black text-slate-900">{birdsInRearing.toLocaleString()} Aves</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Clock size={14} />
            <span>Permanência: 1 a 17 semanas</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
              <RefreshCw size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Próxima Transferência</h3>
              <p className="text-2xl font-black text-slate-900">
                {nextTransfer ? format(nextTransfer.date, 'dd/MM/yyyy') : 'N/A'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-blue-600">
            <ArrowRight size={14} />
            <span>Para Pavilhão {nextTransfer?.pavilion || '?'} em {nextTransfer?.weeksLeft || 0} semanas</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-amber-100 text-amber-600 rounded-xl">
              <AlertTriangle size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Vazio Sanitário</h3>
              <p className="text-2xl font-black text-slate-900">15 Dias</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600">
            <Calendar size={14} />
            <span>Obrigatório entre lotes</span>
          </div>
        </div>
      </div>

      {/* Visual Flow */}
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-8 flex items-center gap-2">
          <Building2 className="text-emerald-600" />
          Fluxo Contínuo de Produção
        </h3>
        
        <div className="relative flex flex-col md:flex-row items-center justify-between gap-8">
          {/* Rearing House */}
          <div className="w-full md:w-64 p-6 bg-emerald-50 border-2 border-emerald-200 rounded-3xl text-center relative z-10">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
              Cria e Recria
            </div>
            <Home className="mx-auto mb-4 text-emerald-600" size={48} />
            <p className="text-sm font-bold text-emerald-800">Galpão Único</p>
            <p className="text-[10px] text-emerald-600 font-medium mt-1">1-17 Semanas</p>
            <div className="mt-4 pt-4 border-t border-emerald-100">
              <p className="text-xs font-black text-emerald-700">Lote Atual: {activeBatch || 'Vazio'}</p>
            </div>
          </div>

          <div className="hidden md:block flex-1 h-px bg-slate-200 relative">
            <ArrowRight className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-300" />
          </div>

          {/* Pavilions */}
          <div className="grid grid-cols-1 gap-4 w-full md:w-auto">
            {[1, 2, 3].map(id => {
              const pavData = results.pavilions.find((p: any) => p.id === id);
              if (!pavData || !pavData.weekly) return null;
              const pavCurrent = pavData.weekly[currentWeekIdx];
              const isOccupied = pavCurrent && pavCurrent.birdsAlive > 0;
              
              return (
                <div key={id} className={`w-full md:w-64 p-4 rounded-2xl border-2 flex items-center gap-4 transition-all ${
                  isOccupied ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-50 border-dashed border-slate-200 opacity-60'
                }`}>
                  <div className={`p-3 rounded-xl ${isOccupied ? 'bg-blue-50 text-blue-600' : 'bg-slate-200 text-slate-400'}`}>
                    <Building2 size={24} />
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-black text-slate-400 uppercase tracking-wider">Pavilhão {id}</p>
                    <p className="text-sm font-bold text-slate-700">
                      {isOccupied ? `${pavCurrent.birdsAlive.toLocaleString()} Aves` : 'Vazio'}
                    </p>
                    {isOccupied && (
                      <div className="mt-1 h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-blue-500" 
                          style={{ width: `${(pavCurrent.cycleWeek / Math.round(params.cycleMonths * 4.345)) * 100}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-12 p-6 bg-slate-50 rounded-2xl border border-slate-100">
          <h4 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-500" />
            Regras do Ciclo
          </h4>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1" />
              <span>Transferência para pavilhão aos 4 meses (17 semanas de idade).</span>
            </li>
            <li className="flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1" />
              <span>Vazio sanitário de 15 dias obrigatório no galpão de cria.</span>
            </li>
            <li className="flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1" />
              <span>Intervalo de {params.staggerMonths} meses entre o povoamento de cada pavilhão.</span>
            </li>
            <li className="flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1" />
              <span>Reforma total do lote ao atingir {Math.round(params.cycleMonths * 4.345)} semanas de idade.</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Consumption Projection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Beef className="text-amber-600" />
              Projeção de Ração ({params.planningYears} Anos)
            </h3>
            <span className="px-3 py-1 bg-amber-50 text-amber-600 rounded-lg text-[10px] font-black uppercase tracking-widest">
              Toneladas
            </span>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={consumptionData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="feed" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Ração (Ton)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Droplets className="text-blue-600" />
              Projeção de Água ({params.planningYears} Anos)
            </h3>
            <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-lg text-[10px] font-black uppercase tracking-widest">
              m³ (Mil Litros)
            </span>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={consumptionData}>
                <defs>
                  <linearGradient id="colorWater" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Area type="monotone" dataKey="water" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorWater)" name="Água (m³)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Detailed Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Cronograma de Lotes</h3>
              <p className="text-xs text-slate-500 mt-1">
                {showFullSchedule ? 'Visualizando horizonte completo de 5 anos' : 'Visualizando próximos 12 meses'}
              </p>
            </div>
            <button 
              onClick={() => setShowFullSchedule(!showFullSchedule)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                showFullSchedule 
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-100' 
                : 'bg-white text-emerald-600 border border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              <Calendar size={14} />
              {showFullSchedule ? 'Ver Apenas 12 Meses' : `Expandir Horizonte (${params.planningYears} Anos)`}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'Todas as Fases' },
              { id: 'cria', label: 'Cria' },
              { id: 'recria', label: 'Recria' },
              { id: 'producao', label: 'Produção' },
              { id: 'vazio', label: 'Vazio Sanitário' }
            ].map(phase => (
              <button
                key={phase.id}
                onClick={() => setPhaseFilter(phase.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  phaseFilter === phase.id 
                  ? 'bg-slate-900 text-white shadow-md' 
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}
              >
                {phase.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50">
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Data</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Localização</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Fase</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Evento</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEvents.length > 0 ? (
                filteredEvents.map((w: any, i: number) => (
                  <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 text-sm font-bold text-slate-700">{format(w.date, 'dd/MM/yyyy')}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {w.location.includes('Pavilhão') ? (
                          <Building2 size={14} className="text-blue-400" />
                        ) : (
                          <Home size={14} className="text-emerald-400" />
                        )}
                        <span className="text-sm font-medium text-slate-600">{w.location}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        w.phase === 'Cria' ? 'bg-blue-100 text-blue-700' : 
                        w.phase === 'Recria' ? 'bg-indigo-100 text-indigo-700' : 
                        w.phase === 'Produção' ? 'bg-emerald-100 text-emerald-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                        {w.phase === 'Vazio' ? 'Vazio Sanitário' : w.phase}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-sm font-bold ${w.status === 'Vazio' ? 'text-amber-600' : 'text-slate-800'}`}>
                        {w.event}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                        w.status === 'Povoamento' ? 'bg-emerald-50 text-emerald-600' : 
                        w.status === 'Saída' ? 'bg-rose-50 text-rose-600' : 
                        w.status === 'Vazio' ? 'bg-amber-50 text-amber-600 border border-amber-200 animate-pulse' :
                        w.status === 'Pronto' ? 'bg-slate-100 text-slate-600' :
                        'bg-blue-50 text-blue-600'
                      }`}>
                        {w.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400 font-medium">
                    Nenhum evento encontrado para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
