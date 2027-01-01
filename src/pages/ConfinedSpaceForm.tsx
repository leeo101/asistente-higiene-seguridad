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
  AlertTriangle,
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
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import WorkerMedicalChecker from '../components/WorkerMedicalChecker';
import {
  evaluateStratifiedAtmosphere,
  validateConfinedPermitForEmission,
  generateSequentialPtsecCode,
  buildPtsecPdfFileName,
} from '../utils/confinedSpaceHelpers';
import type { GasStratum } from '../types/confinedSpace';

const CONFINED_SPACE_TYPES = [
  { id: 'tank', name: 'Tanque de Almacenamiento' },
  { id: 'vessel', name: 'Recipiente a Presión / Reactor' },
  { id: 'silo', name: 'Silo / Tolva' },
  { id: 'pit', name: 'Fosa / Pozo Profundo' },
  { id: 'tunnel', name: 'Túnel / Conducto Subterráneo' },
  { id: 'sewer', name: 'Alcantarilla / Red Pluvial' },
  { id: 'manhole', name: 'Cámara de Inspección / Manhole' },
  { id: 'other', name: 'Otro Recinto Confinado' },
];

const POTENTIAL_HAZARDS = [
  { id: 'atmospheric', name: 'Atmosférico Peligroso' },
  { id: 'engulfment', name: 'Atrapamiento / Hundimiento' },
  { id: 'configuration', name: 'Configuración Atrapante' },
  { id: 'electrical', name: 'Riesgo Eléctrico' },
  { id: 'mechanical', name: 'Piezas Móviles / Mecánico' },
  { id: 'thermal', name: 'Estrés Térmico' },
  { id: 'noise', name: 'Ruido / Resonancia' },
  { id: 'fall', name: 'Caída / Desnivel' },
  { id: 'chemical', name: 'Químico / Corrosivo' },
  { id: 'biological', name: 'Agentes Biológicos' },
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
  'w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]';
const labelClass =
  'block text-[11px] font-mono font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider';

export default function ConfinedSpaceForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { companies, activeCompany, isAllCompanies } = useCompany();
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

    const defaultEmpresa = activeCompany && !isAllCompanies ? activeCompany.name || '' : '';
    const defaultCuit = activeCompany && !isAllCompanies ? activeCompany.cuit || '' : '';
    const defaultAddress = activeCompany && !isAllCompanies ? activeCompany.address || activeCompany.establishment || '' : '';
    const defaultArt = activeCompany && !isAllCompanies ? activeCompany.art || '' : '';

    const emptyStratum = { o2: '', lel: '', co: '', h2s: '', time: '' };

    return {
      id: '',
      permitCode: '',
      companyId: activeCompany && !isAllCompanies ? activeCompany.id : '',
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
      hotWorkInside: false,
      createdAt: new Date().toISOString(),
      hazards: ['atmospheric'],
      team: {
        entrants: [],
        attendant: '',
        supervisor: '',
        rescue: '',
      },
      instrument: {
        brand: '',
        model: '',
        serialNumber: '',
        calibrationDate: '',
        calibrationDueDate: '',
        bumpTestVerified: false,
      },
      gasStrata: {
        techo: { ...emptyStratum },
        medio: { ...emptyStratum },
        piso: { ...emptyStratum },
      },
      gasMonitoring: {
        o2: '',
        lel: '',
        co: '',
        h2s: '',
        time: '',
        stratum: 'general' as GasStratum,
      },
      isolation: {
        valvesClosedAndLocked: false,
        blindFlangesInstalled: false,
        electricalLockoutApplied: false,
        linesPurgedAndCleaned: false,
        mechanicalDrivesDeenergized: false,
      },
      ventilation: {
        natural: false,
        forced: false,
        extractive: false,
        continuous: false,
      },
      rescue: {
        tripodAndWinchAvailable: false,
        fullBodyHarnessClassAorE: false,
        retractableLifeline: false,
        standbySCBAAvailable: false,
        directCommunicationTested: false,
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

  const currentAtmosphericEvaluation = evaluateStratifiedAtmosphere(permit);

  const updateStratumField = (stratum: 'techo' | 'medio' | 'piso', field: string, value: string) => {
    setPermit((prev: any) => {
      const currentStrata = prev.gasStrata || {
        techo: { o2: '', lel: '', co: '', h2s: '', time: '' },
        medio: { o2: '', lel: '', co: '', h2s: '', time: '' },
        piso: { o2: '', lel: '', co: '', h2s: '', time: '' },
      };
      const updatedStrata = {
        ...currentStrata,
        [stratum]: { ...(currentStrata[stratum] || {}), [field]: value },
      };
      return {
        ...prev,
        gasStrata: updatedStrata,
        gasMonitoring: updatedStrata.medio.o2 !== '' ? { ...updatedStrata.medio, stratum: 'medio' } : prev.gasMonitoring,
      };
    });
  };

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
      const strata = permit.gasStrata || {};
      const spaceName = permit.spaceName || 'recinto confinado';

      let text = `DICTAMEN TÉCNICO DE HABILITACIÓN PARA ESPACIOS CONFINADOS (RES. S.R.T. N° 953/10):\n\n`;

      if (currentAtmosphericEvaluation.status === 'pending') {
        text += `1. EVALUACIÓN ATMOSFÉRICA PRE-INGRESO: PENDIENTE DE MEDICIÓN EN LOS 3 ESTRATOS (Techo, Centro y Fondo).\n`;
        text += `No se autoriza el ingreso hasta completar las mediciones y verificar Bump Test del detector multigás.\n`;
      } else if (isAtmSafe) {
        text += `1. EVALUACIÓN ATMOSFÉRICA PRE-INGRESO: APROBADA Y SEGURA EN LOS 3 ESTRATOS.\n`;
        text += `- Techo: O2 ${strata.techo?.o2 ?? '-'}%, LEL ${strata.techo?.lel ?? '-'}%, CO ${strata.techo?.co ?? '-'} ppm, H2S ${strata.techo?.h2s ?? '-'} ppm.\n`;
        text += `- Centro: O2 ${strata.medio?.o2 ?? '-'}%, LEL ${strata.medio?.lel ?? '-'}%, CO ${strata.medio?.co ?? '-'} ppm, H2S ${strata.medio?.h2s ?? '-'} ppm.\n`;
        text += `- Fondo: O2 ${strata.piso?.o2 ?? '-'}%, LEL ${strata.piso?.lel ?? '-'}%, CO ${strata.piso?.co ?? '-'} ppm, H2S ${strata.piso?.h2s ?? '-'} ppm.\n\n`;
        text += `2. CONDICIONES OPERATIVAS Y MEDIDAS DE CONTROL:\n`;
        text += `- Enclavamiento y bloqueo LOTO verificado en ${spaceName}.\n`;
        text += `- Ventilación y monitoreo continuo activos durante toda la permanencia.\n`;
        text += `- Vigía exterior permanente (${permit.team?.attendant || 'designado'}) en boca de acceso con comunicación radial.\n\n`;
        text += `CONCLUSIÓN: Se autoriza el ingreso de los trabajadores habilitados para el presente turno (máx. 8 hs).`;
      } else {
        text += `1. EVALUACIÓN ATMOSFÉRICA PRE-INGRESO: NO CONFORME / PROHIBICIÓN DE INGRESO.\n`;
        currentAtmosphericEvaluation.reasons.forEach((w) => {
          text += `- ALERTA CRÍTICA: ${w}\n`;
        });
        text += `\nACCIONES CORRECTIVAS INMEDIATAS:\n`;
        text += `- Forzar ventilación mecánica continua y reevaluar los 3 estratos (techo, centro y fondo).\n`;
        text += `- Prohibido el ingreso bajo las condiciones actuales (Res. SRT 953/10).`;
      }

      setPermit((prev: any) => ({ ...prev, observations: text }));
      setIsGeneratingAi(false);
      toast.success('Dictamen técnico generado conforme a Res. SRT 953/10');
    }, 350);
  };

  const handleSave = () => {
    const missing = validateConfinedPermitForEmission(permit);
    if (missing.length > 0) {
      toast.error(`No se puede emitir el PTSEC. Faltan datos obligatorios: ${missing.join(', ')}.`);
      return;
    }

    const saved = safeGetLocalStorage<any[]>('confined_space_permits_db', []);
    let updated;
    const permitCode = permit.permitCode || generateSequentialPtsecCode(saved);

    const saveObj = {
      ...permit,
      permitCode,
      companyId: permit.companyId || (activeCompany && !isAllCompanies ? activeCompany.id : ''),
      cuit: permit.cuit || '',
      companyName: permit.companyName || '',
      establishmentAddress: permit.establishmentAddress || '',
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
          ? `Permiso ${permitCode} habilitado y activado con éxito`
          : `Permiso ${permitCode} guardado en PENDIENTE (atmósfera no apta para ingreso)`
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

  const printDocTitle = buildPtsecPdfFileName(pdfPayload).replace(/\.pdf$/i, '');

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
      <div className="container pb-[5.5rem] min-h-[100vh] flex flex-col" style={{ paddingTop: '6.25rem' }}>
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Espacios Confinados', to: '/confined-space' },
            { label: isEdit ? 'Editar Permiso PTSEC' : 'Nuevo Permiso PTSEC' }
          ]}
          title={isEdit ? 'Editar Permiso PTSEC' : 'Nuevo Permiso en Espacio Confinado (PTSEC)'}
          subtitle="Res. S.R.T. N° 953/10 & Res. 295/03 · Monitoreo atmosférico estratificado, LOTO y rescate"
          action={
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
          }
        />

        {/* Tarjeta Principal Industrial Técnica */}
        <div
          className="p-4 sm:p-6 rounded-lg space-y-6"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            boxShadow: 'none'
          }}
        >
          {/* Banner de Auditoría Atmosférica en Vivo */}
          {currentAtmosphericEvaluation.status === 'pending' ? (
            <div
              className="p-3.5 rounded-lg flex items-center justify-between flex-wrap gap-2 text-xs font-semibold"
              style={{
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                color: '#B45309'
              }}
            >
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>
                  Pendiente de medición atmosférica en 3 estratos (Techo, Medio y Fondo) conforme a Res. S.R.T. N° 953/10 e IRAM 3625. Cargá las lecturas reales del detector multigás para evaluar aptitud de ingreso.
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-mono font-bold uppercase">
                PENDIENTE DE MEDICIÓN
              </span>
            </div>
          ) : !currentAtmosphericEvaluation.isSafeToEnter ? (
            <div
              className="p-3.5 rounded-lg space-y-2"
              style={{
                background: 'rgba(220, 38, 38, 0.08)',
                border: '1px solid rgba(220, 38, 38, 0.35)'
              }}
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold text-xs uppercase tracking-wider font-mono">
                  <AlertOctagon size={15} /> Auditoría Atmosférica Res. S.R.T. N° 953/10 — INGRESO BLOQUEADO
                </div>
                <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono font-bold uppercase">
                  PROHIBIDO INGRESAR
                </span>
              </div>
              <ul className="m-0 pl-4 space-y-1 text-xs text-red-700 dark:text-red-300 font-medium list-disc">
                {currentAtmosphericEvaluation.reasons.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div
              className="p-3 rounded-lg flex items-center justify-between flex-wrap gap-2 text-xs font-semibold"
              style={{
                background: 'rgba(22, 163, 74, 0.08)',
                border: '1px solid rgba(22, 163, 74, 0.3)',
                color: '#16A34A'
              }}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="shrink-0" />
                <span>
                  Atmósfera respirable y no explosiva conforme a Res. SRT 953/10 y Res. 295/03 (O₂: {permit.gasMonitoring?.o2}%, LEL: {permit.gasMonitoring?.lel}%, CO: {permit.gasMonitoring?.co} ppm, H₂S: {permit.gasMonitoring?.h2s} ppm).
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#16A34A] text-white text-[10px] font-mono font-bold uppercase">
                APTO INGRESO
              </span>
            </div>
          )}

          {/* Bloque 1: Datos Patronales y del Recinto */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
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
                    {t.name}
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
              <label className={labelClass}>Razón Social Empleador *</label>
              {companies && companies.length > 0 && (
                <select
                  className={`${inputClass} cursor-pointer mb-1.5`}
                  style={{ marginBottom: '6px' }}
                  value={permit.companyId || ''}
                  onChange={(e) => {
                    const selected = companies.find((c: any) => c.id === e.target.value);
                    if (selected) {
                      setPermit((prev: any) => ({
                        ...prev,
                        companyId: selected.id,
                        companyName: selected.name || prev.companyName,
                        cuit: selected.cuit || prev.cuit || '',
                        art: selected.art || prev.art || '',
                        establishmentAddress: selected.address || prev.establishmentAddress || '',
                      }));
                    } else {
                      setPermit((prev: any) => ({ ...prev, companyId: '' }));
                    }
                  }}
                >
                  <option value="">-- Seleccionar empresa cliente --</option>
                  {companies.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.cuit ? ` (${c.cuit})` : ''}
                    </option>
                  ))}
                </select>
              )}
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
              <label className={labelClass}>Detector Multigás (Marca / Modelo / Serie)</label>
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
                placeholder="Ej. MSA Altair 4XR / S/N 2026-041"
              />
            </div>

            <div>
              <label className={labelClass}>Última Calibración Detector</label>
              <input
                type="date"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.instrument?.calibrationDate || ''}
                onChange={(e) =>
                  setPermit({
                    ...permit,
                    instrument: { ...permit.instrument, calibrationDate: e.target.value },
                  })
                }
              />
            </div>

            <div>
              <label className={labelClass}>Vigencia Calibración</label>
              <input
                type="date"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={permit.instrument?.calibrationDueDate || ''}
                onChange={(e) =>
                  setPermit({
                    ...permit,
                    instrument: { ...permit.instrument, calibrationDueDate: e.target.value },
                  })
                }
              />
            </div>

            <div className="flex items-end">
              <label className="w-full h-[42px] px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] flex items-center gap-2.5 cursor-pointer text-xs font-bold text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={Boolean(permit.instrument?.bumpTestVerified)}
                  onChange={(e) =>
                    setPermit({
                      ...permit,
                      instrument: { ...permit.instrument, bumpTestVerified: e.target.checked },
                    })
                  }
                  className="accent-[#F59E0B] w-4 h-4 shrink-0"
                />
                <span>Bump Test / Prueba funcional OK *</span>
              </label>
            </div>
          </div>

          {/* Bloque 2: Monitoreo Atmosférico Estratificado (3 Estratos Obligatorios) */}
          <div
            className="p-4 rounded-lg space-y-4"
            style={{
              background: 'var(--color-background)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2">
                <Activity size={15} style={{ color: 'var(--color-text-muted)' }} />
                Monitoreo Atmosférico Estratificado — 3 Estratos (Res. SRT 953/10 · IRAM 3625)
              </span>
              <span
                className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded"
                style={
                  currentAtmosphericEvaluation.status === 'danger'
                    ? { background: 'rgba(220, 38, 38, 0.1)', color: '#DC2626', border: '1px solid rgba(220, 38, 38, 0.3)' }
                    : currentAtmosphericEvaluation.status === 'pending'
                    ? { background: 'rgba(100, 116, 139, 0.12)', color: '#475569', border: '1px solid rgba(100, 116, 139, 0.3)' }
                    : { background: 'rgba(22, 163, 74, 0.1)', color: '#16A34A', border: '1px solid rgba(22, 163, 74, 0.3)' }
                }
              >
                {currentAtmosphericEvaluation.status === 'danger'
                  ? 'Condición Peligrosa — Prohibido Ingreso'
                  : currentAtmosphericEvaluation.status === 'pending'
                  ? 'Pendiente de Medición'
                  : 'Atmósfera Segura'}
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(permit.hotWorkInside)}
                onChange={(e) => setPermit({ ...permit, hotWorkInside: e.target.checked })}
                className="accent-[#DC2626] w-4 h-4 shrink-0"
              />
              <span>Incluye Trabajo en Caliente dentro del recinto (exige <strong>0% LEL</strong> estricto)</span>
            </label>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[10px] font-mono uppercase text-[var(--color-text-muted)]">
                    <th className="py-2 pr-2 text-left">Estrato Obligatorio</th>
                    <th className="py-2 px-1.5 text-center">O₂ (%)<div className="font-normal">19.5–23.5</div></th>
                    <th className="py-2 px-1.5 text-center">LEL (%)<div className="font-normal">{permit.hotWorkInside ? '0% Máx.' : '≤ 10%'}</div></th>
                    <th className="py-2 px-1.5 text-center">CO (ppm)<div className="font-normal">≤ 25</div></th>
                    <th className="py-2 px-1.5 text-center">H₂S (ppm)<div className="font-normal">≤ 10</div></th>
                    <th className="py-2 pl-1.5 text-center">Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {(
                    [
                      { key: 'techo', label: 'Superior / Techo', hint: 'Gases livianos (CH₄)' },
                      { key: 'medio', label: 'Medio / Centro', hint: 'Zona respiratoria (CO)' },
                      { key: 'piso', label: 'Inferior / Fondo', hint: 'Gases pesados (H₂S)' },
                    ] as const
                  ).map((st) => {
                    const row = permit.gasStrata?.[st.key] || { o2: '', lel: '', co: '', h2s: '', time: '' };
                    return (
                      <tr key={st.key}>
                        <td className="py-2 pr-2">
                          <div className="font-bold text-[var(--color-text)]">{st.label}</div>
                          <div className="text-[10px] text-[var(--color-text-muted)]">{st.hint}</div>
                        </td>
                        {(['o2', 'lel', 'co', 'h2s'] as const).map((field) => (
                          <td key={field} className="py-1.5 px-1">
                            <input
                              type="number"
                              step="0.1"
                              placeholder="—"
                              value={row[field] ?? ''}
                              onChange={(e) => updateStratumField(st.key, field, e.target.value)}
                              className={`w-full min-w-[68px] p-1.5 rounded border text-center font-bold text-sm text-[var(--color-text)] outline-none ${gasBoxTone(field, String(row[field] ?? ''))}`}
                              style={{ marginBottom: 0 }}
                            />
                          </td>
                        ))}
                        <td className="py-1.5 pl-1">
                          <input
                            type="time"
                            value={row.time || ''}
                            onChange={(e) => updateStratumField(st.key, 'time', e.target.value)}
                            className="w-full min-w-[92px] p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono text-[var(--color-text)] outline-none"
                            style={{ marginBottom: 0 }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
                    style={{
                      padding: '6px 11px',
                      minHeight: 'unset',
                      background: active ? '#F59E0B' : 'var(--color-background)',
                      color: active ? '#0B0D10' : 'var(--color-text-muted)',
                      border: active ? '1px solid #D97706' : '1px solid var(--color-border)',
                      borderRadius: '6px',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="text-xs font-bold cursor-pointer transition-colors"
                  >
                    {h.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bloque 4: Aislamiento LOTO, Ventilación y Rescate */}
          <div
            className="p-4 rounded-lg space-y-5"
            style={{
              background: 'var(--color-background)',
              border: '1px solid var(--color-border)'
            }}
          >
            {/* Aislamiento LOTO */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider">
                <Lock size={14} style={{ color: 'var(--color-text-muted)' }} />
                Enclavamiento y Bloqueo de Energías (LOTO)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {ISOLATION_ITEMS.map((item) => {
                  const ok = Boolean(permit.isolation?.[item.key]);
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
                        backgroundColor: ok ? 'rgba(22, 163, 74, 0.09)' : 'rgba(220, 38, 38, 0.08)',
                        border: ok ? '1px solid rgba(22, 163, 74, 0.45)' : '1px solid rgba(220, 38, 38, 0.35)',
                        color: 'var(--color-text)',
                        padding: '10px 12px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>{item.label}</span>
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '4px',
                          backgroundColor: ok ? '#16A34A' : '#DC2626',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {ok ? <Check size={13} /> : <X size={13} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ventilación */}
            <div className="space-y-2.5 pt-3 border-t border-[var(--color-border)]">
              <div className="flex items-center gap-2 text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider">
                <Wind size={14} style={{ color: 'var(--color-text-muted)' }} />
                Sistema de Ventilación del Recinto
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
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
                        backgroundColor: ok ? 'rgba(245, 158, 11, 0.12)' : 'var(--color-surface)',
                        border: ok ? '1px solid rgba(245, 158, 11, 0.55)' : '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        padding: '10px 12px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>{item.label}</span>
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '4px',
                          backgroundColor: ok ? '#F59E0B' : 'transparent',
                          border: ok ? '1px solid #D97706' : '1px solid var(--color-border)',
                          color: '#0B0D10',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {ok ? <Check size={13} /> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rescate sin Ingreso */}
            <div className="space-y-2.5 pt-3 border-t border-[var(--color-border)]">
              <div className="flex items-center gap-2 text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider">
                <ShieldCheck size={14} style={{ color: 'var(--color-text-muted)' }} />
                Sistema de Rescate sin Ingreso y Comunicación
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {RESCUE_ITEMS.map((item) => {
                  const ok = Boolean(permit.rescue?.[item.key]);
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
                        backgroundColor: ok ? 'rgba(22, 163, 74, 0.09)' : 'rgba(220, 38, 38, 0.08)',
                        border: ok ? '1px solid rgba(22, 163, 74, 0.45)' : '1px solid rgba(220, 38, 38, 0.35)',
                        color: 'var(--color-text)',
                        padding: '10px 12px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>{item.label}</span>
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '4px',
                          backgroundColor: ok ? '#16A34A' : '#DC2626',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {ok ? <Check size={13} /> : <X size={13} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bloque 5: Personal Asignado y Roles Reglamentarios */}
          <div
            className="p-4 rounded-lg space-y-4"
            style={{
              background: 'var(--color-background)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center gap-2 text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider">
              <Users size={15} style={{ color: 'var(--color-text-muted)' }} />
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
            <div className="pt-3 border-t border-[var(--color-border)] space-y-3">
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
                  style={{
                    padding: '10px 14px',
                    minHeight: 'unset',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Plus size={15} /> Agregar Entrante
                </button>
              </div>

              {Array.isArray(permit.team?.entrants) && permit.team.entrants.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {permit.team.entrants.map((entrant: string, idx: number) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold"
                      style={{
                        background: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)'
                      }}
                    >
                      <span>{entrant}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveEntrant(idx)}
                        style={{
                          padding: 0,
                          minHeight: 'unset',
                          background: 'transparent',
                          border: 'none',
                          color: '#DC2626',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                        className="w-5 h-5 flex items-center justify-center cursor-pointer"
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
                  style={{
                    padding: '5px 10px',
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Sparkles size={13} style={{ color: '#F59E0B' }} />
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

          {/* Bloque 7: Firmas Reglamentarias */}
          <div className="space-y-4 pt-3 border-t border-[var(--color-border)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider">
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
                      style={{
                        padding: '6px 11px',
                        minHeight: 'unset',
                        background: active ? '#F59E0B' : 'var(--color-background)',
                        color: active ? '#0B0D10' : 'var(--color-text-muted)',
                        border: active ? '1px solid #D97706' : '1px solid var(--color-border)',
                        borderRadius: '6px',
                        boxShadow: 'none',
                        marginBottom: 0
                      }}
                      className="text-xs font-bold cursor-pointer transition-colors"
                    >
                      {active ? '✓ ' : '+ '}{sig.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 text-center mb-1">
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              {showSignatures.operator && (
                <div
                  className="p-3.5 rounded-lg"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                >
                  <SignatureCanvas
                    onSave={(sig) => setPermit((prev: any) => ({ ...prev, operatorSignature: sig || '' }))}
                    initialImage={permit.operatorSignature}
                    label="Firma del Vigía Exterior (Obligatoria)"
                  />
                </div>
              )}

              {showSignatures.professional && (
                <div
                  className="p-3.5 rounded-lg"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                >
                  <SignatureCanvas
                    onSave={(sig) => setPermit((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                    initialImage={permit.professionalSignature || professional.signature || ''}
                    label={`Firma Profesional HyS (${(professional.name || 'Actuante').trim()})`}
                  />
                </div>
              )}

              {showSignatures.supervisor && (
                <div
                  className="p-3.5 rounded-lg"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                >
                  <SignatureCanvas
                    onSave={(sig) => setPermit((prev: any) => ({ ...prev, supervisorSignature: sig || '' }))}
                    initialImage={permit.supervisorSignature}
                    label="Firma del Supervisor de Entrada (Obligatoria)"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Botones de Acción Inferiores Sobrios */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-5 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => navigate('/confined-space')}
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '9px 16px',
                minHeight: 'unset',
                fontSize: '0.8rem',
                fontWeight: 600,
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <ArrowLeft size={15} /> Cancelar
            </button>
            <button
              type="button"
              onClick={() => setPreviewModalOpen(true)}
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '9px 16px',
                minHeight: 'unset',
                fontSize: '0.8rem',
                fontWeight: 600,
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <Printer size={15} /> Vista Previa A4
            </button>
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '9px 16px',
                minHeight: 'unset',
                fontSize: '0.8rem',
                fontWeight: 600,
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <Share2 size={15} /> Compartir
            </button>
            <button
              type="button"
              onClick={() => requirePro(handleSave)}
              style={{
                backgroundColor: '#F59E0B',
                color: '#0B0D10',
                border: '1px solid #D97706',
                padding: '9px 20px',
                minHeight: 'unset',
                fontSize: '0.8rem',
                fontWeight: 700,
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <CheckCircle2 size={16} />
              <span>{isEdit ? 'Actualizar Permiso PTSEC' : 'Guardar Permiso PTSEC'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal de Previsualización A4 */}
      {previewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
          style={{ backgroundColor: 'rgba(11, 13, 16, 0.76)' }}
        >
          <div
            className="relative w-full max-w-[960px] h-[92dvh] flex flex-col rounded-lg overflow-hidden"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          >
            <div
              className="flex items-center justify-between px-4 sm:px-5 py-3 select-none gap-2"
              style={{ borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="p-2 rounded-md shrink-0"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                >
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold leading-tight truncate m-0" style={{ color: 'var(--color-text)' }}>
                    Vista Previa A4 · Permiso Espacio Confinado PTSEC
                  </h2>
                  <p className="text-xs truncate m-0" style={{ color: 'var(--color-text-muted)' }}>
                    Res. SRT 953/10 &amp; Res. 295/03 · Monitoreo atmosférico y firmas
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    requirePro(() => {
                      const missing = validateConfinedPermitForEmission(permit);
                      if (missing.length > 0) {
                        toast.error(
                          `No se puede emitir el PDF habilitado. Faltan: ${missing.join(', ')}.`
                        );
                        return;
                      }
                      printElementAsDocument('confined-space-preview-modal', printDocTitle, false);
                    })
                  }
                  style={{
                    padding: '8px 14px',
                    minHeight: 'unset',
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-2 text-xs font-bold cursor-pointer"
                >
                  <Printer size={15} /> <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  onClick={() => setPreviewModalOpen(false)}
                  style={{
                    padding: 0,
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-200 dark:bg-slate-950">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-md overflow-hidden border border-slate-300">
                <ConfinedSpacePdf data={pdfPayload} customId="confined-space-preview-modal" />
              </div>
            </div>

            <div
              className="px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs"
              style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}
            >
              <span>Resolución SRT 953/10 &amp; Res. 295/03 · Formato A4 Vertical</span>
              <button
                onClick={() => setPreviewModalOpen(false)}
                style={{
                  padding: '6px 12px',
                  minHeight: 'unset',
                  background: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="text-xs font-semibold cursor-pointer"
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
        fileName={`${printDocTitle}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="confined-space-form-print" aria-hidden="true">
        <ConfinedSpacePdf data={pdfPayload} customId="confined-space-form-print" />
      </div>
    </AnimatedPage>
  );
}
