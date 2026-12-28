import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  Plus,
  Layers,
  Info,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  ControlHierarchy,
  CONTROL_HIERARCHY_OPTIONS,
  PROBABILITY_SCALE,
  SEVERITY_SCALE,
  RISK_LEGEND_5X5,
  getRiskLevel5x5,
} from '../utils/riskMatrixUtils';

export interface IpercItem {
  id: string;
  taskName: string;
  hazardCategory: string;
  hazardDescription: string;
  consequenceDescription: string;
  exposedCount: number;
  initialProb: number;
  initialSev: number;
  controlHierarchy: ControlHierarchy;
  controlDescription: string;
  residualProb: number;
  residualSev: number;
}

const HAZARD_CATEGORIES = [
  'Mecánico',
  'Eléctrico',
  'Físico',
  'Químico',
  'Ergonómico',
  'Biológico',
  'Psicosocial',
  'Locativo / Caídas',
  'Incendio / Explosión',
];

const QUICK_PRESETS: Array<{
  label: string;
  taskName: string;
  hazardCategory: string;
  hazardDescription: string;
  consequenceDescription: string;
  initialProb: number;
  initialSev: number;
  controlHierarchy: ControlHierarchy;
  controlDescription: string;
  residualProb: number;
  residualSev: number;
}> = [
  {
    label: 'Trabajo en Altura',
    taskName: 'Trabajo en altura sobre estructura / andamio',
    hazardCategory: 'Locativo / Caídas',
    hazardDescription: 'Caída de personas a distinto nivel (> 2 m)',
    consequenceDescription: 'Politraumatismos graves o fatalidad',
    initialProb: 4,
    initialSev: 5,
    controlHierarchy: 'ingenieria',
    controlDescription: 'Barandas perimetrales, línea de vida certificada 22 kN, arnés cuerpo completo y PTSA (Res. SRT 61/23)',
    residualProb: 1,
    residualSev: 4,
  },
  {
    label: 'Riesgo Eléctrico',
    taskName: 'Intervención en tablero eléctrico de baja tensión',
    hazardCategory: 'Eléctrico',
    hazardDescription: 'Contacto eléctrico directo / arco eléctrico',
    consequenceDescription: 'Electrocución, quemaduras graves',
    initialProb: 3,
    initialSev: 5,
    controlHierarchy: 'administrativo',
    controlDescription: '5 Reglas de Oro, bloqueo y etiquetado LOTO, verificación de ausencia de tensión y guantes dieléctricos',
    residualProb: 1,
    residualSev: 4,
  },
  {
    label: 'Ruido / Maquinaria',
    taskName: 'Operación de amoladora / maquinaria rotativa',
    hazardCategory: 'Físico',
    hazardDescription: 'Exposición a ruido > 85 dBA y proyección de partículas',
    consequenceDescription: 'Hipoacusia inducida por ruido, lesión ocular',
    initialProb: 4,
    initialSev: 3,
    controlHierarchy: 'epp',
    controlDescription: 'Resguardo fijo en disco, protección auditiva copa/tapón y protección facial completa',
    residualProb: 2,
    residualSev: 2,
  },
  {
    label: 'Carga Manual',
    taskName: 'Levantamiento y traslado manual de materiales',
    hazardCategory: 'Ergonómico',
    hazardDescription: 'Sobreesfuerzo lumbar y posturas forzadas',
    consequenceDescription: 'Lumbalgia, trastornos musculoesqueléticos (Res. 886/15)',
    initialProb: 4,
    initialSev: 3,
    controlHierarchy: 'ingenieria',
    controlDescription: 'Uso de zorra hidráulica / carro auxiliar, límite de carga y capacitación en levantamiento seguro',
    residualProb: 2,
    residualSev: 2,
  },
];

interface IpercRiskMatrix5x5Props {
  onItemEvaluated?: (item: IpercItem) => void;
}

