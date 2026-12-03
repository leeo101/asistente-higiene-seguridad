import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Flame, Lightbulb, ArrowUp, Calculator, Plus, Trash2,
  CheckCircle2, AlertTriangle, FileDown, ShieldCheck, ArrowRight, BookOpen
} from 'lucide-react';
import { calcFireLoadMetrics, FireMaterialItem } from '../components/FireLoadCalculatorWidget';
import type { FireRiskLevel, FireVentilationType } from '../types/fireload';
import { useAuth } from '../contexts/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import AnimatedPage from '../components/AnimatedPage';

type CalcTab = 'fireload' | 'lighting' | 'dlc';

const TAB_META: Record<CalcTab, { path: string; title: string; description: string; h1: string; badge: string }> = {
  fireload: {
    path: '/calculadora-carga-de-fuego',
    title: 'Calculadora de Carga de Fuego Online (Dec. 351/79 Anexo VII) | Asistente HYS',
    description:
      'Calculá gratis la Carga de Fuego en kg/m², madera equivalente, resistencia al fuego (F30-F180) y potencial extintor según Decreto 351/79 Anexo VII.',
    h1: 'Calculadora de Carga de Fuego (Dec. 351/79)',
    badge: 'Decreto PEN 351/79 · Anexo VII',
  },
  lighting: {
    path: '/calculadora-iluminacion-srt-84',
    title: 'Calculadora de Iluminación Laboral (Res. SRT 84/12) | Asistente HYS',
    description:
      'Verificá gratis el nivel de iluminación media (Lux), relación de uniformidad (Emin/Emed ≥ 0,5) y cumplimiento según Res. SRT 84/12 y Dec. 351/79.',
    h1: 'Calculadora de Iluminación Laboral (Res. SRT 84/12)',
    badge: 'Resolución SRT 84/12 · Dec. 351/79',
  },
  dlc: {
    path: '/calculadora-dlc-altura',
    title: 'Calculadora de Distancia Libre de Caída — DLC (Res. SRT 61/23) | Asistente HYS',
    description:
      'Calculá gratis la Distancia Libre de Caída (DLC) para trabajo en altura según Res. SRT 61/23: cabo de vida, amortiguador, estatura y margen de seguridad.',
    h1: 'Calculadora de Distancia Libre de Caída — DLC',
    badge: 'Resolución SRT 61/23 · Trabajo en Altura',
  },
};

const COMMON_MATERIALS: { nombre: string; poderCalorifico: number }[] = [
  { nombre: 'Madera / Pallets', poderCalorifico: 4400 },
  { nombre: 'Cartón corrugado', poderCalorifico: 4000 },
  { nombre: 'Papel / Archivo', poderCalorifico: 4000 },
  { nombre: 'Plástico / Polietileno', poderCalorifico: 10000 },
  { nombre: 'Algodón / Textiles', poderCalorifico: 4000 },
  { nombre: 'Caucho / Neumáticos', poderCalorifico: 10000 },
  { nombre: 'Aceites / Lubricantes', poderCalorifico: 10000 },
  { nombre: 'Mobiliario de oficina', poderCalorifico: 4400 },
];

const LIGHTING_PRESETS = [
  { label: 'Oficinas generales / Puestos administrativos', minLux: 500 },
  { label: 'Talleres mecánicos / Montaje medio', minLux: 300 },
  { label: 'Depósitos y almacenamiento general', minLux: 100 },
  { label: 'Salas de máquinas / Calderas / Tableros', minLux: 150 },
  { label: 'Trabajo de precisión / Control de calidad', minLux: 750 },
  { label: 'Pasillos, escaleras y circulación', minLux: 100 },
  { label: 'Comedores / Vestuarios / Sanitarios', minLux: 150 },
];

function getInitialTab(pathname: string): CalcTab {
  if (pathname.includes('iluminacion')) return 'lighting';
  if (pathname.includes('dlc') || pathname.includes('altura')) return 'dlc';
  return 'fireload';
}

