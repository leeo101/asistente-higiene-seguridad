import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  TriangleAlert,
  ShieldCheck,
  Flame,
  Zap,
  Leaf,
  Activity,
  Brain,
  Wrench,
  Share2,
  Printer,
  Eye,
  FileText,
  X,
  Download,
  Copy,
  Layers,
} from 'lucide-react';
import RiskMatrixPdfGenerator from '../components/RiskMatrixPdfGenerator';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import ShareModal from '../components/ShareModal';
import { usePaywall } from '../hooks/usePaywall';
import { safeSetLocalStorage, safeGetLocalStorage } from '../utils/storageHelper';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getCountryNormativa } from '../data/legislationData';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormDocument,
  ModuleFormSection,
  ModuleActionBar,
} from '../components/module';
import IpercRiskMatrix5x5, { IpercItem } from '../components/IpercRiskMatrix5x5';
import {
  RiskMatrixRow,
  ControlHierarchy,
  PROBABILITY_SCALE,
  SEVERITY_SCALE,
  CONTROL_HIERARCHY_OPTIONS,
  RISK_LEGEND_5X5,
  getRiskLevel5x5,
  summarizeRiskRows,
} from '../utils/riskMatrixUtils';

const HAZARD_TYPES = [
  { value: '', label: 'Seleccionar...', icon: null, color: 'var(--color-text-muted)' },
  { value: 'Físico', label: 'Físico', icon: <Zap size={12} />, color: '#3b82f6' },
  { value: 'Químico', label: 'Químico', icon: <Flame size={12} />, color: '#f59e0b' },
  { value: 'Biológico', label: 'Biológico', icon: <Leaf size={12} />, color: '#10b981' },
  { value: 'Ergonómico', label: 'Ergonómico', icon: <Activity size={12} />, color: '#8b5cf6' },
  { value: 'Psicosocial', label: 'Psicosocial', icon: <Brain size={12} />, color: '#ec4899' },
  { value: 'Mecánico', label: 'Mecánico', icon: <Wrench size={12} />, color: '#6366f1' },
  { value: 'Eléctrico', label: 'Eléctrico', icon: <Zap size={12} />, color: '#f97316' },
  { value: 'Locativo / Caídas', label: 'Locativo / Caídas', icon: <TriangleAlert size={12} />, color: '#eab308' },
  { value: 'Incendio / Explosión', label: 'Incendio / Explosión', icon: <Flame size={12} />, color: '#dc2626' },
];

const emptyRow = (): RiskMatrixRow => ({
  id: Date.now() + Math.random(),
  task: '',
  hazardType: '',
  hazard: '',
  probableEffect: '',
  exposedCount: 1,
  probability: 2,
  severity: 2,
  controls: '',
});

const isRowBlank = (r: RiskMatrixRow) =>
  !r.task.trim() && !r.hazard.trim() && !r.probableEffect.trim() && !r.controls.trim() && !r.hazardType;

