import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  ShieldCheck,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  X,
  Ruler,
  Printer,
  Share2,
  Wind,
  Anchor,
  Sparkles,
  FileText,
  HeartPulse,
  LifeBuoy,
  CloudRain,
  Snowflake,
  HardHat,
  Check,
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { toast } from 'react-hot-toast';
import ShareModal from '../components/ShareModal';
import VoiceDictationButton from '../components/VoiceDictationButton';
import WorkingAtHeightPdf from '../components/WorkingAtHeightPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import { usePaywall } from '../hooks/usePaywall';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import {
  HEIGHT_PERMITS_STORAGE_KEY,
  HEIGHT_PERMITS_LEGACY_KEY,
  loadMergedHeightPermits,
} from '../utils/workingAtHeightHelpers';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import WorkerMedicalChecker from '../components/WorkerMedicalChecker';
import {
  calculateFallClearanceDistance,
  evaluateHeightWorkSafety,
} from '../utils/srtProtocols';
import type { AnchorCertificationType } from '../types/workingAtHeight';

const WORK_TYPES = [
  { id: 'scaffolding', name: 'Andamios Tubulares / Multidireccionales', icon: '🏗️' },
  { id: 'ladder', name: 'Escaleras de Mano / Fijas', icon: '🪜' },
  { id: 'roof', name: 'Techos y Cubiertas Frágiles', icon: '🏠' },
  { id: 'platform', name: 'Plataformas Elevadoras (PEMP)', icon: '📦' },
  { id: 'lift', name: 'Guindolas / Silletas Suspendidas', icon: '⬆️' },
  { id: 'structure', name: 'Montaje de Estructuras Metálicas', icon: '🔩' },
  { id: 'rope_access', name: 'Acceso por Cuerdas / Vertical', icon: '🧗' },
  { id: 'other', name: 'Otro Trabajo en Altura', icon: '📍' },
];

const ANCHOR_TYPES: { id: AnchorCertificationType; label: string; minKn: number }[] = [
  { id: 'certified_structural_22kn', label: 'Estructural Certificado (≥ 22 kN / 5000 lbs)', minKn: 22 },
  { id: 'engineered_lifeline', label: 'Línea de Vida Horizontal/Vertical Certificada', minKn: 22 },
  { id: 'temporary_strap', label: 'Faja de Anclaje Textil IRAM/EN Certificada', minKn: 22 },
  { id: 'untested_unapproved', label: 'Punto No Ensayado / Improvisado (PROHIBIDO)', minKn: 0 },
];

const HARNESS_CHECK_ITEMS: { key: string; label: string }[] = [
  { key: 'webbingFreeOfCutsOrBurns', label: 'Cintas sin cortes ni quemaduras' },
  { key: 'stitchingIntact', label: 'Costuras de seguridad intactas' },
  { key: 'dRingUndamaged', label: 'Argollas en "D" sin deformación' },
  { key: 'bucklesOperateCorrectly', label: 'Hebillas y reguladores operativos' },
  { key: 'impactIndicatorNotTripped', label: 'Testigo de caída NO activado' },
  { key: 'lanyardDoubleWithAbsorber', label: 'Cabo doble "Y" con absorbedor' },
];

const RESCUE_PRESETS = [
  'Descenso asistido con pértiga telescópica y línea de tracción rápida.',
  'Rescate inmediato mediante Plataforma Elevadora Móvil (PEMP) en sitio.',
  'Rescate con escalera extensible certificada y brigada de emergencias.',
  'Sistema de poleas con freno automático y camilla de rescate vertical.',
];

const inputClass =
  'w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white';
const labelClass =
  'block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider';

