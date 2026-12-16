import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Zap,
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Cpu,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Check,
  Flame,
  Eye,
  Printer,
  Download,
  User,
  Award,
  X,
  FlaskConical,
  Wand2
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import ATEXPdfGenerator from '../components/ATEXPdfGenerator';
import ATEXSignModal from '../components/ATEXSignModal';
import {
  ATEXZoneAssessment,
  ATEXEquipmentItem,
  ATEXSafetyControls,
  ATEX_ZONES_GUIDE,
  ATEX_MANDATORY_CONTROLS,
  ATEX_SUBSTANCES_PRESETS,
  suggestATEXZone,
  validateATEXEquipment,
  evaluateATEXAssessmentStatus,
  getRequiredTempClass,
  type ReleaseGrade
} from '../data/atexData';
import { generatePdfBlob, printElementAsDocument } from '../utils/pdfHelper';
import toast from 'react-hot-toast';

export default function ATEXAssessmentForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const editAssessment = (location.state as any)?.editAssessment as ATEXZoneAssessment | undefined;
  const { activeCompany } = useCompany();
  const printRef = useRef<HTMLDivElement>(null);

  const [assessmentNumber] = useState(editAssessment?.assessmentNumber || `ATEX-${Date.now().toString().slice(-6)}`);
  const [date, setDate] = useState(editAssessment?.date || new Date().toISOString().split('T')[0]);
  const [facilityName, setFacilityName] = useState(editAssessment?.facilityName || activeCompany?.name || '');
  const [areaName, setAreaName] = useState(editAssessment?.areaName || '');
  const [substanceType, setSubstanceType] = useState<'gas_vapor' | 'combustible_dust' | 'hybrid'>(
    editAssessment?.substanceType || 'gas_vapor'
  );
  const [substanceName, setSubstanceName] = useState(editAssessment?.substanceName || '');
  const [flashPointC, setFlashPointC] = useState<string>(
    editAssessment?.flashPointC !== undefined ? String(editAssessment.flashPointC) : ''
  );
  const [lelPercent, setLelPercent] = useState<string>(
    editAssessment?.lelPercent !== undefined ? String(editAssessment.lelPercent) : ''
  );
  const [ignitionTempC, setIgnitionTempC] = useState<string>(
    editAssessment?.ignitionTempC !== undefined ? String(editAssessment.ignitionTempC) : ''
  );

  const [assignedZone, setAssignedZone] = useState<'0' | '1' | '2' | '20' | '21' | '22'>(
    (editAssessment?.assignedZone && editAssessment.assignedZone !== 'unclassified'
      ? editAssessment.assignedZone
      : '1') as '0' | '1' | '2' | '20' | '21' | '22'
  );
  const [releaseGrade, setReleaseGrade] = useState<ReleaseGrade>('primary');
  const [ventilationType, setVentilationType] = useState<'natural' | 'forced_mechanical' | 'none'>(
    editAssessment?.ventilationType || 'forced_mechanical'
  );
  const [ventilationDegree, setVentilationDegree] = useState<'high' | 'medium' | 'low'>(
    editAssessment?.ventilationDegree || 'medium'
  );

  const [safetyControls, setSafetyControls] = useState<ATEXSafetyControls>(
    editAssessment?.safetyControls || {
      groundingBonding: false,
      gasDetectionSystem: false,
      nonSparkingTools: false,
      antistaticFootwearRequired: false,
      hotWorkPermitMandatory: false,
      exConduitSealsVerified: false,
      explosionReliefVenting: false,
      areaSignageAtExPosted: false
    }
  );

  // Equipos Ex
  const [equipmentList, setEquipmentList] = useState<ATEXEquipmentItem[]>(
    editAssessment?.equipmentList || [
      {
        id: 'eq_1',
        tag: 'MOT-01',
        description: 'Motor de bomba de trasvase de solventes inflamables',
        exMarking: 'II 2G Ex d IIC T4 Gb',
        protectionMode: 'Ex_d',
        gasGroup: 'IIC',
        tempClass: 'T4',
        ipRating: 'IP66',
        certificateNumber: 'INTI-ATEX-2024-014',
        complianceStatus: 'compliant'
      }
    ]
  );

  // Personal Responsable y Firmas Digitalizadas (estilo ATS)
  const [operatorName, setOperatorName] = useState(editAssessment?.operatorName || '');
  const [operatorLicense, setOperatorLicense] = useState(editAssessment?.operatorLicense || '');
  const [plantResponsible, setPlantResponsible] = useState(editAssessment?.plantResponsible || '');
  const [plantResponsibleRole, setPlantResponsibleRole] = useState(
    editAssessment?.plantResponsibleRole || 'Jefatura de Planta / Mantenimiento'
  );
  const [auditorName, setAuditorName] = useState(editAssessment?.auditorName || '');
  const [auditorEnrollment, setAuditorEnrollment] = useState(editAssessment?.auditorEnrollment || '');
  const [professionalTitle, setProfessionalTitle] = useState(
    editAssessment?.professionalTitle || 'ESPECIALISTA EN HIGIENE Y SEGURIDAD LABORAL'
  );

  const [operatorSig, setOperatorSig] = useState<string | null>(editAssessment?.operatorSignature || null);
  const [plantResponsibleSig, setPlantResponsibleSig] = useState<string | null>(
    editAssessment?.plantResponsibleSignature || null
  );
  const [auditorSig, setAuditorSig] = useState<string | null>(editAssessment?.auditorSignature || null);
  const [professionalStamp, setProfessionalStamp] = useState<string | null>(editAssessment?.professionalStamp || null);

  const [showSignatures, setShowSignatures] = useState(
    editAssessment?.showSignatures || {
      operator: true,
      supervisor: true,
      professional: true
    }
  );

  const [notes, setNotes] = useState(editAssessment?.notes || '');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showSignModal, setShowSignModal] = useState(false);

  const parsedIgnitionC = ignitionTempC !== '' ? parseFloat(ignitionTempC) : undefined;
  const zoneSuggestion = useMemo(
    () => suggestATEXZone(substanceType, releaseGrade, ventilationDegree),
    [substanceType, releaseGrade, ventilationDegree]
  );
  const assessmentEval = useMemo(
    () => evaluateATEXAssessmentStatus(equipmentList, safetyControls, assignedZone, parsedIgnitionC),
    [equipmentList, safetyControls, assignedZone, parsedIgnitionC]
  );

  const applySubstancePreset = (presetId: string) => {
    const preset = ATEX_SUBSTANCES_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSubstanceType(preset.substanceType);
    setSubstanceName(preset.name);
    setFlashPointC(preset.flashPointC !== undefined ? String(preset.flashPointC) : '');
    setLelPercent(preset.lelPercent !== undefined ? String(preset.lelPercent) : '');
    setIgnitionTempC(String(preset.ignitionTempC));
    if (preset.substanceType === 'combustible_dust' && ['0', '1', '2'].includes(assignedZone)) {
      setAssignedZone('21');
    } else if (preset.substanceType === 'gas_vapor' && ['20', '21', '22'].includes(assignedZone)) {
      setAssignedZone('1');
    }
    toast.success(`Datos físico-químicos de ${preset.name} precargados`);
  };

  // Precargar datos del profesional H&S desde Configuración (igual que en ATS y Arc Flash)
  useEffect(() => {
    window.scrollTo(0, 0);
    try {
      const pData = localStorage.getItem('personalData');
      if (pData) {
        const parsed = JSON.parse(pData);
        const name = parsed.fullName || parsed.name || '';
        const lic = parsed.license || parsed.matricula || '';
        const title = parsed.profession || parsed.title || parsed.specialty || '';
        if (name) setAuditorName(name);
        if (lic) setAuditorEnrollment(lic);
        if (title) setProfessionalTitle(title.toUpperCase());
      }
      const sData = localStorage.getItem('signatureStampData');
      if (sData) {
        const parsed = JSON.parse(sData);
        if (parsed.signature) setAuditorSig(parsed.signature);
        if (parsed.stamp) setProfessionalStamp(parsed.stamp);
      }
      const legacySig = localStorage.getItem('capturedSignature');
      if (legacySig) {
        setAuditorSig(prev => prev || legacySig);
      }
    } catch (e) {
      console.error('Error precargando firma profesional en ATEX:', e);
    }
  }, []);

  const toggleControl = (key: keyof ATEXSafetyControls) => {
    setSafetyControls(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const setAllControls = (val: boolean) => {
    setSafetyControls({
      groundingBonding: val,
      gasDetectionSystem: val,
      nonSparkingTools: val,
      antistaticFootwearRequired: val,
      hotWorkPermitMandatory: val,
      exConduitSealsVerified: val,
      explosionReliefVenting: val,
      areaSignageAtExPosted: val
    });
  };

  const totalChecks = ATEX_MANDATORY_CONTROLS.length;
  const completedChecks = ATEX_MANDATORY_CONTROLS.filter(c => Boolean(safetyControls[c.key])).length;
  const allCompleted = completedChecks === totalChecks;

  const zoneInfo = ATEX_ZONES_GUIDE[assignedZone] || ATEX_ZONES_GUIDE['1'];

  const addEquipment = () => {
    const newItem: ATEXEquipmentItem = {
      id: `eq_${Date.now()}`,
      tag: `EQ-0${equipmentList.length + 1}`,
      description: '',
      exMarking: assignedZone.startsWith('2') && assignedZone.length === 2 ? 'II 2D Ex tb IIIC T135°C Db' : 'II 2G Ex d IIB T4 Gb',
      protectionMode: assignedZone.length === 2 ? 'Ex_t' : 'Ex_d',
      gasGroup: assignedZone.length === 2 ? 'IIIB' : 'IIB',
      tempClass: 'T4',
      ipRating: 'IP65',
      certificateNumber: '',
      complianceStatus: 'compliant'
    };
    setEquipmentList([...equipmentList, newItem]);
  };

  const removeEquipment = (id: string) => {
    setEquipmentList(equipmentList.filter(e => e.id !== id));
  };

  const updateEquipment = (id: string, field: keyof ATEXEquipmentItem, value: any) => {
    setEquipmentList(prev =>
      prev.map(e => {
        if (e.id !== id) return e;
        const updated = { ...e, [field]: value };
        // Actualizar marcado Ex sugerido automáticamente según Zona asignada (IEC 60079-14)
        if (field === 'protectionMode' || field === 'gasGroup' || field === 'tempClass') {
          const modeLabel = updated.protectionMode.replace('_', ' ');
          const isDust = updated.gasGroup.startsWith('III') || ['20', '21', '22'].includes(assignedZone);
          const zoneMap: Record<string, { cat: string; epl: string }> = {
            '0':  { cat: 'II 1G', epl: 'Ga' },
            '1':  { cat: 'II 2G', epl: 'Gb' },
            '2':  { cat: 'II 3G', epl: 'Gc' },
            '20': { cat: 'II 1D', epl: 'Da' },
            '21': { cat: 'II 2D', epl: 'Db' },
            '22': { cat: 'II 3D', epl: 'Dc' }
          };
          const fallback = isDust ? { cat: 'II 2D', epl: 'Db' } : { cat: 'II 2G', epl: 'Gb' };
          const { cat, epl } = zoneMap[assignedZone] || fallback;
          updated.exMarking = `${cat} ${modeLabel} ${updated.gasGroup} ${updated.tempClass} ${epl}`;
        }
        return updated;
      })
    );
  };

  // Objeto reactivo en tiempo real para Vista Previa e Impresión A4
  const currentAssessmentObject: ATEXZoneAssessment = useMemo(() => ({
    id: 'atex_preview',
    companyId: activeCompany?.id,
    assessmentNumber,
    date,
    facilityName: facilityName.trim() || activeCompany?.name || 'Planta Industrial',
    areaName: areaName.trim() || 'Sector de Almacenamiento / Proceso Inflamable',
    substanceType,
    substanceName: substanceName.trim() || 'Sustancia Inflamable / Combustible',
    flashPointC: flashPointC !== '' ? parseFloat(flashPointC) : undefined,
    lelPercent: lelPercent !== '' ? parseFloat(lelPercent) : undefined,
    ignitionTempC: ignitionTempC !== '' ? parseFloat(ignitionTempC) : undefined,
    assignedZone,
    ventilationType,
    ventilationDegree,
    safetyControls,
    equipmentList,
    auditorName: auditorName.trim() || 'Profesional H&S Actuante',
    auditorEnrollment: auditorEnrollment.trim(),
    operatorName: operatorName.trim() || undefined,
    operatorLicense: operatorLicense.trim() || undefined,
    plantResponsible: plantResponsible.trim() || undefined,
    plantResponsibleRole: plantResponsibleRole.trim() || undefined,
    operatorSignature: operatorSig,
    plantResponsibleSignature: plantResponsibleSig,
    auditorSignature: auditorSig,
    professionalStamp,
    professionalTitle,
    showSignatures,
    status: assessmentEval.status,
    notes: notes.trim() || undefined,
    createdAt: editAssessment?.createdAt || new Date().toISOString()
  }), [
    activeCompany,
    assessmentNumber,
    date,
    facilityName,
    areaName,
    substanceType,
    substanceName,
    flashPointC,
    lelPercent,
    ignitionTempC,
    assignedZone,
    ventilationType,
    ventilationDegree,
    safetyControls,
    equipmentList,
    auditorName,
    auditorEnrollment,
    operatorName,
    operatorLicense,
    plantResponsible,
    plantResponsibleRole,
    operatorSig,
    plantResponsibleSig,
    auditorSig,
    professionalStamp,
    professionalTitle,
    showSignatures,
    assessmentEval.status,
    editAssessment?.createdAt,
    notes
  ]);

  const handlePrintPDF = async (downloadOnly: boolean = false) => {
    const sanitizedArea = (areaName || 'Sector_ATEX').replace(/\s+/g, '_');
    const fileName = `Estudio_ATEX_${assessmentNumber}_${sanitizedArea}.pdf`;
    const targetId = showPreviewModal && !downloadOnly ? 'pdf-content-atex-preview' : 'pdf-content-atex-form';

    if (downloadOnly) {
      const loadingToast = toast.loading('Generando estudio ATEX en PDF oficial...');
      try {
        const blob = await generatePdfBlob('pdf-content-atex-form', false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        toast.success('Estudio ATEX descargado en PDF correctamente', { id: loadingToast });
      } catch (err) {
        console.error(err);
        toast.error('Error al generar el PDF', { id: loadingToast });
      }
    } else {
      await printElementAsDocument(targetId, `Estudio ATEX ${assessmentNumber}`, false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (!areaName.trim() || !substanceName.trim() || !auditorName.trim()) {
      toast.error('Completa los campos obligatorios (Sector, Sustancia y Profesional Auditor).');
      return;
    }

    const savedAssessment: ATEXZoneAssessment = {
      ...currentAssessmentObject,
      id: editAssessment?.id || `atex_${Date.now()}`,
      areaName: areaName.trim(),
      substanceName: substanceName.trim(),
      auditorName: auditorName.trim(),
      status: assessmentEval.status,
      createdAt: editAssessment?.createdAt || new Date().toISOString()
    };

    const raw = localStorage.getItem('atex_assessments_db');
    let list: ATEXZoneAssessment[] = [];
    if (raw) {
      try {
        list = JSON.parse(raw);
      } catch {
        // ignore
      }
    }

    if (editAssessment?.id) {
      const idx = list.findIndex((item) => item.id === editAssessment.id);
      if (idx >= 0) {
        list[idx] = savedAssessment;
      } else {
        list.unshift(savedAssessment);
      }
    } else {
      list.unshift(savedAssessment);
    }

    localStorage.setItem('atex_assessments_db', JSON.stringify(list));

    if (assessmentEval.status === 'action_required') {
      toast('Estudio guardado con estado ACCIÓN REQUERIDA (revisá equipos no conformes o controles pendientes)', {
        icon: '⚠️'
      });
    } else {
      toast.success(
        editAssessment ? 'Estudio ATEX actualizado exitosamente' : 'Estudio de clasificación de área ATEX guardado exitosamente'
      );
    }
    navigate('/atex');
  };

  return (
    <AnimatedPage>
      <div className="container max-w-[1200px] pb-24 min-h-[100vh] flex flex-col">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Atmósferas Explosivas (ATEX)', to: '/atex' },
            { label: editAssessment ? 'Editar Estudio' : 'Nueva Evaluación' }
          ]}
          title={editAssessment ? 'Editar Evaluación ATEX' : 'Nueva Evaluación de Área Clasificada (ATEX)'}
          subtitle="Determinación de zonas de riesgo explosivo, control de ignición y auditoría Ex · IEC 60079 · Dec. 351/79"
          onBack={() => navigate('/atex')}
          backLabel="Volver al padrón"
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowSignModal(true)}
                style={{ boxShadow: 'none' }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors whitespace-nowrap"
              >
                <Zap size={14} className="text-[#F59E0B]" /> Cartel EX
              </button>
              <button
                type="button"
                onClick={() => navigate('/hot-work')}
                style={{ boxShadow: 'none' }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors whitespace-nowrap"
              >
                <Flame size={14} className="text-red-500" /> Trabajo en Caliente
              </button>
            </div>
          }
        />

        <div className="max-w-5xl mx-auto w-full mt-2">
          {/* Alerta global de estado técnico del estudio */}
          {assessmentEval.nonCompliantCount > 0 && (
            <div className="mb-5 p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex items-start gap-3">
              <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
              <div className="text-xs text-[var(--color-text)] leading-relaxed">
                <strong className="block font-mono uppercase tracking-wider text-red-600 dark:text-red-400">
                  Atención: {assessmentEval.nonCompliantCount} equipo(s) con incompatibilidad IEC 60079
                </strong>
                El estudio se guardará con estado <strong>ACCIÓN REQUERIDA</strong> hasta adecuar los equipos no conformes a la Zona {assignedZone} y temperatura de autoignición.
              </div>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-5">
            {/* ========================================================
                BLOQUE 1: Identificación del Sector y Sustancia Inflamable
               ======================================================== */}
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--color-border)]">
                <Zap size={17} className="text-[#F59E0B] shrink-0" />
                <div>
                  <h2 className="text-sm sm:text-base font-bold m-0 text-[var(--color-text)]">
                    1. Identificación del Sector y Sustancia Inflamable / Combustible
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                    Datos del establecimiento, sector operativo y propiedades físico-químicas de la sustancia (FDS / SGA)
                  </p>
                </div>
              </div>

              {/* Biblioteca rápida de Sustancias ATEX */}
              <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)]">
                  <FlaskConical size={15} className="text-[#F59E0B] shrink-0" />
                  <span>Cargar sustancia típica (autocompleta Flash Point, LEL, Autoignición y Grupo Ex):</span>
                </div>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) applySubstancePreset(e.target.value);
                  }}
                  className="text-xs font-semibold px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] outline-none focus:border-[#F59E0B] sm:w-72"
                >
                  <option value="">-- Seleccionar sustancia de referencia --</option>
                  {ATEX_SUBSTANCES_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.gasGroup} / {p.recommendedTempClass})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    N° de Informe / Estudio
                  </label>
                  <input
                    type="text"
                    value={assessmentNumber}
                    readOnly
                    className="w-full text-xs font-mono font-bold px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Fecha del Estudio *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Establecimiento / Planta
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre de la empresa o planta"
                    value={facilityName}
                    onChange={e => setFacilityName(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Sector / Nave / Instalación Evaluada *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Sala de Bombas de Solventes, Pañol de Inflamables, Silo de Harina N° 2..."
                    value={areaName}
                    onChange={e => setAreaName(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Tipo de Atmósfera Explosiva
                  </label>
                  <select
                    value={substanceType}
                    onChange={e => setSubstanceType(e.target.value as any)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                  >
                    <option value="gas_vapor">Gases, Vapores o Nieblas Inflamables (IEC 60079-10-1)</option>
                    <option value="combustible_dust">Polvos Combustibles / Fibras (IEC 60079-10-2)</option>
                    <option value="hybrid">Mezcla Híbrida Gas + Polvo</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Nombre de la Sustancia / Agente *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Tolueno, Gas Natural, Etanol, Polvo de Cereal..."
                    value={substanceName}
                    onChange={e => setSubstanceName(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Punto de Inflamación (Flash Point °C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 4.0 °C"
                    value={flashPointC}
                    onChange={e => setFlashPointC(e.target.value)}
                    className="w-full text-xs font-mono px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                      LEL / LIE (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Ej. 1.2"
                      value={lelPercent}
                      onChange={e => setLelPercent(e.target.value)}
                      className="w-full text-xs font-mono px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                      Autoignición (°C)
                    </label>
                    <input
                      type="number"
                      step="1"
                      placeholder="Ej. 480"
                      value={ignitionTempC}
                      onChange={e => setIgnitionTempC(e.target.value)}
                      className="w-full text-xs font-mono px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================
                BLOQUE 2: Zonificación Reglamentaria ATEX y Ventilación
               ======================================================== */}
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5">
                  <Flame size={17} className="text-[#F59E0B] shrink-0" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold m-0 text-[var(--color-text)]">
                      2. Clasificación de Zona Peligrosa ATEX y Condiciones de Ventilación
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                      Seleccioná la zona clasificada según la frecuencia y duración de la atmósfera explosiva
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[var(--color-background)] border border-[#F59E0B] text-[var(--color-text)]">
                  ZONA {assignedZone} · {zoneInfo.epl} ({zoneInfo.category})
                </span>
              </div>

              {/* Asistente de Zonificación IEC 60079-10-1 / 10-2 */}
              <div className="p-4 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">
                    <Wand2 size={14} className="text-[#F59E0B]" /> Asistente de Zonificación (IEC 60079-10-1 / 10-2)
                  </div>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                    Clase térmica mínima sugerida: <strong className="text-[var(--color-text)]">{getRequiredTempClass(parsedIgnitionC)}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                      Grado de Escape
                    </label>
                    <select
                      value={releaseGrade}
                      onChange={(e) => setReleaseGrade(e.target.value as ReleaseGrade)}
                      className="w-full text-xs font-medium px-3 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    >
                      <option value="continuous">Continuo (interior tanque / permanente)</option>
                      <option value="primary">Primario (frecuente en operación normal)</option>
                      <option value="secondary">Secundario (fuga accidental / falla)</option>
                    </select>
                  </div>
                  <div className="text-xs bg-[var(--color-surface)] p-2.5 rounded-md border border-[var(--color-border)]">
                    <div className="font-mono font-bold text-[#D97706] dark:text-[#F59E0B]">
                      Sugerencia: ZONA {zoneSuggestion.zone}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] leading-snug mt-0.5">
                      {zoneSuggestion.rationale}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignedZone(zoneSuggestion.zone);
                      toast.success(`Zona ${zoneSuggestion.zone} aplicada según matriz IEC 60079-10`);
                    }}
                    style={{ boxShadow: 'none' }}
                    className="w-full py-2.5 px-3 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-bold cursor-pointer transition-colors"
                  >
                    Aplicar Zona {zoneSuggestion.zone}
                  </button>
                </div>
              </div>

              {/* Tarjetas Interactivas de Selección de Zona ATEX */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(['0', '1', '2', '20', '21', '22'] as const).map(zKey => {
                  const z = ATEX_ZONES_GUIDE[zKey];
                  const isSelected = assignedZone === zKey;
                  const isCritical = zKey === '0' || zKey === '20';
                  const isModerate = zKey === '1' || zKey === '21';

                  return (
                    <div
                      key={zKey}
                      onClick={() => setAssignedZone(zKey)}
                      className={`p-3.5 rounded-md border cursor-pointer transition-colors flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'bg-[var(--color-background)] border-[#F59E0B] ring-1 ring-[#F59E0B]'
                          : 'bg-[var(--color-background)] border-[var(--color-border)] hover:border-[#F59E0B]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                            isSelected
                              ? 'bg-[#F59E0B] text-[#0B0D10]'
                              : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)]'
                          }`}
                        >
                          ZONA {zKey}
                        </span>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            isCritical
                              ? 'text-red-600 dark:text-red-400'
                              : isModerate
                              ? 'text-[#D97706] dark:text-[#F59E0B]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {z.epl} · {z.hours}
                        </span>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[var(--color-text)]">
                          {z.label}
                        </div>
                        <p className="text-[11px] text-[var(--color-text-muted)] m-0 mt-1 leading-snug">
                          {z.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Resumen Técnico de la Zona Seleccionada */}
              <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B]">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text)] block">
                  Exigencia Reglamentaria · Zona {assignedZone} ({zoneInfo.category} / {zoneInfo.epl})
                </span>
                <p className="text-xs text-[var(--color-text-muted)] m-0 mt-1">
                  {zoneInfo.protectionReq}
                </p>
              </div>

              {/* Parámetros de Ventilación */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Régimen de Ventilación (IEC 60079-10-1)
                  </label>
                  <select
                    value={ventilationType}
                    onChange={e => setVentilationType(e.target.value as any)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                  >
                    <option value="natural">Ventilación Natural (Aberturas permanentes / Aire libre)</option>
                    <option value="forced_mechanical">Ventilación Mecánica Forzada (Extracción localizada Ex)</option>
                    <option value="none">Sin Ventilación / Recinto Confinado o Cerrado</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Grado de Efectividad de Dilución
                  </label>
                  <select
                    value={ventilationDegree}
                    onChange={e => setVentilationDegree(e.target.value as any)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                  >
                    <option value="high">Alto (VH — Reduce volumen explosivo a zona despreciable)</option>
                    <option value="medium">Medio (VM — Controla la concentración estable bajo el LEL)</option>
                    <option value="low">Bajo (VL — La atmósfera explosiva persiste tras cesar el escape)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* ========================================================
                BLOQUE 3: Medidas Obligatorias de Control de Fuentes de Ignición
               ======================================================== */}
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={17} className="text-[#16A34A] shrink-0" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold m-0 text-[var(--color-text)]">
                      3. Medidas Obligatorias de Control de Fuentes de Ignición (IEC 60079 / Dec. 351/79)
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                      Verificá cada medida técnica en el área clasificada
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setAllControls(!allCompleted)}
                    style={{ boxShadow: 'none' }}
                    className="px-3 py-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors"
                  >
                    {allCompleted ? 'Desmarcar Todas' : 'Marcar Todas'}
                  </button>

                  <div
                    className={`px-2.5 py-1 rounded font-mono text-xs font-bold inline-flex items-center gap-1.5 border ${
                      allCompleted
                        ? 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/30'
                        : 'bg-[var(--color-background)] text-[#D97706] dark:text-[#F59E0B] border-[var(--color-border)]'
                    }`}
                  >
                    {allCompleted ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    <span>
                      {completedChecks}/{totalChecks} ({Math.round((completedChecks / totalChecks) * 100)}%)
                    </span>
                  </div>
                </div>
              </div>

              {/* Barra de Progreso */}
              <div className="w-full bg-[var(--color-background)] border border-[var(--color-border)] h-2 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${(completedChecks / totalChecks) * 100}%`,
                    backgroundColor: allCompleted ? '#16A34A' : '#F59E0B'
                  }}
                />
              </div>

              {/* Lista Interactiva de Medidas Obligatorias */}
              <div className="space-y-2.5">
                {ATEX_MANDATORY_CONTROLS.map(item => {
                  const isChecked = Boolean(safetyControls[item.key]);

                  return (
                    <div
                      key={item.key}
                      onClick={() => toggleControl(item.key)}
                      className={`p-3.5 rounded-md border cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                        isChecked
                          ? 'bg-emerald-500/5 border-[#16A34A]/50'
                          : 'bg-[var(--color-background)] border-[var(--color-border)] hover:border-[#F59E0B]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div
                          className={`w-5 h-5 rounded flex items-center justify-center shrink-0 border transition-colors ${
                            isChecked
                              ? 'bg-[#16A34A] border-[#16A34A] text-white'
                              : 'bg-[var(--color-surface)] border-[var(--color-border)]'
                          }`}
                        >
                          {isChecked && <Check size={13} strokeWidth={3} />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[var(--color-text)] m-0 leading-snug">
                            {item.label}
                          </p>
                          <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                            {item.desc}
                          </p>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] block mt-1">
                            Normativa: {item.law}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border shrink-0 whitespace-nowrap ${
                          isChecked
                            ? 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/30'
                            : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                        }`}
                      >
                        {isChecked ? 'Cumple' : 'Pendiente'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ========================================================
                BLOQUE 4: Inventario y Auditoría de Equipamiento Ex
               ======================================================== */}
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5">
                  <Cpu size={17} className="text-[var(--color-text-muted)] shrink-0" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold m-0 text-[var(--color-text)]">
                      4. Inventario y Auditoría de Equipamiento con Protección Ex (IEC 60079-14)
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                      Relevamiento de motores, luminarias, sensores y tableros instalados dentro de la zona clasificada
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={addEquipment}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-bold text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  <Plus size={14} className="text-[#F59E0B]" /> Agregar Equipo Ex
                </button>
              </div>

              <div className="space-y-3.5">
                {equipmentList.map((eq, idx) => {
                  const techCheck = validateATEXEquipment(eq, assignedZone, parsedIgnitionC);
                  const isNonCompliant = eq.complianceStatus === 'non_compliant' || !techCheck.valid;
                  const isCompliant = eq.complianceStatus === 'compliant' && techCheck.valid;

                  return (
                    <div
                      key={eq.id}
                      className={`p-4 rounded-md border space-y-3 ${
                        isNonCompliant
                          ? 'bg-red-500/5 border-red-500/40'
                          : 'bg-[var(--color-background)] border-[var(--color-border)]'
                      }`}
                    >
                      {!techCheck.valid && (
                        <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs space-y-1">
                          <div className="font-mono font-bold flex items-center gap-1.5 uppercase text-[11px]">
                            <AlertTriangle size={13} className="shrink-0" /> Incompatibilidad técnica IEC 60079 detectada:
                          </div>
                          <ul className="m-0 pl-4 list-disc space-y-0.5 text-[11px]">
                            {techCheck.errors.map((err, eIdx) => (
                              <li key={eIdx}>{err}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)]">
                            EQUIPO #{idx + 1} · {eq.tag}
                          </span>
                          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[#D97706] dark:text-[#F59E0B]">
                            Marcado: {eq.exMarking}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeEquipment(eq.id)}
                          title="Eliminar equipo"
                          style={{ boxShadow: 'none' }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-red-500 hover:text-red-600 text-[var(--color-text-muted)] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <Trash2 size={12} /> Quitar
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            Tag / ID
                          </label>
                          <input
                            type="text"
                            value={eq.tag}
                            onChange={e => updateEquipment(eq.id, 'tag', e.target.value)}
                            className="w-full text-xs font-mono font-bold px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            Descripción del Equipo
                          </label>
                          <input
                            type="text"
                            value={eq.description}
                            onChange={e => updateEquipment(eq.id, 'description', e.target.value)}
                            placeholder="Ej. Motor agitador, Luminaria Ex, Sensor de nivel..."
                            className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            Modo Protección Ex
                          </label>
                          <select
                            value={eq.protectionMode}
                            onChange={e => updateEquipment(eq.id, 'protectionMode', e.target.value)}
                            className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                          >
                            <option value="Ex_d">Ex d (Envolvente Antideflagrante)</option>
                            <option value="Ex_e">Ex e (Seguridad Aumentada)</option>
                            <option value="Ex_ia">Ex ia (Seg. Intrínseca Zona 0)</option>
                            <option value="Ex_ib">Ex ib (Seg. Intrínseca Zona 1)</option>
                            <option value="Ex_p">Ex p (Presurización Interna)</option>
                            <option value="Ex_t">Ex t (Protección Polvos Comb.)</option>
                            <option value="standard_non_ex">Estándar No Ex (Inseguro)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            Grupo Gas / Polvo
                          </label>
                          <select
                            value={eq.gasGroup}
                            onChange={e => updateEquipment(eq.id, 'gasGroup', e.target.value)}
                            className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                          >
                            <option value="IIA">IIA (Propano / Solventes)</option>
                            <option value="IIB">IIB (Etileno / Éteres)</option>
                            <option value="IIC">IIC (Hidrógeno / Acetileno)</option>
                            <option value="IIIA">IIIA (Fibras Combustibles)</option>
                            <option value="IIIB">IIIB (Polvos No Conductores)</option>
                            <option value="IIIC">IIIC (Polvos Conductores)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            Clase Temperatura
                          </label>
                          <select
                            value={eq.tempClass}
                            onChange={e => updateEquipment(eq.id, 'tempClass', e.target.value)}
                            className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                          >
                            <option value="T1">T1 (Máx. 450 °C)</option>
                            <option value="T2">T2 (Máx. 300 °C)</option>
                            <option value="T3">T3 (Máx. 200 °C)</option>
                            <option value="T4">T4 (Máx. 135 °C)</option>
                            <option value="T5">T5 (Máx. 100 °C)</option>
                            <option value="T6">T6 (Máx. 85 °C)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            N° Certificado (INTI / IECEx)
                          </label>
                          <input
                            type="text"
                            value={eq.certificateNumber}
                            onChange={e => updateEquipment(eq.id, 'certificateNumber', e.target.value)}
                            placeholder="Ej. INTI-ATEX-2024-014"
                            className="w-full text-xs font-mono px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                            Dictamen
                          </label>
                          <select
                            value={eq.complianceStatus}
                            onChange={e => updateEquipment(eq.id, 'complianceStatus', e.target.value)}
                            className={`w-full text-xs font-bold px-2.5 py-2 border rounded-md outline-none ${
                              isCompliant
                                ? 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/40'
                                : isNonCompliant
                                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/40'
                                : 'bg-[var(--color-surface)] text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/40'
                            }`}
                          >
                            <option value="compliant">APTO PARA ZONA</option>
                            <option value="non_compliant">NO CONFORME (RIESGO)</option>
                            <option value="pending_verification">PENDIENTE INSPECCIÓN</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ========================================================
                BLOQUE 5: Responsables y Firmas Digitalizadas (Estilo ATS)
               ======================================================== */}
            <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)] flex-wrap">
                <div className="flex items-center gap-2.5">
                  <Award size={17} className="text-[#F59E0B] shrink-0" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold m-0 text-[var(--color-text)]">
                      5. Profesional Responsable, Conformidad y Firmas Digitalizadas
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                      Validación técnica y firmas digitalizadas para el estudio de clasificación ATEX
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded bg-emerald-500/10 text-[#16A34A] border border-emerald-500/30">
                  FIRMA PROFESIONAL PRECARGADA
                </span>
              </div>

              {/* Selector de visibilidad de cajas de firma */}
              <div className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex flex-wrap gap-4 items-center">
                <span className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                  Incluir firmas en PDF:
                </span>
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-[var(--color-text)]">
                  <input
                    type="checkbox"
                    checked={showSignatures.operator}
                    onChange={e => setShowSignatures(s => ({ ...s, operator: e.target.checked }))}
                    className="accent-[#F59E0B] w-4 h-4"
                  />
                  Responsable Operativo
                </label>
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-[var(--color-text)]">
                  <input
                    type="checkbox"
                    checked={showSignatures.supervisor}
                    onChange={e => setShowSignatures(s => ({ ...s, supervisor: e.target.checked }))}
                    className="accent-[#F59E0B] w-4 h-4"
                  />
                  Jefe de Planta / Mant.
                </label>
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-[#16A34A]">
                  <input
                    type="checkbox"
                    checked={showSignatures.professional}
                    onChange={e => setShowSignatures(s => ({ ...s, professional: e.target.checked }))}
                    className="accent-[#16A34A] w-4 h-4"
                  />
                  Profesional H&S (Con sello y matrícula)
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {/* 1. Responsable Operativo del Sector */}
                <div className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] space-y-3">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">
                    <User size={14} className="text-[var(--color-text-muted)]" />
                    1. Responsable del Sector
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                      Nombre y Apellido (Opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Carlos Gómez"
                      value={operatorName}
                      onChange={e => setOperatorName(e.target.value)}
                      className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                      Legajo / DNI / Cargo
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Encargado Sala de Bombas"
                      value={operatorLicense}
                      onChange={e => setOperatorLicense(e.target.value)}
                      className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                {/* 2. Jefe de Planta / Mantenimiento */}
                <div className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] space-y-3">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">
                    <CheckCircle2 size={14} className="text-[var(--color-text-muted)]" />
                    2. Jefe de Planta / Mant.
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                      Nombre Responsable Planta
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Ing. Roberto Díaz"
                      value={plantResponsible}
                      onChange={e => setPlantResponsible(e.target.value)}
                      className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                      Área / Gerencia
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Jefatura de Mantenimiento"
                      value={plantResponsibleRole}
                      onChange={e => setPlantResponsibleRole(e.target.value)}
                      className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                {/* 3. Profesional H&S Auditor */}
                <div className="p-4 rounded-md border border-[#16A34A]/40 bg-emerald-500/5 space-y-3">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#16A34A] uppercase tracking-wider">
                    <ShieldCheck size={14} />
                    3. Profesional H&S Auditor
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                      Especialista H&S Actuante *
                    </label>
                    <input
                      type="text"
                      placeholder="Nombre y Apellido del Profesional"
                      value={auditorName}
                      onChange={e => setAuditorName(e.target.value)}
                      className="w-full text-xs font-medium px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                      Matrícula Profesional (Ley 19.587)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Mat. N° MP.4457"
                      value={auditorEnrollment}
                      onChange={e => setAuditorEnrollment(e.target.value)}
                      className="w-full text-xs font-mono px-2.5 py-2 border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="md:col-span-3">
                  <label className="block font-mono text-[11px] font-semibold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Conclusiones y Recomendaciones Técnicas (Sellos Cortafuego, Prensaestopas Ex, Adecuaciones)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Observaciones sobre sellado de canalizaciones (EYS), verificación de continuidad de tierras (<10 ohm), plan de limpieza de polvos..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2.5 border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] rounded-md outline-none focus:border-[#F59E0B]"
                  />
                </div>
              </div>

              {/* PIZARRAS INTERACTIVAS DE FIRMA DIGITAL */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
                {showSignatures.operator && (
                  <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                    <SignatureCanvas
                      label="Firma Responsable del Sector (Opcional)"
                      initialImage={operatorSig || null}
                      onSave={sig => setOperatorSig(sig || null)}
                    />
                  </div>
                )}

                {showSignatures.supervisor && (
                  <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                    <SignatureCanvas
                      label="Firma Jefe de Planta / Mant. (Opcional)"
                      initialImage={plantResponsibleSig || null}
                      onSave={sig => setPlantResponsibleSig(sig || null)}
                    />
                  </div>
                )}

                {showSignatures.professional && (
                  <div className="bg-[var(--color-background)] p-3 rounded-md border border-[#16A34A]/40">
                    <SignatureCanvas
                      label="Firma Digital del Profesional H&S"
                      initialImage={auditorSig || null}
                      onSave={sig => setAuditorSig(sig || null)}
                    />
                  </div>
                )}
              </div>

              {/* VISTA PREVIA EN VIVO DEL CUADRO DE FIRMAS OFICIAL */}
              <div className="bg-white border border-[#e2e8f0] rounded-md p-3.5">
                <div className="font-mono text-[10px] font-bold text-[#64748b] uppercase tracking-wider mb-1">
                  Vista previa del cuadro de firmas en el estudio PDF:
                </div>
                <PdfSignatures
                  data={{
                    ...currentAssessmentObject,
                    showSignatures,
                    professionalSignature: auditorSig,
                    professionalStamp: professionalStamp,
                    professionalName: auditorName,
                    professionalLicense: auditorEnrollment,
                    professionalTitle: professionalTitle
                  }}
                  box1={
                    showSignatures.operator
                      ? {
                          title: 'RESPONSABLE OPERATIVO DEL SECTOR',
                          subtitle: (operatorName || 'ENCARGADO DE SECTOR / PLANTA').toUpperCase(),
                          signatureUrl: operatorSig || null,
                          license: operatorLicense ? `Leg./Mat. ${operatorLicense}` : null,
                          isProfessional: false
                        }
                      : null
                  }
                  box2={
                    showSignatures.supervisor
                      ? {
                          title: 'JEFE DE PLANTA / MANTENIMIENTO',
                          subtitle: (
                            plantResponsible
                              ? `${plantResponsible}${plantResponsibleRole ? ` (${plantResponsibleRole})` : ''}`
                              : 'GERENCIA TÉCNICA / OPERACIONES'
                          ).toUpperCase(),
                          signatureUrl: plantResponsibleSig || null,
                          isProfessional: false
                        }
                      : null
                  }
                  box3={
                    showSignatures.professional
                      ? {
                          title: professionalTitle || 'ESPECIALISTA EN ÁREAS CLASIFICADAS',
                          subtitle: (auditorName || 'PROFESIONAL').toUpperCase(),
                          signatureUrl: auditorSig || null,
                          stampUrl: professionalStamp || null,
                          isProfessional: true,
                          license: auditorEnrollment || null,
                          profession: professionalTitle || null
                        }
                      : null
                  }
                  compact={true}
                  hideFooter={true}
                />
              </div>
            </div>

            {/* ========================================================
                Botones Finales: Secundarios sobrios + 1 CTA principal #F59E0B
               ======================================================== */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--color-border)] flex-wrap">
              <button
                type="button"
                onClick={() => navigate('/atex')}
                style={{ boxShadow: 'none' }}
                className="px-4 py-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer transition-colors"
              >
                Cancelar
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  <Eye size={14} />
                  <span>Vista Previa A4</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintPDF(false)}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  <Printer size={14} />
                  <span>Imprimir</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintPDF(true)}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  <Download size={14} />
                  <span>Descargar PDF</span>
                </button>

                <button
                  type="submit"
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-sm font-bold cursor-pointer transition-colors"
                >
                  <Save size={15} />
                  <span>{editAssessment ? 'Actualizar Estudio ATEX' : 'Guardar Estudio ATEX'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* CONTENEDOR A4 OFFSCREEN PARA IMPRESIÓN Y DESCARGA PDF DIRECTA */}
        <div
          className="ats-pdf-offscreen"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '210mm',
            backgroundColor: '#ffffff',
            zIndex: -1
          }}
          ref={printRef}
        >
          <ATEXPdfGenerator
            assessment={currentAssessmentObject}
            companyName={activeCompany?.name}
            pdfElementId="pdf-content-atex-form"
          />
        </div>

        {/* MODAL DE VISTA PREVIA A4 OFICIAL */}
        {showPreviewModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(11, 13, 16, 0.85)',
              zIndex: 9999,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '1.25rem',
              overflowY: 'auto'
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '210mm',
                background: '#13161B',
                color: '#F8FAFC',
                padding: '0.75rem 1.1rem',
                borderRadius: '8px 8px 0 0',
                border: '1px solid #232830',
                borderBottom: 'none',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Zap size={16} color="#F59E0B" />
                <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                  Vista Previa Oficial A4 — Estudio {assessmentNumber}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handlePrintPDF(false)}
                  style={{
                    background: '#1E242D',
                    color: '#F8FAFC',
                    border: '1px solid #2D3542',
                    borderRadius: '6px',
                    padding: '0.4rem 0.8rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Printer size={14} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintPDF(true)}
                  style={{
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.4rem 0.85rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Download size={14} /> Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  style={{
                    background: '#1E242D',
                    color: '#F8FAFC',
                    border: '1px solid #2D3542',
                    borderRadius: '6px',
                    padding: 0,
                    width: '30px',
                    height: '30px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: 'none'
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div
              style={{
                width: '100%',
                maxWidth: '210mm',
                background: '#ffffff',
                border: '1px solid #232830',
                borderTop: 'none',
                borderRadius: '0 0 8px 8px',
                overflow: 'hidden'
              }}
            >
              <ATEXPdfGenerator
                assessment={currentAssessmentObject}
                companyName={activeCompany?.name}
                pdfElementId="pdf-content-atex-preview"
              />
            </div>
          </div>
        )}

        {/* MODAL DE CARTEL EX IMPRIMIBLE */}
        {showSignModal && (
          <ATEXSignModal
            assessment={currentAssessmentObject}
            onClose={() => setShowSignModal(false)}
          />
        )}
      </div>
    </AnimatedPage>
  );
}
