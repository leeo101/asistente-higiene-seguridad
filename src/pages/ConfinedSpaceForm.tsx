import React, { useState, useEffect } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Tent,
  CheckCircle2,
  Printer,
  Share2,
  AlertOctagon,
  Wind,
  Activity,
  ShieldCheck,
  Plus,
  Trash2,
  X,
  Check,
  Sparkles,
  FileText,
  Users,
  Lock,
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ShareModal from '../components/ShareModal';
import VoiceDictationButton from '../components/VoiceDictationButton';
import ConfinedSpacePdf from '../components/ConfinedSpacePdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import WorkerMedicalChecker from '../components/WorkerMedicalChecker';
import { evaluateAtmosphericConditions } from '../utils/srtProtocols';
import type { GasStratum } from '../types/confinedSpace';

const CONFINED_SPACE_TYPES = [
  { id: 'tank', name: 'Tanque de Almacenamiento', icon: '🛢️' },
  { id: 'vessel', name: 'Recipiente a Presión / Reactor', icon: '📦' },
  { id: 'silo', name: 'Silo / Tolva', icon: '🏭' },
  { id: 'pit', name: 'Fosa / Pozo Profundo', icon: '⬇️' },
  { id: 'tunnel', name: 'Túnel / Conducto Subterráneo', icon: '🚇' },
  { id: 'sewer', name: 'Alcantarilla / Red Pluvial', icon: '🕳️' },
  { id: 'manhole', name: 'Cámara de Inspección / Manhole', icon: '⭕' },
  { id: 'other', name: 'Otro Recinto Confinado', icon: '📍' },
];

const POTENTIAL_HAZARDS = [
  { id: 'atmospheric', name: 'Atmosférico Peligroso', icon: '💨' },
  { id: 'engulfment', name: 'Atrapamiento / Hundimiento', icon: '🌊' },
  { id: 'configuration', name: 'Configuración Atrapante', icon: '📐' },
  { id: 'electrical', name: 'Riesgo Eléctrico', icon: '⚡' },
  { id: 'mechanical', name: 'Piezas Móviles / Mecánico', icon: '🔧' },
  { id: 'thermal', name: 'Estrés Térmico', icon: '🔥' },
  { id: 'noise', name: 'Ruido / Resonancia', icon: '🔊' },
  { id: 'fall', name: 'Caída / Desnivel', icon: '⬇️' },
  { id: 'chemical', name: 'Químico / Corrosivo', icon: '🧪' },
  { id: 'biological', name: 'Agentes Biológicos', icon: '🦠' },
];

const STRATA_OPTIONS: { id: GasStratum; label: string }[] = [
  { id: 'general', label: 'General (Múltiple)' },
  { id: 'piso', label: 'Piso / Fondo (H₂S)' },
  { id: 'medio', label: 'Centro (CO)' },
  { id: 'techo', label: 'Techo (CH₄ / Metano)' },
];

const ISOLATION_ITEMS = [
  { key: 'valvesClosedAndLocked', label: 'Válvulas cerradas y bloqueadas' },
  { key: 'blindFlangesInstalled', label: 'Brida ciega / desacople físico' },
  { key: 'electricalLockoutApplied', label: 'Bloqueo eléctrico LOTO aplicado' },
  { key: 'linesPurgedAndCleaned', label: 'Cañerías purgadas y lavadas' },
  { key: 'mechanicalDrivesDeenergized', label: 'Accionamientos mecánicos aislados' },
];

const RESCUE_ITEMS = [
  { key: 'tripodAndWinchAvailable', label: 'Trípode y malacate listos' },
  { key: 'fullBodyHarnessClassAorE', label: 'Arnés integral clase A/E' },
  { key: 'retractableLifeline', label: 'Línea de vida autorretráctil' },
  { key: 'standbySCBAAvailable', label: 'Equipo ERA / SCBA de rescate' },
  { key: 'directCommunicationTested', label: 'Comunicación radial probada' },
];

const VENTILATION_ITEMS = [
  { key: 'forced', label: 'Ventilación Forzada Positiva' },
  { key: 'extractive', label: 'Ventilación Extractiva' },
  { key: 'natural', label: 'Ventilación Natural' },
  { key: 'continuous', label: 'Ventilación Continua Activa' },
];

const inputClass =
  'w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white';
const labelClass =
  'block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider';