export default function RiskMatrix(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { syncCollection } = useSync();
  const { activeCompany } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();

  let userCountry = 'argentina';
  try {
    const savedData = localStorage.getItem('personalData');
    if (savedData && !savedData.startsWith('data:')) {
      userCountry = JSON.parse(savedData).country || 'argentina';
    }
  } catch {}
  const countryNorms = getCountryNormativa(userCountry);

  useDocumentTitle('Matriz de Riesgos IPERC 5x5');

  const [projectData, setProjectData] = useState<{
    id?: number | string;
    createdAt?: string;
    name: string;
    location: string;
    date: string;
    responsable: string;
  }>({
    name: '',
    location: '',
    date: new Date().toISOString().split('T')[0],
    responsable: '',
  });
  const [rows, setRows] = useState<RiskMatrixRow[]>([emptyRow()]);
  const [showShare, setShowShare] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    if (location.state?.editData) {
      const data = location.state.editData;
      setProjectData({
        id: data.id,
        createdAt: data.createdAt,
        name: data.name || '',
        location: data.location || '',
        date: data.date || new Date().toISOString().split('T')[0],
        responsable: data.responsable || '',
      });
      if (data.rows && data.rows.length > 0) {
        setRows(data.rows);
      }
    } else {
      let defaultResp = '';
      try {
        const saved = localStorage.getItem('personalData');
        if (saved && !saved.startsWith('data:')) {
          const p = JSON.parse(saved);
          defaultResp = p.name || '';
        }
      } catch {}

      setProjectData((prev) => ({
        ...prev,
        name: prev.name || activeCompany?.name || '',
        location: prev.location || (activeCompany as any)?.address || '',
        responsable: prev.responsable || defaultResp,
      }));
    }
  }, [location.state, activeCompany]);

  const addRow = () => setRows((prev) => [...prev, emptyRow()]);

  const duplicateRow = (row: RiskMatrixRow) => {
    setRows((prev) => [
      ...prev,
      {
        ...row,
        id: Date.now() + Math.random(),
      },
    ]);
    toast.success('Fila duplicada');
  };

  const removeRow = (id: number | string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      return next.length > 0 ? next : [emptyRow()];
    });
  };

  const updateRow = <K extends keyof RiskMatrixRow>(
    id: number | string,
    field: K,
    value: RiskMatrixRow[K]
  ) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleIpercEvaluated = (item: IpercItem) => {
    const ctrlInfo = CONTROL_HIERARCHY_OPTIONS.find((c) => c.id === item.controlHierarchy);
    const controlsText = item.controlDescription
      ? ctrlInfo
        ? `[${ctrlInfo.shortLabel}] ${item.controlDescription}`
        : item.controlDescription
      : ctrlInfo
        ? `[${ctrlInfo.shortLabel}]`
        : '';

    const newRow: RiskMatrixRow = {
      id: Date.now() + Math.random(),
      task: item.taskName,
      hazardType: item.hazardCategory,
      hazard: item.hazardDescription,
      probableEffect: item.consequenceDescription,
      exposedCount: item.exposedCount || 1,
      initialProbability: item.initialProb,
      initialSeverity: item.initialSev,
      probability: item.residualProb,
      severity: item.residualSev,
      controlHierarchy: item.controlHierarchy,
      controls: controlsText,
    };

    setRows((prev) => {
      if (prev.length === 1 && isRowBlank(prev[0])) {
        return [newRow];
      }
      return [...prev, newRow];
    });
  };

  const handleSave = async () => {
    if (!projectData.name.trim()) {
      toast.error('Ingresá el nombre de la obra / proyecto.');
      return;
    }
    const activeRowsToSave = rows.filter((r) => r.task.trim() || r.hazard.trim());
    if (activeRowsToSave.length === 0) {
      toast.error('Agregá al menos una evaluación con contenido.');
      return;
    }
    const entryId = projectData.id || Date.now();
    const entry = {
      id: entryId,
      ...projectData,
      ...(activeCompany ? { companyId: activeCompany.id, companyName: activeCompany.name } : {}),
      rows: activeRowsToSave,
      scale: '5x5',
      createdAt: projectData.createdAt || new Date().toISOString(),
    };
    const history: any[] = safeGetLocalStorage<any[]>('risk_matrix_history', []);

    let updated;
    if (projectData.id) {
      const exists = history.some((h: any) => h.id === entryId);
      updated = exists
        ? history.map((h: any) => (h.id === entryId ? entry : h))
        : [entry, ...history];
    } else {
      updated = [entry, ...history];
    }
    safeSetLocalStorage('risk_matrix_history', JSON.stringify(updated));
    safeSetLocalStorage('current_risk_matrix', JSON.stringify(entry));
    try {
      await syncCollection('risk_matrix_history', updated);
    } catch (syncErr) {
      console.warn('SyncCollection warning:', syncErr);
    }
    toast.success('Matriz de Riesgos guardada');
    navigate('/risk-matrix-report');
  };

  const handleDirectDownloadPdf = async (elementId: string) => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    const toastId = toast.loading('Generando PDF apaisado A4...');
    try {
      const safeName = (projectData.name || 'Riesgos').replace(/[^\w\-]+/g, '_');
      const fileName = `Matriz_IPERC_${safeName}.pdf`;
      const blob = await generatePdfBlob(elementId, true);
      if (!blob) {
        toast.error('No se pudo generar el PDF. Probá con Imprimir / PDF.', { id: toastId });
        return;
      }
      await deliverPdfBlob(blob, fileName, {
        title: `Matriz de Riesgos IPERC – ${projectData.name || 'Proyecto'}`,
      });
      toast.success('PDF listo', { id: toastId });
    } catch (err) {
      console.error('Error descargando PDF Matriz:', err);
      toast.error('Error al generar el PDF', { id: toastId });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const activeRows = rows.filter((r) => r.task.trim() || r.hazard.trim() || r.hazardType);
  const summary = summarizeRiskRows(activeRows);

  const pdfPayload = {
    id: projectData.id || Date.now(),
    ...projectData,
    rows: activeRows.length > 0 ? activeRows : rows,
    createdAt: projectData.createdAt || new Date().toISOString(),
  };

  return (
    <ModuleFormLayout>
      <ShareModal
        isOpen={showShare}
        open={showShare}
        onClose={() => setShowShare(false)}
        title={`Matriz de Riesgos – ${projectData.name || 'Proyecto'}`}
        text={`📋 Matriz de Riesgos IPERC 5×5\n🏗️ Proyecto: ${projectData.name}\n📍 Ubicación: ${projectData.location || '-'}\n👷 Responsable: ${projectData.responsable || '-'}\n📊 Evaluaciones: ${summary.total} (Críticos: ${summary.critico} · Altos: ${summary.alto} · Medios: ${summary.medio} · Bajos: ${summary.bajo})\n\nGenerado con Asistente HYS`}
        rawMessage={`📋 Matriz de Riesgos IPERC 5×5\n🏗️ Proyecto: ${projectData.name}\n📍 Ubicación: ${projectData.location || '-'}\n👷 Responsable: ${projectData.responsable || '-'}\n📊 Evaluaciones: ${summary.total} (Críticos: ${summary.critico} · Altos: ${summary.alto} · Medios: ${summary.medio} · Bajos: ${summary.bajo})\n\nGenerado con Asistente HYS`}
        elementIdToPrint="risk-matrix-form-print"
        fileName={`Matriz_IPERC_${(projectData.name || 'Riesgos').replace(/\s+/g, '_')}.pdf`}
      />

      <ModuleFormToolbar
        title="Matriz de Riesgos (IPERC 5×5)"
        subtitle={`${countryNorms.general} · ISO 45001 / IRAM 3800`}
        icon={<TriangleAlert size={30} color="#ffffff" />}
      />

      <ModuleFormDocument>
        {/* ─── 1. DATOS DEL PROYECTO ─── */}
        <ModuleFormSection title="Datos del Proyecto" icon={<ShieldCheck size={20} />}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {[
              { label: 'OBRA / PROYECTO', key: 'name' as const, placeholder: 'Ej: Planta Norte — Nave 2' },
              { label: 'UBICACIÓN / SECTOR', key: 'location' as const, placeholder: 'Ej: Parque Industrial Pilar' },
              { label: 'RESPONSABLE HYS', key: 'responsable' as const, placeholder: 'Profesional actuante' },
            ].map((f) => (
              <div
                key={f.key}
                className="bg-[var(--color-surface)] rounded-2xl p-4 border border-[var(--color-border)] shadow-sm"
              >
                <label className="text-[0.65rem] font-black text-indigo-500 uppercase tracking-widest block mb-1.5">
                  {f.label}
                </label>
                <input
                  type="text"
                  value={projectData[f.key]}
                  onChange={(e) => setProjectData({ ...projectData, [f.key]: e.target.value })}
                  placeholder={f.placeholder}
                  className="m-0 border-none bg-transparent font-bold text-base sm:text-sm text-[var(--color-text)] outline-none w-full"
                />
              </div>
            ))}
            <div className="bg-[var(--color-surface)] rounded-2xl p-4 border border-[var(--color-border)] shadow-sm">
              <label className="text-[0.65rem] font-black text-indigo-500 uppercase tracking-widest block mb-1.5">
                FECHA DE RELEVAMIENTO
              </label>
              <input
                type="date"
                value={projectData.date}
                onChange={(e) => setProjectData({ ...projectData, date: e.target.value })}
                className="m-0 border-none bg-transparent font-bold text-base sm:text-sm text-[var(--color-text)] outline-none w-full"
              />
            </div>
          </div>
        </ModuleFormSection>

        {/* ─── 2. EVALUADOR TÁCTIL IPERC 5×5 ─── */}
        <ModuleFormSection title="Evaluador Interactivo IPERC 5×5 (ISO 45001)" icon={<TriangleAlert size={20} />}>
          <div className="mb-4">
            <IpercRiskMatrix5x5 onItemEvaluated={handleIpercEvaluated} />
          </div>
        </ModuleFormSection>

        {/* ─── 3. RESUMEN KPI Y MAPA DE CALOR CONSOLIDADO 5×5 ─── */}
        <ModuleFormSection title="Resumen y Mapa de Calor Consolidado" icon={<Activity size={20} />}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-4 items-stretch">
            {/* KPIs 2x2 compacto en móvil, 2x2 en desktop */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3 content-start">
              {[
                { label: 'Bajos (1–4)', count: summary.bajo, bg: '#dcfce7', color: '#15803d', border: '#86efac' },
                { label: 'Medios (5–9)', count: summary.medio, bg: '#fef9c3', color: '#a16207', border: '#fde047' },
                { label: 'Altos (10–16)', count: summary.alto, bg: '#ffedd5', color: '#c2410c', border: '#fdba74' },
                { label: 'Críticos (17–25)', count: summary.critico, bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' },
              ].map((s) => (
                <div
                  key={s.label}
                  style={{ background: s.bg, border: `2px solid ${s.border}` }}
                  className="rounded-2xl p-4 text-center shadow-sm flex flex-col justify-center"
                >
                  <div style={{ color: s.color }} className="text-3xl sm:text-4xl font-black leading-none">
                    {s.count}
                  </div>
                  <div
                    style={{ color: s.color }}
                    className="text-[0.68rem] font-extrabold uppercase tracking-wider mt-1.5"
                  >
                    {s.label}
                  </div>
                </div>
              ))}
              <div className="col-span-2 rounded-xl px-4 py-2.5 bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Total de Riesgos Evaluados
                </span>
                <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                  {summary.total}
                </span>
              </div>
            </div>

            {/* Mapa de calor consolidado 5x5 (0% overflow en celular) */}
            <div className="lg:col-span-7 bg-[var(--color-surface)] rounded-2xl p-4 sm:p-5 border border-[var(--color-border)] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="m-0 text-xs sm:text-sm font-black text-[var(--color-text)] uppercase tracking-wider">
                  Distribución de Riesgos (P × S)
                </h3>
                <span className="text-[0.65rem] font-bold text-[var(--color-text-muted)]">
                  Cantidad de tareas por cuadrante
                </span>
              </div>

              <div className="flex flex-col gap-1">
                {/* Encabezado S1..S5 */}
                <div className="grid grid-cols-[2.2rem_repeat(5,minmax(0,1fr))] gap-1 text-center">
                  <div className="text-[0.6rem] font-black text-[var(--color-text-muted)] flex items-center justify-center">
                    P\S
                  </div>
                  {SEVERITY_SCALE.map((s) => (
                    <div key={s.level} className="text-[0.65rem] font-black text-[var(--color-text-muted)] py-0.5">
                      {s.short}
                    </div>
                  ))}
                </div>

                {/* Filas P5..P1 */}
                {[5, 4, 3, 2, 1].map((p) => (
                  <div
                    key={p}
                    className="grid grid-cols-[2.2rem_repeat(5,minmax(0,1fr))] gap-1 items-center"
                  >
                    <div className="text-[0.65rem] font-black text-[var(--color-text-muted)] text-center">
                      P{p}
                    </div>
                    {[1, 2, 3, 4, 5].map((s) => {
                      const count = activeRows.filter(
                        (r) => Math.round(r.probability) === p && Math.round(r.severity) === s
                      ).length;
                      const lvl = getRiskLevel5x5(p, s);
                      return (
                        <div
                          key={`${p}-${s}`}
                          title={`P${p} × S${s} = ${lvl.score} (${lvl.label}): ${count} riesgo(s)`}
                          style={{
                            background: count > 0 ? lvl.cellBg : lvl.bg,
                            border: count > 0 ? `2px solid ${lvl.color}` : `1px dashed ${lvl.border}`,
                            color: count > 0 ? lvl.cellText : lvl.color,
                            opacity: count > 0 ? 1 : 0.6,
                          }}
                          className="h-9 sm:h-10 rounded-lg flex items-center justify-center font-black text-sm transition-all"
                        >
                          {count > 0 ? count : <span className="text-[0.6rem] opacity-60">{lvl.score}</span>}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ModuleFormSection>

        {/* ─── 4. LISTADO DETALLADO DE EVALUACIONES ─── */}
        <ModuleFormSection title={`Evaluaciones de Riesgo (${rows.length})`} icon={<Brain size={20} />}>
          <div className="flex flex-col gap-4 mb-5">
            {rows.map((row, idx) => {
              const level = getRiskLevel5x5(row.probability, row.severity);
              const initialLevel =
                row.initialProbability && row.initialSeverity
                  ? getRiskLevel5x5(row.initialProbability, row.initialSeverity)
                  : null;
              const hazardInfo = HAZARD_TYPES.find((h) => h.value === row.hazardType) || HAZARD_TYPES[0];

              return (
                <div
                  key={row.id}
                  style={{ borderColor: level.border }}
                  className="bg-[var(--color-surface)] rounded-2xl p-4 sm:p-5 border-2 shadow-sm relative"
                >
                  {/* Cabecera de la tarjeta */}
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-4 pb-3 border-b border-[var(--color-border)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-[var(--color-background)] text-[var(--color-text-muted)] rounded-lg px-2.5 py-1 font-black text-xs border border-[var(--color-border)]">
                        #{idx + 1}
                      </span>
                      <span
                        style={{
                          background: level.bg,
                          color: level.color,
                          border: `1.5px solid ${level.border}`,
                        }}
                        className="rounded-full px-3 py-1 font-black text-xs"
                      >
                        {level.label} · {level.score}
                      </span>
                      {initialLevel && (
                        <span className="text-[0.68rem] font-bold text-[var(--color-text-muted)] bg-[var(--color-background)] px-2.5 py-1 rounded-full border border-[var(--color-border)]">
                          Inicial: {initialLevel.score} → Residual: {level.score}
                        </span>
                      )}
                      {row.hazardType && (
                        <span
                          style={{
                            background: hazardInfo.color + '18',
                            color: hazardInfo.color,
                            border: `1.5px solid ${hazardInfo.color}40`,
                          }}
                          className="rounded-full px-2.5 py-1 font-extrabold text-[0.7rem] flex items-center gap-1"
                        >
                          {hazardInfo.icon} {row.hazardType}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => duplicateRow(row)}
                        className="p-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-indigo-500 cursor-pointer flex"
                        title="Duplicar evaluación"
                      >
                        <Copy size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        className="p-2 rounded-lg border-none bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25 cursor-pointer flex"
                        title="Eliminar evaluación"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Campos descriptivos (responsive 1 -> 2 -> 4 cols) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                    <div>
                      <label className={labelStyle}>Tarea / Proceso</label>
                      <textarea
                        value={row.task}
                        onChange={(e) => updateRow(row.id, 'task', e.target.value)}
                        placeholder="Describa la tarea o proceso..."
                        className={textareaStyle}
                      />
                    </div>
                    <div>
                      <label className={labelStyle}>Tipo de Peligro</label>
                      <select
                        value={row.hazardType}
                        onChange={(e) => updateRow(row.id, 'hazardType', e.target.value)}
                        className={selectStyle}
                      >
                        {HAZARD_TYPES.map((h) => (
                          <option key={h.value} value={h.value}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                      <div className="mt-2.5">
                        <label className={labelStyle}>Expuestos</label>
                        <input
                          type="number"
                          value={row.exposedCount}
                          min={0}
                          onChange={(e) =>
                            updateRow(row.id, 'exposedCount', Math.max(0, parseInt(e.target.value, 10) || 0))
                          }
                          className={`${selectStyle} text-center font-bold`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelStyle}>Peligro / Riesgo Identificado</label>
                      <textarea
                        value={row.hazard}
                        onChange={(e) => updateRow(row.id, 'hazard', e.target.value)}
                        placeholder="¿Qué puede causar daño?"
                        className={textareaStyle}
                      />
                    </div>
                    <div>
                      <label className={labelStyle}>Efecto / Consecuencia Probable</label>
                      <textarea
                        value={row.probableEffect}
                        onChange={(e) => updateRow(row.id, 'probableEffect', e.target.value)}
                        placeholder="Ej: Laceración, Hipoacusia, Fractura..."
                        className={textareaStyle}
                      />
                    </div>
                  </div>

                  {/* Valoración P (1–5), S (1–5), Jerarquía y Controles */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-3 border-t border-[var(--color-border)]">
                    <div className="lg:col-span-4">
                      <label className={labelStyle}>Probabilidad (P: 1–5)</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {PROBABILITY_SCALE.map((p) => {
                          const active = Math.round(row.probability) === p.level;
                          return (
                            <button
                              key={p.level}
                              type="button"
                              onClick={() => updateRow(row.id, 'probability', p.level)}
                              style={{
                                background: active ? '#4f46e5' : 'var(--color-background)',
                                borderColor: active ? '#4f46e5' : 'var(--color-border)',
                                color: active ? '#ffffff' : 'var(--color-text-muted)',
                              }}
                              className="py-2 px-1 rounded-xl border-2 font-black cursor-pointer flex flex-col items-center gap-0.5 transition-all"
                              title={`${p.level}. ${p.full}: ${p.desc}`}
                            >
                              <span className="text-sm leading-none">{p.level}</span>
                              <span className="text-[0.55rem] font-bold leading-tight truncate max-w-full">
                                {p.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-4">
                      <label className={labelStyle}>Severidad (S: 1–5)</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {SEVERITY_SCALE.map((s) => {
                          const active = Math.round(row.severity) === s.level;
                          return (
                            <button
                              key={s.level}
                              type="button"
                              onClick={() => updateRow(row.id, 'severity', s.level)}
                              style={{
                                background: active ? '#ea580c' : 'var(--color-background)',
                                borderColor: active ? '#ea580c' : 'var(--color-border)',
                                color: active ? '#ffffff' : 'var(--color-text-muted)',
                              }}
                              className="py-2 px-1 rounded-xl border-2 font-black cursor-pointer flex flex-col items-center gap-0.5 transition-all"
                              title={`${s.level}. ${s.full}: ${s.desc}`}
                            >
                              <span className="text-sm leading-none">{s.level}</span>
                              <span className="text-[0.55rem] font-bold leading-tight truncate max-w-full">
                                {s.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-4">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[0.65rem] font-black text-[var(--color-text-muted)] uppercase tracking-widest m-0 flex items-center gap-1">
                          <Layers size={11} /> Medidas de Control
                        </label>
                        <select
                          value={row.controlHierarchy || ''}
                          onChange={(e) =>
                            updateRow(
                              row.id,
                              'controlHierarchy',
                              (e.target.value || undefined) as ControlHierarchy | undefined
                            )
                          }
                          className="text-[0.65rem] font-bold px-2 py-0.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] outline-none"
                        >
                          <option value="">Jerarquía...</option>
                          {CONTROL_HIERARCHY_OPTIONS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        value={row.controls}
                        onChange={(e) => updateRow(row.id, 'controls', e.target.value)}
                        placeholder="EPP, ingeniería, capacitación, procedimientos..."
                        className={textareaStyle}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addRow}
            className="w-full py-3.5 px-4 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-[var(--color-background)] text-[var(--color-text-muted)] hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 font-extrabold text-sm cursor-pointer mb-4 transition-all"
          >
            <Plus size={18} /> AGREGAR FILA MANUAL
          </button>
        </ModuleFormSection>

        {/* ─── 5. LEYENDA ISO 45001 5×5 ─── */}
        <ModuleFormSection title="Criterio de Valoración IPERC 5×5" icon={<Leaf size={20} />}>
          <div className="bg-[var(--color-background)] rounded-2xl p-4 border border-[var(--color-border)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {RISK_LEGEND_5X5.map((l) => (
                <div
                  key={l.key}
                  style={{ background: l.bg, borderColor: l.border }}
                  className="p-3 rounded-xl border flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <strong style={{ color: l.color }} className="text-xs font-black uppercase">
                      {l.label}
                    </strong>
                    <span style={{ color: l.color }} className="text-xs font-black">
                      {l.range}
                    </span>
                  </div>
                  <span className="text-[0.72rem] text-slate-700 leading-snug">{l.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </ModuleFormSection>
      </ModuleFormDocument>

      <ModuleActionBar
        actions={[
          { id: 'cancel', label: 'VOLVER', icon: <ArrowLeft size={18} />, variant: 'secondary', onClick: () => navigate(-1) },
          { id: 'preview', label: 'PREVIA A4', icon: <Eye size={18} />, variant: 'info', onClick: () => setPreviewModalOpen(true) },
          {
            id: 'pdf',
            label: downloadingPdf ? 'GENERANDO...' : 'DESCARGAR PDF',
            icon: <Download size={18} />,
            variant: 'secondary',
            onClick: () => requirePro(() => handleDirectDownloadPdf('risk-matrix-form-print')),
          },
          {
            id: 'print',
            label: 'IMPRIMIR',
            icon: <Printer size={18} />,
            variant: 'secondary',
            onClick: () => requirePro(() => printElementAsDocument('risk-matrix-form-print', 'Matriz de Riesgos IPERC', true)),
          },
          { id: 'share', label: 'COMPARTIR', icon: <Share2 size={18} />, variant: 'info', onClick: () => requirePro(() => setShowShare(true)) },
          {
            id: 'save',
            label: 'GUARDAR MATRIZ',
            icon: <Save size={18} />,
            variant: 'primary',
            onClick: (e) => {
              e.preventDefault();
              requirePro(handleSave);
            },
          },
        ]}
      />

      {/* ─── MODAL DE PREVISUALIZACIÓN A4 APAISADA ─── */}
      {previewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[1140px] h-[92dvh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-slate-700/80 bg-slate-800/90 select-none">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-white leading-tight truncate m-0">
                    Vista Previa A4 • Matriz IPERC 5×5
                  </h2>
                  <p className="text-[0.7rem] text-slate-400 truncate m-0">
                    {projectData.name || 'Sin Título'} • Formato Apaisado (Landscape) A4
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => requirePro(() => handleDirectDownloadPdf('risk-matrix-preview-modal'))}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg border-none transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Download size={14} /> {downloadingPdf ? 'Generando...' : 'Descargar PDF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requirePro(() =>
                      printElementAsDocument('risk-matrix-preview-modal', 'Matriz de Riesgos IPERC', true)
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-lg border-none transition-colors cursor-pointer"
                >
                  <Printer size={14} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg border-none bg-transparent transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-950/70">
              <div className="mx-auto w-full min-w-[780px] max-w-[297mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                <RiskMatrixPdfGenerator data={pdfPayload} customId="risk-matrix-preview-modal" />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-2.5 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span className="truncate">Metodología IPERC 5×5 • ISO 45001 / IRAM 3800</span>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="px-3 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors cursor-pointer border-none bg-transparent"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contenedor Offscreen para Impresión Directa, Descarga PDF y Compartir */}
      <div className="ats-pdf-offscreen" aria-hidden="true">
        <RiskMatrixPdfGenerator data={pdfPayload} customId="risk-matrix-form-print" />
      </div>
    </ModuleFormLayout>
  );
}

// ─── Shared micro-styles ───
const labelStyle =
  'block text-[0.65rem] font-black text-[var(--color-text-muted)] uppercase tracking-widest mb-1.5';
const textareaStyle =
  'w-full min-h-[76px] p-2.5 m-0 bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl text-base sm:text-sm resize-y text-[var(--color-text)] outline-none box-border focus:border-indigo-500';
const selectStyle =
  'w-full p-2.5 m-0 bg-[var(--color-background)] border border-[var(--color-border)] rounded-xl text-base sm:text-sm text-[var(--color-text)] outline-none box-border focus:border-indigo-500';