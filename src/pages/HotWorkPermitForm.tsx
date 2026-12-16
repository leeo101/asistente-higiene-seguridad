import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Flame,
  ArrowLeft,
  ShieldCheck,
  AlertOctagon,
  CheckCircle2,
  Printer,
  Share2,
  Check,
  X,
  FileText,
  Activity,
  HardHat,
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { usePaywall } from '../hooks/usePaywall';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getHotWorkLocalTodayIso, evaluateHotWorkCompliance } from '../utils/hotWorkHelpers';
import { printElementAsDocument } from '../utils/pdfHelper';
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import HotWorkPdf from '../components/HotWorkPdf';
import ShareModal from '../components/ShareModal';
import {
  HotWorkPermitData,
  HOT_WORK_ACTIVITIES,
  NFPA_51B_REQUIREMENTS,
} from '../data/hotWorkData';
import toast from 'react-hot-toast';

const PPE_ITEMS: { key: keyof HotWorkPermitData['ppe']; label: string }[] = [
  { key: 'weldingHelmet', label: 'Careta de Soldar / Protección Facial' },
  { key: 'leatherGloves', label: 'Guantes de Descarne / Soldador' },
  { key: 'leatherApron', label: 'Delantal / Polainas de Cuero' },
  { key: 'safetyBoots', label: 'Calzado de Seguridad' },
  { key: 'respiratorFumes', label: 'Respirador Humos Metálicos' },
  { key: 'earProtection', label: 'Protección Auditiva' },
];

const inputClass =
  'w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white';
const labelClass =
  'block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider';