export default function ConfinedSpaceForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [showShareModal, setShowShareModal] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [newEntrant, setNewEntrant] = useState('');

  useDocumentTitle(isEdit ? 'Editar Permiso Espacio Confinado' : 'Permiso Espacio Confinado Res. SRT 953/10');

  const [permit, setPermit] = useState<any>(() => {
    const edit = location.state?.editData;
    if (edit) return edit;
    const clone = location.state?.cloneData;
    if (clone) return clone;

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
      spaceName: '',
      spaceType: 'tank',
      internalVolumeM3: '',
      location: '',
      department: '',
      description: '',
      duration: 'Jornada Continua (Máx. 8 horas)',
      createdAt: new Date().toISOString(),
      hazards: ['atmospheric'],
      team: {
        entrants: [],
        attendant: '',
        supervisor: '',
        rescue: 'Servicio de Intervención Rápida Interno',
      },
      instrument: {
        brand: 'Industrial Scientific / RAE',
        model: 'Ventis Pro 5 / QRAE 3',
        serialNumber: 'SN-2024-',
        calibrationDate: new Date().toISOString().split('T')[0],
        bumpTestVerified: true,
      },
      gasMonitoring: {
        o2: '20.9',
        lel: '0',
        co: '0',
        h2s: '0',
        time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
        stratum: 'general' as GasStratum,
      },
      isolation: {
        valvesClosedAndLocked: true,
        blindFlangesInstalled: true,
        electricalLockoutApplied: true,
        linesPurgedAndCleaned: true,
        mechanicalDrivesDeenergized: true,
      },
      ventilation: {
        natural: false,
        forced: true,
        extractive: false,
        continuous: true,
      },
      rescue: {
        tripodAndWinchAvailable: true,
        fullBodyHarnessClassAorE: true,
        retractableLifeline: true,
        standbySCBAAvailable: true,
        directCommunicationTested: true,
      },
      observations: '',
      operatorName: '',
      operatorSignature: '',
      supervisorName: '',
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
          name: data.fullName || data.name || '',
          license: data.matricula || data.license || '',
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

  const currentAtmosphericEvaluation = evaluateAtmosphericConditions({
    o2: parseFloat(permit.gasMonitoring?.o2) || 0,
    lel: parseFloat(permit.gasMonitoring?.lel) || 0,
    co: parseFloat(permit.gasMonitoring?.co) || 0,
    h2s: parseFloat(permit.gasMonitoring?.h2s) || 0,
    stratum: permit.gasMonitoring?.stratum || 'general',
  });

  const toggleHazard = (hazardId: string) => {
    const current = Array.isArray(permit.hazards) ? permit.hazards : [];
    const updated = current.includes(hazardId)
      ? current.filter((h: string) => h !== hazardId)
      : [...current, hazardId];
    setPermit({ ...permit, hazards: updated });
  };

  const handleAddEntrant = () => {
    const trimmed = newEntrant.trim();
    if (!trimmed) return;
    const prev = Array.isArray(permit.team?.entrants) ? permit.team.entrants : [];
    if (prev.includes(trimmed)) {
      toast.error('Ese entrante ya fue agregado');
      return;
    }
    setPermit({
      ...permit,
      team: { ...permit.team, entrants: [...prev, trimmed] },
    });
    setNewEntrant('');
  };

  const handleRemoveEntrant = (idx: number) => {
    const prev = Array.isArray(permit.team?.entrants) ? permit.team.entrants : [];
    setPermit({
      ...permit,
      team: { ...permit.team, entrants: prev.filter((_: any, i: number) => i !== idx) },
    });
  };

  const handleGenerateConclusions = () => {
    setIsGeneratingAi(true);
    setTimeout(() => {
      const isAtmSafe = currentAtmosphericEvaluation.isSafeToEnter;
      const gas = permit.gasMonitoring || {};
      const spaceName = permit.spaceName || 'recinto confinado';

      let text = `DICTAMEN TÉCNICO DE HABILITACIÓN PARA ESPACIOS CONFINADOS (RES. S.R.T. N° 953/10):\n\n`;

      if (isAtmSafe) {
        text += `1. EVALUACIÓN ATMOSFÉRICA PRE-INGRESO: APROBADA Y SEGURA.\n`;
        text += `Parámetros medidos in-situ: O2 ${gas.o2}%, LEL ${gas.lel}%, CO ${gas.co} ppm (CMP ≤ 25 ppm Res. 295/03), H2S ${gas.h2s} ppm (CMP ≤ 10 ppm Res. 295/03) en estrato ${String(gas.stratum || 'GENERAL').toUpperCase()}.\n\n`;
        text += `2. CONDICIONES OPERATIVAS Y MEDIDAS DE CONTROL:\n`;
        text += `- Enclavamiento y bloqueo LOTO verificado en ${spaceName}.\n`;
        text += `- Ventilación mecánica y monitoreo continuo activos durante toda la permanencia.\n`;
        text += `- Vigía exterior permanente (${permit.team?.attendant || 'designado'}) en boca de acceso con comunicación radial.\n`;
        text += `- Sistema de rescate exterior listo (trípode, malacate y arnés integral).\n\n`;
        text += `CONCLUSIÓN: Se autoriza el ingreso de los trabajadores habilitados para el presente turno.`;
      } else {
        text += `1. EVALUACIÓN ATMOSFÉRICA PRE-INGRESO: NO CONFORME / PROHIBICIÓN DE INGRESO.\n`;
        text += `Parámetros medidos: O2 ${gas.o2}%, LEL ${gas.lel}%, CO ${gas.co} ppm, H2S ${gas.h2s} ppm.\n`;
        currentAtmosphericEvaluation.warnings.forEach((w) => {
          text += `- ALERTA CRÍTICA: ${w}\n`;
        });
        text += `\nACCIONES CORRECTIVAS INMEDIATAS:\n`;
        text += `- Forzar ventilación mecánica continua durante 30 minutos y reevaluar estratos (piso, centro y techo).\n`;
        text += `- Prohibido el ingreso bajo las condiciones actuales (Res. SRT 953/10).`;
      }

      setPermit((prev: any) => ({ ...prev, observations: text }));
      setIsGeneratingAi(false);
      toast.success('Dictamen técnico generado conforme a Res. SRT 953/10');
    }, 350);
  };

  const handleSave = () => {
    if (!permit.spaceName || !permit.team?.attendant || !permit.team?.supervisor) {
      toast.error('Complete los campos obligatorios (*): Nombre del recinto, Vigía exterior y Supervisor.');
      return;
    }

    const saved = safeGetLocalStorage<any[]>('confined_space_permits_db', []);
    let updated;

    const saveObj = {
      ...permit,
      companyId: permit.companyId || activeCompany?.id,
      cuit: permit.cuit || '',
      companyName: permit.companyName || activeCompany?.name || '',
      establishmentAddress: permit.establishmentAddress || permit.location || '',
      art: permit.art || '',
      signature: permit.supervisorSignature || permit.signature || '',
      supervisorSignature: permit.supervisorSignature || permit.signature || '',
      atmosphericReadings: Array.isArray(permit.atmosphericReadings) ? permit.atmosphericReadings : [],
      atmosphericStatus: currentAtmosphericEvaluation.status,
      isSafeToEnter: currentAtmosphericEvaluation.isSafeToEnter,
    };

    if (isEdit) {
      updated = saved.map((p: any) => (p.id === permit.id ? saveObj : p));
      toast.success('Permiso PTSEC actualizado');
    } else {
      const nowIso = new Date().toISOString();
      const isSafe = currentAtmosphericEvaluation.isSafeToEnter;
      const newEntry = {
        ...saveObj,
        id: `CS-${Date.now()}`,
        createdAt: nowIso,
        status: isSafe ? 'active' : 'pending',
        ...(isSafe
          ? {
              authorizedAt: nowIso,
              validFrom: nowIso,
              validUntil: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
            }
          : {}),
      };
      updated = [newEntry, ...saved];

      if (isSafe) {
        const savedActive = safeGetLocalStorage<any[]>('confined_space_active_db', []);
        const updatedActive = [newEntry, ...savedActive];
        localStorage.setItem('confined_space_active_db', JSON.stringify(updatedActive));
        syncCollection('confined_space_active_db', updatedActive);
      }

      toast.success(
        isSafe
          ? 'Permiso PTSEC generado y activado con éxito'
          : 'Permiso PTSEC guardado en PENDIENTE (atmósfera no apta para ingreso)'
      );
    }

    localStorage.setItem('confined_space_permits_db', JSON.stringify(updated));
    syncCollection('confined_space_permits_db', updated);
    navigate('/confined-space');
  };

  const pdfPayload = {
    ...permit,
    createdAt: permit.createdAt || new Date().toISOString(),
    professionalSignature: permit.professionalSignature || professional.signature,
    professionalStamp: permit.professionalStamp || professional.stamp,
    professionalName: permit.professionalName || professional.name,
    professionalLicense: permit.professionalLicense || professional.license,
  };

  const printDocTitle = `PTSEC_Confinado_${(permit.spaceName || 'Recinto').replace(/\s+/g, '_')}`;

  const gasBoxTone = (key: string, val: string) => {
    const v = parseFloat(val);
    if (isNaN(v) || val === '') return 'border-slate-300 bg-slate-50 dark:bg-slate-900';
    const ok =
      key === 'o2'
        ? v >= 19.5 && v <= 23.5
        : key === 'lel'
        ? v <= 10
        : key === 'co'
        ? v <= 25
        : v <= 10;
    return ok
      ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
      : 'border-rose-500 bg-rose-50 dark:bg-rose-950/40';
  };

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        <PremiumHeader
          title="Espacios Confinados"
          subtitle="Permiso de Trabajo Seguro (PTSEC) • Res. S.R.T. N° 953/10 & Res. 295/03"
          icon={<Tent size={36} color="#ffffff" />}
          logoSrc="/logos/espacios-confinados.png"
        />

        {/* Tarjeta Principal Estilo Aptitudes Médicas */}
        <div className="glass-card p-5 sm:p-8 mt-6 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl space-y-6">
          {/* Header interno */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/confined-space')}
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
                  {isEdit ? 'Editar Permiso PTSEC' : 'Nuevo Permiso en Espacio Confinado (PTSEC)'}
                </h2>
                <p className="m-0 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Monitoreo atmosférico estratificado, bloqueo LOTO, rescate y roles reglamentarios
                </p>
              </div>
            </div>

            <VoiceDictationButton
              enableAI
              label="Dictar datos (IA)"
              aiSchema={{
                companyName: 'Razón social o empresa',
                spaceName: 'Nombre del recinto confinado',
                location: 'Sector o ubicación',
                description: 'Descripción de la tarea',
                attendant: 'Nombre del vigía exterior',
                supervisor: 'Nombre del supervisor',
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
                  spaceName: fields.spaceName || prev.spaceName,
                  location: fields.location || prev.location,
                  description: fields.description || prev.description,
                  team: {
                    ...prev.team,
                    attendant: fields.attendant || prev.team?.attendant || '',
                    supervisor: fields.supervisor || prev.team?.supervisor || '',
                  },
                }))
              }
            />
          </div>

          {/* Banner de Auditoría Atmosférica en Vivo (Estilo Aptitudes Médicas) */}
          {!currentAtmosphericEvaluation.isSafeToEnter ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-xs uppercase tracking-wider">
                  <AlertOctagon size={16} /> Auditoría Atmosférica Res. S.R.T. N° 953/10 — INGRESO BLOQUEADO
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase">
                  PROHIBIDO INGRESAR
                </span>
              </div>
              <ul className="m-0 pl-4 space-y-1 text-xs text-amber-900 dark:text-amber-200 font-semibold list-disc">
                {currentAtmosphericEvaluation.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/50 flex items-center justify-between flex-wrap gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Atmósfera respirable y no explosiva conforme a Res. SRT 953/10 y Res. 295/03 (O₂: {permit.gasMonitoring?.o2}%, LEL: {permit.gasMonitoring?.lel}%, CO: {permit.gasMonitoring?.co} ppm, H₂S: {permit.gasMonitoring?.h2s} ppm).
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                APTO INGRESO
              </span>
            </div>
          )}

          {/* Bloque 1: Datos Patronales y del Recinto */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Nombre del Recinto Confinado *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.spaceName || ''}
                onChange={(e) => setPermit({ ...permit, spaceName: e.target.value })}
                placeholder="Ej. Tanque TK-104 / Cámara Pluvial 2"
              />
            </div>

            <div>
              <label className={labelClass}>Tipo de Recinto</label>
              <select
                className={`${inputClass} cursor-pointer`}
                style={{ marginBottom: 0 }}
                value={permit.spaceType || 'tank'}
                onChange={(e) => setPermit({ ...permit, spaceType: e.target.value })}
              >
                {CONFINED_SPACE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.icon} {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Ubicación / Sector</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.location || ''}
                onChange={(e) => setPermit({ ...permit, location: e.target.value })}
                placeholder="Ej. Planta Tratamiento Efluentes"
              />
            </div>

            <div>
              <label className={labelClass}>Razón Social Empleador</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.companyName || ''}
                onChange={(e) => setPermit({ ...permit, companyName: e.target.value })}
                placeholder="Ej. Industrias Químicas S.A."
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
                placeholder="Ej. Galeno ART"
              />
            </div>

            <div>
              <label className={labelClass}>Volumen Interno (m³)</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.internalVolumeM3 || ''}
                onChange={(e) => setPermit({ ...permit, internalVolumeM3: e.target.value })}
                placeholder="Ej. 45"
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
                placeholder="08:00 a 16:00 hs (Máx. 8h)"
              />
            </div>

            <div>
              <label className={labelClass}>Detector Multigás (Marca / Serie)</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.instrument?.brand || ''}
                onChange={(e) =>
                  setPermit({
                    ...permit,
                    instrument: { ...permit.instrument, brand: e.target.value },
                  })
                }
                placeholder="Ej. Ventis Pro 5 / SN-2024"
              />
            </div>
          </div>

          {/* Bloque 2: Monitoreo Atmosférico Estratificado */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Activity size={16} className="text-emerald-600" />
                Monitoreo Atmosférico Estratificado (Res. SRT 953/10 &amp; Res. 295/03)
              </span>
              <span
                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-md ${
                  currentAtmosphericEvaluation.isSafeToEnter
                    ? 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-rose-700 bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {currentAtmosphericEvaluation.isSafeToEnter ? '✓ Atmósfera Segura' : '⛔ Condición Peligrosa'}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {STRATA_OPTIONS.map((st) => {
                const active = (permit.gasMonitoring?.stratum || 'general') === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      setPermit({
                        ...permit,
                        gasMonitoring: { ...permit.gasMonitoring, stratum: st.id },
                      })
                    }
                    style={{ padding: '8px 10px', minHeight: 'unset' }}
                    className={`rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {active ? '✓ ' : ''}{st.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { key: 'o2', label: 'O₂ (%)', hint: '19.5 – 23.5%' },
                { key: 'lel', label: 'LEL (%)', hint: '≤ 10% LEL' },
                { key: 'co', label: 'CO (ppm)', hint: '≤ 25 ppm' },
                { key: 'h2s', label: 'H₂S (ppm)', hint: '≤ 10 ppm' },
              ].map((g) => (
                <div
                  key={g.key}
                  className={`p-3 rounded-xl border-2 transition-colors ${gasBoxTone(g.key, permit.gasMonitoring?.[g.key] ?? '')}`}
                >
                  <label className="block text-[11px] font-black text-slate-700 dark:text-slate-200 uppercase mb-1">
                    {g.label}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 font-black text-base text-slate-900 dark:text-white outline-none"
                    style={{ marginBottom: 0 }}
                    value={permit.gasMonitoring?.[g.key] ?? ''}
                    onChange={(e) =>
                      setPermit({
                        ...permit,
                        gasMonitoring: { ...permit.gasMonitoring, [g.key]: e.target.value },
                      })
                    }
                  />
                  <span className="text-[10px] font-bold text-slate-500 block mt-1">{g.hint}</span>
                </div>
              ))}

              <div className="p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 col-span-2 sm:col-span-1">
                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-200 uppercase mb-1">
                  Hora Control
                </label>
                <input
                  type="time"
                  className="w-full p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-black text-sm text-slate-900 dark:text-white outline-none"
                  style={{ marginBottom: 0 }}
                  value={permit.gasMonitoring?.time || ''}
                  onChange={(e) =>
                    setPermit({
                      ...permit,
                      gasMonitoring: { ...permit.gasMonitoring, time: e.target.value },
                    })
                  }
                />
                <span className="text-[10px] font-bold text-slate-500 block mt-1">Monitoreo continuo</span>
              </div>
            </div>
          </div>

          {/* Bloque 3: Peligros Potenciales (Chips) */}
          <div className="space-y-2">
            <label className={labelClass}>Peligros Potenciales Identificados en el Recinto</label>
            <div className="flex flex-wrap gap-2">
              {POTENTIAL_HAZARDS.map((h) => {
                const active = Array.isArray(permit.hazards) && permit.hazards.includes(h.id);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHazard(h.id)}
                    style={{ padding: '7px 12px', minHeight: 'unset' }}
                    className={`rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                      active
                        ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    {h.icon} {h.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bloque 4: Aislamiento LOTO, Ventilación y Rescate (Tarjetas Táctiles Verdes/Rojas estilo Aptitudes Médicas) */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-5">
            {/* Aislamiento LOTO */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                <Lock size={15} className="text-amber-600" />
                Enclavamiento y Bloqueo de Energías (LOTO)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ISOLATION_ITEMS.map((item) => {
                  const ok = permit.isolation?.[item.key] !== false;
                  return (
                    <div
                      key={item.key}
                      onClick={() =>
                        setPermit({
                          ...permit,
                          isolation: { ...permit.isolation, [item.key]: !ok },
                        })
                      }
                      style={{
                        backgroundColor: ok ? '#dcfce7' : '#fff5f5',
                        border: ok ? '2px solid #16a34a' : '1px solid #fca5a5',
                        color: ok ? '#15803d' : '#991b1b',
                        padding: '11px 13px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: '800' }}>{item.label}</span>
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
              </div>
            </div>

            {/* Ventilación */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                <Wind size={15} className="text-sky-600" />
                Sistema de Ventilación del Recinto
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {VENTILATION_ITEMS.map((item) => {
                  const ok = Boolean(permit.ventilation?.[item.key]);
                  return (
                    <div
                      key={item.key}
                      onClick={() =>
                        setPermit({
                          ...permit,
                          ventilation: { ...permit.ventilation, [item.key]: !ok },
                        })
                      }
                      style={{
                        backgroundColor: ok ? '#dbeafe' : '#ffffff',
                        border: ok ? '2px solid #2563eb' : '1px solid #cbd5e1',
                        color: ok ? '#1e40af' : '#475569',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: '800' }}>{item.label}</span>
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '6px',
                          backgroundColor: ok ? '#2563eb' : '#cbd5e1',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          fontWeight: '900',
                          flexShrink: 0,
                        }}
                      >
                        {ok ? '✓' : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rescate sin Ingreso */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                <ShieldCheck size={15} className="text-emerald-600" />
                Sistema de Rescate sin Ingreso y Comunicación
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {RESCUE_ITEMS.map((item) => {
                  const ok = permit.rescue?.[item.key] !== false;
                  return (
                    <div
                      key={item.key}
                      onClick={() =>
                        setPermit({
                          ...permit,
                          rescue: { ...permit.rescue, [item.key]: !ok },
                        })
                      }
                      style={{
                        backgroundColor: ok ? '#dcfce7' : '#fff5f5',
                        border: ok ? '2px solid #16a34a' : '1px solid #fca5a5',
                        color: ok ? '#15803d' : '#991b1b',
                        padding: '11px 13px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: '800' }}>{item.label}</span>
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
              </div>
            </div>
          </div>

          {/* Bloque 5: Personal Asignado y Roles Reglamentarios */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              <Users size={16} className="text-blue-600" />
              Personal Asignado y Roles Reglamentarios (Res. SRT 953/10)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Vigía Exterior Permanente (Standby) *</label>
                <input
                  type="text"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.team?.attendant || ''}
                  onChange={(e) =>
                    setPermit({ ...permit, team: { ...permit.team, attendant: e.target.value } })
                  }
                  placeholder="Nombre del vigía en boca de acceso"
                />
              </div>

              <div>
                <label className={labelClass}>Supervisor de Entrada Habilitante *</label>
                <input
                  type="text"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.team?.supervisor || ''}
                  onChange={(e) =>
                    setPermit({ ...permit, team: { ...permit.team, supervisor: e.target.value } })
                  }
                  placeholder="Nombre del supervisor responsable"
                />
              </div>

              <div>
                <label className={labelClass}>Equipo / Servicio de Rescate</label>
                <input
                  type="text"
                  className={inputClass}
                  style={{ marginBottom: 0 }}
                  value={permit.team?.rescue || ''}
                  onChange={(e) =>
                    setPermit({ ...permit, team: { ...permit.team, rescue: e.target.value } })
                  }
                  placeholder="Brigada Interna / Bomberos"
                />
              </div>
            </div>

            {/* Entrantes Autorizados */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <div className="flex-1">
                  <WorkerMedicalChecker
                    value={newEntrant}
                    riskType="confined"
                    label="Agregar Entrante Autorizado (Verifica Apto Confinados)"
                    placeholder="Nombre y apellido o DNI del entrante..."
                    onChange={(val) => setNewEntrant(val)}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddEntrant}
                  style={{ padding: '11px 16px', minHeight: 'unset' }}
                  className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Plus size={15} /> Agregar Entrante
                </button>
              </div>

              {Array.isArray(permit.team?.entrants) && permit.team.entrants.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {permit.team.entrants.map((entrant: string, idx: number) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <span>👤 {entrant}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveEntrant(idx)}
                        style={{ padding: 0, minHeight: 'unset' }}
                        className="w-6 h-6 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 flex items-center justify-center border-none cursor-pointer"
                        title="Quitar entrante"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bloque 6: Descripción y Dictamen Técnico */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <label className={labelClass}>Descripción de la Tarea a Ejecutar</label>
              <textarea
                rows={4}
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.description || ''}
                onChange={(e) => setPermit({ ...permit, description: e.target.value })}
                placeholder="Ej. Limpieza interior, inspección de soldaduras y medición de espesores..."
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className={`${labelClass} m-0`}>Dictamen Técnico y Observaciones</label>
                <button
                  type="button"
                  onClick={handleGenerateConclusions}
                  disabled={isGeneratingAi}
                  style={{ padding: '5px 11px', minHeight: 'unset' }}
                  className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Sparkles size={13} />
                  <span>{isGeneratingAi ? 'Redactando...' : 'Generar Dictamen'}</span>
                </button>
              </div>
              <textarea
                rows={4}
                className={`${inputClass} font-mono text-xs leading-relaxed`}
                style={{ marginBottom: 0 }}
                value={permit.observations || ''}
                onChange={(e) => setPermit({ ...permit, observations: e.target.value })}
                placeholder="Presioná 'Generar Dictamen' o redactá tus observaciones..."
              />
            </div>
          </div>

          {/* Bloque 7: Firmas Reglamentarias (Estilo Aptitudes Médicas) */}
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Firmas Reglamentarias en el Documento PDF
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'operator', label: 'Vigía Exterior' },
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
                        title: 'OPERADOR / VIGÍA EXTERIOR',
                        subtitle: (permit.team?.attendant || 'Vigía Standby').toUpperCase(),
                        signatureUrl: permit.operatorSignature || null,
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
                        subtitle: (permit.team?.supervisor || 'Supervisor Autorizante').toUpperCase(),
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
                    onSave={(sig) => setPermit((prev: any) => ({ ...prev, operatorSignature: sig || '' }))}
                    initialImage={permit.operatorSignature}
                    label="Firma del Vigía Exterior (Opcional)"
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

          {/* Botones de Acción Inferiores — Estilo Aptitudes Médicas */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => navigate('/confined-space')}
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
              <span>{isEdit ? 'Actualizar Permiso PTSEC' : 'Guardar Permiso PTSEC'}</span>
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
                    Vista Previa A4 • Permiso Espacio Confinado PTSEC
                  </h2>
                  <p className="text-xs text-slate-400 truncate m-0">
                    Res. SRT 953/10 &amp; Res. 295/03 • Monitoreo atmosférico y firmas
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    requirePro(() => printElementAsDocument('confined-space-preview-modal', printDocTitle, false))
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
                <ConfinedSpacePdf data={pdfPayload} customId="confined-space-preview-modal" />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span>Resolución SRT 953/10 &amp; Res. 295/03 • Formato A4 Vertical</span>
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
        elementIdToPrint="confined-space-form-print"
        title="Permiso de Espacio Confinado (PTSEC)"
        text={`Permiso PTSEC Res. SRT 953/10: ${permit.spaceName || 'Recinto'}`}
        rawMessage={`Permiso PTSEC Res. SRT 953/10: ${permit.spaceName || 'Recinto'}`}
        fileName={`Permiso_PTSEC_${permit.spaceName ? permit.spaceName.replace(/\s+/g, '_') : 'Confinado'}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="confined-space-form-print" aria-hidden="true">
        <ConfinedSpacePdf data={pdfPayload} customId="confined-space-form-print" />
      </div>
    </AnimatedPage>
  );
}
