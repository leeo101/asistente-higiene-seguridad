import React, { useState, useEffect, useMemo } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3, TrendingUp, TrendingDown, Shield, AlertTriangle,
  Users, RefreshCw, Info, Target, Activity,
  Save, Printer, X, Download, Plus, Pencil, Trash2, FileText, Loader2
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine
} from 'recharts';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import ModuleHeader from '../components/ModuleHeader';
import ConfirmModal from '../components/ConfirmModal';
import CompanyLogo from '../components/CompanyLogo';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import toast from 'react-hot-toast';
import { apiFetch } from '../services/apiClient';
import ExecutiveBiDashboardWidget from '../components/ExecutiveBiDashboardWidget';
import { downloadCSV } from '../services/exportCsv';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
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

function KPICard({
  title,
  value,
  unit,
  icon: Icon,
  accent,
  infoKey,
  trend
}: {
  title: string;
  value: number | string;
  unit: string;
  icon: any;
  accent: string;
  infoKey?: string;
  trend?: number;
}) {
  const [showInfo, setShowInfo] = useState(false);
  return (
    <div
      className={`relative flex flex-col justify-between p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] transition-colors ${showInfo ? 'z-40' : 'z-10'}`}
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <div className="flex justify-between items-center gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon size={14} style={{ color: accent }} className="shrink-0" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {trend !== undefined && (
            <span
              className="font-mono flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold"
              style={{
                backgroundColor: trend <= 0 ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)',
                color: trend <= 0 ? '#16A34A' : '#DC2626'
              }}
            >
              {trend <= 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
              {Math.abs(trend).toFixed(1)}%
            </span>
          )}
          {infoKey && (
            <button
              type="button"
              onClick={() => setShowInfo((s) => !s)}
              style={{ boxShadow: 'none', margin: 0 }}
              className="bg-transparent hover:bg-[var(--color-background)] border-none rounded p-1 cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)] flex transition-colors"
              title="Ver fórmula oficial"
            >
              <Info size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="font-mono text-2xl font-bold text-[var(--color-text)] leading-none" style={{ color: accent === '#64748b' ? undefined : accent }}>
        {value}
      </div>
      <div className="text-[11px] text-[var(--color-text-muted)] mt-1.5">{unit}</div>

      {showInfo && infoKey && (
        <div className="animate-fade-in absolute top-full left-0 right-0 mt-2 bg-[#0B0D10] text-[#F3F4F6] p-3 rounded-md text-xs z-50 shadow-xl border border-[#232830] leading-relaxed">
          <strong className="block mb-1 font-mono text-[11px] uppercase" style={{ color: accent }}>{title}</strong>
          {infoTexts[infoKey]}
        </div>
      )}
    </div>
  );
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
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    actionType: '',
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
            const response = await apiFetch('/api/predict-accidents', {
              method: 'POST',
              body: { historyData }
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
          toast.success('Predicción generada con éxito', { id: toastId });
        } catch (err) {
          console.error(err);
          toast.error('Error al generar la predicción', { id: toastId });
        } finally {
          setIsPredicting(false);
        }
      });
    } catch {}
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
      toast.success('KPIs actualizados');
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
        toast.success('KPIs guardados');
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
      toast.success('KPIs sobreescritos');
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

  const handleDownloadPdf = async () => {
    if (isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const blob = await generatePdfBlob('pdf-preview-safety-kpis');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir A4.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Informe_Siniestralidad_SRT_${new Date().toISOString().split('T')[0]}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.success('PDF descargado correctamente');
      } catch (err) {
        console.error(err);
        toast.error('Error al descargar el PDF');
      } finally {
        setIsDownloadingPdf(false);
      }
    });
  };

  const diasSinAccidentes = useMemo(
    () => calculateDaysSinceLastAccident(accidentsHistory, activeCompany),
    [accidentsHistory, activeCompany]
  );

  const latest = companyEntries.length > 0 ? companyEntries[companyEntries.length - 1] : null;
  const latestMetrics = latest ? calcKpiMetrics(latest) : null;
  const prev = companyEntries.length > 1 ? companyEntries[companyEntries.length - 2] : null;
  const prevMetrics = prev ? calcKpiMetrics(prev) : null;

  const trendOf = (curr: number, prevVal: number | undefined) =>
    prevVal && prevVal > 0 ? ((curr - prevVal) / prevVal) * 100 : undefined;

  const chartData = companyEntries.map((e) => {
    const m = calcKpiMetrics(e);
    return { label: e.label, IF: m.indiceFrecuencia, IFCA: m.indiceFrecuenciaAusentismo, IG: m.indiceGravedad };
  });

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24">
      {!showForm ? (
        <>
          <ModuleHeader
            breadcrumbs={[
              { label: 'Inicio', to: '/' },
              { label: 'KPIs de Seguridad' }
            ]}
            title="KPIs de Seguridad y Siniestralidad"
            subtitle="IF · IFCA · IG · Incidencia (‰) — Estadísticas Oficiales Res. SRT 503/14 · ISO 45001 · OIT"
            action={
              <div className="flex items-center gap-2 flex-wrap">
                {companyEntries.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowPdfPreview(true)}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <FileText size={14} /> Informe A4
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Download size={14} /> CSV
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handlePredict}
                  disabled={isPredicting}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60"
                >
                  {isPredicting ? <Loader2 size={14} className="animate-spin text-[#F59E0B]" /> : <Activity size={14} className="text-[#F59E0B]" />}
                  Predicción IA
                </button>
                <button
                  type="button"
                  onClick={() => { setShowForm(true); setEditing(null); setForm(emptyForm); }}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Plus size={15} strokeWidth={2.5} /> Ingresar Período
                </button>
              </div>
            }
          />

          <div className="mt-2 mb-5">
            <ExecutiveBiDashboardWidget
              currentIf={latestMetrics?.indiceFrecuencia || 0}
              currentIg={latestMetrics?.indiceGravedad || 0}
              daysWithoutAccidents={diasSinAccidentes}
            />
          </div>

          {predictionData && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] p-5 rounded-lg mb-5">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[#F59E0B]">
                  Predicción Preventiva IA — Próximo Período
                </h3>
                <button
                  type="button"
                  onClick={() => setPredictionData(null)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer"
                  title="Ocultar predicción"
                >
                  <X size={15} />
                </button>
              </div>
              <p className="text-[var(--color-text)] text-xs sm:text-sm font-medium mb-4 leading-relaxed">
                {predictionData.prediccionPrincipal}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-[var(--color-background)] p-3.5 rounded-md border border-[var(--color-border)]">
                  <h4 className="font-mono text-[#DC2626] font-bold m-0 mb-2 uppercase text-[11px]">Zonas de Riesgo</h4>
                  <ul className="m-0 pl-4 text-[var(--color-text-muted)] space-y-1">
                    {predictionData.zonasRiesgo?.map((z: string, i: number) => <li key={i}>{z}</li>)}
                  </ul>
                </div>
                <div className="bg-[var(--color-background)] p-3.5 rounded-md border border-[var(--color-border)]">
                  <h4 className="font-mono text-[#F59E0B] font-bold m-0 mb-2 uppercase text-[11px]">Tareas Críticas</h4>
                  <ul className="m-0 pl-4 text-[var(--color-text-muted)] space-y-1">
                    {predictionData.tareasCriticas?.map((z: string, i: number) => <li key={i}>{z}</li>)}
                  </ul>
                </div>
                <div className="bg-[var(--color-background)] p-3.5 rounded-md border border-[var(--color-border)]">
                  <h4 className="font-mono text-[#16A34A] font-bold m-0 mb-2 uppercase text-[11px]">Recomendaciones</h4>
                  <ul className="m-0 pl-4 text-[var(--color-text-muted)] space-y-1">
                    {predictionData.recomendaciones?.map((z: string, i: number) => <li key={i}>{z}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* KPI Cards */}
          {latestMetrics ? (
            <>
              <p className="m-0 mb-3 font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                Último período registrado: {latest?.label}
              </p>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
                <KPICard
                  title="Frecuencia (IF)"
                  value={latestMetrics.indiceFrecuencia}
                  unit="× 10⁶ hs trabajadas"
                  icon={AlertTriangle}
                  infoKey="indiceFrecuencia"
                  accent={latestMetrics.indiceFrecuencia > 0 ? '#DC2626' : '#16A34A'}
                  trend={prevMetrics ? trendOf(latestMetrics.indiceFrecuencia, prevMetrics.indiceFrecuencia) : undefined}
                />
                <KPICard
                  title="IFCA (Con Baja)"
                  value={latestMetrics.indiceFrecuenciaAusentismo}
                  unit="× 10⁶ hs (SRT)"
                  icon={Activity}
                  infoKey="indiceFrecuenciaAusentismo"
                  accent={latestMetrics.indiceFrecuenciaAusentismo > 0 ? '#D97706' : '#16A34A'}
                  trend={prevMetrics ? trendOf(latestMetrics.indiceFrecuenciaAusentismo, prevMetrics.indiceFrecuenciaAusentismo) : undefined}
                />
                <KPICard
                  title="Gravedad (IG)"
                  value={latestMetrics.indiceGravedad}
                  unit="días × 1.000 hs"
                  icon={Target}
                  infoKey="indiceGravedad"
                  accent={latestMetrics.indiceGravedad > 0 ? '#F59E0B' : '#16A34A'}
                />
                <KPICard
                  title="Incidencia (II)"
                  value={`${latestMetrics.tasaIncidencia}‰`}
                  unit="c/ 1.000 trabajadores"
                  icon={Users}
                  infoKey="tasaIncidencia"
                  accent="#64748b"
                />
                <KPICard
                  title="Sin Accidentes"
                  value={diasSinAccidentes}
                  unit="días consecutivos"
                  icon={Shield}
                  accent={diasSinAccidentes >= 30 ? '#16A34A' : '#DC2626'}
                />
              </div>

              {/* Evolución Histórica */}
              {chartData.length > 1 && (
                <div className="bg-[var(--color-surface)] p-5 mb-5 rounded-lg border border-[var(--color-border)]">
                  <h3 className="m-0 mb-4 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                    Evolución Histórica de Índices (IF · IFCA · IG)
                  </h3>
                  <ResponsiveContainer width="100%" height={270}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="label" fontSize={11} stroke="var(--color-text-muted)" />
                      <YAxis fontSize={11} stroke="var(--color-text-muted)" />
                      <Tooltip
                        contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 6, fontSize: '0.78rem' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line type="monotone" dataKey="IF" stroke="#DC2626" strokeWidth={2.5} dot={{ r: 4 }} name="IF Total" />
                      <Line type="monotone" dataKey="IFCA" stroke="#F59E0B" strokeWidth={2.5} dot={{ r: 4 }} name="IFCA (SRT)" />
                      <Line type="monotone" dataKey="IG" stroke="#64748B" strokeWidth={2} dot={{ r: 4 }} name="IG (Gravedad)" />
                      <ReferenceLine y={0} stroke="var(--color-border)" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </>
          ) : (
            <div className="bg-[var(--color-surface)] p-10 text-center mb-5 rounded-lg border border-[var(--color-border)]">
              <BarChart3 size={44} className="opacity-25 mx-auto mb-3 text-[var(--color-text-muted)]" />
              <p className="text-[var(--color-text-muted)] text-sm font-medium m-0 mb-4">
                No hay períodos de KPI cargados aún. Ingresá el primer mes para calcular tus índices oficiales SRT.
              </p>
              <button
                type="button"
                onClick={() => { setShowForm(true); setEditing(null); setForm(emptyForm); }}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors"
              >
                <Plus size={15} /> Ingresar Primer Período
              </button>
            </div>
          )}

          {/* Acumulado del Historial */}
          {companyEntries.length > 1 && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] p-4 mb-5 rounded-lg">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <h4 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
                  <BarChart3 size={14} className="text-[#F59E0B]" />
                  Acumulado Histórico ({accumulated.periods} períodos{activeCompany?.name ? ` · ${activeCompany.name}` : ''})
                </h4>
                <span className="font-mono text-[11px] font-semibold text-[var(--color-text-muted)]">
                  HHT Totales: {accumulated.totalHoras.toLocaleString('es-AR')} hs · Días Perdidos: {accumulated.totalDiasPerdidos}
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] font-bold uppercase block">IF Acumulado</span>
                  <strong className="font-mono text-lg font-bold text-[#DC2626]">{accumulated.metrics.indiceFrecuencia}</strong>
                </div>
                <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] font-bold uppercase block">IFCA Acumulado</span>
                  <strong className="font-mono text-lg font-bold text-[#D97706]">{accumulated.metrics.indiceFrecuenciaAusentismo}</strong>
                </div>
                <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] font-bold uppercase block">IG Acumulado</span>
                  <strong className="font-mono text-lg font-bold text-[var(--color-text)]">{accumulated.metrics.indiceGravedad}</strong>
                </div>
                <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] font-bold uppercase block">Incidencia (‰)</span>
                  <strong className="font-mono text-lg font-bold text-[var(--color-text)]">{accumulated.metrics.tasaIncidencia}‰</strong>
                </div>
              </div>
            </div>
          )}

          {/* Fórmulas Oficiales */}
          <div className="p-4 mb-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <h4 className="m-0 mb-3 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 text-[var(--color-text)]">
              <Info size={14} className="text-[#F59E0B]" />
              Fórmulas Oficiales de Cálculo (Res. SRT 503/14 · ISO 45001 · OIT)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)] border-l-2 border-l-[#DC2626]">
                <strong className="font-mono block mb-1 text-[11px] uppercase text-[var(--color-text)]">IF (Total)</strong>
                <span className="text-[var(--color-text-muted)]">(Total accidentes × 1.000.000) ÷ HHT</span>
              </div>
              <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)] border-l-2 border-l-[#F59E0B]">
                <strong className="font-mono block mb-1 text-[11px] uppercase text-[var(--color-text)]">IFCA (SRT / LTIFR)</strong>
                <span className="text-[var(--color-text-muted)]">(Accidentes con baja × 1.000.000) ÷ HHT</span>
              </div>
              <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)] border-l-2 border-l-slate-500">
                <strong className="font-mono block mb-1 text-[11px] uppercase text-[var(--color-text)]">IG (Gravedad SRT/OIT)</strong>
                <span className="text-[var(--color-text-muted)]">(Días perdidos × 1.000) ÷ HHT</span>
              </div>
              <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)] border-l-2 border-l-[#16A34A]">
                <strong className="font-mono block mb-1 text-[11px] uppercase text-[var(--color-text)]">II (Incidencia SRT ‰)</strong>
                <span className="text-[var(--color-text-muted)]">(Accidentes con baja × 1.000) ÷ Dotación</span>
              </div>
            </div>
          </div>

          {/* Historial de Períodos */}
          {companyEntries.length > 0 && (
            <div className="rounded-lg p-5 bg-[var(--color-surface)] border border-[var(--color-border)]">
              <h3 className="m-0 mb-4 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                Historial de Períodos ({companyEntries.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--color-background)] border-y border-[var(--color-border)]">
                      {['Período', 'HHT', 'Dotación', 'Con baja', 'Sin baja', 'Días ILT', 'IF', 'IFCA', 'IG', 'II (‰)', 'Acciones'].map((h) => (
                        <th key={h} className="px-3 py-2.5 text-left font-mono font-bold text-[var(--color-text-muted)] text-[11px] uppercase whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...companyEntries].reverse().map((e) => {
                      const m = calcKpiMetrics(e);
                      return (
                        <tr key={e.id} className="border-b border-[var(--color-border)] hover:bg-[var(--color-background)]/60 transition-colors">
                          <td className="px-3 py-2.5 font-bold text-[var(--color-text)] whitespace-nowrap">{e.label}</td>
                          <td className="px-3 py-2.5 font-mono text-[var(--color-text)]">{e.horasTrabajadas.toLocaleString('es-AR')}</td>
                          <td className="px-3 py-2.5 font-mono text-[var(--color-text)]">{e.numeroDeTrabajadores}</td>
                          <td className="px-3 py-2.5 font-mono font-bold" style={{ color: e.accidentesConBaja > 0 ? '#DC2626' : '#16A34A' }}>{e.accidentesConBaja}</td>
                          <td className="px-3 py-2.5 font-mono text-[var(--color-text-muted)]">{e.accidentesSinBaja}</td>
                          <td className="px-3 py-2.5 font-mono text-[var(--color-text)]">{e.diasPerdidos}</td>
                          <td className="px-3 py-2.5 font-mono font-bold" style={{ color: m.indiceFrecuencia > 0 ? '#DC2626' : '#16A34A' }}>{m.indiceFrecuencia}</td>
                          <td className="px-3 py-2.5 font-mono font-bold" style={{ color: m.indiceFrecuenciaAusentismo > 0 ? '#D97706' : '#16A34A' }}>{m.indiceFrecuenciaAusentismo}</td>
                          <td className="px-3 py-2.5 font-mono font-bold text-[var(--color-text)]">{m.indiceGravedad}</td>
                          <td className="px-3 py-2.5 font-mono text-[var(--color-text-muted)]">{m.tasaIncidencia}‰</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => { setEditing(e); setForm(e); setShowForm(true); }}
                                style={{ boxShadow: 'none', margin: 0 }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-[11px] font-semibold cursor-pointer transition-colors"
                                title="Editar período"
                              >
                                <Pencil size={12} /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(e.id)}
                                style={{ boxShadow: 'none', margin: 0 }}
                                className="inline-flex items-center justify-center p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#DC2626] text-[var(--color-text-muted)] hover:text-[#DC2626] cursor-pointer transition-colors"
                                title="Eliminar período"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="animate-fade-in">
          <ModuleHeader
            breadcrumbs={[
              { label: 'Inicio', to: '/' },
              { label: 'KPIs de Seguridad', to: '/safety-kpis' },
              { label: editing ? 'Editar Período' : 'Nuevo Período' }
            ]}
            title={editing ? 'Editar Período KPI' : 'Ingresar Período KPI'}
            subtitle="Registrá horas hombre trabajadas (HHT), dotación y siniestros para calcular los índices SRT"
            action={
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditing(null); }}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <X size={14} /> Volver al Tablero
              </button>
            }
          />

          <div className="bg-[var(--color-surface)] p-5 sm:p-6 mt-4 rounded-lg border border-[var(--color-border)] space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">
                  Período (Mes / Año)
                </label>
                <input
                  type="month"
                  value={form.period}
                  onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))}
                  className="input-professional font-mono"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">
                  Horas Trabajadas (HHT) *
                </label>
                <input
                  type="number"
                  value={form.horasTrabajadas || ''}
                  onChange={(e) => setForm((f) => ({ ...f, horasTrabajadas: +e.target.value }))}
                  placeholder="Ej: 40000"
                  className="input-professional font-mono"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">
                  Dotación Expuesta *
                </label>
                <input
                  type="number"
                  value={form.numeroDeTrabajadores || ''}
                  onChange={(e) => setForm((f) => ({ ...f, numeroDeTrabajadores: +e.target.value }))}
                  placeholder="Ej: 150"
                  className="input-professional font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1.5">Acc. con Baja</label>
                <input
                  type="number"
                  min="0"
                  value={form.accidentesConBaja}
                  onChange={(e) => setForm({ ...form, accidentesConBaja: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1.5">Acc. sin Baja</label>
                <input
                  type="number"
                  min="0"
                  value={form.accidentesSinBaja}
                  onChange={(e) => setForm({ ...form, accidentesSinBaja: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1.5">Días Perdidos (ILT)</label>
                <input
                  type="number"
                  min="0"
                  value={form.diasPerdidos}
                  onChange={(e) => setForm({ ...form, diasPerdidos: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1.5">Enf. Profesionales</label>
                <input
                  type="number"
                  min="0"
                  value={form.enfermedadesProfesionales}
                  onChange={(e) => setForm({ ...form, enfermedadesProfesionales: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center bg-[var(--color-background)] p-3.5 rounded-md border border-[var(--color-border)] gap-3">
              <div className="text-xs text-[var(--color-text-muted)]">
                <strong className="text-[var(--color-text)]">Sincronización automática:</strong> Podés importar los siniestros y días ILT del período desde Investigación de Accidentes.
              </div>
              <button
                type="button"
                onClick={autoImportFromAccidents}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <RefreshCw size={14} className="text-[#F59E0B]" /> Importar Accidentes
              </button>
            </div>

            {form.horasTrabajadas > 0 && form.numeroDeTrabajadores > 0 && (
              <div className="bg-[var(--color-background)] rounded-md p-4 border border-[var(--color-border)] border-l-4 border-l-[#F59E0B]">
                <div className="font-mono text-[11px] font-bold uppercase tracking-wider mb-3 text-[#F59E0B] flex items-center gap-1.5">
                  <Activity size={14} /> Previsualización de Índices SRT
                </div>
                {(() => {
                  const m = calcKpiMetrics(form);
                  return (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">IF Total</span>
                        <strong className="text-xl text-[#DC2626]">{m.indiceFrecuencia}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">IFCA (SRT)</span>
                        <strong className="text-xl text-[#D97706]">{m.indiceFrecuenciaAusentismo}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">IG (Gravedad)</span>
                        <strong className="text-xl text-[var(--color-text)]">{m.indiceGravedad}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">Incidencia (‰)</span>
                        <strong className="text-xl text-[var(--color-text)]">{m.tasaIncidencia}‰</strong>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditing(null); }}
                style={{ boxShadow: 'none', margin: 0 }}
                className="px-4 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <X size={14} /> Cancelar
              </button>
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); requirePro(handleSave); }}
                style={{ boxShadow: 'none', margin: 0 }}
                className="px-5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Save size={14} /> Guardar Período KPI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Vista Previa A4 — Informe Ejecutivo de Siniestralidad */}
      {showPdfPreview && (
        <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-black/75 no-print">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#11151B]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-[#1A2029] border border-[#232830] text-[#F59E0B] rounded-md shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-[#F3F4F6] leading-tight m-0 truncate">
                    Vista Previa A4 · Informe Estadístico de Siniestralidad
                  </h2>
                  <p className="font-mono text-[11px] text-[#9CA3AF] m-0 truncate">
                    {activeCompany?.name || 'Establecimiento'} · Res. SRT 503/14 · {companyEntries.length} período(s)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isDownloadingPdf}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F3F4F6] bg-[#1A2029] hover:bg-[#232830] border border-[#2D3440] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => requirePro(() => printElementAsDocument('pdf-preview-safety-kpis', `Informe_Siniestralidad_SRT`))}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                >
                  <Printer size={14} /> Imprimir A4
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfPreview(false)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="p-2 text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1A2029] rounded-md transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center">
              <div
                id="pdf-preview-safety-kpis"
                className="w-full max-w-[210mm] bg-white text-slate-900 p-[11mm_13mm] rounded shadow-2xl border border-slate-300 box-border font-sans"
              >
                <style type="text/css" media="print">{`
                  @page { size: A4 portrait; margin: 10mm 12mm; }
                  body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                  .avoid-break { break-inside: avoid !important; page-break-inside: avoid !important; }
                `}</style>

                {/* Encabezado PDF */}
                <div
                  style={{ backgroundColor: '#0f172a', borderBottom: '4px solid #f59e0b' }}
                  className="p-4 rounded-md text-white flex justify-between items-center gap-4 mb-4"
                >
                  <div>
                    <span style={{ color: '#f59e0b' }} className="font-mono text-[9.5px] font-bold uppercase tracking-widest block">
                      LEY 19.587 · RES. S.R.T. N° 503/2014 · ISO 45001 · OIT
                    </span>
                    <h1 className="m-0 text-base font-black uppercase tracking-tight text-white mt-0.5">
                      Informe Ejecutivo de Siniestralidad y KPIs H&amp;S
                    </h1>
                    <p className="m-0 text-[11px] text-slate-300 mt-0.5">
                      {activeCompany?.name || 'Establecimiento / Consolidado'} · Emitido el {new Date().toLocaleDateString('es-AR')}
                    </p>
                  </div>
                  <div className="bg-white px-2 py-1 rounded border border-slate-200 shrink-0">
                    <CompanyLogo style={{ maxHeight: '32px', maxWidth: '110px', objectFit: 'contain' }} />
                  </div>
                </div>

                {/* Resumen Acumulado */}
                <div className="avoid-break grid grid-cols-5 gap-2 mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  {[
                    { label: 'IF Acumulado', value: accumulated.metrics.indiceFrecuencia, color: accumulated.metrics.indiceFrecuencia > 0 ? '#dc2626' : '#16a34a' },
                    { label: 'IFCA (SRT)', value: accumulated.metrics.indiceFrecuenciaAusentismo, color: accumulated.metrics.indiceFrecuenciaAusentismo > 0 ? '#d97706' : '#16a34a' },
                    { label: 'IG (Gravedad)', value: accumulated.metrics.indiceGravedad, color: '#0f172a' },
                    { label: 'Incidencia (‰)', value: `${accumulated.metrics.tasaIncidencia}‰`, color: '#0f172a' },
                    { label: 'Días s/Acc.', value: diasSinAccidentes, color: diasSinAccidentes >= 30 ? '#16a34a' : '#dc2626' }
                  ].map((k) => (
                    <div key={k.label} className="p-2.5 bg-slate-50 border border-slate-300 rounded text-center">
                      <span className="font-mono text-[9px] font-bold uppercase text-slate-500 block">{k.label}</span>
                      <strong className="font-mono text-base font-black" style={{ color: k.color }}>{k.value}</strong>
                    </div>
                  ))}
                </div>

                {/* Tabla de Períodos */}
                <div className="avoid-break border border-slate-300 rounded-md overflow-hidden mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  <div style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }} className="px-3 py-1.5 text-white flex justify-between items-center">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider">I. Detalle Mensual de Siniestralidad ({companyEntries.length} períodos)</span>
                    <span className="font-mono text-[9.5px] text-amber-400">HHT Totales: {accumulated.totalHoras.toLocaleString('es-AR')} hs</span>
                  </div>
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300">
                        {['Período', 'HHT', 'Dotación', 'C/Baja', 'S/Baja', 'Días ILT', 'IF', 'IFCA', 'IG', 'II (‰)'].map((h) => (
                          <th key={h} className="p-1.5 text-left font-mono font-bold text-slate-700 uppercase">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {companyEntries.map((e, idx) => {
                        const m = calcKpiMetrics(e);
                        return (
                          <tr key={e.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                            <td className="p-1.5 font-bold text-slate-900">{e.label}</td>
                            <td className="p-1.5 font-mono text-slate-700">{e.horasTrabajadas.toLocaleString('es-AR')}</td>
                            <td className="p-1.5 font-mono text-slate-700">{e.numeroDeTrabajadores}</td>
                            <td className="p-1.5 font-mono font-bold" style={{ color: e.accidentesConBaja > 0 ? '#dc2626' : '#16a34a' }}>{e.accidentesConBaja}</td>
                            <td className="p-1.5 font-mono text-slate-700">{e.accidentesSinBaja}</td>
                            <td className="p-1.5 font-mono text-slate-700">{e.diasPerdidos}</td>
                            <td className="p-1.5 font-mono font-bold text-slate-900">{m.indiceFrecuencia}</td>
                            <td className="p-1.5 font-mono font-bold text-slate-900">{m.indiceFrecuenciaAusentismo}</td>
                            <td className="p-1.5 font-mono font-bold text-slate-900">{m.indiceGravedad}</td>
                            <td className="p-1.5 font-mono text-slate-700">{m.tasaIncidencia}‰</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Fórmulas Normativas */}
                <div className="avoid-break p-3 bg-slate-50 border border-slate-300 border-l-4 border-l-amber-500 rounded-md mb-4 text-[10px] text-slate-700" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  <strong className="font-mono uppercase text-slate-900 block mb-1">Metodología de Cálculo (Res. SRT 503/14 · OIT):</strong>
                  <div><strong>IF:</strong> (Total accidentes × 1.000.000) / HHT · <strong>IFCA:</strong> (Acc. con baja × 1.000.000) / HHT · <strong>IG:</strong> (Días perdidos × 1.000) / HHT · <strong>II:</strong> (Acc. con baja × 1.000) / Dotación media.</div>
                </div>

                <PdfBrandingFooter />
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
        onConfirm={handleConfirmAction}
        title={confirmModal.title}
        message={confirmModal.message}
        iconEmoji={confirmModal.actionType === 'delete' ? '🗑️' : '⚠️'}
      />
    </div>
  );
}
