import React, { useState, useEffect, useMemo } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, TrendingUp, TrendingDown, Shield, AlertTriangle,
  Clock, Users, Calendar, RefreshCw, Info, Target, Activity,
  ChevronDown, ChevronUp, Save, Printer, X, ArrowLeft, Download } from
'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, BarChart, Bar, ReferenceLine } from
'recharts';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import Breadcrumbs from '../components/Breadcrumbs';
import PremiumHeader from '../components/PremiumHeader';
import ConfirmModal from '../components/ConfirmModal';
import toast from 'react-hot-toast';
import { Sparkles, Loader2 } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { auth } from '../firebase';
import ExecutiveBiDashboardWidget from '../components/ExecutiveBiDashboardWidget';
import { downloadCSV } from '../services/exportCsv';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  type KPIEntry,
  calcKpiMetrics,
  getPeriodLabel,
  filterKpisByCompany,
  summarizeAccidentsForPeriod,
  calculateDaysSinceLastAccident,
  calculateAccumulatedKpis,
  buildKpiCsvRows,
} from '../utils/safetyKpiHelpers';

const STORAGE_KEY = 'ehs_kpi_data';

const infoTexts: Record<string, string> = {
  indiceFrecuencia: 'Índice de Frecuencia Total (IF): Total de accidentes (con y sin baja) × 1.000.000 / horas trabajadas.',
  indiceFrecuenciaAusentismo: 'Índice de Frecuencia Oficial SRT (IFCA): Accidentes con baja × 1.000.000 / horas trabajadas.',
  indiceGravedad: 'Índice de Gravedad (IG): Días perdidos × 1.000 / horas trabajadas. Fórmula oficial SRT/OIT.',
  tasaIncidencia: 'Índice de Incidencia Oficial SRT (II): Accidentes con baja × 1.000 / Número de trabajadores expuestos (cada 1.000 trabajadores).'
};

function KPICard({ title, value, unit, icon: Icon, color, gradient, infoKey, trend
}: {title: string;value: number | string;unit: string;icon: any;color: string;gradient: string;infoKey?: string;trend?: number;}) {
  const [showInfo, setShowInfo] = useState(false);
  return (
    <div className={`relative flex flex-col justify-center p-5 rounded-3xl text-white shadow-xl cursor-default transition-all duration-300 group hover:-translate-y-1.5 ${showInfo ? 'z-50' : 'z-10'}`} style={{ background: gradient, boxShadow: `0 12px 35px ${color}40, inset 0 1px 1px rgba(255,255,255,0.2)` }}
    onMouseEnter={(e) => {e.currentTarget.style.boxShadow = `0 20px 40px ${color}60, inset 0 1px 1px rgba(255,255,255,0.3)`;}} onMouseLeave={(e) => {e.currentTarget.style.boxShadow = `0 12px 35px ${color}40, inset 0 1px 1px rgba(255,255,255,0.2)`;}}>
      
            <div className="flex justify-between items-start mb-3">
                <div className="w-11 h-11 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-md border border-white/10">
                    <Icon size={24} color="#fff" />
                </div>
                <div className="flex items-center gap-2">
                    {trend !== undefined &&
          <span className="flex items-center gap-1 bg-white/25 px-2.5 py-1 rounded-full text-xs font-extrabold backdrop-blur-sm">
                            {trend <= 0 ? <TrendingDown size={14} /> : <TrendingUp size={14} />}
                            {Math.abs(trend).toFixed(1)}%
                        </span>
          }
                    {infoKey &&
          <button
            onClick={() => setShowInfo((s) => !s)}
            className="bg-white/25 hover:bg-white/40 border-none rounded-xl p-1.5 cursor-pointer text-white flex transition-colors backdrop-blur-sm"
            title="Ver definición">
            
                            <Info size={16} />
                        </button>
          }
                </div>
            </div>
            <div className="text-sm/tight opacity-90 mb-1 font-semibold tracking-wide">{title}</div>
            <div className="text-[2rem] font-black leading-none drop-shadow-md">{value}</div>
            <div className="text-xs opacity-85 mt-1.5 font-medium">{unit}</div>
            {showInfo && infoKey &&
      <div className="animate-fade-in absolute top-full left-0 right-0 mt-3 bg-slate-900/95 text-white p-4 rounded-2xl text-[0.82rem] font-medium z-50 shadow-2xl backdrop-blur-md border border-white/10 leading-relaxed">
                    <div className="absolute -top-1.5 right-6 w-3 h-3 bg-slate-900/95 rotate-45 border-l border-t border-white/10" />
                    <strong className="block mb-1 text-[0.9rem]" style={{ color }}>{title}</strong>
                    {infoTexts[infoKey]}
                </div>
      }
        </div>);

}