export default function PublicCalculators(): React.ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<CalcTab>(() => getInitialTab(location.pathname));

  useEffect(() => {
    setActiveTab(getInitialTab(location.pathname));
  }, [location.pathname]);

  const meta = TAB_META[activeTab];
  useDocumentTitle(meta.title);

  useEffect(() => {
    const descTag = document.querySelector('meta[name="description"]');
    if (descTag) {
      descTag.setAttribute('content', meta.description);
    }
  }, [meta.description]);

  // ── Estado: Carga de Fuego ──────────────────────────────────────────────
  const [superficie, setSuperficie] = useState<number>(120);
  const [riesgo, setRiesgo] = useState<FireRiskLevel>('R3');
  const [ventilacion, setVentilacion] = useState<FireVentilationType>('natural');
  const [materiales, setMateriales] = useState<FireMaterialItem[]>([
    { nombre: 'Madera / Pallets', peso: 800, poderCalorifico: 4400 },
    { nombre: 'Cartón corrugado', peso: 450, poderCalorifico: 4000 },
  ]);

  const fireMetrics = useMemo(
    () => calcFireLoadMetrics(superficie, riesgo, materiales, ventilacion),
    [superficie, riesgo, materiales, ventilacion]
  );

  // ── Estado: Iluminación SRT 84/12 ───────────────────────────────────────
  const [minLuxRequired, setMinLuxRequired] = useState<number>(500);
  const [luxReadings, setLuxReadings] = useState<number[]>([520, 480, 560, 510]);

  const lightingMetrics = useMemo(() => {
    const valid = luxReadings.filter((v) => Number.isFinite(v) && v >= 0);
    if (valid.length === 0) {
      return { avg: 0, min: 0, max: 0, uniformity: 0, meetsMin: false, meetsUniformity: false };
    }
    const sum = valid.reduce((a, b) => a + b, 0);
    const avg = sum / valid.length;
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const uniformity = avg > 0 ? min / avg : 0;
    return {
      avg,
      min,
      max,
      uniformity,
      meetsMin: avg >= minLuxRequired,
      meetsUniformity: uniformity >= 0.5,
    };
  }, [luxReadings, minLuxRequired]);

  // ── Estado: DLC Trabajo en Altura (Res. SRT 61/23) ──────────────────────
  const [lanyardLength, setLanyardLength] = useState<number>(1.8);
  const [absorberElongation, setAbsorberElongation] = useState<number>(1.2);
  const [workerHeight, setWorkerHeight] = useState<number>(1.8);
  const [safetyMargin, setSafetyMargin] = useState<number>(1.0);
  const [availableHeight, setAvailableHeight] = useState<number>(6.2);

  const dlcMetrics = useMemo(() => {
    const dlcRequired = lanyardLength + absorberElongation + workerHeight + safetyMargin;
    const marginDelta = availableHeight - dlcRequired;
    return {
      dlcRequired,
      marginDelta,
      isSafe: marginDelta >= 0,
    };
  }, [lanyardLength, absorberElongation, workerHeight, safetyMargin, availableHeight]);

  const switchTab = (tab: CalcTab) => {
    setActiveTab(tab);
    navigate(TAB_META[tab].path, { replace: true });
  };

  const handleGoToFullModule = () => {
    const targetRoute =
      activeTab === 'fireload' ? '/fire-load' : activeTab === 'lighting' ? '/lighting' : '/working-at-height';
    if (currentUser) {
      navigate(targetRoute);
    } else {
      navigate('/login', { state: { from: targetRoute } });
    }
  };

  return (
    <AnimatedPage>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Hero SEO Header */}
        <header className="text-center space-y-3 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-600 dark:text-blue-400 text-xs font-extrabold uppercase tracking-wider">
            <Calculator size={14} />
            <span>{meta.badge} · Herramienta Gratuita</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--color-text)] leading-tight m-0">
            {meta.h1}
          </h1>
          <p className="text-sm sm:text-base text-[var(--color-text-muted)] m-0">
            Calculá al instante con normativa argentina vigente. Sin registro para calcular; exportá el protocolo oficial en PDF con tu matrícula y firma desde Asistente HYS.
          </p>
        </header>

        {/* Selector de Calculadoras */}
        <nav aria-label="Calculadoras H&S" className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => switchTab('fireload')}
            className={`flex items-center justify-center gap-2.5 p-3.5 rounded-2xl border font-bold text-sm transition-all cursor-pointer ${
              activeTab === 'fireload'
                ? 'bg-orange-500/15 border-orange-500 text-orange-600 dark:text-orange-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-orange-500/50'
            }`}
          >
            <Flame size={18} />
            <span>Carga de Fuego (351/79)</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('lighting')}
            className={`flex items-center justify-center gap-2.5 p-3.5 rounded-2xl border font-bold text-sm transition-all cursor-pointer ${
              activeTab === 'lighting'
                ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-amber-500/50'
            }`}
          >
            <Lightbulb size={18} />
            <span>Iluminación (SRT 84/12)</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('dlc')}
            className={`flex items-center justify-center gap-2.5 p-3.5 rounded-2xl border font-bold text-sm transition-all cursor-pointer ${
              activeTab === 'dlc'
                ? 'bg-blue-500/15 border-blue-500 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-blue-500/50'
            }`}
          >
            <ArrowUp size={18} />
            <span>Altura DLC (SRT 61/23)</span>
          </button>
        </nav>

        {/* ── TAB 1: CARGA DE FUEGO ──────────────────────────────────────── */}
        {activeTab === 'fireload' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <h2 className="text-lg font-extrabold text-[var(--color-text)] m-0">Datos del Sector de Incendio</h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Superficie (m²)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={superficie}
                    onChange={(e) => setSuperficie(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Nivel de Riesgo
                  </label>
                  <select
                    value={riesgo}
                    onChange={(e) => setRiesgo(e.target.value as FireRiskLevel)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="R1">R1 - Explosivo</option>
                    <option value="R2">R2 - Inflamable</option>
                    <option value="R3">R3 - Muy Combustible</option>
                    <option value="R4">R4 - Combustible</option>
                    <option value="R5">R5 - Poco Combustible</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Ventilación
                  </label>
                  <select
                    value={ventilacion}
                    onChange={(e) => setVentilacion(e.target.value as FireVentilationType)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="natural">Natural (Tabla 2.2.1)</option>
                    <option value="mecanica">Mecánica / Subsuelo (2.2.2)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-[var(--color-text-muted)]">
                    Materiales Combustibles
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMateriales((prev) => [...prev, { nombre: 'Papel / Archivo', peso: 200, poderCalorifico: 4000 }])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold text-xs border border-orange-500/30 cursor-pointer"
                  >
                    <Plus size={14} /> Agregar material
                  </button>
                </div>

                {materiales.map((mat, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center p-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)]">
                    <div className="col-span-12 sm:col-span-5">
                      <select
                        value={COMMON_MATERIALS.some((c) => c.nombre === mat.nombre) ? mat.nombre : 'custom'}
                        onChange={(e) => {
                          const found = COMMON_MATERIALS.find((c) => c.nombre === e.target.value);
                          if (found) {
                            setMateriales((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, nombre: found.nombre, poderCalorifico: found.poderCalorifico } : item))
                            );
                          }
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-semibold"
                      >
                        {COMMON_MATERIALS.map((c) => (
                          <option key={c.nombre} value={c.nombre}>{c.nombre}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <input
                        type="number"
                        min={0}
                        value={mat.peso}
                        onChange={(e) =>
                          setMateriales((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, peso: Math.max(0, Number(e.target.value) || 0) } : item))
                          )
                        }
                        aria-label="Peso en kg"
                        className="w-full px-2.5 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-bold"
                        placeholder="Peso (kg)"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <input
                        type="number"
                        min={0}
                        value={mat.poderCalorifico}
                        onChange={(e) =>
                          setMateriales((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, poderCalorifico: Math.max(0, Number(e.target.value) || 0) } : item))
                          )
                        }
                        aria-label="Poder calorífico kcal/kg"
                        className="w-full px-2.5 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-bold"
                        placeholder="kcal/kg"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={materiales.length === 1}
                        onClick={() => setMateriales((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Eliminar material"
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer border-none bg-transparent"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Resultados Carga de Fuego */}
            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-orange-400">Resultado Oficial</span>
                <span className="px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-300 text-xs font-black">
                  {fireMetrics.resistenciaFuegoRequerida}
                </span>
              </div>

              <div>
                <div className="text-4xl font-black text-white">
                  {fireMetrics.cargaFuegoKgM2.toFixed(2)}{' '}
                  <span className="text-lg font-bold text-slate-400">kg/m²</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Madera equivalente total: <strong className="text-slate-200">{fireMetrics.maderaEquivKg.toFixed(1)} kg</strong> ({fireMetrics.totalMcal.toFixed(1)} Mcal)
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Potencial Extintor</div>
                  <div className="text-lg font-black text-emerald-400 mt-0.5">{fireMetrics.potencialExtintorNominal}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Extintores Mín.</div>
                  <div className="text-lg font-black text-amber-400 mt-0.5">{fireMetrics.extintoresRequeridosDistancia} u.</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Resistencia Muros</div>
                  <div className="text-lg font-black text-white mt-0.5">{fireMetrics.resistenciaFuegoRequerida}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Distancia Máx.</div>
                  <div className="text-lg font-black text-sky-400 mt-0.5">{fireMetrics.distanciaMaximaRecorridoMetros} m</div>
                </div>
              </div>

              {(fireMetrics.requiereRedHidrantes || fireMetrics.requiereRociadoresAutomaticos) && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200 space-y-1">
                  {fireMetrics.requiereRedHidrantes && <div>• Condición E1: Requiere Red de Hidrantes.</div>}
                  {fireMetrics.requiereRociadoresAutomaticos && <div>• Condición E2: Requiere Rociadores Automáticos.</div>}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ── TAB 2: ILUMINACIÓN SRT 84/12 ───────────────────────────────── */}
        {activeTab === 'lighting' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <h2 className="text-lg font-extrabold text-[var(--color-text)] m-0">Mediciones de Luximetría</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Tipo de Tarea (Dec. 351/79 Tabla 2)
                  </label>
                  <select
                    value={minLuxRequired}
                    onChange={(e) => setMinLuxRequired(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold text-sm"
                  >
                    {LIGHTING_PRESETS.map((p) => (
                      <option key={p.label} value={p.minLux}>
                        {p.label} ({p.minLux} Lux)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Mínimo Legal Exigido (Lux)
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={minLuxRequired}
                    onChange={(e) => setMinLuxRequired(Math.max(10, Number(e.target.value) || 100))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-[var(--color-text-muted)]">
                    Puntos Medidos (Lux)
                  </span>
                  <button
                    type="button"
                    onClick={() => setLuxReadings((prev) => [...prev, minLuxRequired])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-xs border border-amber-500/30 cursor-pointer"
                  >
                    <Plus size={14} /> Agregar punto
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {luxReadings.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 p-2 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)]">
                      <span className="text-[11px] font-extrabold text-[var(--color-text-muted)] pl-1">P{idx + 1}</span>
                      <input
                        type="number"
                        min={0}
                        value={val}
                        onChange={(e) =>
                          setLuxReadings((prev) =>
                            prev.map((v, i) => (i === idx ? Math.max(0, Number(e.target.value) || 0) : v))
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border-none bg-transparent text-[var(--color-text)] font-bold text-sm outline-none"
                      />
                      {luxReadings.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLuxReadings((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-rose-500 bg-transparent border-none cursor-pointer"
                          aria-label="Quitar punto"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">Evaluación SRT 84/12</span>
                {lightingMetrics.meetsMin && lightingMetrics.meetsUniformity ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black">
                    <CheckCircle2 size={14} /> CUMPLE
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-xs font-black">
                    <AlertTriangle size={14} /> NO CUMPLE
                  </span>
                )}
              </div>

              <div>
                <div className="text-4xl font-black text-white">
                  {lightingMetrics.avg.toFixed(0)}{' '}
                  <span className="text-lg font-bold text-slate-400">Lux (E media)</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Exigido por tabla: <strong className="text-slate-200">{minLuxRequired} Lux</strong> · Mínimo medido: <strong className="text-slate-200">{lightingMetrics.min} Lux</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Uniformidad (Emin/Emed)</div>
                  <div className={`text-lg font-black mt-0.5 ${lightingMetrics.meetsUniformity ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {lightingMetrics.uniformity.toFixed(2)} {lightingMetrics.meetsUniformity ? '(≥ 0.50 OK)' : '(< 0.50)'}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Nivel Mínimo</div>
                  <div className={`text-lg font-black mt-0.5 ${lightingMetrics.meetsMin ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {lightingMetrics.meetsMin ? 'Aprobado' : 'Insuficiente'}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ── TAB 3: DLC TRABAJO EN ALTURA (SRT 61/23) ───────────────────── */}
        {activeTab === 'dlc' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <h2 className="text-lg font-extrabold text-[var(--color-text)] m-0">Parámetros del Sistema Anticaídas</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Largo Cabo de Vida (m)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    value={lanyardLength}
                    onChange={(e) => setLanyardLength(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Elongación Amortiguador (m)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={absorberElongation}
                    onChange={(e) => setAbsorberElongation(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Estatura Trabajador + Anilla D (m)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    value={workerHeight}
                    onChange={(e) => setWorkerHeight(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Margen de Seguridad (m)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    value={safetyMargin}
                    onChange={(e) => setSafetyMargin(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Altura Real Disponible desde el Punto de Anclaje al Nivel Inferior (m)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    value={availableHeight}
                    onChange={(e) => setAvailableHeight(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-blue-500/50 bg-[var(--color-background)] text-[var(--color-text)] font-black"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-400">Verificación DLC</span>
                {dlcMetrics.isSafe ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black">
                    <CheckCircle2 size={14} /> APTO PARA ANCLAJE
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-xs font-black">
                    <AlertTriangle size={14} /> PELIGRO DE IMPACTO
                  </span>
                )}
              </div>

              <div>
                <div className="text-4xl font-black text-white">
                  {dlcMetrics.dlcRequired.toFixed(2)}{' '}
                  <span className="text-lg font-bold text-slate-400">metros</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Distancia Libre de Caída mínima requerida (DLC).
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Altura disponible:</span>
                  <strong className="text-white">{availableHeight.toFixed(2)} m</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Luz libre resultante:</span>
                  <strong className={dlcMetrics.isSafe ? 'text-emerald-400' : 'text-rose-400'}>
                    {dlcMetrics.marginDelta >= 0 ? `+${dlcMetrics.marginDelta.toFixed(2)} m` : `${dlcMetrics.marginDelta.toFixed(2)} m`}
                  </strong>
                </div>
                {!dlcMetrics.isSafe && (
                  <p className="text-rose-300 pt-1 m-0">
                    Usá un dispositivo retráctil (bloqueador inercial) o elevá el punto de anclaje por encima de {dlcMetrics.dlcRequired.toFixed(2)} m.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* CTA Conversión a Plataforma / PRO */}
        <section className="rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-6 sm:p-8 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-100">
              <ShieldCheck size={15} />
              <span>Listo para presentar ante ART o Ministerio de Trabajo</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black m-0">
              ¿Necesitás el Protocolo Oficial en PDF con tu logo, matrícula y QR?
            </h2>
            <p className="text-sm text-blue-100 m-0">
              Creá tu cuenta gratis en Asistente HYS para guardar historiales por cliente, emitir protocolos SRT completos, firmar por QR desde el celular y exportar el Dossier ZIP.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoToFullModule}
            className="shrink-0 inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-blue-700 font-black text-sm shadow-lg hover:scale-[1.02] active:scale-95 transition-transform cursor-pointer border-none"
          >
            <FileDown size={18} />
            <span>{currentUser ? 'Abrir módulo completo' : 'Generar PDF Oficial Gratis'}</span>
            <ArrowRight size={16} />
          </button>
        </section>

        {/* Bloque SEO Técnico / Normativa */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--color-text)]">
            <BookOpen size={17} className="text-blue-500" />
            <span>Referencia Normativa Argentina (SRT / Ley 19.587)</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed m-0">
            Todas las fórmulas implementadas en estas calculadoras responden a la <strong>Ley Nacional 19.587 de Higiene y Seguridad en el Trabajo</strong>, el <strong>Decreto 351/79</strong> (Anexo VII Protección contra Incendios y Capítulo 12 Iluminación y Color), la <strong>Resolución SRT 84/12</strong> (Protocolo para la Medición de la Iluminación en el Ambiente Laboral) y la <strong>Resolución SRT 61/23</strong> (Medidas de Seguridad en Trabajos en Altura).
          </p>
        </section>
      </div>
    </AnimatedPage>
  );
}