export default function IpercRiskMatrix5x5({ onItemEvaluated }: IpercRiskMatrix5x5Props) {
  const [taskName, setTaskName] = useState('');
  const [hazardCategory, setHazardCategory] = useState('Mecánico');
  const [hazardDescription, setHazardDescription] = useState('');
  const [consequenceDescription, setConsequenceDescription] = useState('');
  const [exposedCount, setExposedCount] = useState(1);

  const [initialProb, setInitialProb] = useState(4);
  const [initialSev, setInitialSev] = useState(4);

  const [controlHierarchy, setControlHierarchy] = useState<ControlHierarchy>('ingenieria');
  const [controlDescription, setControlDescription] = useState('');

  const [residualProb, setResidualProb] = useState(2);
  const [residualSev, setResidualSev] = useState(2);

  // Qué valor se edita al tocar directamente una celda de la matriz 5x5
  const [tapMode, setTapMode] = useState<'initial' | 'residual'>('initial');
  const [showScaleHelp, setShowScaleHelp] = useState(false);

  const initialEval = getRiskLevel5x5(initialProb, initialSev);
  const residualEval = getRiskLevel5x5(residualProb, residualSev);

  const reductionPct = Math.round(
    ((initialEval.score - residualEval.score) / Math.max(1, initialEval.score)) * 100
  );

  const handleCellTap = (prob: number, sev: number) => {
    if (tapMode === 'initial') {
      setInitialProb(prob);
      setInitialSev(sev);
      // Si el residual quedó más alto que el inicial recién elegido, sugerimos mantenerlo coherente
      if (residualProb * residualSev > prob * sev) {
        setResidualProb(Math.max(1, Math.min(prob, residualProb)));
        setResidualSev(Math.max(1, Math.min(sev, residualSev)));
      }
    } else {
      setResidualProb(prob);
      setResidualSev(sev);
    }
  };

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setTaskName(preset.taskName);
    setHazardCategory(preset.hazardCategory);
    setHazardDescription(preset.hazardDescription);
    setConsequenceDescription(preset.consequenceDescription);
    setInitialProb(preset.initialProb);
    setInitialSev(preset.initialSev);
    setControlHierarchy(preset.controlHierarchy);
    setControlDescription(preset.controlDescription);
    setResidualProb(preset.residualProb);
    setResidualSev(preset.residualSev);
    toast.success(`Plantilla "${preset.label}" cargada`);
  };

  const handleReset = () => {
    setTaskName('');
    setHazardDescription('');
    setConsequenceDescription('');
    setControlDescription('');
    setExposedCount(1);
    setInitialProb(3);
    setInitialSev(3);
    setResidualProb(1);
    setResidualSev(2);
  };

  const handleAddToMatrix = () => {
    if (!taskName.trim() && !hazardDescription.trim()) {
      toast.error('Completá al menos la Tarea o el Peligro identificado.');
      return;
    }
    if (!onItemEvaluated) return;

    const item: IpercItem = {
      id: `IPERC-${Date.now()}`,
      taskName: taskName.trim() || 'Tarea sin especificar',
      hazardCategory,
      hazardDescription: hazardDescription.trim() || 'Peligro sin detallar',
      consequenceDescription: consequenceDescription.trim() || 'Daño a la salud / integridad',
      exposedCount: Math.max(1, Number(exposedCount) || 1),
      initialProb,
      initialSev,
      controlHierarchy,
      controlDescription: controlDescription.trim(),
      residualProb,
      residualSev,
    };

    onItemEvaluated(item);
    toast.success('Evaluación IPERC agregada a la matriz');
    handleReset();
  };

  const probLabelInitial = PROBABILITY_SCALE.find((p) => p.level === initialProb);
  const sevLabelInitial = SEVERITY_SCALE.find((s) => s.level === initialSev);
  const probLabelResidual = PROBABILITY_SCALE.find((p) => p.level === residualProb);
  const sevLabelResidual = SEVERITY_SCALE.find((s) => s.level === residualSev);

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-3.5 sm:p-6 shadow-sm">
      {/* Encabezado compacto */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-[var(--color-border)]">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
            <ShieldAlert size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-[var(--color-text)] leading-tight m-0">
              Evaluador Rápido IPERC 5×5
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5 mb-0">
              Tocá cualquier celda del mapa para fijar el riesgo inicial o residual y agregalo directo a la matriz.
            </p>
          </div>
        </div>

        {/* Badge de reducción */}
        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border"
            style={{
              background: reductionPct > 0 ? 'rgba(16, 185, 129, 0.12)' : 'var(--color-background)',
              borderColor: reductionPct > 0 ? 'rgba(16, 185, 129, 0.35)' : 'var(--color-border)',
              color: reductionPct > 0 ? '#059669' : 'var(--color-text-muted)',
            }}
          >
            <TrendingDown size={14} />
            <span>
              {reductionPct > 0 ? `Reducción -${reductionPct}%` : 'Sin reducción'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowScaleHelp((v) => !v)}
            className="p-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            title="Ver referencia de escalas P1–P5 y S1–S5"
            aria-label="Ver referencia de escalas"
          >
            <Info size={16} />
          </button>
        </div>
      </div>

      {/* Plantillas rápidas de carga */}
      <div className="mb-4">
        <span className="block text-[0.65rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
          Ejemplos rápidos (tocá para precargar)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Referencia colapsable de escalas */}
      {showScaleHelp && (
        <div className="mb-4 p-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <div className="font-black text-[var(--color-text)] uppercase text-[0.68rem] mb-1.5">
              Probabilidad (Eje vertical)
            </div>
            <ul className="m-0 p-0 list-none space-y-1 text-[var(--color-text-muted)]">
              {PROBABILITY_SCALE.slice()
                .reverse()
                .map((p) => (
                  <li key={p.level}>
                    <strong className="text-[var(--color-text)]">{p.short} ({p.name}):</strong> {p.desc}
                  </li>
                ))}
            </ul>
          </div>
          <div>
            <div className="font-black text-[var(--color-text)] uppercase text-[0.68rem] mb-1.5">
              Severidad / Consecuencia (Eje horizontal)
            </div>
            <ul className="m-0 p-0 list-none space-y-1 text-[var(--color-text-muted)]">
              {SEVERITY_SCALE.map((s) => (
                <li key={s.level}>
                  <strong className="text-[var(--color-text)]">{s.short} ({s.full}):</strong> {s.desc}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Layout principal: Mapa 5x5 interactivo + Panel de datos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ─── COLUMNA IZQUIERDA: MAPA DE CALOR TÁCTIL 5x5 (0% overflow en celular) ─── */}
        <div className="lg:col-span-6 bg-[var(--color-background)] border border-[var(--color-border)] rounded-2xl p-3 sm:p-4">
          {/* Selector de modo táctil */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] mb-3">
            <button
              type="button"
              onClick={() => setTapMode('initial')}
              className={`py-2 px-2 rounded-lg text-xs font-black transition-all cursor-pointer border-none flex items-center justify-center gap-1.5 ${
                tapMode === 'initial'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <span>🎯</span>
              <span>Inicial ({initialEval.score})</span>
            </button>
            <button
              type="button"
              onClick={() => setTapMode('residual')}
              className={`py-2 px-2 rounded-lg text-xs font-black transition-all cursor-pointer border-none flex items-center justify-center gap-1.5 ${
                tapMode === 'residual'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <span>🛡️</span>
              <span>Residual ({residualEval.score})</span>
            </button>
          </div>

          <p className="text-[0.7rem] text-[var(--color-text-muted)] text-center mb-2.5 mt-0">
            Tocá una celda para asignar{' '}
            <strong className="text-[var(--color-text)]">
              {tapMode === 'initial' ? 'Riesgo Inicial (INI)' : 'Riesgo Residual (RES)'}
            </strong>
          </p>

          {/* Encabezados de Severidad (S1–S5) */}
          <div className="grid grid-cols-[2.6rem_repeat(5,minmax(0,1fr))] sm:grid-cols-[5.5rem_repeat(5,minmax(0,1fr))] gap-1 sm:gap-1.5 mb-1">
            <div className="flex items-end justify-center pb-0.5 text-[0.6rem] font-black uppercase text-[var(--color-text-muted)]">
              P \ S
            </div>
            {SEVERITY_SCALE.map((s) => (
              <div
                key={s.level}
                className="text-center px-0.5 py-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)]"
                title={`${s.level}. ${s.full}: ${s.desc}`}
              >
                <div className="text-[0.7rem] font-black text-[var(--color-text)] leading-none">
                  {s.short}
                </div>
                <div className="hidden sm:block text-[0.58rem] font-semibold text-[var(--color-text-muted)] truncate mt-0.5">
                  {s.name}
                </div>
              </div>
            ))}
          </div>

          {/* Filas P5 a P1 */}
          <div className="flex flex-col gap-1 sm:gap-1.5">
            {[5, 4, 3, 2, 1].map((p) => {
              const pInfo = PROBABILITY_SCALE.find((item) => item.level === p)!;
              return (
                <div
                  key={p}
                  className="grid grid-cols-[2.6rem_repeat(5,minmax(0,1fr))] sm:grid-cols-[5.5rem_repeat(5,minmax(0,1fr))] gap-1 sm:gap-1.5 items-stretch"
                >
                  {/* Etiqueta de fila (P) */}
                  <div
                    className="flex flex-col items-center sm:items-end justify-center px-1 sm:px-2 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]"
                    title={`${p}. ${pInfo.full}: ${pInfo.desc}`}
                  >
                    <span className="text-[0.72rem] font-black text-[var(--color-text)] leading-none">
                      {pInfo.short}
                    </span>
                    <span className="hidden sm:block text-[0.58rem] font-semibold text-[var(--color-text-muted)] truncate max-w-full mt-0.5">
                      {pInfo.name}
                    </span>
                  </div>

                  {/* 5 celdas de Severidad */}
                  {[1, 2, 3, 4, 5].map((s) => {
                    const cellEval = getRiskLevel5x5(p, s);
                    const isInit = initialProb === p && initialSev === s;
                    const isRes = residualProb === p && residualSev === s;
                    const isSelected = isInit || isRes;

                    return (
                      <button
                        key={`${p}-${s}`}
                        type="button"
                        onClick={() => handleCellTap(p, s)}
                        aria-label={`Probabilidad ${p} (${pInfo.name}), Severidad ${s}, Puntaje ${cellEval.score} (${cellEval.label})`}
                        style={{
                          backgroundColor: cellEval.cellBg,
                          color: cellEval.cellText,
                          opacity: isSelected ? 1 : 0.86,
                        }}
                        className={`relative min-h-[46px] sm:min-h-[52px] rounded-lg border-2 flex flex-col items-center justify-center p-0.5 transition-all cursor-pointer select-none active:scale-95 ${
                          isInit && isRes
                            ? 'border-white ring-2 ring-slate-900 dark:ring-white shadow-md scale-[1.03] z-10'
                            : isInit
                              ? 'border-white ring-2 ring-amber-400 shadow-md scale-[1.03] z-10'
                              : isRes
                                ? 'border-white ring-2 ring-cyan-400 shadow-md scale-[1.03] z-10'
                                : 'border-transparent hover:opacity-100 hover:brightness-105'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-black leading-none">
                          {cellEval.score}
                        </span>
                        {isInit && isRes ? (
                          <span className="mt-0.5 px-1 py-[1px] rounded bg-slate-950/90 text-white text-[0.52rem] font-black tracking-tight leading-none">
                            I/R
                          </span>
                        ) : isInit ? (
                          <span className="mt-0.5 px-1 py-[1px] rounded bg-slate-950/90 text-amber-300 text-[0.52rem] font-black tracking-tight leading-none">
                            INI
                          </span>
                        ) : isRes ? (
                          <span className="mt-0.5 px-1 py-[1px] rounded bg-slate-950/90 text-cyan-300 text-[0.52rem] font-black tracking-tight leading-none">
                            RES
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Tarjetas resumen Inicial vs Residual debajo de la matriz */}
          <div className="grid grid-cols-2 gap-2 mt-3.5">
            <button
              type="button"
              onClick={() => setTapMode('initial')}
              style={{
                background: initialEval.bg,
                borderColor: tapMode === 'initial' ? initialEval.color : initialEval.border,
              }}
              className="text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[0.62rem] font-black uppercase tracking-wider text-slate-700">
                  Riesgo Inicial
                </span>
                <span
                  style={{ color: initialEval.color }}
                  className="text-xs font-black"
                >
                  {initialEval.score} ({initialEval.label})
                </span>
              </div>
              <div className="text-[0.68rem] font-semibold text-slate-700 mt-1 truncate">
                P{initialProb} {probLabelInitial?.name} × S{initialSev} {sevLabelInitial?.name}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTapMode('residual')}
              style={{
                background: residualEval.bg,
                borderColor: tapMode === 'residual' ? residualEval.color : residualEval.border,
              }}
              className="text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[0.62rem] font-black uppercase tracking-wider text-slate-700">
                  Riesgo Residual
                </span>
                <span
                  style={{ color: residualEval.color }}
                  className="text-xs font-black"
                >
                  {residualEval.score} ({residualEval.label})
                </span>
              </div>
              <div className="text-[0.68rem] font-semibold text-slate-700 mt-1 truncate">
                P{residualProb} {probLabelResidual?.name} × S{residualSev} {sevLabelResidual?.name}
              </div>
            </button>
          </div>

          {/* Mini leyenda de colores 5x5 */}
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 mt-3 pt-2.5 border-t border-[var(--color-border)]">
            {RISK_LEGEND_5X5.map((item) => (
              <div key={item.key} className="flex items-center gap-1 text-[0.65rem] font-bold text-[var(--color-text-muted)]">
                <span
                  className="w-2.5 h-2.5 rounded-sm inline-block shrink-0"
                  style={{ background: item.color }}
                />
                <span>
                  {item.label} ({item.range})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ─── COLUMNA DERECHA: CARGA DEL PELIGRO Y JERARQUÍA DE CONTROLES ─── */}
        <div className="lg:col-span-6 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Tarea / Actividad *
              </label>
              <input
                type="text"
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
                placeholder="Ej: Corte con amoladora, Trabajo en altura..."
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-base sm:text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Expuestos
              </label>
              <input
                type="number"
                min={1}
                value={exposedCount}
                onChange={(e) => setExposedCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-base sm:text-sm text-center font-bold outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Tipo de Peligro
              </label>
              <select
                value={hazardCategory}
                onChange={(e) => setHazardCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-base sm:text-sm outline-none focus:border-indigo-500"
              >
                {HAZARD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Consecuencia Probable
              </label>
              <input
                type="text"
                value={consequenceDescription}
                onChange={(e) => setConsequenceDescription(e.target.value)}
                placeholder="Ej: Fractura, quemadura, hipoacusia..."
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-base sm:text-sm outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Peligro / Riesgo Identificado *
            </label>
            <input
              type="text"
              value={hazardDescription}
              onChange={(e) => setHazardDescription(e.target.value)}
              placeholder="Ej: Caída a distinto nivel, atrapamiento, contacto eléctrico..."
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-base sm:text-sm outline-none focus:border-indigo-500"
            />
          </div>

          {/* Jerarquía de Controles ISO 45001 */}
          <div>
            <label className="flex items-center gap-1.5 text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
              <Layers size={13} />
              <span>Jerarquía de Controles (ISO 45001)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CONTROL_HIERARCHY_OPTIONS.map((ctrl) => {
                const active = controlHierarchy === ctrl.id;
                return (
                  <button
                    key={ctrl.id}
                    type="button"
                    onClick={() => setControlHierarchy(ctrl.id)}
                    style={{
                      background: active ? ctrl.badgeColor : 'var(--color-background)',
                      borderColor: active ? ctrl.badgeColor : 'var(--color-border)',
                      color: active ? '#ffffff' : 'var(--color-text)',
                    }}
                    className="px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                    title={ctrl.desc}
                  >
                    {active && <CheckCircle2 size={12} />}
                    <span>{ctrl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[0.68rem] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Medidas de Control a Implementar
            </label>
            <textarea
              rows={2}
              value={controlDescription}
              onChange={(e) => setControlDescription(e.target.value)}
              placeholder="Describí protecciones, procedimientos, permisos, capacitación y EPP..."
              className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-base sm:text-sm outline-none focus:border-indigo-500 resize-y"
            />
          </div>

          {/* Botones de acción */}
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={handleAddToMatrix}
              className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-black text-sm border-none shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus size={18} />
              <span>Agregar Evaluación a la Matriz</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="py-3 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              title="Limpiar campos del evaluador"
            >
              <RotateCcw size={15} />
              <span>Limpiar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Nota normativa sutil */}
      <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex items-center gap-2 text-[0.7rem] text-[var(--color-text-muted)]">
        <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
        <span>
          Metodología IPERC 5×5 (ISO 45001 Cl. 6.1.2 / IRAM 3800). El riesgo residual se incorpora automáticamente al tablero y al PDF apaisado A4.
        </span>
      </div>
    </div>
  );
}