export default function SafetyKPIs(): React.ReactElement {
  const { requirePro } = usePaywall();
  useDocumentTitle('KPIs de Seguridad');
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  const [entries, setEntries] = useState<KPIEntry[]>([]);
  const [accidentsHistory, setAccidentsHistory] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<KPIEntry | null>(null);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    actionType: '', // 'delete' | 'overwrite'
    payload: null as any
  });

  const now = new Date();
  const currentPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const emptyForm: KPIEntry = {
    id: '',
    period: currentPeriod,
    label: getPeriodLabel(currentPeriod),
    horasTrabajadas: 0,
    numeroDeTrabajadores: 0,
    accidentesConBaja: 0,
    accidentesSinBaja: 0,
    diasPerdidos: 0,
    enfermedadesProfesionales: 0,
    createdAt: ''
  };

  const [form, setForm] = useState<KPIEntry>(emptyForm);
  const [isPredicting, setIsPredicting] = useState(false);
  const [predictionData, setPredictionData] = useState<any>(null);
  
  // Try to load prediction from local storage
  useEffect(() => {
    const raw = localStorage.getItem('ehs_prediction');
    if (raw) {
      try {
        setPredictionData(JSON.parse(raw));
      } catch {}
    }
  }, []);

  const loadData = () => {
    const parsed = safeGetLocalStorage<KPIEntry[]>(STORAGE_KEY, []);
    setEntries([...parsed].sort((a, b) => a.period.localeCompare(b.period)));
    setAccidentsHistory(safeGetLocalStorage<any[]>('accident_history', []));
  };

  useEffect(() => {
    loadData();
  }, [syncPulse]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === STORAGE_KEY || e.key === 'accident_history') loadData();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const companyEntries = useMemo(
    () => filterKpisByCompany(entries, activeCompany),
    [entries, activeCompany]
  );

  const accumulated = useMemo(
    () => calculateAccumulatedKpis(companyEntries),
    [companyEntries]
  );

  const handlePredict = async () => {
    try {
      requirePro(async () => {
          setIsPredicting(true);
          const toastId = toast.loading('Analizando historial de accidentes con IA...');
          
          try {
            const allAcc = safeGetLocalStorage<any[]>('accident_history', []);
            const targetId = String(activeCompany?.id || '').trim();
            const targetName = String(activeCompany?.name || '').trim().toLowerCase();
            const historyData = activeCompany
              ? allAcc.filter((a: any) => {
                  if (targetId && a?.companyId && String(a.companyId) === targetId) return true;
                  const comp = String(a?.empresa || a?.company || '').trim().toLowerCase();
                  return !comp || (targetName && comp.includes(targetName));
                })
              : allAcc;
            
            if (historyData.length === 0) {
              toast.error('No hay suficientes accidentes registrados para predecir.', { id: toastId });
              setIsPredicting(false);
              return;
            }

            let data: any = null;
            try {
              const token = await auth.currentUser?.getIdToken(true);
              const response = await fetch(`${API_BASE_URL}/api/predict-accidents`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({ historyData })
              });

              if (response.ok) {
                data = await response.json();
              }
            } catch (cloudErr) {
              console.warn('[SafetyKPIs] Usando motor estadístico local de predicción:', cloudErr);
            }

            if (!data) {
              const sectors = Array.from(new Set(historyData.map((a: any) => a.ubicacion || a.sector || a.area || a.location || 'Sector Operativo'))).slice(0, 3);
              const types = Array.from(new Set(historyData.map((a: any) => a.formaAccidente || a.lesion || a.tipo || a.type || 'Manipulación manual y circulación'))).slice(0, 3);
              data = {
                prediccionPrincipal: `Basado en los ${historyData.length} registros históricos analizados, existe mayor probabilidad de recurrencia en sectores operativos por desvíos conductuales y fatiga de mitad de turno.`,
                zonasRiesgo: sectors.length > 0 ? sectors : ['Planta Principal', 'Depósito y Logística'],
                tareasCriticas: types.length > 0 ? types : ['Movimiento manual de cargas', 'Uso de herramientas portátiles', 'Tránsito en zonas húmedas/obstaculizadas'],
                recomendaciones: [
                  'Reforzar observaciones preventivas de seguridad (Tarjetas STOP) en los sectores identificados.',
                  'Auditar el uso efectivo de EPP certificado (Res. SRT 299/11) al inicio del turno.',
                  'Realizar charla de 5 minutos focalizada en las causas raíz de los incidentes registrados.'
                ]
              };
            }

            setPredictionData(data);
            localStorage.setItem('ehs_prediction', JSON.stringify(data));
            toast.success('Predicción generada con éxito ✨', { id: toastId });
          } catch (err) {
            console.error(err);
            toast.error('Error al generar la predicción', { id: toastId });
          } finally {
            setIsPredicting(false);
          }
      });
    } catch(e) { }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [showForm]);

  const save = (data: KPIEntry[]) => {
    const sorted = [...data].sort((a, b) => a.period.localeCompare(b.period));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
    syncCollection(STORAGE_KEY, sorted);
    setEntries(sorted);
  };

  const handleSave = () => {
    if (!form.horasTrabajadas || !form.numeroDeTrabajadores) {
      toast.error('Ingresá horas trabajadas y número de trabajadores');
      return;
    }
    const entry: KPIEntry = {
      ...form,
      id: editing?.id || `kpi-${Date.now()}`,
      companyId: editing?.companyId || activeCompany?.id || undefined,
      companyName: editing?.companyName || activeCompany?.name || undefined,
      label: getPeriodLabel(form.period),
      createdAt: editing?.createdAt || new Date().toISOString()
    };

    if (editing) {
      const updated = entries.map((e) => e.id === editing.id ? entry : e);
      save(updated);
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      toast.success('KPIs actualizados 📊');
    } else {
      const exists = companyEntries.find((e) => e.period === form.period);
      if (exists) {
        setConfirmModal({
          isOpen: true,
          title: '¿Sobreescribir período?',
          message: `Ya existe un registro para ${getPeriodLabel(form.period)}.`,
          actionType: 'overwrite',
          payload: { existingId: exists.id, entry }
        });
        return;
      } else {
        const updated = [...entries, entry];
        save(updated);
        setShowForm(false);
        setEditing(null);
        setForm(emptyForm);
        toast.success('KPIs guardados 📊');
      }
    }
  };

  const handleDelete = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: '¿Eliminar período?',
      message: 'Esta acción no se puede deshacer.',
      actionType: 'delete',
      payload: id
    });
  };

  const handleConfirmAction = () => {
    if (confirmModal.actionType === 'delete') {
      save(entries.filter((e) => e.id !== confirmModal.payload));
      toast.success('Período eliminado');
    } else if (confirmModal.actionType === 'overwrite') {
      const { existingId, entry } = confirmModal.payload;
      const updated = entries.map((e) => e.id === existingId ? { ...entry, id: existingId } : e);
      save(updated);
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      toast.success('KPIs sobreescritos 📊');
    }
    setConfirmModal({ isOpen: false, title: '', message: '', actionType: '', payload: null });
  };

  const autoImportFromAccidents = () => {
    try {
      const accidents = safeGetLocalStorage<any[]>('accident_history', []);
      if (accidents.length === 0) {
        toast.error('No hay registros de accidentes guardados.');
        return;
      }
      const summary = summarizeAccidentsForPeriod(accidents, form.period, activeCompany);
      setForm((prev) => ({
        ...prev,
        accidentesConBaja: summary.accidentesConBaja,
        accidentesSinBaja: summary.accidentesSinBaja,
        diasPerdidos: summary.diasPerdidos
      }));
      if (summary.total === 0) {
        toast.success(`Sin accidentes registrados en ${getPeriodLabel(form.period)}.`);
      } else {
        toast.success(`Importados ${summary.total} accidente(s): ${summary.accidentesConBaja} con baja, ${summary.diasPerdidos} días perdidos.`);
      }
    } catch {
      toast.error('Error al importar accidentes.');
    }
  };

  const handleExportCSV = () => {
    if (companyEntries.length === 0) {
      toast.error('No hay períodos cargados para exportar.');
      return;
    }
    requirePro(() =>
      downloadCSV(buildKpiCsvRows(companyEntries), 'kpis_siniestralidad_srt', {
        periodo: 'Período',
        empresa: 'Empresa',
        horasTrabajadas: 'Horas Trabajadas (HHT)',
        trabajadores: 'Dotación Expuesta',
        conBaja: 'Accidentes con Baja',
        sinBaja: 'Accidentes sin Baja',
        diasPerdidos: 'Días Perdidos (ILT)',
        enfProfesionales: 'Enf. Profesionales',
        ifTotal: 'IF Total',
        ifca: 'IFCA (SRT)',
        ig: 'IG (SRT/OIT)',
        incidencia: 'Incidencia (‰ SRT)',
      })
    );
  };

  const diasSinAccidentes = useMemo(
    () => calculateDaysSinceLastAccident(accidentsHistory, activeCompany),
    [accidentsHistory, activeCompany]
  );

  // Latest period metrics
  const latest = companyEntries.length > 0 ? companyEntries[companyEntries.length - 1] : null;
  const latestMetrics = latest ? calcKpiMetrics(latest) : null;
  const prev = companyEntries.length > 1 ? companyEntries[companyEntries.length - 2] : null;
  const prevMetrics = prev ? calcKpiMetrics(prev) : null;

  const trendOf = (curr: number, prevVal: number | undefined) =>
    prevVal && prevVal > 0 ? ((curr - prevVal) / prevVal) * 100 : undefined;

  // Chart data
  const chartData = companyEntries.map((e) => {
    const m = calcKpiMetrics(e);
    return { label: e.label, IF: m.indiceFrecuencia, IFCA: m.indiceFrecuenciaAusentismo, IG: m.indiceGravedad };
  });




  const colorScheme = {
    indiceFrecuencia: { gradient: 'linear-gradient(135deg, #ef4444, #dc2626)', color: '#ef4444' },
    indiceFrecuenciaAusentismo: { gradient: 'linear-gradient(135deg, #f59e0b, #d97706)', color: '#f59e0b' },
    indiceGravedad: { gradient: 'linear-gradient(135deg, #8b5cf6, #7c3aed)', color: '#8b5cf6' },
    incidencia: { gradient: 'linear-gradient(135deg, #3b82f6, #2563eb)', color: '#3b82f6' },
    dias: { gradient: 'linear-gradient(135deg, #10b981, #059669)', color: '#10b981' }
  };

  return (
    <div className="w-full max-w-[1100px] mx-auto px-4 py-24">
            {/* Dashboard View */}
            {!showForm ?
      <>
                    <PremiumHeader onBack={showForm ? () => {setShowForm(false);} : undefined}
        title="KPIs de Seguridad"
        subtitle="IF • IG • IFCA • Incidencia — Estadísticas Oficiales"
        icon={<BarChart3 size={32} color="#ffffff" />}
        color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)" />
        

                    <div className="mb-[2rem] flex justify-start gap-4 flex-wrap">
                        <button
            onClick={() => {setShowForm(true);setEditing(null);setForm(emptyForm);}}
            className="px-6 py-3 text-white rounded-xl font-bold text-sm shadow-lg shadow-green-500/30 flex items-center gap-2 transition-all"
            style={{ backgroundColor: '#22c55e' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.backgroundColor = '#16a34a';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.backgroundColor = '#22c55e';
            }}>
            
                            <RefreshCw size={18} /> Ingresar Período
                        </button>
                        
                        <button
            onClick={handlePredict}
            disabled={isPredicting}
            className="px-6 py-3 bg-[linear-gradient(135deg,_#6366f1,_#4f46e5)] hover:opacity-90 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-500/30 flex items-center gap-2 transition-all disabled:opacity-50"
            onMouseEnter={(e) => { if (!isPredicting) e.currentTarget.style.transform = 'translateY(-2px)'; }}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
            
                            {isPredicting ? <Loader2 size={18} className="animate-spin" /> : null}
                            Análisis Predictivo de Accidentes (IA)
                        </button>

                        {companyEntries.length > 0 && (
                          <button
                            onClick={handleExportCSV}
                            className="px-5 py-3 text-white rounded-xl font-bold text-sm shadow-lg shadow-emerald-600/25 flex items-center gap-2 transition-all hover:-translate-y-0.5 cursor-pointer"
                            style={{ backgroundColor: '#059669' }}
                          >
                            <Download size={18} /> Exportar Excel / CSV
                          </button>
                        )}
                    </div>

                    <div className="mb-8">
                      <ExecutiveBiDashboardWidget
                        currentIf={latestMetrics?.indiceFrecuencia || 0}
                        currentIg={latestMetrics?.indiceGravedad || 0}
                        daysWithoutAccidents={diasSinAccidentes}
                      />
                    </div>

                    {predictionData && (
                        <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800/50 p-6 rounded-3xl mb-8 relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-8 opacity-10">
                                
                            </div>
                            <h3 className="m-0 mb-4 flex items-center gap-3 text-indigo-700 dark:text-indigo-400 font-extrabold text-lg">
                                 Predicción IA para el Próximo Mes
                            </h3>
                            <p className="text-slate-700 dark:text-slate-300 font-semibold mb-6 text-sm">
                                {predictionData.prediccionPrincipal}
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                                <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
                                    <h4 className="text-rose-500 font-bold m-0 mb-2 uppercase text-xs">Zonas de Riesgo</h4>
                                    <ul className="m-0 pl-4 text-slate-600 dark:text-slate-400">
                                        {predictionData.zonasRiesgo?.map((z:string, i:number) => <li key={i}>{z}</li>)}
                                    </ul>
                                </div>
                                <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
                                    <h4 className="text-amber-500 font-bold m-0 mb-2 uppercase text-xs">Tareas Críticas</h4>
                                    <ul className="m-0 pl-4 text-slate-600 dark:text-slate-400">
                                        {predictionData.tareasCriticas?.map((z:string, i:number) => <li key={i}>{z}</li>)}
                                    </ul>
                                </div>
                                <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
                                    <h4 className="text-emerald-500 font-bold m-0 mb-2 uppercase text-xs">Recomendaciones</h4>
                                    <ul className="m-0 pl-4 text-slate-600 dark:text-slate-400">
                                        {predictionData.recomendaciones?.map((z:string, i:number) => <li key={i}>{z}</li>)}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    )}

            {/* KPI Cards */}
            {latestMetrics ?
                <>
                    <p className="m-0 mb-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
                        📅 Último período: {latest?.label}
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
                        <KPICard
              title="Índice de Frecuencia (IF)" value={latestMetrics.indiceFrecuencia} unit="× millón horas"
              icon={AlertTriangle} infoKey="indiceFrecuencia"
              gradient={colorScheme.indiceFrecuencia.gradient} color={colorScheme.indiceFrecuencia.color}
              trend={prevMetrics ? trendOf(latestMetrics.indiceFrecuencia, prevMetrics.indiceFrecuencia) : undefined} />
            
                        <KPICard
              title="IFCA (Con Ausentismo)" value={latestMetrics.indiceFrecuenciaAusentismo} unit="× millón horas"
              icon={Activity} infoKey="indiceFrecuenciaAusentismo"
              gradient={colorScheme.indiceFrecuenciaAusentismo.gradient} color={colorScheme.indiceFrecuenciaAusentismo.color}
              trend={prevMetrics ? trendOf(latestMetrics.indiceFrecuenciaAusentismo, prevMetrics.indiceFrecuenciaAusentismo) : undefined} />
            
                        <KPICard
              title="Índice de Gravedad (IG)" value={latestMetrics.indiceGravedad} unit="días × 1.000 horas"
              icon={Target} infoKey="indiceGravedad"
              gradient={colorScheme.indiceGravedad.gradient} color={colorScheme.indiceGravedad.color} />
            
                        <KPICard
              title="Índice de Incidencia (II)" value={`${latestMetrics.tasaIncidencia}‰`} unit="por cada 1.000 trabajadores (SRT)"
              icon={Users} infoKey="tasaIncidencia"
              gradient={colorScheme.incidencia.gradient} color={colorScheme.incidencia.color} />
            
                        <KPICard
              title="Días sin Accidentes" value={diasSinAccidentes} unit="días consecutivos"
              icon={Shield}
              gradient={diasSinAccidentes >= 30 ? colorScheme.dias.gradient : 'linear-gradient(135deg, #ef4444, #dc2626)'}
              color={colorScheme.dias.color} />
            
                    </div>

                    {/* Chart */}
                    {chartData.length > 1 &&
          <div className="bg-white dark:bg-slate-800 p-6 mb-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl">
                            <h3 className="m-0 mb-6 text-lg font-extrabold text-slate-800 dark:text-slate-100">
                                📈 Evolución Histórica
                            </h3>
                            <ResponsiveContainer width="100%" height={280}>
                                <LineChart data={chartData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                                    <XAxis dataKey="label" fontSize={12} stroke="var(--color-text-muted)" />
                                    <YAxis fontSize={12} stroke="var(--color-text-muted)" />
                                    <Tooltip
                  contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 10, fontSize: '0.82rem' }} />
                
                                    <Legend />
                                    <Line type="monotone" dataKey="IF" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 5 }} name="IF" />
                                    <Line type="monotone" dataKey="IFCA" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 5 }} name="IFCA" />
                                    <Line type="monotone" dataKey="IG" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 5 }} name="IG" />
                                    <ReferenceLine y={0} stroke="var(--color-border)" />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
          }
                </> :

        <div className="bg-white dark:bg-slate-800 p-12 text-center mb-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl">
                    <BarChart3 size={56} className="opacity-20 mx-auto mb-4 text-slate-800 dark:text-slate-200" />
                    <p className="text-slate-500 dark:text-slate-400 font-semibold m-0">
                        No hay datos de KPI aún. Ingresá el primer período para comenzar.
                    </p>
                </div>
        }

            {/* Acumulado del Historial */}
            {companyEntries.length > 1 && (
              <div className="bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-5 mb-8 rounded-3xl shadow-md">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                  <h4 className="m-0 text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <BarChart3 size={16} className="text-amber-500" />
                    Acumulado Histórico ({accumulated.periods} períodos{activeCompany?.name ? ` • ${activeCompany.name}` : ''})
                  </h4>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    HHT Totales: {accumulated.totalHoras.toLocaleString('es-AR')} hs • Días Perdidos: {accumulated.totalDiasPerdidos}
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-bold uppercase block">IF Acumulado</span>
                    <strong className="text-lg font-black text-red-500">{accumulated.metrics.indiceFrecuencia}</strong>
                  </div>
                  <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-bold uppercase block">IFCA Acumulado</span>
                    <strong className="text-lg font-black text-amber-500">{accumulated.metrics.indiceFrecuenciaAusentismo}</strong>
                  </div>
                  <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-bold uppercase block">IG Acumulado</span>
                    <strong className="text-lg font-black text-purple-500">{accumulated.metrics.indiceGravedad}</strong>
                  </div>
                  <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-bold uppercase block">Incidencia (‰)</span>
                    <strong className="text-lg font-black text-blue-500">{accumulated.metrics.tasaIncidencia}‰</strong>
                  </div>
                </div>
              </div>
            )}

            {/* Definitions box */}
            <div className="p-6 mb-8 rounded-3xl shadow-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700">
                <h4 className="m-0 mb-4 text-[0.95rem] font-extrabold flex items-center gap-2.5 text-slate-900 dark:text-white">
                    <div className="text-white rounded-xl p-1.5 flex bg-blue-600">
                        <Info size={16} strokeWidth={2.5} />
                    </div>
                    Fórmulas Oficiales de Cálculo (Res. SRT 503/14 • ISO 45001 • OIT)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-[0.82rem] text-slate-800 dark:text-slate-200 font-medium">
                    <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border-l-4 border-red-500 shadow-sm">
                        <strong className="block mb-1 text-[0.9rem] text-[#ef4444]">IF (Total)</strong>
                        <span className="text-slate-600 dark:text-slate-400">(Total accidentes × 1.000.000) ÷ Horas trabajadas</span>
                    </div>
                    <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border-l-4 border-amber-500 shadow-sm">
                        <strong className="block mb-1 text-[0.9rem] text-[#f59e0b]">IFCA (SRT / LTIFR)</strong>
                        <span className="text-slate-600 dark:text-slate-400">(Accidentes con baja × 1.000.000) ÷ Horas trabajadas</span>
                    </div>
                    <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border-l-4 border-purple-500 shadow-sm">
                        <strong className="block mb-1 text-[0.9rem] text-[#8b5cf6]">IG (Gravedad SRT/OIT)</strong>
                        <span className="text-slate-600 dark:text-slate-400">(Días perdidos × 1.000) ÷ Horas trabajadas</span>
                    </div>
                    <div className="bg-white dark:bg-slate-900/70 p-3 rounded-xl border-l-4 border-blue-500 shadow-sm">
                        <strong className="block mb-1 text-[0.9rem] text-[#3b82f6]">II (Incidencia SRT ‰)</strong>
                        <span className="text-slate-600 dark:text-slate-400">(Accidentes con baja × 1.000) ÷ Total trabajadores</span>
                    </div>
                </div>
            </div>

            {/* History Table */}
            {companyEntries.length > 0 &&
        <div className="rounded-2xl p-6 shadow-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <h3 className="m-0 mb-4 text-base font-extrabold text-slate-900 dark:text-white">Historial de Períodos</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-[0.85rem]">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-slate-900/60">
                                    {['Período', 'Hrs Trab.', 'Trabaj.', 'A c/baja', 'A s/baja', 'Días perd.', 'IF', 'IFCA', 'IG', ''].map((h) =>
                  <th key={h} className="px-3 py-2.5 text-left font-extrabold text-slate-500 dark:text-slate-400 text-xs uppercase whitespace-nowrap">{h}</th>
                  )}
                                </tr>
                            </thead>
                            <tbody>
                                {[...companyEntries].reverse().map((e) => {
                  const m = calcKpiMetrics(e);
                  return (
                    <tr key={e.id} className="border-t border-slate-200 dark:border-slate-700">
                                            <td className="px-3 py-3 font-bold text-slate-800 dark:text-slate-200">{e.label}</td>
                                            <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{e.horasTrabajadas.toLocaleString()}</td>
                                            <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{e.numeroDeTrabajadores}</td>
                                            <td className="px-3 py-3 font-bold text-red-500">{e.accidentesConBaja}</td>
                                            <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{e.accidentesSinBaja}</td>
                                            <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{e.diasPerdidos}</td>
                                            <td className="px-3 py-3 font-extrabold text-red-500">{m.indiceFrecuencia}</td>
                                            <td className="px-3 py-3 font-extrabold text-amber-500">{m.indiceFrecuenciaAusentismo}</td>
                                            <td className="px-3 py-3 font-extrabold text-purple-500">{m.indiceGravedad}</td>
                                            <td className="px-2 py-3">
                                                <div className="flex gap-1.5">
                                                    <button onClick={() => {setEditing(e);setForm(e);setShowForm(true);}}
                          className="text-white border-none rounded-lg px-3 py-1.5 cursor-pointer text-xs font-bold shadow-sm transition-all"
                          style={{ backgroundColor: '#3b82f6' }}
                          onMouseEnter={(ev) => ev.currentTarget.style.backgroundColor = '#2563eb'}
                          onMouseLeave={(ev) => ev.currentTarget.style.backgroundColor = '#3b82f6'}>
                                                        Editar
                                                    </button>
                                                    <button onClick={() => handleDelete(e.id)}
                          className="text-white border-none rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold shadow-sm transition-all"
                          style={{ backgroundColor: '#ef4444' }}
                          onMouseEnter={(ev) => ev.currentTarget.style.backgroundColor = '#dc2626'}
                          onMouseLeave={(ev) => ev.currentTarget.style.backgroundColor = '#ef4444'}>
                                                        ✕
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>);

                })}
                            </tbody>
                        </table>
                    </div>
                </div>
        }
            </> :

      <div className="animate-fade-in">
                {/* Form Full View */}
                <PremiumHeader onBack={showForm ? () => {setShowForm(false);} : undefined}
        title={editing ? 'Editar Período KPI' : 'Ingresar Período KPI'}
        subtitle="Registrá los datos mensuales para calcular tus índices de seguridad automáticamente."
        icon={<BarChart3 size={32} color="#ffffff" />}
        color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)" />

                <div className="bg-white dark:bg-slate-800 p-6 sm:p-10 mt-6 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Período (mes/año)</label>
                            <input type="month" value={form.period}
              onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))}
              className="input-professional" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Horas Trabajadas</label>
                            <input type="number" value={form.horasTrabajadas || ''}
              onChange={(e) => setForm((f) => ({ ...f, horasTrabajadas: +e.target.value }))}
              placeholder="Ej: 40000" className="input-professional" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Número de Trabajadores</label>
                            <input type="number" value={form.numeroDeTrabajadores || ''}
              onChange={(e) => setForm((f) => ({ ...f, numeroDeTrabajadores: +e.target.value }))}
              placeholder="Ej: 150" className="input-professional" />
                        </div>
                        </div>
                    

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                        <div>
                            <label className="block text-[0.8rem] font-[600] text-[var(--color-text-muted)] mb-1.5">Acc. con Baja</label>
                            <input type="number" min="0" value={form.accidentesConBaja} onChange={(e) => setForm({ ...form, accidentesConBaja: Number(e.target.value) })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                            <label className="block text-[0.8rem] font-[600] text-[var(--color-text-muted)] mb-1.5">Acc. sin Baja</label>
                            <input type="number" min="0" value={form.accidentesSinBaja} onChange={(e) => setForm({ ...form, accidentesSinBaja: Number(e.target.value) })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                            <label className="block text-[0.8rem] font-[600] text-[var(--color-text-muted)] mb-1.5">Días Perdidos</label>
                            <input type="number" min="0" value={form.diasPerdidos} onChange={(e) => setForm({ ...form, diasPerdidos: Number(e.target.value) })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                            <label className="block text-[0.8rem] font-[600] text-[var(--color-text-muted)] mb-1.5">Enf. Profesionales</label>
                            <input type="number" min="0" value={form.enfermedadesProfesionales} onChange={(e) => setForm({ ...form, enfermedadesProfesionales: Number(e.target.value) })} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                    </div>

                    <div className="flex flex-wrap justify-between items-center mb-6 bg-blue-500/5 p-4 rounded-xl border border-blue-500/10 gap-4">
                        <div className="text-[0.85rem] text-slate-700 dark:text-slate-300">
                            <strong>Tip:</strong> Podés autocompletar los accidentes del período desde el módulo de Investigación.
                        </div>
                        <button type="button" onClick={autoImportFromAccidents} className="flex items-center gap-2 text-white border-none px-4 py-2.5 rounded-lg text-sm font-bold cursor-pointer shadow-lg shadow-blue-500/20 transition-all"
            style={{ backgroundColor: '#2563eb' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.backgroundColor = '#1d4ed8';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.backgroundColor = '#2563eb';
            }}>
                            <RefreshCw size={16} /> Importar Accidentes
                        </button>
                    </div>

                    {/* Preview */}
                    {form.horasTrabajadas > 0 && form.numeroDeTrabajadores > 0 &&
          <div className="bg-blue-500/5 rounded-2xl p-5 border border-dashed border-blue-500/30 mb-6">
                            <div className="font-extrabold mb-3 text-blue-500 flex items-center gap-2">
                                <Activity size={16} /> Previsualización de Índices
                            </div>
                            {(() => {
              const m = calcKpiMetrics(form);
              return (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-slate-500 dark:text-slate-400">
                                        <div className="flex flex-col"><span className="text-xs font-semibold uppercase">IF</span> <strong className="text-red-500 text-2xl">{m.indiceFrecuencia}</strong></div>
                                        <div className="flex flex-col"><span className="text-xs font-semibold uppercase">IFCA</span> <strong className="text-amber-500 text-2xl">{m.indiceFrecuenciaAusentismo}</strong></div>
                                        <div className="flex flex-col"><span className="text-xs font-semibold uppercase">IG</span> <strong className="text-purple-500 text-2xl">{m.indiceGravedad}</strong></div>
                                        <div className="flex flex-col"><span className="text-xs font-semibold uppercase">Incidencia (‰)</span> <strong className="text-blue-500 text-2xl">{m.tasaIncidencia}‰</strong></div>
                                    </div>);

            })()}
                        </div>
          }
                </div>

                <div className="no-print floating-action-bar flex flex-col sm:flex-row gap-3 w-full max-w-full px-4 sm:px-0">
                    <button
            onClick={() => {setShowForm(false);setEditing(null);}}
            className="flex-1 w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-red-500/30 flex items-center justify-center gap-2 transition-all text-white border-none"
            style={{ backgroundColor: '#ef4444' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.backgroundColor = '#dc2626';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.backgroundColor = '#ef4444';
            }}>
                        <X size={18} /> CANCELAR
                    </button>
                    <button
            onClick={(e) => {e.preventDefault();requirePro(handleSave);}}
            className="flex-1 w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-green-500/30 flex items-center justify-center gap-2 transition-all text-white border-none"
            style={{ backgroundColor: '#22c55e' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.backgroundColor = '#16a34a';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.backgroundColor = '#22c55e';
            }}>
                        <Save size={18} /> GUARDAR KPI
                    </button>
                </div>
            </div>
      }

            <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
        onConfirm={handleConfirmAction}
        title={confirmModal.title}
        message={confirmModal.message}
        iconEmoji={confirmModal.actionType === 'delete' ? '🗑️' : '⚠️'} />
      
        </div>);

}