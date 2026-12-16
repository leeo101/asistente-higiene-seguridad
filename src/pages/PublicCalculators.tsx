import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Flame, Lightbulb, ArrowUp, Calculator, Plus, Trash2,
  CheckCircle2, AlertTriangle, FileDown, ShieldCheck, ArrowRight, BookOpen,
  Volume2, ThermometerSun, Shield, Activity, Wind
} from 'lucide-react';
import { calcFireLoadMetrics, FireMaterialItem } from '../components/FireLoadCalculatorWidget';
import type { FireRiskLevel, FireVentilationType } from '../types/fireload';
import { useAuth } from '../contexts/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import AnimatedPage from '../components/AnimatedPage';

type CalcTab = 'fireload' | 'lighting' | 'dlc' | 'noise' | 'thermal' | 'extinguishers' | 'kpis' | 'ventilation';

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
  noise: {
    path: '/calculadora-ruido-srt-85',
    title: 'Calculadora de Ruido Laboral y Dosis NSCE (Res. SRT 85/12) | Asistente HYS',
    description:
      'Calculá gratis el Nivel Sonoro Continuo Equivalente (NSCE), dosis diaria de ruido (%), tiempo máximo de exposición y atenuación NRR según Res. SRT 85/12 y Res. 295/03.',
    h1: 'Calculadora de Ruido Laboral y Dosis (Res. SRT 85/12)',
    badge: 'Resolución SRT 85/12 · Res. MTEySS 295/03',
  },
  thermal: {
    path: '/calculadora-estres-termico-tgbh',
    title: 'Calculadora de Estrés Térmico TGBH / WBGT (Res. 295/03) | Asistente HYS',
    description:
      'Calculá gratis el índice TGBH (WBGT) interior/exterior, corrección por ropa (CAV) y régimen de trabajo-descanso según Res. 295/03 y Res. SRT 30/23.',
    h1: 'Calculadora de Estrés Térmico TGBH (Res. 295/03)',
    badge: 'Resolución MTEySS 295/03 · Res. SRT 30/23',
  },
  extinguishers: {
    path: '/calculadora-dotacion-extintores',
    title: 'Calculadora de Dotación de Extintores (Dec. 351/79 Anexo VII) | Asistente HYS',
    description:
      'Calculá gratis cuántos matafuegos necesitás por superficie (1 cada 200 m²), potencial extintor mínimo y distancia máxima a recorrer según Decreto 351/79.',
    h1: 'Calculadora de Dotación de Extintores (Dec. 351/79)',
    badge: 'Decreto PEN 351/79 · Art. 176 y Anexo VII',
  },
  kpis: {
    path: '/calculadora-indices-siniestralidad-srt',
    title: 'Calculadora de Índices de Siniestralidad SRT (IF, IG, II) | Asistente HYS',
    description:
      'Calculá gratis el Índice de Frecuencia (IF), Índice de Gravedad (IG), Índice de Incidencia (II) y duración media de bajas según metodología oficial SRT.',
    h1: 'Calculadora de Índices de Siniestralidad SRT (IF, IG, II)',
    badge: 'Indicadores SRT / OIT · ISO 45001',
  },
  ventilation: {
    path: '/calculadora-ventilacion-dec-351',
    title: 'Calculadora de Ventilación Laboral y Renovaciones (Dec. 351/79) | Asistente HYS',
    description:
      'Calculá gratis el cubaje por persona, caudal mínimo de aire limpio (m³/h) y renovaciones por hora según Decreto 351/79 Capítulo 11 Art. 65.',
    h1: 'Calculadora de Ventilación Laboral (Dec. 351/79 Cap. 11)',
    badge: 'Decreto PEN 351/79 · Cap. 11 Art. 65',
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
  if (pathname.includes('ruido') || pathname.includes('nsce')) return 'noise';
  if (pathname.includes('termico') || pathname.includes('tgbh')) return 'thermal';
  if (pathname.includes('extintor') || pathname.includes('matafuego')) return 'extinguishers';
  if (pathname.includes('siniestralidad') || pathname.includes('indice') || pathname.includes('kpi')) return 'kpis';
  if (pathname.includes('ventilacion') || pathname.includes('renovacion')) return 'ventilation';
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

  // ── Estado: Ruido Laboral / NSCE (Res. SRT 85/12 & Res. 295/03) ─────────
  const [measuredDb, setMeasuredDb] = useState<number>(88);
  const [exposureHours, setExposureHours] = useState<number>(8);
  const [useHearingEpp, setUseHearingEpp] = useState<boolean>(true);
  const [protectorNrr, setProtectorNrr] = useState<number>(25);

  const noiseMetrics = useMemo(() => {
    const tMaxHours = 8 * Math.pow(2, (85 - measuredDb) / 3);
    const dosePct = tMaxHours > 0 ? (exposureHours / tMaxHours) * 100 : 999;
    const nsce8h = exposureHours > 0 ? measuredDb + 10 * Math.log10(exposureHours / 8) : 0;
    const effectiveAttenuation = Math.max(0, (protectorNrr - 7) * 0.5);
    const attenuatedDb = useHearingEpp ? Math.max(0, nsce8h - effectiveAttenuation) : nsce8h;
    const status: 'ok' | 'action' | 'exceeds' =
      nsce8h >= 85 ? 'exceeds' : nsce8h >= 80 ? 'action' : 'ok';
    return { tMaxHours, dosePct, nsce8h, effectiveAttenuation, attenuatedDb, status };
  }, [measuredDb, exposureHours, useHearingEpp, protectorNrr]);

  // ── Estado: Estrés Térmico TGBH (Res. 295/03 & SRT 30/23) ───────────────
  const [solarLoad, setSolarLoad] = useState<'indoor' | 'outdoor'>('indoor');
  const [tbh, setTbh] = useState<number>(25.5);
  const [tg, setTg] = useState<number>(33.0);
  const [tbs, setTbs] = useState<number>(31.0);
  const [metabolic, setMetabolic] = useState<'liviano' | 'moderado' | 'pesado' | 'muy_pesado'>('moderado');
  const [clothingCav, setClothingCav] = useState<number>(0);

  const thermalMetrics = useMemo(() => {
    const rawTgbh = solarLoad === 'indoor' ? 0.7 * tbh + 0.3 * tg : 0.7 * tbh + 0.2 * tg + 0.1 * tbs;
    const effectiveTgbh = rawTgbh + clothingCav;
    const tlvMap: Record<string, { cont: number; r75: number; r50: number; r25: number }> = {
      liviano: { cont: 30.0, r75: 30.6, r50: 31.4, r25: 32.2 },
      moderado: { cont: 27.5, r75: 28.0, r50: 29.4, r25: 31.1 },
      pesado: { cont: 26.0, r75: 27.0, r50: 27.9, r25: 30.0 },
      muy_pesado: { cont: 25.0, r75: 25.9, r50: 27.9, r25: 29.0 },
    };
    const limits = tlvMap[metabolic];
    let regime = 'Trabajo continuo (100% trabajo)';
    let level: 'ok' | 'caution' | 'danger' = 'ok';
    if (effectiveTgbh > limits.r25) {
      regime = 'Suspender exposición / Aplicar controles de ingeniería';
      level = 'danger';
    } else if (effectiveTgbh > limits.r50) {
      regime = '25% trabajo / 75% descanso cada hora';
      level = 'danger';
    } else if (effectiveTgbh > limits.r75) {
      regime = '50% trabajo / 50% descanso cada hora';
      level = 'caution';
    } else if (effectiveTgbh > limits.cont) {
      regime = '75% trabajo / 25% descanso cada hora';
      level = 'caution';
    }
    return { rawTgbh, effectiveTgbh, tlvCont: limits.cont, regime, level };
  }, [solarLoad, tbh, tg, tbs, metabolic, clothingCav]);

  // ── Estado: Dotación de Extintores (Dec. 351/79 Anexo VII) ──────────────
  const [extArea, setExtArea] = useState<number>(350);
  const [extRisk, setExtRisk] = useState<'R2' | 'R3' | 'R4'>('R3');
  const [extFireLoad, setExtFireLoad] = useState<number>(28);
  const [extFireClass, setExtFireClass] = useState<'A' | 'B' | 'ABC'>('ABC');

  const extinguisherMetrics = useMemo(() => {
    const minUnitsByArea = Math.max(1, Math.ceil(Math.max(1, extArea) / 200));
    const maxTravelMeters = extFireClass === 'B' ? 15 : 20;

    // Potencial extintor mínimo orientativo según Tabla 1 / Tabla 2 Anexo VII Dec. 351/79
    let potentialA = '1A';
    let potentialB = '4B';
    if (extFireLoad <= 15) {
      potentialA = extRisk === 'R2' ? '1A' : '1A';
      potentialB = extRisk === 'R2' ? '6B' : '4B';
    } else if (extFireLoad <= 30) {
      potentialA = extRisk === 'R2' ? '2A' : '1A';
      potentialB = extRisk === 'R2' ? '8B' : '6B';
    } else if (extFireLoad <= 60) {
      potentialA = extRisk === 'R2' ? '3A' : '2A';
      potentialB = extRisk === 'R2' ? '10B' : '8B';
    } else if (extFireLoad <= 100) {
      potentialA = extRisk === 'R2' ? '6A' : '4A';
      potentialB = extRisk === 'R2' ? '20B' : '10B';
    } else {
      potentialA = '10A';
      potentialB = '40B';
    }

    const recommendedPotential =
      extFireClass === 'A' ? potentialA : extFireClass === 'B' ? potentialB : `${potentialA} · ${potentialB} · C`;
    const suggestedUnit =
      extFireLoad > 60
        ? 'Matafuego PQS ABC 10 kg (o carro 25/50 kg según riesgo)'
        : extFireClass === 'B'
          ? 'Matafuego PQS BC / CO₂ 5 kg o Espuma AFFF 10 L'
          : 'Matafuego Polvo Químico Seco ABC 5 kg (IRAM 3523)';

    return { minUnitsByArea, maxTravelMeters, recommendedPotential, suggestedUnit };
  }, [extArea, extRisk, extFireLoad, extFireClass]);

  // ── Estado: Índices de Siniestralidad SRT (IF, IG, II) ──────────────────
  const [kpiAccidents, setKpiAccidents] = useState<number>(3);
  const [kpiLostDays, setKpiLostDays] = useState<number>(42);
  const [kpiWorkers, setKpiWorkers] = useState<number>(85);
  const [kpiWorkedHours, setKpiWorkedHours] = useState<number>(163200);

  const kpiMetrics = useMemo(() => {
    const safeHours = Math.max(1, kpiWorkedHours);
    const safeWorkers = Math.max(1, kpiWorkers);
    const freqIndex = (kpiAccidents * 1_000_000) / safeHours; // IF
    const sevIndex = (kpiLostDays * 1_000) / safeHours; // IG
    const incIndex = (kpiAccidents * 1_000) / safeWorkers; // II
    const avgDuration = kpiAccidents > 0 ? kpiLostDays / kpiAccidents : 0;
    const status: 'ok' | 'caution' | 'danger' =
      freqIndex <= 15 ? 'ok' : freqIndex <= 35 ? 'caution' : 'danger';
    return { freqIndex, sevIndex, incIndex, avgDuration, status };
  }, [kpiAccidents, kpiLostDays, kpiWorkers, kpiWorkedHours]);

  // ── Estado: Ventilación Laboral (Dec. 351/79 Cap. 11 Art. 65) ───────────
  const [ventLength, setVentLength] = useState<number>(15);
  const [ventWidth, setVentWidth] = useState<number>(10);
  const [ventHeight, setVentHeight] = useState<number>(3.5);
  const [ventOccupants, setVentOccupants] = useState<number>(18);
  const [ventActivity, setVentActivity] = useState<'sedentaria' | 'moderada'>('sedentaria');

  const ventilationMetrics = useMemo(() => {
    const volume = Math.max(1, ventLength * ventWidth * ventHeight);
    const occupants = Math.max(1, ventOccupants);
    const cubajePerPerson = volume / occupants;

    // Tabla Art. 65 Dec. 351/79 (m³/h por persona según cubaje disponible)
    const getFlowPerPerson = (cub: number, act: 'sedentaria' | 'moderada'): number => {
      if (act === 'sedentaria') {
        if (cub < 6) return 43;
        if (cub < 9) return 29;
        if (cub < 12) return 21;
        if (cub < 15) return 15;
        return 12;
      }
      if (cub < 6) return 65;
      if (cub < 9) return 43;
      if (cub < 12) return 31;
      if (cub < 15) return 23;
      return 18;
    };

    const flowPerPerson = getFlowPerPerson(cubajePerPerson, ventActivity);
    const totalFlowM3h = flowPerPerson * occupants;
    const renewalsPerHour = totalFlowM3h / volume;
    const meetsMinCubaje = cubajePerPerson >= 3;
    return { volume, cubajePerPerson, flowPerPerson, totalFlowM3h, renewalsPerHour, meetsMinCubaje };
  }, [ventLength, ventWidth, ventHeight, ventOccupants, ventActivity]);

  const switchTab = (tab: CalcTab) => {
    setActiveTab(tab);
    navigate(TAB_META[tab].path, { replace: true });
  };

  const handleGoToFullModule = () => {
    const targetRoute =
      activeTab === 'fireload'
        ? '/fire-load'
        : activeTab === 'lighting'
          ? '/lighting'
          : activeTab === 'noise'
            ? '/noise-assessment/new'
            : activeTab === 'thermal'
              ? '/thermal-stress'
              : activeTab === 'extinguishers'
                ? '/extintores'
                : activeTab === 'kpis'
                  ? '/safety-kpis'
                  : activeTab === 'ventilation'
                    ? '/ventilation'
                    : '/working-at-height';
    if (activeTab === 'extinguishers' || currentUser) {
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
        <nav aria-label="Calculadoras H&S" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => switchTab('fireload')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'fireload'
                ? 'bg-orange-500/15 border-orange-500 text-orange-600 dark:text-orange-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-orange-500/50'
            }`}
          >
            <Flame size={17} />
            <span>Carga de Fuego</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('lighting')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'lighting'
                ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-amber-500/50'
            }`}
          >
            <Lightbulb size={17} />
            <span>Iluminación 84/12</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('dlc')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'dlc'
                ? 'bg-blue-500/15 border-blue-500 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-blue-500/50'
            }`}
          >
            <ArrowUp size={17} />
            <span>Altura DLC 61/23</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('noise')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'noise'
                ? 'bg-violet-500/15 border-violet-500 text-violet-600 dark:text-violet-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-violet-500/50'
            }`}
          >
            <Volume2 size={17} />
            <span>Ruido 85/12</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('thermal')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'thermal'
                ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-rose-500/50'
            }`}
          >
            <ThermometerSun size={17} />
            <span>Estrés TGBH</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('extinguishers')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'extinguishers'
                ? 'bg-red-500/15 border-red-500 text-red-600 dark:text-red-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-red-500/50'
            }`}
          >
            <Shield size={17} />
            <span>Extintores 351/79</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('kpis')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'kpis'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-emerald-500/50'
            }`}
          >
            <Activity size={17} />
            <span>Índices IF / IG</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('ventilation')}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-2xl border font-bold text-xs sm:text-sm transition-all cursor-pointer ${
              activeTab === 'ventilation'
                ? 'bg-teal-500/15 border-teal-500 text-teal-600 dark:text-teal-400 shadow-sm'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-teal-500/50'
            }`}
          >
            <Wind size={17} />
            <span>Ventilación 351/79</span>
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

        {/* ── TAB 4: RUIDO LABORAL / NSCE (SRT 85/12) ────────────────────── */}
        {activeTab === 'noise' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <h2 className="text-lg font-extrabold text-[var(--color-text)] m-0">
                Parámetros de Exposición Sonora (Res. 295/03 · Tasa q = 3 dB)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Nivel Sonoro Medido LAeq (dBA)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={40}
                    max={140}
                    value={measuredDb}
                    onChange={(e) => setMeasuredDb(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Tiempo de Exposición Diario (horas)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.25}
                    max={24}
                    value={exposureHours}
                    onChange={(e) => setExposureHours(Math.max(0.25, Number(e.target.value) || 0.25))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-3">
                <label className="flex items-center gap-2.5 text-sm font-bold text-[var(--color-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useHearingEpp}
                    onChange={(e) => setUseHearingEpp(e.target.checked)}
                    className="w-4 h-4 accent-violet-600"
                  />
                  <span>Evaluar atenuación con Protector Auditivo (NRR)</span>
                </label>

                {useHearingEpp && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        NRR del Protector (dB)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={37}
                        value={protectorNrr}
                        onChange={(e) => setProtectorNrr(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-bold"
                      />
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      Atenuación real estimada (factor OSHA 50%):{' '}
                      <strong className="text-[var(--color-text)]">-{noiseMetrics.effectiveAttenuation.toFixed(1)} dB</strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-violet-400">Resultado NSCE 8h</span>
                {noiseMetrics.status === 'ok' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black">
                    <CheckCircle2 size={14} /> CUMPLE (&lt; 80 dBA)
                  </span>
                ) : noiseMetrics.status === 'action' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-black">
                    <AlertTriangle size={14} /> NIVEL DE ACCIÓN
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-xs font-black">
                    <AlertTriangle size={14} /> EXCEDE LÍMITE (≥ 85 dBA)
                  </span>
                )}
              </div>

              <div>
                <div className="text-4xl font-black text-white">
                  {noiseMetrics.nsce8h.toFixed(1)}{' '}
                  <span className="text-lg font-bold text-slate-400">dBA</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Nivel Sonoro Continuo Equivalente normalizado a jornada de 8 horas.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Dosis diaria sin EPP:</span>
                  <strong className={noiseMetrics.dosePct > 100 ? 'text-rose-400' : 'text-emerald-400'}>
                    {noiseMetrics.dosePct.toFixed(0)}%
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tiempo máx. permitido sin EPP:</span>
                  <strong className="text-white">
                    {noiseMetrics.tMaxHours >= 24 ? '> 24 h' : `${noiseMetrics.tMaxHours.toFixed(2)} h`}
                  </strong>
                </div>
                {useHearingEpp && (
                  <div className="flex justify-between border-t border-slate-700 pt-2">
                    <span className="text-slate-400">Nivel efectivo en oído (con EPP):</span>
                    <strong className={noiseMetrics.attenuatedDb < 85 ? 'text-emerald-400' : 'text-rose-400'}>
                      {noiseMetrics.attenuatedDb.toFixed(1)} dBA
                    </strong>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ── TAB 5: ESTRÉS TÉRMICO TGBH (Res. 295/03) ───────────────────── */}
        {activeTab === 'thermal' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <h2 className="text-lg font-extrabold text-[var(--color-text)] m-0">
                Medición de Carga Térmica TGBH / WBGT
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Exposición Solar
                  </label>
                  <select
                    value={solarLoad}
                    onChange={(e) => setSolarLoad(e.target.value as 'indoor' | 'outdoor')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="indoor">Interior / Sin carga solar (0.7 Tbh + 0.3 Tg)</option>
                    <option value="outdoor">Exterior / Con carga solar (0.7 Tbh + 0.2 Tg + 0.1 Tbs)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Carga Metabólica (Res. 295/03)
                  </label>
                  <select
                    value={metabolic}
                    onChange={(e) => setMetabolic(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="liviano">Liviano (≤ 200 W · TLV 30,0 °C)</option>
                    <option value="moderado">Moderado (200–350 W · TLV 27,5 °C)</option>
                    <option value="pesado">Pesado (350–500 W · TLV 26,0 °C)</option>
                    <option value="muy_pesado">Muy Pesado (&gt; 500 W · TLV 25,0 °C)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Tbh · Bulbo Húmedo (°C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={tbh}
                    onChange={(e) => setTbh(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Tg · Temperatura Globo (°C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={tg}
                    onChange={(e) => setTg(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Tbs · Bulbo Seco (°C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    disabled={solarLoad === 'indoor'}
                    value={tbs}
                    onChange={(e) => setTbs(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                  Factor de Corrección por Ropa (CAV)
                </label>
                <select
                  value={clothingCav}
                  onChange={(e) => setClothingCav(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                >
                  <option value={0}>Ropa de trabajo estándar / algodón (+0 °C)</option>
                  <option value={3}>Mameluco SMS / doble capa (+3 °C)</option>
                  <option value={11}>Traje impermeable / barrera de vapor (+11 °C)</option>
                </select>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-rose-400">Índice TGBH Efectivo</span>
                {thermalMetrics.level === 'ok' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black">
                    <CheckCircle2 size={14} /> TRABAJO CONTINUO
                  </span>
                ) : thermalMetrics.level === 'caution' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-black">
                    <AlertTriangle size={14} /> RÉGIMEN PAUSADO
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-xs font-black">
                    <AlertTriangle size={14} /> ESTRÉS TÉRMICO ALTO
                  </span>
                )}
              </div>

              <div>
                <div className="text-4xl font-black text-white">
                  {thermalMetrics.effectiveTgbh.toFixed(1)}{' '}
                  <span className="text-lg font-bold text-slate-400">°C TGBH</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Límite TLV continuo (aclimatado): {thermalMetrics.tlvCont.toFixed(1)} °C
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">TGBH ambiental base:</span>
                  <strong className="text-white">{thermalMetrics.rawTgbh.toFixed(1)} °C</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Corrección vestimenta (CAV):</span>
                  <strong className="text-white">+{clothingCav} °C</strong>
                </div>
                <div className="border-t border-slate-700 pt-2">
                  <span className="text-slate-400 block mb-1">Régimen Trabajo / Descanso sugerido:</span>
                  <strong className={thermalMetrics.level === 'ok' ? 'text-emerald-400' : thermalMetrics.level === 'caution' ? 'text-amber-300' : 'text-rose-400'}>
                    {thermalMetrics.regime}
                  </strong>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* CALCULADORA 6: DOTACIÓN DE EXTINTORES (DEC. 351/79) */}
        {activeTab === 'extinguishers' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Superficie del sector (m²)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={extArea}
                    onChange={(e) => setExtArea(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Carga de fuego estimada (kg/m²)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={extFireLoad}
                    onChange={(e) => setExtFireLoad(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Nivel de Riesgo (Dec. 351/79)
                  </label>
                  <select
                    value={extRisk}
                    onChange={(e) => setExtRisk(e.target.value as 'R2' | 'R3' | 'R4')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="R2">R2 — Inflamable</option>
                    <option value="R3">R3 — Muy Combustible</option>
                    <option value="R4">R4 — Combustible</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Clase de Fuego predominante
                  </label>
                  <select
                    value={extFireClass}
                    onChange={(e) => setExtFireClass(e.target.value as 'A' | 'B' | 'ABC')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="ABC">Mixto (Clase A + B + C)</option>
                    <option value="A">Sólidos combustibles (Clase A)</option>
                    <option value="B">Líquidos inflamables (Clase B)</option>
                  </select>
                </div>
              </div>
              <p className="text-xs text-[var(--color-text-muted)] m-0">
                Según Art. 176 del Decreto 351/79, se exige como mínimo <strong>1 matafuego cada 200 m² o fracción</strong>, respetando las distancias máximas de recorrido (20 m para Clase A y 15 m para Clase B).
              </p>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-red-400">Dotación Reglamentaria</span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black">
                  <CheckCircle2 size={14} /> DEC. 351/79
                </span>
              </div>
              <div>
                <div className="text-4xl font-black text-white">
                  {extinguisherMetrics.minUnitsByArea}{' '}
                  <span className="text-lg font-bold text-slate-400">
                    {extinguisherMetrics.minUnitsByArea === 1 ? 'extintor mínimo' : 'extintores mínimos'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Potencial extintor mínimo requerido: <strong className="text-amber-300">{extinguisherMetrics.recommendedPotential}</strong>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Distancia máxima a recorrer:</span>
                  <strong className="text-white">{extinguisherMetrics.maxTravelMeters} metros</strong>
                </div>
                <div className="border-t border-slate-700 pt-2">
                  <span className="text-slate-400 block mb-1">Equipo sugerido:</span>
                  <strong className="text-emerald-300">{extinguisherMetrics.suggestedUnit}</strong>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* CALCULADORA 7: ÍNDICES DE SINIESTRALIDAD SRT (IF, IG, II) */}
        {activeTab === 'kpis' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Accidentes con baja (período)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={kpiAccidents}
                    onChange={(e) => setKpiAccidents(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Días perdidos totales
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={kpiLostDays}
                    onChange={(e) => setKpiLostDays(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Dotación promedio (trabajadores)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={kpiWorkers}
                    onChange={(e) => setKpiWorkers(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">
                    Horas-hombre trabajadas (HHT)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={kpiWorkedHours}
                    onChange={(e) => setKpiWorkedHours(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKpiWorkedHours(kpiWorkers * 160 * 12)}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 px-3 py-2 rounded-xl border border-blue-500/30 cursor-pointer"
              >
                Estimar HHT anual automático ({kpiWorkers} × 160 h × 12 meses = {(kpiWorkers * 1920).toLocaleString('es-AR')} h)
              </button>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">Indicadores SRT / OIT</span>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black ${
                  kpiMetrics.status === 'ok'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : kpiMetrics.status === 'caution'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-rose-500/20 text-rose-300'
                }`}>
                  {kpiMetrics.status === 'ok' ? 'BAJA SINIESTRALIDAD' : kpiMetrics.status === 'caution' ? 'ATENCIÓN' : 'ALERTA ALTA'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Frecuencia (IF)</div>
                  <div className="text-2xl font-black text-white mt-0.5">{kpiMetrics.freqIndex.toFixed(2)}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Gravedad (IG)</div>
                  <div className="text-2xl font-black text-white mt-0.5">{kpiMetrics.sevIndex.toFixed(2)}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Incidencia (II ‰)</div>
                  <div className="text-2xl font-black text-emerald-300 mt-0.5">{kpiMetrics.incIndex.toFixed(1)}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/60">
                  <div className="text-[11px] text-slate-400 font-bold uppercase">Duración Media</div>
                  <div className="text-2xl font-black text-amber-300 mt-0.5">{kpiMetrics.avgDuration.toFixed(1)} d</div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* CALCULADORA 8: VENTILACIÓN LABORAL (DEC. 351/79 CAP. 11) */}
        {activeTab === 'ventilation' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">Largo (m)</label>
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    value={ventLength}
                    onChange={(e) => setVentLength(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">Ancho (m)</label>
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    value={ventWidth}
                    onChange={(e) => setVentWidth(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">Altura (m)</label>
                  <input
                    type="number"
                    min={2}
                    step={0.1}
                    value={ventHeight}
                    onChange={(e) => setVentHeight(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">Ocupantes simultáneos</label>
                  <input
                    type="number"
                    min={1}
                    value={ventOccupants}
                    onChange={(e) => setVentOccupants(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[var(--color-text-muted)] mb-1.5">Tipo de actividad (Art. 65)</label>
                  <select
                    value={ventActivity}
                    onChange={(e) => setVentActivity(e.target.value as 'sedentaria' | 'moderada')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold"
                  >
                    <option value="sedentaria">Actividad sedentaria (oficina / liviana)</option>
                    <option value="moderada">Actividad moderada (taller / planta)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 space-y-5 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-teal-400">Caudal Mínimo Art. 65</span>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black ${
                  ventilationMetrics.meetsMinCubaje ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}>
                  {ventilationMetrics.meetsMinCubaje ? 'CUBAJE OK' : 'CUBAJE < 3 m³/PERS'}
                </span>
              </div>
              <div>
                <div className="text-4xl font-black text-white">
                  {Math.round(ventilationMetrics.totalFlowM3h).toLocaleString('es-AR')}{' '}
                  <span className="text-lg font-bold text-slate-400">m³/h</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                  Equivale a <strong className="text-teal-300">{ventilationMetrics.renewalsPerHour.toFixed(2)} renovaciones/hora</strong>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700/60 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Volumen del local:</span>
                  <strong className="text-white">{ventilationMetrics.volume.toFixed(1)} m³</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cubaje por persona:</span>
                  <strong className="text-white">{ventilationMetrics.cubajePerPerson.toFixed(1)} m³/pers</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Aire limpio requerido por persona:</span>
                  <strong className="text-emerald-300">{ventilationMetrics.flowPerPerson} m³/h</strong>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Módulos de Prueba Gratis sin publicidad */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Probá la app sin publicidad
              </span>
              <h3 className="text-base sm:text-lg font-black text-[var(--color-text)] m-0">
                4 módulos completos abiertos para que recorras y cargues tus datos gratis
              </h3>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'ATS (Trabajo Seguro)', to: '/ats' },
              { label: 'Control EPP 299/11', to: '/ppe-tracker' },
              { label: 'Matafuegos / Extintores', to: '/extintores' },
              { label: 'Checklists de Campo', to: '/checklists' },
            ].map((mod) => (
              <button
                key={mod.to}
                type="button"
                onClick={() => navigate(mod.to)}
                className="p-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs sm:text-sm text-center transition-all cursor-pointer"
              >
                {mod.label} →
              </button>
            ))}
          </div>
        </section>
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
            Todas las fórmulas implementadas en estas calculadoras responden a la <strong>Ley Nacional 19.587 de Higiene y Seguridad en el Trabajo</strong>, el <strong>Decreto 351/79</strong> (Anexo VII Protección contra Incendios y Capítulo 12 Iluminación y Color), la <strong>Resolución MTEySS 295/03</strong> (Ruido y Estrés Térmico), la <strong>Resolución SRT 84/12</strong> (Iluminación), la <strong>Resolución SRT 85/12</strong> (Ruido), la <strong>Resolución SRT 30/23</strong> y la <strong>Resolución SRT 61/23</strong> (Trabajo en Altura).
          </p>
        </section>
      </div>
    </AnimatedPage>
  );
}
