import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Save, Building,
  ShieldCheck, AlertTriangle, FileText, CheckCircle2, ChevronRight,
  Eye, Printer, X, ZoomIn, ZoomOut, RotateCcw, Plus, Wrench, GraduationCap, PenTool
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getMinWeeklyHoursRes231 } from '../utils/constructionProgramHelpers';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import PhotoAttachments from '../components/PhotoAttachments';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import {
  ConstructionProgramData,
  DEFAULT_CONSTRUCTION_STAGES,
  ConstructionStage,
  CAUSALES_CATALOG,
  DEFAULT_REQUIRED_PPE,
  DEFAULT_TRAINING_PLAN,
  DEFAULT_OBRADOR_INFRA,
  ConstructionReasons
} from '../data/constructionSafetyData';
import { printElementAsDocument } from '../utils/pdfHelper';
import ConstructionSafetyProgramPdf from '../components/ConstructionSafetyProgramPdf';
import toast from 'react-hot-toast';

export default function ConstructionSafetyProgramForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const editData = (location.state as any)?.editData as ConstructionProgramData | undefined;
  const isEdit = Boolean(editData?.id);
  useDocumentTitle(isEdit ? 'Editar Programa de Seguridad de Obra' : 'Nuevo Programa de Seguridad de Obra');

  const [step, setStep] = useState<number>(1);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1));
  const [programNumber] = useState(editData?.programNumber || `OBRA-${Date.now().toString().slice(-6)}`);
  const [avisoObraNumber, setAvisoObraNumber] = useState(editData?.avisoObraNumber || '');
  const [resolutionType, setResolutionType] = useState<'res_51_97' | 'res_35_98' | 'res_319_99'>(editData?.resolutionType || 'res_51_97');
  const [programStatus, setProgramStatus] = useState<ConstructionProgramData['status']>(editData?.status || 'submitted_to_art');

  const [contractorName, setContractorName] = useState(editData?.contractorName || activeCompany?.name || '');
  const [contractorCuit, setContractorCuit] = useState(editData?.contractorCuit || activeCompany?.cuit || '');
  const [artName, setArtName] = useState(editData?.artName || activeCompany?.art || '');
  const [comitenteName, setComitenteName] = useState(editData?.comitenteName || '');
  const [comitenteCuit, setComitenteCuit] = useState(editData?.comitenteCuit || '');
  const [directorObraName, setDirectorObraName] = useState(editData?.directorObraName || '');
  const [siteAddress, setSiteAddress] = useState(editData?.siteAddress || '');
  const [city, setCity] = useState(editData?.city || '');
  const [province, setProvince] = useState(editData?.province || 'Buenos Aires');
  const [siteSurfaceM2, setSiteSurfaceM2] = useState<number>(editData?.siteSurfaceM2 ?? 500);
  const [estimatedWorkers, setEstimatedWorkers] = useState<number>(editData?.estimatedWorkers ?? 15);
  const [startDate, setStartDate] = useState(editData?.startDate || getLocalTodayIso());
  const [estimatedDurationMonths, setEstimatedDurationMonths] = useState<number>(editData?.estimatedDurationMonths ?? 6);
  const [workType, setWorkType] = useState<'edificacion' | 'infraestructura' | 'demolicion' | 'montaje_industrial' | 'mantenimiento_319' | 'otra'>(editData?.workType || 'edificacion');

  // Causales Res. SRT 51/97, 550/11, 503/14, 35/98
  const [reasons, setReasons] = useState<ConstructionReasons>(
    editData?.reasons || {
      excavationDeep: true,
      heightWork: true,
      demolition: false,
      largeSurface: false,
      highVoltage: false,
      confinedSpacesOrTunnels: false,
      submuracionApuntalamiento: false,
      movimientoSuelos503: true,
      liftingAndCranes: false,
      subcontractorsCoordination: false
    }
  );

  // Etapas constructivas
  const [stages, setStages] = useState<ConstructionStage[]>(editData?.stages || DEFAULT_CONSTRUCTION_STAGES);
  const [newStageName, setNewStageName] = useState('');
  const [newStageNorm, setNewStageNorm] = useState('Dec. 911/96');
  const [newStageRisk, setNewStageRisk] = useState('');
  const [newStageMeasure, setNewStageMeasure] = useState('');

  // EPP, Capacitación, Infraestructura de Obrador y Fotos Generales
  const [requiredPpe, setRequiredPpe] = useState<string[]>(editData?.requiredPpe || DEFAULT_REQUIRED_PPE);
  const [trainingPlan, setTrainingPlan] = useState<string[]>(editData?.trainingPlan || DEFAULT_TRAINING_PLAN);
  const [obradorInfra] = useState<string[]>(editData?.obradorInfra || DEFAULT_OBRADOR_INFRA);
  const [sitePhotos, setSitePhotos] = useState<string[]>(editData?.sitePhotos || []);

  // Servicio de HyS
  const [professionalName, setProfessionalName] = useState(editData?.hygieneService?.professionalName || '');
  const [enrollmentNumber, setEnrollmentNumber] = useState(editData?.hygieneService?.enrollmentNumber || '');
  const [weeklyVisitHours, setWeeklyVisitHours] = useState<number>(editData?.hygieneService?.weeklyVisitHours ?? 5);
  const [emergencyClinic, setEmergencyClinic] = useState(editData?.hygieneService?.emergencyClinic || '');
  const [emergencyPhone, setEmergencyPhone] = useState(editData?.hygieneService?.emergencyPhone || '0800-333-1234');
  const [meetingPoint, setMeetingPoint] = useState(editData?.hygieneService?.meetingPoint || 'Acceso principal de obra / Sector señalizado');
  const [notes, setNotes] = useState(editData?.notes || '');

  // Firmas Digitales (Formato ATS con Firma Profesional en el Medio)
  const [operatorSignature, setOperatorSignature] = useState<string>(editData?.operatorSignature || '');
  const [professionalSignature, setProfessionalSignature] = useState<string>(editData?.professionalSignature || '');
  const [professionalStamp, setProfessionalStamp] = useState<string>(editData?.professionalStamp || '');
  const [supervisorSignature, setSupervisorSignature] = useState<string>(editData?.supervisorSignature || '');
  const [showSignatures, setShowSignatures] = useState(
    editData?.showSignatures || {
      operator: true,
      professional: true,
      supervisor: true
    }
  );

  useEffect(() => {
    try {
      const lsPersonal = localStorage.getItem('personalData');
      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        if (pd.name || pd.fullName) setProfessionalName(prev => prev || pd.name || pd.fullName);
        if (pd.license || pd.matricula) setEnrollmentNumber(prev => prev || pd.license || pd.matricula);
      }
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        if (parsed.signature) setProfessionalSignature(parsed.signature);
        if (parsed.stamp) setProfessionalStamp(parsed.stamp);
      } else if (legacySig) {
        setProfessionalSignature(legacySig);
      }
    } catch {}
  }, []);

  const toggleStage = (id: string) => {
    setStages(prev => prev.map(s => (s.id === id ? { ...s, included: !s.included } : s)));
  };

  const updateStagePhotos = (id: string, photos: string[]) => {
    setStages(prev => prev.map(s => (s.id === id ? { ...s, photos } : s)));
  };

  const handleAddCustomStage = () => {
    if (!newStageName.trim()) {
      toast.error('Ingresa el nombre de la etapa constructiva.');
      return;
    }
    const customStage: ConstructionStage = {
      id: `stage_custom_${Date.now()}`,
      name: `${stages.length + 1}. ${newStageName.trim()}`,
      risks: newStageRisk.trim() ? [newStageRisk.trim()] : ['Riesgo operativo propio de la tarea en obra'],
      preventiveMeasures: newStageMeasure.trim() ? [newStageMeasure.trim()] : ['Supervisión técnica permanente y uso obligatorio de EPP'],
      applicableStandards: newStageNorm.trim() || 'Dec. 911/96',
      included: true,
      photos: []
    };
    setStages(prev => [...prev, customStage]);
    setNewStageName('');
    setNewStageRisk('');
    setNewStageMeasure('');
    toast.success('Etapa constructiva agregada al programa');
  };

  const togglePpeItem = (item: string) => {
    setRequiredPpe(prev =>
      prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]
    );
  };

  const toggleTrainingItem = (item: string) => {
    setTrainingPlan(prev =>
      prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]
    );
  };

  const selectAllReasons = (val: boolean) => {
    const next: any = {};
    CAUSALES_CATALOG.forEach(c => {
      next[c.id] = val;
    });
    setReasons(next);
  };

  const activeReasonsCount = CAUSALES_CATALOG.filter(c => (reasons as any)[c.id]).length;
  const activeStagesCount = stages.filter(s => s.included).length;

  const handleSave = () => {
    if (!contractorName.trim() || !siteAddress.trim() || !professionalName.trim()) {
      toast.error('Completa los campos obligatorios (Contratista, Dirección de Obra y Profesional HyS).');
      return;
    }

    const minHours = getMinWeeklyHoursRes231(estimatedWorkers);
    if (weeklyVisitHours < minHours) {
      toast(`Atención: Res. SRT 231/96 exige al menos ${minHours} hs/sem para ${estimatedWorkers} trabajadores.`, {
        icon: '⚠️',
        duration: 4500,
      });
    }

    const newProgram: ConstructionProgramData = {
      id: isEdit && editData ? editData.id : `prog_${Date.now()}`,
      companyId: editData?.companyId || activeCompany?.id,
      programNumber,
      avisoObraNumber,
      resolutionType,
      contractorName,
      contractorCuit,
      artName,
      comitenteName,
      comitenteCuit,
      directorObraName,
      siteAddress,
      city,
      province,
      siteSurfaceM2,
      estimatedWorkers,
      startDate,
      estimatedDurationMonths,
      workType,
      reasons,
      stages,
      requiredPpe,
      trainingPlan,
      obradorInfra,
      sitePhotos,
      hygieneService: {
        professionalName,
        enrollmentNumber,
        weeklyVisitHours,
        emergencyClinic,
        emergencyPhone,
        meetingPoint
      },
      operatorSignature,
      professionalSignature,
      professionalStamp,
      supervisorSignature,
      showSignatures,
      notes,
      status: programStatus,
      createdAt: editData?.createdAt || new Date().toISOString()
    };

    const list = safeGetLocalStorage<ConstructionProgramData[]>('construction_safety_programs_db', []);
    const updated = isEdit
      ? list.map(p => (p.id === newProgram.id ? newProgram : p))
      : [newProgram, ...list];
    localStorage.setItem('construction_safety_programs_db', JSON.stringify(updated));
    syncCollection('construction_safety_programs_db', updated);

    toast.success(isEdit ? 'Programa de seguridad de obra actualizado' : 'Programa de seguridad de obra confeccionado con éxito');
    navigate('/construction-safety-program');
  };

  const currentProgramData: ConstructionProgramData = {
    id: 'prog_draft',
    companyId: activeCompany?.id,
    programNumber,
    avisoObraNumber,
    resolutionType,
    contractorName: contractorName || 'Constructora',
    contractorCuit: contractorCuit || '30-00000000-0',
    artName,
    comitenteName: comitenteName || 'Comitente',
    comitenteCuit,
    directorObraName,
    siteAddress: siteAddress || 'Dirección de Obra',
    city,
    province,
    siteSurfaceM2,
    estimatedWorkers,
    startDate,
    estimatedDurationMonths,
    workType,
    reasons,
    stages,
    requiredPpe,
    trainingPlan,
    obradorInfra,
    sitePhotos,
    hygieneService: {
      professionalName: professionalName || 'Profesional H&S',
      enrollmentNumber,
      weeklyVisitHours,
      emergencyClinic,
      emergencyPhone,
      meetingPoint
    },
    operatorSignature,
    professionalSignature,
    professionalStamp,
    supervisorSignature,
    showSignatures,
    notes,
    status: 'submitted_to_art',
    createdAt: new Date().toISOString()
  };

  const minRequiredHours = getMinWeeklyHoursRes231(estimatedWorkers);
  const inputCls =
    'w-full text-xs px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors';

  return (
    <AnimatedPage>
      <div className="container max-w-5xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title={isEdit ? 'Editar Programa de Seguridad de Obra' : 'Confección de Programa de Seguridad de Obra'}
          subtitle="Generador reglamentario para presentación ante ART bajo Dec. 911/96 y Res. SRT 51/97, 35/98, 319/99, 550/11 y 503/14."
          onBack={() => navigate('/construction-safety-program')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
              >
                <Eye size={14} className="text-[#F59E0B]" /> Previa A4
              </button>
              <button
                type="button"
                onClick={() => printElementAsDocument('pdf-construction-program-form', `Programa_Seguridad_${contractorName || 'Obra'}`)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
              >
                <Printer size={14} className="text-[var(--color-text-muted)]" /> Imprimir / PDF
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold rounded-lg transition-colors"
              >
                <Save size={14} /> Guardar
              </button>
            </div>
          }
        />

        <div className="w-full space-y-6">
          {/* Indicador de Pasos Interactivo */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[var(--color-surface)] p-2 rounded-lg border border-[var(--color-border)]">
            {[
              { num: 1, label: 'Datos de Obra', sub: 'Comitente y ART' },
              { num: 2, label: 'Aviso y Causales', sub: `${activeReasonsCount} seleccionadas` },
              { num: 3, label: 'Etapas y Riesgos', sub: `${activeStagesCount} etapas activas` },
              { num: 4, label: 'Servicio HyS y EPP', sub: 'Capacitación y Firma' }
            ].map(s => {
              const isActive = step === s.num;
              const isDone = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => setStep(s.num)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-md text-left transition-colors border ${
                    isActive
                      ? 'bg-[#F59E0B]/10 border-[#F59E0B] text-[var(--color-text)]'
                      : isDone
                      ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[var(--color-text)]'
                      : 'bg-[var(--color-background)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-text-muted)]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded font-mono flex items-center justify-center text-xs font-bold shrink-0 ${
                      isActive
                        ? 'bg-[#F59E0B] text-[#0B0D10]'
                        : isDone
                        ? 'bg-[#16A34A] text-white'
                        : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    {isDone ? '✓' : s.num}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate text-[var(--color-text)]">
                      {s.label}
                    </div>
                    <div className="text-[10px] truncate text-[var(--color-text-muted)]">
                      {s.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* ==================== STEP 1: DATOS DE LA OBRA ==================== */}
          {step === 1 && (
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-5">
              <div className="border-b border-[var(--color-border)] pb-3">
                <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 uppercase tracking-wide">
                  <Building className="text-[#F59E0B]" size={18} />
                  1. Encuadre Normativo, Sujetos Intervinientes y Datos de la Obra
                </h2>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Definí el tipo de programa según resolución SRT y completá los datos del contratista, comitente y ubicación.
                </p>
              </div>

              {/* Selector de Encuadre SRT */}
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-2">
                  Encuadre Reglamentario del Programa (SRT) *
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'res_51_97',
                      title: 'Resolución SRT 51/97',
                      desc: 'Contratista Principal o Empleador en Obra de Construcción'
                    },
                    {
                      id: 'res_35_98',
                      title: 'Resolución SRT 35/98',
                      desc: 'Programa Único de Obra (Comitente / Coordinación de Subcontratistas)'
                    },
                    {
                      id: 'res_319_99',
                      title: 'Resolución SRT 319/99',
                      desc: 'Obras Repetitivas y de Corta Duración (hasta 7 días corridos)'
                    }
                  ].map(opt => {
                    const active = resolutionType === opt.id;
                    return (
                      <div
                        key={opt.id}
                        onClick={() => setResolutionType(opt.id as any)}
                        className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                            : 'border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-text-muted)]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold text-[var(--color-text)]">{opt.title}</span>
                          <span className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${active ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B0D10] font-bold' : 'border-[var(--color-border)]'}`}>
                            {active ? '✓' : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--color-text-muted)] m-0 leading-snug">{opt.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Empresa Constructora / Contratista *
                  </label>
                  <input
                    type="text"
                    value={contractorName}
                    onChange={e => setContractorName(e.target.value)}
                    placeholder="Razón Social del Constructor"
                    className={inputCls}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    CUIT del Contratista
                  </label>
                  <input
                    type="text"
                    value={contractorCuit}
                    onChange={e => setContractorCuit(e.target.value)}
                    placeholder="30-XXXXXXXX-X"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Aseguradora de Riesgos del Trabajo (ART)
                  </label>
                  <input
                    type="text"
                    value={artName}
                    onChange={e => setArtName(e.target.value)}
                    placeholder="Ej. Prevención ART, Provincia ART, Asociart..."
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    N° de Aviso de Obra ART (Opcional)
                  </label>
                  <input
                    type="text"
                    value={avisoObraNumber}
                    onChange={e => setAvisoObraNumber(e.target.value)}
                    placeholder="Ej. AO-2026-004891"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Comitente / Propietario de la Obra *
                  </label>
                  <input
                    type="text"
                    value={comitenteName}
                    onChange={e => setComitenteName(e.target.value)}
                    placeholder="Persona física o jurídica contratante"
                    className={inputCls}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    CUIT del Comitente
                  </label>
                  <input
                    type="text"
                    value={comitenteCuit}
                    onChange={e => setComitenteCuit(e.target.value)}
                    placeholder="30-XXXXXXXX-X"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Director de Obra / Representante Técnico
                  </label>
                  <input
                    type="text"
                    value={directorObraName}
                    onChange={e => setDirectorObraName(e.target.value)}
                    placeholder="Arq. / Ing. Director de Obra"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Tipología Constructiva
                  </label>
                  <select
                    value={workType}
                    onChange={e => setWorkType(e.target.value as any)}
                    className={inputCls}
                  >
                    <option value="edificacion">Edificación Civil / Vivienda / Comercial</option>
                    <option value="infraestructura">Obra Vial / Infraestructura / Redes</option>
                    <option value="montaje_industrial">Montaje Industrial / Naves Metálicas</option>
                    <option value="demolicion">Demolición y Movimiento de Suelos</option>
                    <option value="mantenimiento_319">Mantenimiento / Corta Duración (Res. 319/99)</option>
                    <option value="otra">Otra Obra de Ingeniería</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Dirección Exacta y Ubicación de la Obra *
                  </label>
                  <input
                    type="text"
                    value={siteAddress}
                    onChange={e => setSiteAddress(e.target.value)}
                    placeholder="Calle, Número, Lote, Parque Industrial o Kilómetro de Ruta"
                    className={inputCls}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Localidad / Partido
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={e => setCity(e.target.value)}
                    placeholder="Ej. Tigre, La Plata, Rosario, Córdoba"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Provincia / Jurisdicción
                  </label>
                  <input
                    type="text"
                    value={province}
                    onChange={e => setProvince(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Superficie Cubierta / Intervenida Estimada (m²)
                  </label>
                  <input
                    type="number"
                    value={siteSurfaceM2}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setSiteSurfaceM2(val);
                      if (val > 1000) {
                        setReasons(prev => ({ ...prev, largeSurface: true }));
                      }
                    }}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Personal Estimado en Pico de Obra (Operarios)
                  </label>
                  <input
                    type="number"
                    value={estimatedWorkers}
                    onChange={e => setEstimatedWorkers(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Fecha Probable de Inicio de Obra
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Plazo de Ejecución Estimado (Meses)
                  </label>
                  <input
                    type="number"
                    value={estimatedDurationMonths}
                    onChange={e => setEstimatedDurationMonths(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold rounded-lg transition-colors"
                >
                  Siguiente: Aviso y Causales <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* ==================== STEP 2: CAUSALES DE AVISO DE OBRA ==================== */}
          {step === 2 && (
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 uppercase tracking-wide">
                    <AlertTriangle className="text-[#F59E0B]" size={18} />
                    2. Causales de Aviso de Obra y Exigibilidad (Res. SRT 51/97, 550/11 & 503/14)
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Hacé clic sobre cada condición presente en la obra para incluir su exigencia legal y técnica en el Programa:
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#F59E0B]/10 text-[#D97706] border border-[#F59E0B]/30">
                    {activeReasonsCount} / {CAUSALES_CATALOG.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectAllReasons(true)}
                    className="px-2.5 py-1 text-[11px] rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] font-semibold transition-colors"
                  >
                    Marcar todas
                  </button>
                  <button
                    type="button"
                    onClick={() => selectAllReasons(false)}
                    className="px-2.5 py-1 text-[11px] rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[#DC2626] hover:border-[#DC2626] font-semibold transition-colors"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {CAUSALES_CATALOG.map(item => {
                  const isSelected = Boolean((reasons as any)[item.id]);
                  return (
                    <div
                      key={item.id}
                      onClick={() => setReasons(prev => ({ ...prev, [item.id]: !(prev as any)[item.id] }))}
                      className={`rounded-lg p-3.5 cursor-pointer transition-colors select-none border ${
                        isSelected
                          ? 'border-[#F59E0B] bg-[#F59E0B]/5 border-l-4 border-l-[#F59E0B]'
                          : 'border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-text-muted)]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            isSelected
                              ? 'bg-[#F59E0B] text-[#0B0D10]'
                              : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          <CheckCircle2 size={15} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <span className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
                              {item.label}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-surface)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                                {item.norm}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                  isSelected
                                    ? 'bg-[#16A34A]/15 text-[#16A34A] border border-[#16A34A]/30'
                                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                                }`}
                              >
                                {isSelected ? 'Incluida' : 'No aplica'}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs text-[var(--color-text-muted)] m-0 leading-relaxed">
                            {item.desc}
                          </p>

                          {isSelected && (
                            <div className="mt-2.5 p-2.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-[11px] text-[var(--color-text)] flex items-start gap-2">
                              <ShieldCheck size={14} className="text-[#16A34A] shrink-0 mt-0.5" />
                              <div>
                                <strong className="font-bold uppercase tracking-wide text-[10px] text-[#16A34A] block">
                                  Medida Reglamentaria Incorporada al PDF:
                                </strong>
                                <span>{item.requirement}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between pt-4 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold rounded-lg transition-colors"
                >
                  Siguiente: Etapas y Riesgos <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* ==================== STEP 3: ETAPAS CONSTRUCTIVAS ==================== */}
          {step === 3 && (
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 uppercase tracking-wide">
                    <FileText className="text-[#F59E0B]" size={18} />
                    3. Matriz de Etapas Constructivas, Riesgos y Medidas Preventivas
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Hacé clic para activar o desactivar las etapas que integran el cronograma de obra:
                  </p>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#F59E0B]/10 text-[#D97706] border border-[#F59E0B]/30 shrink-0">
                  {activeStagesCount} / {stages.length} activas
                </span>
              </div>

              <div className="space-y-3">
                {stages.map(st => (
                  <div
                    key={st.id}
                    className={`p-4 rounded-lg border transition-colors ${
                      st.included
                        ? 'border-[#F59E0B]/70 border-l-4 border-l-[#F59E0B] bg-[var(--color-background)]'
                        : 'border-[var(--color-border)] bg-[var(--color-background)] opacity-60 hover:opacity-90'
                    }`}
                  >
                    <div
                      onClick={() => toggleStage(st.id)}
                      className="flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                            st.included
                              ? 'bg-[#F59E0B] text-[#0B0D10]'
                              : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          <CheckCircle2 size={15} />
                        </div>
                        <span className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
                          {st.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-[var(--color-text-muted)] bg-[var(--color-surface)] border border-[var(--color-border)] px-2 py-0.5 rounded">
                          {st.applicableStandards}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                            st.included
                              ? 'bg-[#16A34A]/15 text-[#16A34A] border border-[#16A34A]/30'
                              : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                          }`}
                        >
                          {st.included ? 'Activa' : 'Omitida'}
                        </span>
                      </div>
                    </div>

                    {st.included && (
                      <div className="mt-3.5 space-y-3 pl-1 sm:pl-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="bg-[#DC2626]/5 p-3 rounded-md border border-[#DC2626]/25">
                            <strong className="text-[#DC2626] block mb-1.5 text-[11px] uppercase tracking-wider">
                              Riesgos Identificados
                            </strong>
                            <ul className="list-disc pl-4 text-[var(--color-text)] space-y-1 text-[11px]">
                              {st.risks.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          </div>

                          <div className="bg-[#16A34A]/5 p-3 rounded-md border border-[#16A34A]/25">
                            <strong className="text-[#16A34A] block mb-1.5 text-[11px] uppercase tracking-wider">
                              Medidas Preventivas Obligatorias
                            </strong>
                            <ul className="list-disc pl-4 text-[var(--color-text)] space-y-1 text-[11px]">
                              {st.preventiveMeasures.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {/* Fotos de la Etapa Constructiva */}
                        <div className="p-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)]">
                          <PhotoAttachments
                            photos={st.photos || []}
                            onChange={newPhotos => updateStagePhotos(st.id, newPhotos)}
                            maxPhotos={4}
                            label={`Fotos de Evidencia — ${st.name}`}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Agregar Etapa Constructiva Personalizada */}
              <div className="p-4 rounded-lg bg-[var(--color-background)] border border-dashed border-[var(--color-border)] space-y-3">
                <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5">
                  <Plus size={15} className="text-[#F59E0B]" />
                  Agregar Etapa o Tarea Específica Personalizada
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newStageName}
                    onChange={e => setNewStageName(e.target.value)}
                    placeholder="Nombre de la etapa (ej. Pilotaje profundo / Montaje de ascensor)"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={newStageNorm}
                    onChange={e => setNewStageNorm(e.target.value)}
                    placeholder="Norma aplicable (ej. Dec. 911/96)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="text"
                    value={newStageRisk}
                    onChange={e => setNewStageRisk(e.target.value)}
                    placeholder="Riesgo principal de esta etapa"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={newStageMeasure}
                    onChange={e => setNewStageMeasure(e.target.value)}
                    placeholder="Medida preventiva obligatoria"
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomStage}
                  className="px-3.5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold rounded-lg inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus size={14} /> Incorporar Etapa al Programa
                </button>
              </div>

              <div className="flex justify-between pt-4 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold rounded-lg transition-colors"
                >
                  Siguiente: Servicio HyS y EPP <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* ==================== STEP 4: SERVICIO HYS, EPP, CAPACITACION Y GUARDADO ==================== */}
          {step === 4 && (
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-6">
              <div className="border-b border-[var(--color-border)] pb-3">
                <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 uppercase tracking-wide">
                  <ShieldCheck className="text-[#F59E0B]" size={18} />
                  4. Servicio de Higiene y Seguridad, EPP, Capacitaciones y Cierre
                </h2>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Completá los datos del profesional actuante, centro médico ART, nómina de EPP, fotos de relevamiento y plan de capacitación.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Profesional de HyS Responsable *
                  </label>
                  <input
                    type="text"
                    value={professionalName}
                    onChange={e => setProfessionalName(e.target.value)}
                    placeholder="Nombre y Apellido del Licenciado / Ingeniero"
                    className={inputCls}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Matrícula Profesional / Registro Habilitante *
                  </label>
                  <input
                    type="text"
                    value={enrollmentNumber}
                    onChange={e => setEnrollmentNumber(e.target.value)}
                    placeholder="Ej. Mat. COPIME 12345 / CPSH / CIE"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Horas Semanales de Visita en Obra (Res. SRT 231/96 Art. 2)
                  </label>
                  <input
                    type="number"
                    value={weeklyVisitHours}
                    onChange={e => setWeeklyVisitHours(Number(e.target.value))}
                    className={`${inputCls} font-mono`}
                  />
                  <span className={`text-[11px] font-mono block mt-1 ${weeklyVisitHours < minRequiredHours ? 'text-[#DC2626] font-semibold' : 'text-[#16A34A]'}`}>
                    Mínimo Res. 231/96 para {estimatedWorkers} operarios: {minRequiredHours} hs/sem
                    {weeklyVisitHours < minRequiredHours ? ' (por debajo del mínimo legal)' : ' (cumple)'}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Estado ante ART
                  </label>
                  <select
                    value={programStatus}
                    onChange={e => setProgramStatus(e.target.value as ConstructionProgramData['status'])}
                    className={inputCls}
                  >
                    <option value="draft">Borrador</option>
                    <option value="submitted_to_art">Presentado ante ART</option>
                    <option value="approved_by_art">Aprobado por ART</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Centro Médico Asistencial ART para Urgencias
                  </label>
                  <input
                    type="text"
                    value={emergencyClinic}
                    onChange={e => setEmergencyClinic(e.target.value)}
                    placeholder="Clínica / Sanatorio de derivación rápida"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Teléfono de Emergencias Médicas ART (24 hs)
                  </label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={e => setEmergencyPhone(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Punto de Encuentro de Evacuación en Obra
                  </label>
                  <input
                    type="text"
                    value={meetingPoint}
                    onChange={e => setMeetingPoint(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Selección de EPP Obligatorios y Plan de Capacitación */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-2.5">
                  <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5 uppercase tracking-wide">
                    <Wrench size={14} className="text-[#F59E0B]" />
                    EPP Obligatorios en Obra (Res. SRT 299/11)
                  </h3>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {DEFAULT_REQUIRED_PPE.map((item, idx) => {
                      const active = requiredPpe.includes(item);
                      return (
                        <div
                          key={idx}
                          onClick={() => togglePpeItem(item)}
                          className={`p-2 rounded-md border text-[11px] flex items-start gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'border-[#F59E0B]/60 bg-[#F59E0B]/10 text-[var(--color-text)] font-semibold'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          <CheckCircle2 size={14} className={`shrink-0 mt-0.5 ${active ? 'text-[#F59E0B]' : 'text-[var(--color-text-muted)]'}`} />
                          <span>{item}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-2.5">
                  <h3 className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5 uppercase tracking-wide">
                    <GraduationCap size={14} className="text-[#16A34A]" />
                    Plan de Capacitación en Obra (Dec. 911/96)
                  </h3>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {DEFAULT_TRAINING_PLAN.map((item, idx) => {
                      const active = trainingPlan.includes(item);
                      return (
                        <div
                          key={idx}
                          onClick={() => toggleTrainingItem(item)}
                          className={`p-2 rounded-md border text-[11px] flex items-start gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'border-[#16A34A]/60 bg-[#16A34A]/10 text-[var(--color-text)] font-semibold'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          <CheckCircle2 size={14} className={`shrink-0 mt-0.5 ${active ? 'text-[#16A34A]' : 'text-[var(--color-text-muted)]'}`} />
                          <span>{item}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Relevamiento Fotográfico General de Predio, Obrador y Croquis */}
              <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                <PhotoAttachments
                  photos={sitePhotos}
                  onChange={setSitePhotos}
                  maxPhotos={6}
                  label="Relevamiento Fotográfico de Predio, Obrador, Vallado y Croquis"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Observaciones Técnicas Particulares y Compromiso de Cumplimiento
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Detalles sobre subcontratistas, permisos de trabajo diarios (ATS), coordinación de gremios o requerimientos específicos del comitente..."
                  className={inputCls}
                />
              </div>

              {/* ── Bloque de Firmas Digitales Formato ATS ── */}
              <div className="pt-5 border-t border-[var(--color-border)] space-y-4">
                <div className="p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-text)] uppercase tracking-wide">
                    <PenTool size={15} className="text-[#F59E0B]" />
                    <span>Firmas Digitales en el Documento</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { key: 'operator' as const, label: 'Contratista / Empleador (Izq.)' },
                      { key: 'professional' as const, label: 'Profesional HyS (Centro)' },
                      { key: 'supervisor' as const, label: 'Director de Obra / Comitente (Der.)' }
                    ].map(({ key, label }) => {
                      const active = showSignatures[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setShowSignatures(prev => ({ ...prev, [key]: !prev[key] }))}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#16A34A] bg-[#16A34A]/10 text-[#16A34A]'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]'
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  {showSignatures.operator && (
                    <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] flex flex-col justify-between">
                      <SignatureCanvas
                        label={`Firma Contratista (${contractorName || 'Empleador'})`}
                        initialImage={operatorSignature || null}
                        onSave={sig => setOperatorSignature(sig || '')}
                      />
                    </div>
                  )}

                  {showSignatures.professional && (
                    <div className="p-3 rounded-lg border border-[#F59E0B] bg-[var(--color-background)] flex flex-col justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B0D10] self-center mb-2">
                        Firma Central · Profesional H&S
                      </span>
                      <SignatureCanvas
                        label={`Firma Profesional HyS (${professionalName || 'Responsable HyS'})`}
                        initialImage={professionalSignature || null}
                        onSave={sig => setProfessionalSignature(sig || '')}
                      />
                    </div>
                  )}

                  {showSignatures.supervisor && (
                    <div className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] flex flex-col justify-between">
                      <SignatureCanvas
                        label={`Firma Director de Obra / Comitente (${directorObraName || comitenteName || 'Dirección'})`}
                        initialImage={supervisorSignature || null}
                        onSave={sig => setSupervisorSignature(sig || '')}
                      />
                    </div>
                  )}
                </div>

                {/* Vista Previa en Vivo del Bloque de Firmas */}
                <div className="p-4 rounded-lg bg-white text-slate-900 border border-[var(--color-border)]">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center mb-1">
                    Vista Previa del Bloque de Firmas en el PDF
                  </div>
                  <PdfSignatures
                    data={currentProgramData}
                    compact={true}
                    hideFooter={true}
                    box1={{
                      title: 'RESPONSABLE CONTRATISTA / EMPLEADOR',
                      subtitle: (contractorName || 'Representante Empleador').toUpperCase(),
                      signatureUrl: operatorSignature || null,
                      isProfessional: false,
                      license: contractorCuit || undefined
                    }}
                    box2={{
                      title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                      subtitle: (professionalName || 'Profesional').toUpperCase(),
                      signatureUrl: professionalSignature || null,
                      stampUrl: professionalStamp || null,
                      isProfessional: true,
                      license: enrollmentNumber || 'A designar'
                    }}
                    box3={{
                      title: 'DIRECTOR DE OBRA / SUPERVISIÓN COMITENTE',
                      subtitle: (directorObraName || comitenteName || 'Dirección de Obra').toUpperCase(),
                      signatureUrl: supervisorSignature || null,
                      isProfessional: false,
                      license: artName ? `ART ${artName}` : undefined
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-4 py-2 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
                >
                  Anterior
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
                  >
                    <Eye size={15} className="text-[#F59E0B]" /> Previa A4
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      printElementAsDocument('pdf-construction-program-form', `Programa_Seguridad_${contractorName || 'Obra'}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] text-xs font-semibold rounded-lg transition-colors"
                  >
                    <Printer size={15} className="text-[var(--color-text-muted)]" /> Imprimir / PDF
                  </button>

                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex items-center gap-2 px-5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold rounded-lg transition-colors"
                  >
                    <Save size={15} /> {isEdit ? 'Guardar Cambios' : 'Finalizar y Guardar Programa'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal de Previsualización A4 Realista */}
        {previewModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
            <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#11151B] border border-[#262C36] rounded-xl shadow-2xl overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#262C36] bg-[#0B0D10] select-none">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[#F59E0B]/15 text-[#F59E0B] rounded-lg border border-[#F59E0B]/30 shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-white leading-tight truncate">
                      Vista Previa A4 · Programa de Seguridad de Obra
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate font-mono">
                      {programNumber} · {contractorName || 'Constructora'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                  <div className="flex items-center gap-1 bg-[#161B22] border border-[#262C36] rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.max(0.35, z - 0.1))}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-[#262C36] transition-colors"
                      title="Reducir Zoom"
                    >
                      <ZoomOut size={15} />
                    </button>
                    <span className="text-[11px] font-mono font-bold px-1.5 min-w-[40px] text-center text-slate-200">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.min(1.5, z + 0.1))}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-[#262C36] transition-colors"
                      title="Aumentar Zoom"
                    >
                      <ZoomIn size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1)}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-[#262C36] transition-colors"
                      title="Restablecer Zoom"
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => printElementAsDocument('pdf-construction-program-preview', `Programa_Seguridad_${contractorName || 'Obra'}`)}
                      className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Printer size={14} /> <span className="hidden sm:inline">Imprimir / </span>Guardar PDF
                    </button>
                    <button
                      onClick={() => setPreviewModalOpen(false)}
                      className="p-2 text-slate-400 hover:text-white hover:bg-[#262C36] rounded-lg transition-colors"
                      title="Cerrar vista previa"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center items-start">
                <div
                  style={{
                    zoom: previewZoom,
                    transformOrigin: 'top center'
                  }}
                  className="w-full max-w-[210mm] bg-white rounded shadow-2xl overflow-hidden border border-slate-300"
                >
                  <ConstructionSafetyProgramPdf
                    data={currentProgramData}
                    customId="pdf-construction-program-preview"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-6 py-3 border-t border-[#262C36] bg-[#0B0D10] flex items-center justify-between text-xs text-slate-400">
                <span className="truncate">Normativa Oficial SRT · Dec. 911/96, Res. 51/97, 35/98, 319/99, 550/11 y 503/14</span>
                <button
                  onClick={() => setPreviewModalOpen(false)}
                  className="px-3 py-1.5 text-slate-300 hover:text-white hover:bg-[#262C36] rounded-lg transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contenedor Offscreen para Impresión Directa */}
        <div className="ats-pdf-offscreen">
          <ConstructionSafetyProgramPdf
            data={currentProgramData}
            customId="pdf-construction-program-form"
          />
        </div>
      </div>
    </AnimatedPage>
  );
}