export default function WorkingAtHeightForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [showShareModal, setShowShareModal] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  useDocumentTitle(isEdit ? 'Editar Permiso en Altura PTSA' : 'Permiso de Trabajo en Altura Res. SRT 61/23');

  const [permit, setPermit] = useState<any>(() => {
    const edit = location.state?.editData;
    if (edit) return edit;
    const dup = location.state?.duplicateData;
    if (dup) {
      return {
        ...dup,
        id: '',
        createdAt: new Date().toISOString(),
        status: 'draft',
        signature: '',
        operatorSignature: '',
        supervisorSignature: '',
        professionalSignature: '',
      };
    }

    let defaultEmpresa = activeCompany?.name || '';
    let defaultCuit = activeCompany?.cuit || '';
    let defaultAddress = activeCompany?.address || activeCompany?.establishment || '';
    let defaultArt = activeCompany?.art || '';
    try {
      const savedPersonal = localStorage.getItem('personalData');
      if (savedPersonal) {
        const pd = JSON.parse(savedPersonal);
        if (!defaultEmpresa) defaultEmpresa = pd.companyName || pd.empresa || '';
        if (!defaultCuit) defaultCuit = pd.cuit || '';
        if (!defaultAddress) defaultAddress = pd.address || pd.domicilio || '';
        if (!defaultArt) defaultArt = pd.art || '';
      }
    } catch {}

    return {
      id: '',
      cuit: defaultCuit,
      companyName: defaultEmpresa,
      establishmentAddress: defaultAddress,
      art: defaultArt,
      sector: '',
      workerName: '',
      workerDni: '',
      workType: location.state?.presetWorkType || 'scaffolding',
      location: '',
      height: '6.0',
      duration: 'Turno Mañana (08:00 a 14:00 hs)',
      priority: 'medium',
      supervisor: '',
      description: '',
      medicalFitness: true,
      rescuePlan: 'Descenso asistido con pértiga telescópica y línea de tracción rápida.',
      rescuePlanDefined: true,
      lanyardLength: '1.80',
      deceleratorDistance: '1.20',
      workerHeight: '1.50',
      safetyMargin: '1.00',
      anchorFactor: 1,
      anchorType: 'certified_structural_22kn' as AnchorCertificationType,
      anchorCapacityKn: 22,
      harnessCheck: {
        webbingFreeOfCutsOrBurns: true,
        stitchingIntact: true,
        dRingUndamaged: true,
        bucklesOperateCorrectly: true,
        impactIndicatorNotTripped: true,
        lanyardDoubleWithAbsorber: true,
      },
      weather: {
        windSpeedKmh: 18,
        hasRainOrThunderstorm: false,
        isSurfaceSlippery: false,
      },
      ppe: {
        harness: true,
        lanyard: true,
        helmet: true,
        lifeline: false,
      },
      observations: '',
      signature: '',
      operatorSignature: '',
      professionalSignature: '',
      supervisorSignature: '',
      showSignatures: { operator: true, professional: true, supervisor: true },
    };
  });

  const [professional, setProfessional] = useState<any>({
    name: '',
    license: '',
    signature: null,
    stamp: null,
  });

  const setShowSignatures = (updater: any) => {
    setPermit((prev: any) => {
      const updated = typeof updater === 'function' ? updater(prev.showSignatures) : updater;
      return { ...prev, showSignatures: updated };
    });
  };

  const showSignatures = permit.showSignatures || { operator: true, professional: true, supervisor: true };

  useEffect(() => {
    window.scrollTo(0, 0);
    if (location.state?.editData) setIsEdit(true);

    const savedData = localStorage.getItem('personalData');
    const savedSigData = localStorage.getItem('signatureStampData');
    const legacySignature = localStorage.getItem('capturedSignature');

    let signature = legacySignature || null;
    let stamp = null;
    if (savedSigData) {
      try {
        const parsed = JSON.parse(savedSigData);
        signature = parsed.signature || signature;
        stamp = parsed.stamp || null;
      } catch {}
    }

    if (savedData) {
      try {
        const data = JSON.parse(savedData);
        setProfessional({
          name: data.name || '',
          license: data.license || '',
          signature,
          stamp,
        });
      } catch {
        setProfessional((prev: any) => ({ ...prev, signature, stamp }));
      }
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }
  }, [location.state]);

  const workHeightNum = parseFloat(permit.height) || 0;
  const anchorFactor = (permit.anchorFactor ?? 1) as 0 | 1 | 2;
  const liveClearance = calculateFallClearanceDistance(
    {
      lanyardLengthM: parseFloat(permit.lanyardLength) || 1.8,
      deceleratorDistanceM: parseFloat(permit.deceleratorDistance) || 1.2,
      workerHeightM: parseFloat(permit.workerHeight) || 1.5,
      safetyMarginM: parseFloat(permit.safetyMargin) || 1.0,
      availableFallHeightM: workHeightNum,
    },
    anchorFactor
  );

  const normalizedHarness = {
    webbingFreeOfCutsOrBurns: permit.harnessCheck?.webbingFreeOfCutsOrBurns !== false,
    stitchingIntact: permit.harnessCheck?.stitchingIntact !== false,
    dRingUndamaged: permit.harnessCheck?.dRingUndamaged !== false,
    bucklesOperateCorrectly: permit.harnessCheck?.bucklesOperateCorrectly !== false,
    impactIndicatorNotTripped: permit.harnessCheck?.impactIndicatorNotTripped !== false,
    lanyardDoubleWithAbsorber: permit.harnessCheck?.lanyardDoubleWithAbsorber !== false,
  };

  const liveSafety = evaluateHeightWorkSafety({
    workHeightMeters: workHeightNum,
    medicalFitnessOk: permit.medicalFitness !== false,
    anchorCapacityKn: Number(permit.anchorCapacityKn) || 0,
    anchorType: permit.anchorType,
    clearance: liveClearance,
    harness: normalizedHarness,
    weather: permit.weather || {
      windSpeedKmh: 15,
      hasRainOrThunderstorm: false,
      isSurfaceSlippery: false,
    },
    rescuePlanDefined: permit.rescuePlanDefined !== false,
  });

  const harnessOkCount = Object.values(normalizedHarness).filter(Boolean).length;
  const windSpeedNum = Number(permit.weather?.windSpeedKmh) || 0;
  const anchorCapNum = Number(permit.anchorCapacityKn) || 0;
  const clearanceDelta = Number((workHeightNum - liveClearance.requiredClearanceM).toFixed(2));
  const maxBarRef = Math.max(workHeightNum, liveClearance.requiredClearanceM, 1);
  const availBarPct = Math.min(100, Math.round((workHeightNum / maxBarRef) * 100));
  const reqBarPct = Math.min(100, Math.round((liveClearance.requiredClearanceM / maxBarRef) * 100));

  const handleMarkAllHarnessOk = () => {
    setPermit((prev: any) => ({
      ...prev,
      harnessCheck: {
        webbingFreeOfCutsOrBurns: true,
        stitchingIntact: true,
        dRingUndamaged: true,
        bucklesOperateCorrectly: true,
        impactIndicatorNotTripped: true,
        lanyardDoubleWithAbsorber: true,
      },
    }));
    toast.success('Inspección pre-uso de arnés marcada conforme (6/6)');
  };

  const handleGenerateConclusions = () => {
    setIsGeneratingAi(true);
    setTimeout(() => {
      let text = `DICTAMEN TÉCNICO DE HABILITACIÓN PARA TRABAJO EN ALTURA (RES. S.R.T. N° 61/23 & DEC. 911/96):\n\n`;

      if (liveSafety.isAuthorized) {
        text += `1. EVALUACIÓN DE DISTANCIA LIBRE DE CAÍDA (DLC): CONFORME Y SEGURA.\n`;
        text += `La altura de trabajo disponible (${workHeightNum} m) supera la DLC requerida (${liveClearance.requiredClearanceM} m) con un margen libre de seguridad de ${liveClearance.safetyMarginRemainingM} m hasta el suelo.\n\n`;
        text += `2. CONDICIONES OPERATIVAS Y ELEMENTOS DE PROTECCIÓN:\n`;
        text += `- Punto de anclaje verificado (${anchorCapNum} kN ≥ 22 kN / 5000 lbs).\n`;
        text += `- Inspección pre-uso del arnés de cuerpo completo IRAM 3622-1 aprobada (${harnessOkCount}/6 ítems conformes).\n`;
        text += `- Cabo doble en "Y" con absorbedor de energía de impacto para enganche continuo 100% permanente.\n`;
        text += `- Condiciones climáticas admisibles (viento ${windSpeedNum} km/h ≤ 35 km/h, sin precipitaciones).\n`;
        text += `- Plan de rescate en altura conocido por el personal para evitar trauma por suspensión.\n\n`;
        text += `CONCLUSIÓN: Se autoriza la ejecución de las tareas en altura para el operario ${permit.workerName || 'designado'} durante el presente turno de trabajo.`;
      } else {
        text += `1. EVALUACIÓN TÉCNICA: NO CONFORME / TRABAJO EN ALTURA NO HABILITADO.\n`;
        liveSafety.criticalBlockers.forEach((b) => {
          text += `🛑 BLOQUEO CRÍTICO: ${b}\n`;
        });
        text += `\nACCIONES CORRECTIVAS INMEDIATAS:\n`;
        text += `- No iniciar tareas por encima de 2.00 metros hasta subsanar las condiciones señaladas.\n`;
        if (!liveClearance.isClearanceSafe) {
          text += `- Utilizar línea de vida autorretráctil o elevar el anclaje (Factor 0) para reducir la distancia libre requerida.\n`;
        }
      }

      setPermit((prev: any) => ({ ...prev, observations: text }));
      setIsGeneratingAi(false);
      toast.success('Dictamen técnico generado conforme a Res. SRT 61/23');
    }, 350);
  };

  const handleSave = () => {
    if (!permit.workerName || !permit.supervisor || !permit.height) {
      toast.error('Por favor complete los campos obligatorios (*): Operario, Supervisor y Altura.');
      return;
    }

    const saved = loadMergedHeightPermits();
    let updated;

    const saveObj = {
      ...permit,
      companyId: permit.companyId || activeCompany?.id,
      cuit: permit.cuit || '',
      companyName: permit.companyName || activeCompany?.name || '',
      establishmentAddress: permit.establishmentAddress || permit.location || '',
      art: permit.art || '',
      dlcRequired: liveClearance.requiredClearanceM,
      isClearanceSafe: liveClearance.isClearanceSafe,
      isAuthorized: liveSafety.isAuthorized,
      safetyAudit: liveSafety,
      harnessCheck: normalizedHarness,
      signature: permit.supervisorSignature || permit.signature || '',
      supervisorSignature: permit.supervisorSignature || permit.signature || '',
    };

    if (isEdit) {
      updated = saved.map((p: any) => (p.id === permit.id ? saveObj : p));
      toast.success('Permiso PTSA actualizado');
    } else {
      const newEntry = {
        ...saveObj,
        id: `ALT-${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: liveSafety.isAuthorized ? 'active' : 'pending',
      };
      updated = [newEntry, ...saved];
      toast.success('Permiso PTSA generado con éxito');
    }

    localStorage.setItem(HEIGHT_PERMITS_STORAGE_KEY, JSON.stringify(updated));
    localStorage.removeItem(HEIGHT_PERMITS_LEGACY_KEY);
    syncCollection(HEIGHT_PERMITS_STORAGE_KEY, updated);
    navigate('/working-at-height');
  };

  const pdfPayload = {
    ...permit,
    harnessCheck: normalizedHarness,
    createdAt: permit.createdAt || new Date().toISOString(),
    professionalSignature: permit.professionalSignature || professional.signature,
    professionalStamp: permit.professionalStamp || professional.stamp,
    professionalName: permit.professionalName || professional.name,
    professionalLicense: permit.professionalLicense || professional.license,
  };

  const printDocTitle = `PTSA_Altura_${(permit.workerName || 'Operario').replace(/\s+/g, '_')}`;

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        <PremiumHeader
          title="Trabajo en Altura"
          subtitle="Permiso de Trabajo Seguro en Altura (PTSA) • Res. S.R.T. N° 61/23 & Dec. 911/96"
          icon={<HardHat size={36} color="#ffffff" />}
          logoSrc="/logos/trabajo-en-altura.png"
        />

        {/* Tarjeta Principal Estilo Aptitudes Médicas */}
        <div className="glass-card p-5 sm:p-8 mt-6 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl space-y-6">
          {/* Header interno del formulario */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/working-at-height')}
                style={{ padding: 0, minHeight: 'unset' }}
                className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title="Volver al Historial"
              >
                <ArrowLeft size={20} />
              </button>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                <FileText size={22} />
              </div>
              <div>
                <h2 className="m-0 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  {isEdit ? 'Editar Permiso PTSA' : 'Nuevo Permiso de Trabajo en Altura (PTSA)'}
                </h2>
                <p className="m-0 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Complete los datos del operario, cálculo DLC, anclaje 22 kN y verificación de arnés
                </p>
              </div>
            </div>

            <VoiceDictationButton
              enableAI
              label="Dictar datos (IA)"
              aiSchema={{
                companyName: 'Razón social o empresa',
                sector: 'Sector o área de trabajo',
                workerName: 'Nombre del operario / trabajador',
                location: 'Ubicación exacta del trabajo',
                height: 'Altura estimada en metros (solo número)',
                supervisor: 'Nombre del supervisor responsable',
                description: 'Descripción de la tarea en altura',
              }}
              onTranscript={(text) =>
                setPermit((prev: any) => ({
                  ...prev,
                  description: prev.description ? `${prev.description} ${text}` : text,
                }))
              }
              onSmartExtract={(fields) =>
                setPermit((prev: any) => ({
                  ...prev,
                  companyName: fields.companyName || prev.companyName,
                  sector: fields.sector || prev.sector,
                  workerName: fields.workerName || prev.workerName,
                  location: fields.location || prev.location,
                  height: fields.height || prev.height,
                  supervisor: fields.supervisor || prev.supervisor,
                  description: fields.description || prev.description,
                }))
              }
            />
          </div>

          {/* Banner de Auditoría Regulatoria en Vivo (Idéntico a Aptitudes Médicas) */}
          {liveSafety.criticalBlockers.length > 0 ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-xs uppercase tracking-wider">
                  <AlertOctagon size={16} /> Auditoría Regulatoria Res. S.R.T. N° 61/23 — Bloqueos Activos
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase">
                  STOP WORK
                </span>
              </div>
              <ul className="m-0 pl-4 space-y-1 text-xs text-amber-900 dark:text-amber-200 font-semibold list-disc">
                {liveSafety.criticalBlockers.map((blocker, idx) => (
                  <li key={idx}>{blocker}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/50 flex items-center justify-between flex-wrap gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Habilitado conforme a Res. S.R.T. N° 61/23 y Dec. 911/96 — DLC segura ({workHeightNum}m disp. vs {liveClearance.requiredClearanceM}m req.), anclaje {anchorCapNum} kN y viento {windSpeedNum} km/h.
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                APTO OPERAR
              </span>
            </div>
          )}

          {/* Bloque 1: Datos de Empresa, Operario y Tarea */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
            <div>
              <WorkerMedicalChecker
                value={permit.workerName}
                riskType="height"
                label="Operario Asignado *"
                placeholder="Nombre y apellido o DNI..."
                onChange={(val) => setPermit((prev: any) => ({ ...prev, workerName: val }))}
              />
            </div>

            <div>
              <label className={labelClass}>DNI del Operario</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.workerDni || ''}
                onChange={(e) => setPermit({ ...permit, workerDni: e.target.value })}
                placeholder="Ej. 34.567.890"
              />
            </div>

            <div>
              <label className={labelClass}>Supervisor Habilitante *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.supervisor}
                onChange={(e) => setPermit({ ...permit, supervisor: e.target.value })}
                placeholder="Nombre del supervisor o capataz"
              />
            </div>

            <div>
              <label className={labelClass}>Razón Social Empleador *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.companyName || ''}
                onChange={(e) => setPermit({ ...permit, companyName: e.target.value })}
                placeholder="Ej. Constructora del Plata S.A."
              />
            </div>

            <div>
              <label className={labelClass}>CUIT Empresa</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.cuit || ''}
                onChange={(e) => setPermit({ ...permit, cuit: e.target.value })}
                placeholder="30-XXXXXXXX-X"
              />
            </div>

            <div>
              <label className={labelClass}>A.R.T.</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.art || ''}
                onChange={(e) => setPermit({ ...permit, art: e.target.value })}
                placeholder="Ej. Prevención ART"
              />
            </div>

            <div>
              <label className={labelClass}>Sistema / Tipo de Trabajo</label>
              <select
                className={`${inputClass} cursor-pointer`}
                style={{ marginBottom: 0 }}
                value={permit.workType}
                onChange={(e) => setPermit({ ...permit, workType: e.target.value })}
              >
                {WORK_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.icon} {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Ubicación / Sector Exacto *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.location}
                onChange={(e) => setPermit({ ...permit, location: e.target.value })}
                placeholder="Ej. Fachada Este - Piso 5"
              />
            </div>

            <div>
              <label className={labelClass}>Altura Disponible (m) *</label>
              <input
                type="number"
                step="0.1"
                className={`${inputClass} font-black`}
                style={{ marginBottom: 0 }}
                value={permit.height}
                onChange={(e) => setPermit({ ...permit, height: e.target.value })}
                placeholder="Ej. 6.0"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Domicilio de la Obra / Establecimiento</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.establishmentAddress || ''}
                onChange={(e) => setPermit({ ...permit, establishmentAddress: e.target.value })}
                placeholder="Av. Corrientes 1500, CABA"
              />
            </div>

            <div>
              <label className={labelClass}>Turno / Vigencia Horaria</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.duration || ''}
                onChange={(e) => setPermit({ ...permit, duration: e.target.value })}
                placeholder="08:00 a 14:00 hs"
              />
            </div>
          </div>

          {/* Bloque 2: Calculadora de Distancia Libre de Caída (DLC) */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Ruler size={16} className="text-emerald-600" />
                Memoria de Cálculo de Distancia Libre de Caída (DLC)
              </span>
              <span
                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-md ${
                  liveClearance.isClearanceSafe
                    ? 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-rose-700 bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {liveClearance.isClearanceSafe
                  ? `✓ DLC Segura (+${clearanceDelta} m margen)`
                  : `⛔ DLC Insuficiente (${clearanceDelta} m)`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { val: 0, label: 'Factor 0 · Sobre cabeza (Óptimo)' },
                { val: 1, label: 'Factor 1 · Nivel del pecho' },
                { val: 2, label: 'Factor 2 · Nivel de pies (Crítico)' },
              ].map((f) => {
                const active = anchorFactor === f.val;
                return (
                  <button
                    key={f.val}
                    type="button"
                    onClick={() => setPermit({ ...permit, anchorFactor: f.val })}
                    style={{ padding: '10px 12px', minHeight: 'unset' }}
                    className={`rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                      active
                        ? f.val === 2
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {active ? '✓ ' : ''}{f.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={labelClass}>Cabo de Vida (m)</label>
                <input
                  type="number"
                  step="0.05"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.lanyardLength}
                  onChange={(e) => setPermit({ ...permit, lanyardLength: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Absorbedor (m)</label>
                <input
                  type="number"
                  step="0.05"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.deceleratorDistance}
                  onChange={(e) => setPermit({ ...permit, deceleratorDistance: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Estatura Op. (m)</label>
                <input
                  type="number"
                  step="0.05"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.workerHeight}
                  onChange={(e) => setPermit({ ...permit, workerHeight: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Margen Suelo (m)</label>
                <input
                  type="number"
                  step="0.05"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.safetyMargin}
                  onChange={(e) => setPermit({ ...permit, safetyMargin: e.target.value })}
                />
              </div>
            </div>

            {/* Barras comparativas DLC */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white dark:bg-slate-800 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <div>
                <div className="flex justify-between text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">
                  <span>Altura Disponible</span>
                  <span className="font-black">{workHeightNum} m</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${liveClearance.isClearanceSafe ? 'bg-emerald-600' : 'bg-amber-500'}`}
                    style={{ width: `${availBarPct}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">
                  <span>DLC Mínima Requerida</span>
                  <span className="font-black">{liveClearance.requiredClearanceM} m</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${liveClearance.isClearanceSafe ? 'bg-blue-600' : 'bg-rose-600'}`}
                    style={{ width: `${reqBarPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bloque 3: Anclajes 22 kN y Clima */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Tipo de Anclaje (IRAM 3626)</label>
              <select
                className={`${inputClass} cursor-pointer`}
                style={{ marginBottom: 0 }}
                value={permit.anchorType}
                onChange={(e) => {
                  const val = e.target.value as AnchorCertificationType;
                  setPermit({
                    ...permit,
                    anchorType: val,
                    anchorCapacityKn: val === 'untested_unapproved' ? 0 : Math.max(anchorCapNum, 22),
                  });
                }}
              >
                {ANCHOR_TYPES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Capacidad Anclaje (kN · mín. 22)</label>
              <input
                type="number"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.anchorCapacityKn}
                onChange={(e) => setPermit({ ...permit, anchorCapacityKn: e.target.value })}
              />
            </div>

            <div>
              <label className={labelClass}>Velocidad del Viento (km/h · máx. 35)</label>
              <input
                type="number"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.weather?.windSpeedKmh ?? ''}
                onChange={(e) =>
                  setPermit({
                    ...permit,
                    weather: { ...permit.weather, windSpeedKmh: parseFloat(e.target.value) || 0 },
                  })
                }
              />
            </div>
          </div>

          {/* Bloque 4: Tarjetas Táctiles de Verificación (Estilo Habilitaciones Clínicas de Aptitudes Médicas) */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="block text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Inspección Pre-Uso de Arnés (IRAM 3622-1) y Condiciones Críticas ({harnessOkCount}/6)
              </span>
              <button
                type="button"
                onClick={handleMarkAllHarnessOk}
                style={{ padding: '5px 10px', minHeight: 'unset' }}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
              >
                <Check size={12} /> Marcar Arnés 100% OK
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {HARNESS_CHECK_ITEMS.map((item) => {
                const ok = Boolean((normalizedHarness as any)[item.key]);
                return (
                  <div
                    key={item.key}
                    onClick={() =>
                      setPermit((prev: any) => ({
                        ...prev,
                        harnessCheck: { ...normalizedHarness, [item.key]: !ok },
                      }))
                    }
                    style={{
                      backgroundColor: ok ? '#dcfce7' : '#fff5f5',
                      border: ok ? '2px solid #16a34a' : '1px solid #fca5a5',
                      color: ok ? '#15803d' : '#991b1b',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      cursor: 'pointer',
                      userSelect: 'none',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldCheck size={18} style={{ color: ok ? '#16a34a' : '#dc2626', flexShrink: 0 }} />
                      <span style={{ fontSize: '12px', fontWeight: '800' }}>{item.label}</span>
                    </div>
                    <div
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '6px',
                        backgroundColor: ok ? '#16a34a' : '#ef4444',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '13px',
                        fontWeight: '900',
                        flexShrink: 0,
                      }}
                    >
                      {ok ? '✓' : '✕'}
                    </div>
                  </div>
                );
              })}

              {/* Apto Médico Altura */}
              <div
                onClick={() => setPermit((prev: any) => ({ ...prev, medicalFitness: !(prev.medicalFitness !== false) }))}
                style={{
                  backgroundColor: permit.medicalFitness !== false ? '#dcfce7' : '#fff5f5',
                  border: permit.medicalFitness !== false ? '2px solid #16a34a' : '1px solid #fca5a5',
                  color: permit.medicalFitness !== false ? '#15803d' : '#991b1b',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <HeartPulse size={18} style={{ color: permit.medicalFitness !== false ? '#16a34a' : '#dc2626', flexShrink: 0 }} />
                  <span style={{ fontSize: '12px', fontWeight: '800' }}>Apto Médico Altura (Res. 37/10)</span>
                </div>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: permit.medicalFitness !== false ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900',
                    flexShrink: 0,
                  }}
                >
                  {permit.medicalFitness !== false ? '✓' : '✕'}
                </div>
              </div>

              {/* Sin Lluvia ni Tormenta */}
              <div
                onClick={() =>
                  setPermit({
                    ...permit,
                    weather: { ...permit.weather, hasRainOrThunderstorm: !permit.weather?.hasRainOrThunderstorm },
                  })
                }
                style={{
                  backgroundColor: !permit.weather?.hasRainOrThunderstorm ? '#dcfce7' : '#fff5f5',
                  border: !permit.weather?.hasRainOrThunderstorm ? '2px solid #16a34a' : '1px solid #fca5a5',
                  color: !permit.weather?.hasRainOrThunderstorm ? '#15803d' : '#991b1b',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CloudRain size={18} style={{ color: !permit.weather?.hasRainOrThunderstorm ? '#16a34a' : '#dc2626', flexShrink: 0 }} />
                  <span style={{ fontSize: '12px', fontWeight: '800' }}>
                    {!permit.weather?.hasRainOrThunderstorm ? 'Sin Lluvia / Tormenta' : 'Tormenta Activa (STOP)'}
                  </span>
                </div>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: !permit.weather?.hasRainOrThunderstorm ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900',
                    flexShrink: 0,
                  }}
                >
                  {!permit.weather?.hasRainOrThunderstorm ? '✓' : '✕'}
                </div>
              </div>

              {/* Superficie Seca / Firme */}
              <div
                onClick={() =>
                  setPermit({
                    ...permit,
                    weather: { ...permit.weather, isSurfaceSlippery: !permit.weather?.isSurfaceSlippery },
                  })
                }
                style={{
                  backgroundColor: !permit.weather?.isSurfaceSlippery ? '#dcfce7' : '#fff5f5',
                  border: !permit.weather?.isSurfaceSlippery ? '2px solid #16a34a' : '1px solid #fca5a5',
                  color: !permit.weather?.isSurfaceSlippery ? '#15803d' : '#991b1b',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Snowflake size={18} style={{ color: !permit.weather?.isSurfaceSlippery ? '#16a34a' : '#dc2626', flexShrink: 0 }} />
                  <span style={{ fontSize: '12px', fontWeight: '800' }}>
                    {!permit.weather?.isSurfaceSlippery ? 'Superficie Seca y Firme' : 'Superficie Resbaladiza'}
                  </span>
                </div>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: !permit.weather?.isSurfaceSlippery ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900',
                    flexShrink: 0,
                  }}
                >
                  {!permit.weather?.isSurfaceSlippery ? '✓' : '✕'}
                </div>
              </div>
            </div>
          </div>

          {/* Bloque 5: Plan de Rescate + Descripción y Dictamen */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 m-0">
                  <LifeBuoy size={15} className="text-rose-600" />
                  Plan de Rescate (Art. 9)
                </label>
                <button
                  type="button"
                  onClick={() => setPermit({ ...permit, rescuePlanDefined: !(permit.rescuePlanDefined !== false) })}
                  style={{ padding: '4px 10px', minHeight: 'unset' }}
                  className={`rounded-full text-[10px] font-black uppercase text-white border-none cursor-pointer ${
                    permit.rescuePlanDefined !== false ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {permit.rescuePlanDefined !== false ? '✓ Definido' : '✕ Sin Plan'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RESCUE_PRESETS.map((preset, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPermit({ ...permit, rescuePlan: preset, rescuePlanDefined: true })}
                    style={{ padding: '4px 9px', minHeight: 'unset' }}
                    className="rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer hover:border-emerald-500"
                  >
                    + {preset.split(' ').slice(0, 3).join(' ')}...
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.rescuePlan || ''}
                onChange={(e) => setPermit({ ...permit, rescuePlan: e.target.value })}
                placeholder="Detallar medios de descenso rápido, pértiga, PEMP o brigada..."
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider block m-0">
                Descripción de la Tarea en Altura
              </label>
              <textarea
                rows={4}
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.description || ''}
                onChange={(e) => setPermit({ ...permit, description: e.target.value })}
                placeholder="Ej. Montaje de bandejas portacables en nave industrial a 6 m..."
              />
            </div>
          </div>

          {/* Dictamen Técnico */}
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className={`${labelClass} m-0`}>Conclusiones y Dictamen Técnico (Res. SRT 61/23)</label>
              <button
                type="button"
                onClick={handleGenerateConclusions}
                disabled={isGeneratingAi}
                style={{ padding: '6px 12px', minHeight: 'unset' }}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
              >
                <Sparkles size={14} />
                <span>{isGeneratingAi ? 'Redactando...' : 'Generar Dictamen Automático'}</span>
              </button>
            </div>
            <textarea
              rows={4}
              className={`${inputClass} font-mono text-xs leading-relaxed`}
              style={{ marginBottom: 0 }}
              value={permit.observations || ''}
              onChange={(e) => setPermit({ ...permit, observations: e.target.value })}
              placeholder="Presioná 'Generar Dictamen Automático' o redactá tus observaciones..."
            />
          </div>

          {/* Bloque 6: Firmas Reglamentarias (Estilo exacto Aptitudes Médicas) */}
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Firmas Reglamentarias en el Documento PDF
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'operator', label: 'Operario' },
                  { id: 'professional', label: 'Profesional HyS' },
                  { id: 'supervisor', label: 'Supervisor' },
                ].map((sig) => {
                  const active = showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => setShowSignatures((s: any) => ({ ...s, [sig.id]: !active }))}
                      style={{ padding: '6px 12px', minHeight: 'unset' }}
                      className={`rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}{sig.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 text-center mb-1">
                VISTA PREVIA DE FIRMAS EN EL DOCUMENTO
              </div>
              <PdfSignatures
                compact={true}
                hideFooter={true}
                data={pdfPayload}
                box1={
                  showSignatures.operator
                    ? {
                        title: 'OPERARIO AUTORIZADO',
                        subtitle: (permit.workerName || 'Trabajador en Altura').toUpperCase(),
                        signatureUrl: permit.operatorSignature || permit.signature || null,
                        isProfessional: false,
                      }
                    : null
                }
                box2={
                  showSignatures.professional
                    ? {
                        title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                        subtitle: (professional.name || 'Especialista HyS').toUpperCase(),
                        signatureUrl: permit.professionalSignature || professional.signature || null,
                        stampUrl: permit.professionalStamp || professional.stamp || null,
                        isProfessional: true,
                        license: professional.license,
                      }
                    : null
                }
                box3={
                  showSignatures.supervisor
                    ? {
                        title: 'SUPERVISOR / EMPLEADOR',
                        subtitle: (permit.supervisor || 'Supervisor de Trabajo').toUpperCase(),
                        signatureUrl: permit.supervisorSignature || null,
                        isProfessional: false,
                      }
                    : null
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
              {showSignatures.operator && (
                <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                  <SignatureCanvas
                    onSave={(sig) =>
                      setPermit((prev: any) => ({ ...prev, operatorSignature: sig || '', signature: sig || '' }))
                    }
                    initialImage={permit.operatorSignature || permit.signature}
                    label="Firma del Operario (Opcional)"
                  />
                </div>
              )}

              {showSignatures.professional && (
                <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl shadow-xs">
                  <SignatureCanvas
                    onSave={(sig) => setPermit((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                    initialImage={permit.professionalSignature || professional.signature || ''}
                    label={`Firma Profesional HyS (${professional.name || 'Actuante'})`}
                  />
                </div>
              )}

              {showSignatures.supervisor && (
                <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                  <SignatureCanvas
                    onSave={(sig) => setPermit((prev: any) => ({ ...prev, supervisorSignature: sig || '' }))}
                    initialImage={permit.supervisorSignature}
                    label="Firma del Supervisor (Opcional)"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Botones de Acción Inferiores — Exacto a Aptitudes Médicas */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => navigate('/working-at-height')}
              style={{
                backgroundColor: '#dc2626',
                color: '#ffffff',
                border: 'none',
                padding: '12px 22px',
                minHeight: 'unset',
                fontSize: '13px',
                fontWeight: '900',
                borderRadius: '12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)',
              }}
            >
              <ArrowLeft size={18} /> Cancelar / Volver
            </button>
            <button
              type="button"
              onClick={() => setPreviewModalOpen(true)}
              style={{
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                padding: '12px 22px',
                minHeight: 'unset',
                fontSize: '13px',
                fontWeight: '900',
                borderRadius: '12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
              }}
            >
              <Printer size={18} /> Vista Previa / Imprimir A4
            </button>
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              style={{
                backgroundColor: '#0d9488',
                color: '#ffffff',
                border: 'none',
                padding: '12px 20px',
                minHeight: 'unset',
                fontSize: '13px',
                fontWeight: '900',
                borderRadius: '12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(13, 148, 136, 0.3)',
              }}
            >
              <Share2 size={18} /> Compartir
            </button>
            <button
              type="button"
              onClick={() => requirePro(handleSave)}
              style={{
                backgroundColor: '#059669',
                color: '#ffffff',
                border: 'none',
                padding: '12px 26px',
                minHeight: 'unset',
                fontSize: '13px',
                fontWeight: '900',
                borderRadius: '12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(5, 150, 105, 0.4)',
              }}
            >
              <CheckCircle2 size={18} />
              <span>{isEdit ? 'Actualizar Permiso PTSA' : 'Guardar Permiso PTSA'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal de Previsualización A4 */}
      {previewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-700/80 bg-slate-800/90 select-none gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-lg font-bold text-white leading-tight truncate m-0">
                    Vista Previa A4 • Permiso en Altura PTSA
                  </h2>
                  <p className="text-xs text-slate-400 truncate m-0">
                    Res. SRT 61/23 • Cálculo DLC, inspección de arnés y firmas
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    requirePro(() => printElementAsDocument('working-at-height-preview-modal', printDocTitle, false))
                  }
                  style={{ padding: '8px 14px', minHeight: 'unset' }}
                  className="flex items-center gap-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-lg transition-all cursor-pointer"
                >
                  <Printer size={16} /> <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  onClick={() => setPreviewModalOpen(false)}
                  style={{ padding: 0, minHeight: 'unset' }}
                  className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-950/70">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                <WorkingAtHeightPdf data={pdfPayload} customId="working-at-height-preview-modal" />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span>Resolución SRT 61/23 &amp; Dec. 911/96 • Formato A4 Vertical</span>
              <button
                onClick={() => setPreviewModalOpen(false)}
                style={{ padding: '6px 12px', minHeight: 'unset' }}
                className="text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        elementIdToPrint="working-at-height-form-print"
        title="Permiso de Trabajo Seguro en Altura (PTSA)"
        text={`Permiso PTSA Res. SRT 61/23: ${permit.workerName || 'Operario'}`}
        rawMessage={`Permiso PTSA Res. SRT 61/23: ${permit.workerName || 'Operario'}`}
        fileName={`Permiso_PTSA_${permit.workerName ? permit.workerName.replace(/\s+/g, '_') : 'Altura'}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="working-at-height-form-print" aria-hidden="true">
        <WorkingAtHeightPdf data={pdfPayload} customId="working-at-height-form-print" />
      </div>
    </AnimatedPage>
  );
}