export default function HotWorkPermitForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const { requirePro } = usePaywall();

  const editData = (location.state as any)?.editData as HotWorkPermitData | undefined;
  const isEdit = Boolean(editData?.id);

  const [permitNumber] = useState(editData?.permitNumber || `HOT-${Date.now().toString().slice(-6)}`);
  const [date, setDate] = useState(editData?.date || getHotWorkLocalTodayIso());
  const [startTime, setStartTime] = useState(editData?.startTime || '08:00');
  const [endTime, setEndTime] = useState(editData?.endTime || '17:00');
  const [locationStr, setLocationStr] = useState(editData?.location || activeCompany?.name || '');
  const [area, setArea] = useState(editData?.area || '');
  const [activityType, setActivityType] = useState(editData?.activityType || 'smaw');
  const [description, setDescription] = useState(editData?.description || '');
  const [operatorName, setOperatorName] = useState(editData?.operatorName || '');
  const [operatorCuil, setOperatorCuil] = useState(editData?.operatorCuil || '');
  const [supervisorName, setSupervisorName] = useState(editData?.supervisorName || '');
  const [fireWatchName, setFireWatchName] = useState(editData?.fireWatchName || '');
  const [fireWatchPostCheckTime, setFireWatchPostCheckTime] = useState<number>(
    editData?.fireWatchPostCheckTime ?? 60
  );

  // Atmósfera
  const [gasRequired, setGasRequired] = useState<boolean>(Boolean(editData?.gasMeasurement?.required));
  const [oxygenPercent, setOxygenPercent] = useState<number>(editData?.gasMeasurement?.oxygenPercent ?? 20.9);
  const [lelPercent, setLelPercent] = useState<number>(editData?.gasMeasurement?.lelPercent ?? 0);
  const [coPpm, setCoPpm] = useState<number>(editData?.gasMeasurement?.coPpm ?? 0);
  const [h2sPpm, setH2sPpm] = useState<number>(editData?.gasMeasurement?.h2sPpm ?? 0);
  const [testerName, setTesterName] = useState(editData?.gasMeasurement?.testerName || '');
  const [equipmentModel, setEquipmentModel] = useState(editData?.gasMeasurement?.equipmentModel || '');

  // Checklist NFPA 51B
  const [checklist, setChecklist] = useState<Record<string, boolean>>(
    editData?.checklist
      ? {
          combustiblesCleared11m: Boolean(editData.checklist.combustiblesCleared11m),
          floorsProtected: Boolean(editData.checklist.floorsProtected),
          wallHolesCovered: Boolean(editData.checklist.wallHolesCovered),
          pipesPurgedInerted: Boolean(editData.checklist.pipesPurgedInerted),
          extinguisherOnSite: Boolean(editData.checklist.extinguisherOnSite),
          fireScreensInstalled: Boolean(editData.checklist.fireScreensInstalled),
          ventilationActive: Boolean(editData.checklist.ventilationActive),
          fireWatchAssigned: Boolean(editData.checklist.fireWatchAssigned),
          sprinklersProtected: Boolean(editData.checklist.sprinklersProtected),
        }
      : {
          combustiblesCleared11m: false,
          floorsProtected: false,
          wallHolesCovered: false,
          pipesPurgedInerted: false,
          extinguisherOnSite: false,
          fireScreensInstalled: false,
          ventilationActive: false,
          fireWatchAssigned: false,
          sprinklersProtected: false,
        }
  );
  const [extinguisherType, setExtinguisherType] = useState(editData?.checklist?.extinguisherType || 'ABC 5kg');

  // EPP
  const [ppe, setPpe] = useState<HotWorkPermitData['ppe']>(
    editData?.ppe || {
      weldingHelmet: true,
      leatherGloves: true,
      leatherApron: true,
      safetyBoots: true,
      respiratorFumes: false,
      earProtection: true,
    }
  );

  const [notes, setNotes] = useState(editData?.notes || '');
  const [operatorSig, setOperatorSig] = useState<string | null>(editData?.operatorSignature || null);
  const [supervisorSig, setSupervisorSig] = useState<string | null>(editData?.supervisorSignature || null);
  const [fireWatchSig, setFireWatchSig] = useState<string | null>(editData?.fireWatchSignature || null);
  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    professional: true,
    supervisor: true,
  });
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const [professional, setProfessional] = useState<{
    name: string;
    license: string;
    signature: string | null;
    stamp: string | null;
  }>({ name: '', license: '', signature: null, stamp: null });

  useEffect(() => {
    window.scrollTo(0, 0);
    try {
      const lsPersonal = localStorage.getItem('personalData');
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      let name = '';
      let license = '';
      let signature: string | null = legacySig || null;
      let stamp: string | null = null;
      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        name = pd.fullName || pd.name || '';
        license = pd.matricula || pd.license || '';
      }
      if (lsStamp) {
        const sd = JSON.parse(lsStamp);
        signature = sd.signature || signature;
        stamp = sd.stamp || null;
      }
      setProfessional({ name, license, signature, stamp });
    } catch {}
  }, []);

  const totalChecks = NFPA_51B_REQUIREMENTS.length;
  const completedChecks = NFPA_51B_REQUIREMENTS.filter((item) => checklist[item.id]).length;

  const handleToggleCheck = (id: string) => {
    setChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleMarkAllChecksOk = () => {
    const next: Record<string, boolean> = { ...checklist };
    NFPA_51B_REQUIREMENTS.forEach((r) => {
      next[r.id] = true;
    });
    setChecklist(next);
    toast.success('Checklist NFPA 51B marcado conforme (8/8)');
  };

  const buildPermitObject = (): HotWorkPermitData => ({
    id: editData?.id || `hw_${Date.now()}`,
    companyId: editData?.companyId || activeCompany?.id,
    permitNumber,
    date,
    startTime,
    endTime,
    location: locationStr,
    area,
    activityType,
    description,
    operatorName,
    operatorCuil,
    supervisorName,
    fireWatchName,
    fireWatchPostCheckTime,
    gasMeasurement: {
      required: gasRequired,
      oxygenPercent,
      lelPercent,
      coPpm,
      h2sPpm,
      testedAt: editData?.gasMeasurement?.testedAt || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      testerName,
      equipmentModel,
    },
    checklist: {
      combustiblesCleared11m: Boolean(checklist.combustiblesCleared11m),
      floorsProtected: Boolean(checklist.floorsProtected),
      wallHolesCovered: Boolean(checklist.wallHolesCovered),
      pipesPurgedInerted: Boolean(checklist.pipesPurgedInerted),
      extinguisherOnSite: Boolean(checklist.extinguisherOnSite),
      extinguisherType,
      fireScreensInstalled: Boolean(checklist.fireScreensInstalled),
      ventilationActive: Boolean(checklist.ventilationActive),
      fireWatchAssigned: Boolean(checklist.fireWatchAssigned),
      sprinklersProtected: Boolean(checklist.sprinklersProtected),
    },
    ppe,
    operatorSignature: operatorSig || undefined,
    supervisorSignature: supervisorSig || undefined,
    fireWatchSignature: fireWatchSig || undefined,
    status: editData?.status || 'active',
    notes: notes.trim() || '',
    createdAt: editData?.createdAt || new Date().toISOString(),
  });

  const livePermit = buildPermitObject();
  const liveCompliance = evaluateHotWorkCompliance(livePermit);

  const pdfPayload = {
    ...livePermit,
    companyName: activeCompany?.name || locationStr || 'Establecimiento',
    cuit: activeCompany?.cuit || '',
    art: activeCompany?.art || '',
    professionalName: professional.name,
    professionalLicense: professional.license,
    professionalSignature: professional.signature,
    professionalStamp: professional.stamp,
    showSignatures,
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!operatorName.trim() || !supervisorName.trim() || !fireWatchName.trim()) {
      toast.error('Completa los nombres del Operador, Supervisor y Vigía de Incendio.');
      return;
    }

    if (gasRequired && lelPercent > 0) {
      toast.error('¡Peligro! Para trabajo en caliente se exige 0% LEL (NFPA 51B / Dec. 351/79). No se puede habilitar.');
      return;
    }

    if (gasRequired && (oxygenPercent < 19.5 || oxygenPercent > 23.5)) {
      toast.error('¡Peligro! El nivel de Oxígeno (O₂) debe estar entre 19.5% y 23.5%.');
      return;
    }

    const newPermit = buildPermitObject();
    const list = safeGetLocalStorage<HotWorkPermitData[]>('hot_work_permits_db', []);
    const updated = isEdit
      ? list.map((p) => (p.id === newPermit.id ? newPermit : p))
      : [newPermit, ...list];

    localStorage.setItem('hot_work_permits_db', JSON.stringify(updated));
    syncCollection('hot_work_permits_db', updated);

    toast.success(isEdit ? 'Permiso en caliente actualizado' : 'Permiso de trabajo en caliente emitido exitosamente');
    navigate('/hot-work');
  };

  const printDocTitle = `Permiso_Trabajo_Caliente_${permitNumber}`;

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        <PremiumHeader
          title="Trabajo en Caliente"
          subtitle="Prevención de incendios, corte y soldadura • NFPA 51B & Dec. 351/79 Cap. 18"
          icon={<Flame size={36} color="#ffffff" />}
          logoSrc="/logos/trabajo-en-caliente.png"
        />

        {/* Tarjeta Principal Estilo Aptitudes Médicas */}
        <form
          onSubmit={handleSave}
          className="glass-card p-5 sm:p-8 mt-6 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl space-y-6"
        >
          {/* Header interno */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/hot-work')}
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
                  {isEdit ? `Editar Permiso ${permitNumber}` : `Nuevo Permiso en Caliente (${permitNumber})`}
                </h2>
                <p className="m-0 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Verificación de radio de 11 m, explosímetro 0% LEL, extintor y vigía post-tarea
                </p>
              </div>
            </div>

            <span className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 font-mono">
              {permitNumber}
            </span>
          </div>

          {/* Banner de Auditoría NFPA 51B en Vivo (Estilo Aptitudes Médicas) */}
          {!liveCompliance.atmosphereSafe || liveCompliance.needsCapa ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-xs uppercase tracking-wider">
                  <AlertOctagon size={16} /> Auditoría Regulatoria NFPA 51B / Dec. 351/79
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase">
                  {!liveCompliance.atmosphereSafe ? 'PELIGRO EXPLOSIÓN' : 'CONTROLES PENDIENTES'}
                </span>
              </div>
              <ul className="m-0 pl-4 space-y-1 text-xs text-amber-900 dark:text-amber-200 font-semibold list-disc">
                {liveCompliance.reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/50 flex items-center justify-between flex-wrap gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Condiciones conformes a NFPA 51B y Dec. 351/79 Cap. 18 ({completedChecks}/{totalChecks} controles verificados, guardia post-tarea de {fireWatchPostCheckTime} min).
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                APTO HABILITAR
              </span>
            </div>
          )}

          {/* Bloque 1: Datos de la Tarea, Horario y Responsables */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Fecha del Permiso *</label>
              <input
                type="date"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Hora de Inicio</label>
              <input
                type="time"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Hora de Finalización</label>
              <input
                type="time"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Tipo de Actividad en Caliente</label>
              <select
                className={`${inputClass} cursor-pointer`}
                style={{ marginBottom: 0 }}
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
              >
                {HOT_WORK_ACTIVITIES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Planta / Obra / Establecimiento *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={locationStr}
                onChange={(e) => setLocationStr(e.target.value)}
                placeholder="Ej. Nave Industrial 2"
              />
            </div>

            <div>
              <label className={labelClass}>Sector / Área Exacta</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Ej. Taller Mantenimiento / Línea 3"
              />
            </div>

            <div>
              <label className={labelClass}>Operador / Soldador *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Nombre y Apellido"
              />
            </div>

            <div>
              <label className={labelClass}>CUIL / DNI Operador</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={operatorCuil}
                onChange={(e) => setOperatorCuil(e.target.value)}
                placeholder="20-XXXXXXXX-X"
              />
            </div>

            <div>
              <label className={labelClass}>Supervisor Habilitante *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={supervisorName}
                onChange={(e) => setSupervisorName(e.target.value)}
                placeholder="Nombre del supervisor"
              />
            </div>

            <div>
              <label className={labelClass}>Vigía de Incendio (Fire Watch) *</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={fireWatchName}
                onChange={(e) => setFireWatchName(e.target.value)}
                placeholder="Nombre del vigía exclusivo"
              />
            </div>

            <div>
              <label className={labelClass}>Guardia Post-Trabajo (min)</label>
              <select
                className={`${inputClass} cursor-pointer`}
                style={{ marginBottom: 0 }}
                value={fireWatchPostCheckTime}
                onChange={(e) => setFireWatchPostCheckTime(Number(e.target.value))}
              >
                <option value={30}>30 minutos (Mínimo básico)</option>
                <option value={60}>60 minutos (Recomendado NFPA 51B)</option>
                <option value={120}>120 minutos (Riesgo alto / Combustibles)</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Extintor al Pie (&lt; 3 m)</label>
              <input
                type="text"
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={extinguisherType}
                onChange={(e) => setExtinguisherType(e.target.value)}
                placeholder="Ej. ABC 5kg / CO2 5kg"
              />
            </div>

            <div className="sm:col-span-2 md:col-span-3">
              <label className={labelClass}>Descripción de la Tarea Generadora de Calor / Chispas</label>
              <textarea
                rows={2}
                className={inputClass}
                style={{ marginBottom: 0 }}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Soldadura de soporte metálico y amolado en estructura de pasarela..."
              />
            </div>
          </div>

          {/* Bloque 2: Control de Atmósfera / Explosímetro */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Activity size={16} className="text-amber-600" />
                Medición de Atmósfera / Explosímetro (0% LEL Obligatorio)
              </span>
              <button
                type="button"
                onClick={() => setGasRequired((v) => !v)}
                style={{ padding: '6px 12px', minHeight: 'unset' }}
                className={`rounded-xl border text-xs font-extrabold cursor-pointer transition-all ${
                  gasRequired
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}
              >
                {gasRequired ? '✓ Control LEL Activo' : '+ Activar Control de Gases'}
              </button>
            </div>

            {gasRequired && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className={`p-3 rounded-xl border-2 ${lelPercent === 0 ? 'border-emerald-400 bg-emerald-50/70' : 'border-rose-500 bg-rose-50'}`}>
                    <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">LEL (% · Exige 0%)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="w-full p-2 rounded-lg bg-white border border-slate-300 font-black text-base text-slate-900 outline-none"
                      style={{ marginBottom: 0 }}
                      value={lelPercent}
                      onChange={(e) => setLelPercent(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                  <div className={`p-3 rounded-xl border-2 ${oxygenPercent >= 19.5 && oxygenPercent <= 23.5 ? 'border-emerald-400 bg-emerald-50/70' : 'border-rose-500 bg-rose-50'}`}>
                    <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">O₂ (% · 19.5–23.5)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="w-full p-2 rounded-lg bg-white border border-slate-300 font-black text-base text-slate-900 outline-none"
                      style={{ marginBottom: 0 }}
                      value={oxygenPercent}
                      onChange={(e) => setOxygenPercent(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                  <div className={`p-3 rounded-xl border-2 ${coPpm < 25 ? 'border-emerald-400 bg-emerald-50/70' : 'border-rose-500 bg-rose-50'}`}>
                    <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">CO (ppm · &lt; 25)</label>
                    <input
                      type="number"
                      className="w-full p-2 rounded-lg bg-white border border-slate-300 font-black text-base text-slate-900 outline-none"
                      style={{ marginBottom: 0 }}
                      value={coPpm}
                      onChange={(e) => setCoPpm(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                  <div className={`p-3 rounded-xl border-2 ${h2sPpm < 10 ? 'border-emerald-400 bg-emerald-50/70' : 'border-rose-500 bg-rose-50'}`}>
                    <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">H₂S (ppm · &lt; 10)</label>
                    <input
                      type="number"
                      className="w-full p-2 rounded-lg bg-white border border-slate-300 font-black text-base text-slate-900 outline-none"
                      style={{ marginBottom: 0 }}
                      value={h2sPpm}
                      onChange={(e) => setH2sPpm(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Responsable de Medición</label>
                    <input
                      type="text"
                      className={inputClass}
                      style={{ marginBottom: 0 }}
                      value={testerName}
                      onChange={(e) => setTesterName(e.target.value)}
                      placeholder="Nombre del técnico evaluador"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Modelo / Serie Explosímetro</label>
                    <input
                      type="text"
                      className={inputClass}
                      style={{ marginBottom: 0 }}
                      value={equipmentModel}
                      onChange={(e) => setEquipmentModel(e.target.value)}
                      placeholder="Ej. MSA Altair 4XR"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bloque 3: Checklist NFPA 51B (Tarjetas Táctiles Verdes/Rojas estilo Aptitudes Médicas) */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck size={16} className="text-emerald-600" />
                Checklist Obligatorio NFPA 51B — Radio de 11 m ({completedChecks}/{totalChecks})
              </span>
              <button
                type="button"
                onClick={handleMarkAllChecksOk}
                style={{ padding: '5px 10px', minHeight: 'unset' }}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
              >
                <Check size={12} /> Marcar Todos OK
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {NFPA_51B_REQUIREMENTS.map((req) => {
                const ok = Boolean(checklist[req.id]);
                return (
                  <div
                    key={req.id}
                    onClick={() => handleToggleCheck(req.id)}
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
                    <div className="min-w-0">
                      <div style={{ fontSize: '12px', fontWeight: '800' }}>{req.label}</div>
                      <div style={{ fontSize: '11px', opacity: 0.85, marginTop: '2px' }}>{req.description}</div>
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
            </div>
          </div>

          {/* Bloque 4: EPP Obligatorio */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <HardHat size={16} className="text-blue-600" />
              Elementos de Protección Personal (EPP) Exigidos
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {PPE_ITEMS.map((item) => {
                const ok = Boolean(ppe[item.key]);
                return (
                  <div
                    key={item.key}
                    onClick={() => setPpe((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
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

          {/* Observaciones */}
          <div>
            <label className={labelClass}>Observaciones y Medidas Preventivas Complementarias</label>
            <textarea
              rows={3}
              className={inputClass}
              style={{ marginBottom: 0 }}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Desenergizar tablero cercano, mantener manguera presurizada en sector..."
            />
          </div>

          {/* Bloque 5: Firmas Reglamentarias (Estilo Aptitudes Médicas) */}
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Firmas Reglamentarias en el Documento PDF
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'operator', label: 'Operador' },
                  { id: 'professional', label: 'Profesional HyS' },
                  { id: 'supervisor', label: 'Supervisor / Vigía' },
                ].map((sig) => {
                  const active = showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => setShowSignatures((s) => ({ ...s, [sig.id]: !active }))}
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
                        title: 'OPERADOR / SOLDADOR',
                        subtitle: (operatorName || 'Operador Autorizado').toUpperCase(),
                        signatureUrl: operatorSig || null,
                        isProfessional: false,
                      }
                    : null
                }
                box2={
                  showSignatures.professional
                    ? {
                        title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                        subtitle: (professional.name || 'Especialista HyS').toUpperCase(),
                        signatureUrl: professional.signature || null,
                        stampUrl: professional.stamp || null,
                        isProfessional: true,
                        license: professional.license || null,
                      }
                    : null
                }
                box3={
                  showSignatures.supervisor
                    ? {
                        title: 'SUPERVISOR / VIGÍA DE INCENDIO',
                        subtitle: (supervisorName || fireWatchName || 'Autorizante').toUpperCase(),
                        signatureUrl: supervisorSig || fireWatchSig || null,
                        isProfessional: false,
                      }
                    : null
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
              <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                <SignatureCanvas
                  onSave={(sig) => setOperatorSig(sig)}
                  initialImage={operatorSig || ''}
                  label="Firma del Operador / Soldador"
                />
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                <SignatureCanvas
                  onSave={(sig) => setSupervisorSig(sig)}
                  initialImage={supervisorSig || ''}
                  label="Firma del Supervisor"
                />
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                <SignatureCanvas
                  onSave={(sig) => setFireWatchSig(sig)}
                  initialImage={fireWatchSig || ''}
                  label="Firma del Vigía de Incendio"
                />
              </div>
            </div>
          </div>

          {/* Botones Inferiores — Estilo Aptitudes Médicas */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => navigate('/hot-work')}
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
              type="submit"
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
              <span>{isEdit ? 'Actualizar Permiso' : 'Emitir Permiso en Caliente'}</span>
            </button>
          </div>
        </form>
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
                    Vista Previa A4 • Permiso Trabajo en Caliente
                  </h2>
                  <p className="text-xs text-slate-400 truncate m-0">
                    {permitNumber} • NFPA 51B &amp; Dec. 351/79 Cap. 18
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    requirePro(() => printElementAsDocument('hot-work-preview-modal', printDocTitle, false))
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
                <HotWorkPdf data={pdfPayload} customId="hot-work-preview-modal" />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span>NFPA 51B &amp; Dec. 351/79 Cap. 18 • Formato A4 Vertical</span>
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
        elementIdToPrint="hot-work-form-print"
        title={`Permiso Trabajo en Caliente ${permitNumber}`}
        text={`🔥 Permiso Trabajo en Caliente ${permitNumber} · ${locationStr}`}
        rawMessage={`🔥 Permiso Trabajo en Caliente ${permitNumber}\n📍 Sector: ${locationStr} - ${area}\n👷 Operador: ${operatorName}`}
        fileName={`${printDocTitle}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="hot-work-form-print" aria-hidden="true">
        <HotWorkPdf data={pdfPayload} customId="hot-work-form-print" />
      </div>
    </AnimatedPage>
  );
}
