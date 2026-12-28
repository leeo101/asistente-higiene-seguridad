import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText, Plus, Search, Calendar, Download,
  Trash2, AlertTriangle, CheckCircle2,
  Users, CheckSquare, Ban, Eye, Edit2, Layers,
  FileSpreadsheet, ShieldCheck, X, HardHat, Info,
  AlertOctagon, Check, ArrowRight, BookmarkCheck, ClipboardList, Copy
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import toast from 'react-hot-toast';
import {
  PTSProcedure,
  PTSStep,
  PTSWorkerAcknowledge,
  PTSCategory,
  PTS_CATEGORY_LABELS,
  DEFAULT_PTS_PROCEDURES,
  PTS_TEMPLATES
} from '../data/ptsProcedureData';
import { generatePTSDocumentPdf } from '../utils/ptsPdfGenerator';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import {
  getLocalDatePlusOneYear,
  evaluatePtsReviewStatus,
  incrementPtsVersion,
  filterPtsByCompany,
  buildPtsCapaPayload,
} from '../utils/ptsHelpers';
import SignatureCanvas from '../components/SignatureCanvas';

const STORAGE_KEY = 'hys_pts_procedures_data';

export default function PTSProcedureManager(): React.ReactElement | null {
  useDocumentTitle('Procedimientos de Trabajo Seguro (PTS)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();

  // Estados principales
  const [procedures, setProcedures] = useState<PTSProcedure[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  // Modales
  const [showProcedureModal, setShowProcedureModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showSignModal, setShowSignModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [activeProcedureForSign, setActiveProcedureForSign] = useState<PTSProcedure | null>(null);
  const [activeProcedureForPreview, setActiveProcedureForPreview] = useState<PTSProcedure | null>(null);
  const [editingProcedure, setEditingProcedure] = useState<PTSProcedure | null>(null);

  // Confirm delete
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Formulario del PTS
  const [formData, setFormData] = useState<Partial<PTSProcedure>>({
    code: 'PTS-OP-01',
    version: 'Rev. 01',
    title: '',
    category: 'operaciones_generales',
    categoryLabel: 'Operaciones Generales de Planta',
    status: 'vigente',
    effectiveDate: getLocalTodayIso(),
    nextReviewDate: getLocalDatePlusOneYear(),
    objective: '',
    scope: '',
    responsibilities: '• Operador: Cumplir estrictamente el presente procedimiento y usar EPP.\n• Supervisor: Verificar condiciones seguras antes de iniciar tareas.\n• Servicio HyS: Auditar el cumplimiento y actualizar el documento.',
    requiredPPE: ['Calzado de seguridad con puntera', 'Protección ocular / antiparras', 'Guantes de trabajo específicos'],
    preliminaryChecks: '1. Verificar el área de trabajo limpia y sin obstáculos.\n2. Inspeccionar herramientas y equipos antes de su energización.\n3. Asegurar iluminación y ventilación adecuada.',
    steps: [
      {
        id: 's-1',
        stepNumber: 1,
        activityTitle: 'Inspección previa del sector y herramientas',
        hazardRisk: 'Equipos defectuosos o área con riesgos no identificados.',
        controlMeasure: 'Revisión visual de cables, protecciones mecánicas y EPP obligatorio.'
      },
      {
        id: 's-2',
        stepNumber: 2,
        activityTitle: 'Ejecución de la maniobra u operación',
        hazardRisk: 'Atrapamiento, cortes o sobreesfuerzo postural.',
        controlMeasure: 'Operar respetando las distancias de seguridad y ergonomía adecuada.'
      }
    ],
    prohibitions: [
      'PROHIBIDO anular, remover o puentear dispositivos de seguridad o resguardos.',
      'PROHIBIDO realizar la tarea sin los Equipos de Protección Personal indicados.',
      'PROHIBIDO utilizar teléfonos celulares o distractores durante la maniobra.'
    ],
    emergencyProtocol: 'En caso de accidente o emergencia: Detener la maniobra inmediatamente. Dar aviso al supervisor y llamar al servicio médico interno o a la ART contratada.',
    preparedByTitle: getSavedProfessionalData().profession || 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
    preparedBy: getSavedProfessionalData().name || 'Lic. en Higiene y Seguridad en el Trabajo',
    preparedByLicense: getSavedProfessionalData().license || 'Matrícula Vigente',
    reviewedBy: 'Jefe de Planta / Operaciones',
    approvedBy: 'Gerencia General',
    acknowledgements: []
  });

  // Input temporal de nuevo EPP y prohibición en el form
  const [newPpeInput, setNewPpeInput] = useState('');
  const [newProhibitionInput, setNewProhibitionInput] = useState('');

  // Input temporal para registrar nuevo trabajador en acuse de recibo
  const [newWorkerForm, setNewWorkerForm] = useState<Partial<PTSWorkerAcknowledge>>({
    workerName: '',
    workerDni: '',
    sector: '',
    acknowledgedDate: getLocalTodayIso(),
    signed: true
  });

  // Carga inicial de datos (sin re-seeding tras borrado) + syncPulse + storage
  useEffect(() => {
    const loadPts = () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored !== null) {
          const parsed = safeJsonParse<PTSProcedure[]>(stored, []);
          setProcedures(Array.isArray(parsed) ? parsed : []);
          return;
        }
        setProcedures(DEFAULT_PTS_PROCEDURES);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PTS_PROCEDURES));
      } catch {
        setProcedures(DEFAULT_PTS_PROCEDURES);
      }
    };

    loadPts();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) loadPts();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const saveProceduresToStorage = (updatedList: PTSProcedure[]) => {
    setProcedures(updatedList);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
      syncCollection(STORAGE_KEY, updatedList);
    } catch (e) {
      console.error('Error guardando PTS:', e);
    }
  };

  const companyProcedures = useMemo(
    () => filterPtsByCompany(procedures as any, activeCompany) as PTSProcedure[],
    [procedures, activeCompany]
  );

  // Filtrado de procedimientos
  const filteredProcedures = useMemo(() => {
    return companyProcedures.filter(proc => {
      const matchesSearch =
        proc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        proc.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        proc.objective.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCat = selectedCategory === 'all' || proc.category === selectedCategory;
      const matchesStatus = selectedStatus === 'all' || proc.status === selectedStatus;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [companyProcedures, searchTerm, selectedCategory, selectedStatus]);

  // KPIs (filtrados por empresa activa)
  const totalProcedures = companyProcedures.length;
  const activeCount = companyProcedures.filter(p => p.status === 'vigente').length;
  const reviewCount = companyProcedures.filter(p => p.status === 'en_revision').length;
  const totalSignedWorkers = companyProcedures.reduce((acc, p) => acc + (p.acknowledgements?.length || 0), 0);

  // Nueva revisión (incrementa Rev. 01 -> Rev. 02)
  const handleNewRevision = (proc: PTSProcedure) => {
    const nextVersion = incrementPtsVersion(proc.version);
    const revised: PTSProcedure & { companyId?: string; companyName?: string } = {
      ...proc,
      id: `pts-${Date.now()}`,
      version: nextVersion,
      status: 'vigente',
      effectiveDate: getLocalTodayIso(),
      nextReviewDate: getLocalDatePlusOneYear(),
      acknowledgements: [],
      createdAt: getLocalTodayIso(),
      companyId: (proc as any).companyId || activeCompany?.id,
      companyName: (proc as any).companyName || activeCompany?.name || '',
    };
    const updatedOld = procedures.map(p => (p.id === proc.id ? { ...p, status: 'obsoleto' as const } : p));
    saveProceduresToStorage([revised, ...updatedOld]);
    toast.success(`Nueva versión creada: ${proc.code} (${nextVersion})`);
  };

  // Generar CAPA para PTS con revisión vencida o en revisión
  const handleCreateCapa = (proc: PTSProcedure) => {
    const payload = buildPtsCapaPayload(proc, activeCompany?.name);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) generada para ${proc.code}`);
  };

  // Manejo de apertura de modal para crear
  const handleOpenCreateModal = () => {
    setEditingProcedure(null);
    setFormData({
      code: `PTS-${String(procedures.length + 1).padStart(2, '0')}`,
      version: 'Rev. 01',
      title: '',
      category: 'operaciones_generales',
      categoryLabel: 'Operaciones Generales de Planta',
      status: 'vigente',
      effectiveDate: getLocalTodayIso(),
      nextReviewDate: getLocalDatePlusOneYear(),
      objective: '',
      scope: 'Aplica a todo el personal de planta permanente y eventual que ejecute las tareas especificadas.',
      responsibilities: '• Operador: Cumplir estrictamente el presente procedimiento y usar EPP.\n• Supervisor: Verificar condiciones seguras antes de iniciar tareas.\n• Servicio HyS: Auditar el cumplimiento y actualizar el documento.',
      requiredPPE: ['Calzado de seguridad con puntera', 'Protección ocular / antiparras', 'Guantes de trabajo específicos'],
      preliminaryChecks: '1. Verificar el área de trabajo limpia y sin obstáculos.\n2. Inspeccionar herramientas y equipos antes de su energización.\n3. Asegurar iluminación y ventilación adecuada.',
      steps: [
        {
          id: 's-1',
          stepNumber: 1,
          activityTitle: 'Inspección previa del sector y herramientas',
          hazardRisk: 'Equipos defectuosos o área con riesgos no identificados.',
          controlMeasure: 'Revisión visual de cables, protecciones mecánicas y EPP obligatorio.'
        },
        {
          id: 's-2',
          stepNumber: 2,
          activityTitle: 'Ejecución de la maniobra u operación',
          hazardRisk: 'Atrapamiento, cortes o sobreesfuerzo postural.',
          controlMeasure: 'Operar respetando las distancias de seguridad y ergonomía adecuada.'
        }
      ],
      prohibitions: [
        'PROHIBIDO anular, remover o puentear dispositivos de seguridad o resguardos.',
        'PROHIBIDO realizar la tarea sin los Equipos de Protección Personal indicados.',
        'PROHIBIDO utilizar teléfonos celulares o distractores durante la maniobra.'
      ],
      emergencyProtocol: 'En caso de accidente o emergencia: Detener la maniobra inmediatamente. Dar aviso al supervisor y llamar al servicio médico interno o a la ART contratada.',
      preparedByTitle: getSavedProfessionalData().profession || 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
      preparedBy: getSavedProfessionalData().name || 'Lic. en Higiene y Seguridad en el Trabajo',
      preparedByLicense: getSavedProfessionalData().license || 'Matrícula Vigente',
      reviewedBy: 'Jefe de Planta / Operaciones',
      approvedBy: 'Gerencia General',
      acknowledgements: []
    });
    setShowProcedureModal(true);
  };

  // Manejo de edición
  const handleEditProcedure = (proc: PTSProcedure) => {
    setEditingProcedure(proc);
    setFormData({ ...proc });
    setShowProcedureModal(true);
  };

  // Guardar procedimiento (crear o editar)
  const handleSaveProcedure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.code) {
      toast.error('Complete el título y código del procedimiento');
      return;
    }

    const catKey = (formData.category || 'operaciones_generales') as PTSCategory;
    const catLabel = PTS_CATEGORY_LABELS[catKey]?.label || 'Operaciones Generales';

    if (editingProcedure) {
      const updated = procedures.map(p =>
        p.id === editingProcedure.id
          ? ({
              ...p,
              ...formData,
              category: catKey,
              categoryLabel: catLabel,
              companyId: (p as any).companyId || activeCompany?.id,
              companyName: (p as any).companyName || activeCompany?.name || ''
            } as PTSProcedure)
          : p
      );
      saveProceduresToStorage(updated);
      toast.success('Procedimiento actualizado exitosamente');
    } else {
      const newProc: PTSProcedure = {
        ...(formData as PTSProcedure),
        id: `pts-${Date.now()}`,
        category: catKey,
        categoryLabel: catLabel,
        acknowledgements: formData.acknowledgements || [],
        createdAt: getLocalTodayIso(),
        ...(activeCompany ? { companyId: activeCompany.id, companyName: activeCompany.name } : {})
      };
      saveProceduresToStorage([newProc, ...procedures]);
      toast.success('Nuevo PTS incorporado al catálogo');
    }

    setShowProcedureModal(false);
  };

  // Eliminar procedimiento
  const handleDeleteProcedure = () => {
    if (!confirmDeleteId) return;
    const updated = procedures.filter(p => p.id !== confirmDeleteId);
    saveProceduresToStorage(updated);
    setConfirmDeleteId(null);
    toast.success('Procedimiento eliminado');
  };

  // Cargar plantilla rápida
  const handleApplyTemplate = (templateKey: string) => {
    const tmpl = PTS_TEMPLATES[templateKey];
    if (!tmpl) return;

    setFormData(prev => ({
      ...prev,
      title: tmpl.title || prev.title,
      category: tmpl.category || prev.category,
      categoryLabel: tmpl.categoryLabel || prev.categoryLabel,
      objective: tmpl.objective || prev.objective,
      requiredPPE: tmpl.requiredPPE ? [...tmpl.requiredPPE] : prev.requiredPPE,
      preliminaryChecks: tmpl.preliminaryChecks || prev.preliminaryChecks,
      prohibitions: tmpl.prohibitions ? [...tmpl.prohibitions] : prev.prohibitions,
      emergencyProtocol: tmpl.emergencyProtocol || prev.emergencyProtocol
    }));

    setShowTemplateModal(false);
    setShowProcedureModal(true);
    toast.success(`Plantilla "${tmpl.title}" cargada en el generador`);
  };

  // Manejo de pasos en el formulario
  const handleAddStep = () => {
    const currentSteps = formData.steps || [];
    const newStepNumber = currentSteps.length + 1;
    const newStep: PTSStep = {
      id: `s-${Date.now()}`,
      stepNumber: newStepNumber,
      activityTitle: '',
      hazardRisk: '',
      controlMeasure: ''
    };
    setFormData({ ...formData, steps: [...currentSteps, newStep] });
  };

  const handleUpdateStep = (index: number, field: keyof PTSStep, value: string) => {
    const currentSteps = [...(formData.steps || [])];
    currentSteps[index] = { ...currentSteps[index], [field]: value };
    setFormData({ ...formData, steps: currentSteps });
  };

  const handleRemoveStep = (index: number) => {
    const currentSteps = (formData.steps || []).filter((_, i) => i !== index);
    // Renumerar
    const renumbered = currentSteps.map((s, i) => ({ ...s, stepNumber: i + 1 }));
    setFormData({ ...formData, steps: renumbered });
  };

  // Manejo de EPP
  const handleAddPPE = () => {
    if (!newPpeInput.trim()) return;
    const current = formData.requiredPPE || [];
    if (!current.includes(newPpeInput.trim())) {
      setFormData({ ...formData, requiredPPE: [...current, newPpeInput.trim()] });
    }
    setNewPpeInput('');
  };

  const handleRemovePPE = (index: number) => {
    const current = (formData.requiredPPE || []).filter((_, i) => i !== index);
    setFormData({ ...formData, requiredPPE: current });
  };

  // Manejo de Prohibiciones
  const handleAddProhibition = () => {
    if (!newProhibitionInput.trim()) return;
    const current = formData.prohibitions || [];
    setFormData({ ...formData, prohibitions: [...current, newProhibitionInput.trim()] });
    setNewProhibitionInput('');
  };

  const handleRemoveProhibition = (index: number) => {
    const current = (formData.prohibitions || []).filter((_, i) => i !== index);
    setFormData({ ...formData, prohibitions: current });
  };

  // Manejo de Difusión y Firmas
  const handleOpenSignModal = (proc: PTSProcedure) => {
    setActiveProcedureForSign(proc);
    setNewWorkerForm({
      workerName: '',
      workerDni: '',
      sector: '',
      acknowledgedDate: getLocalTodayIso(),
      signed: true
    });
    setShowSignModal(true);
  };

  const handleAddWorkerSign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProcedureForSign || !newWorkerForm.workerName || !newWorkerForm.workerDni) {
      toast.error('Complete el nombre y DNI del trabajador');
      return;
    }

    const newAck: PTSWorkerAcknowledge = {
      id: `ack-${Date.now()}`,
      workerName: newWorkerForm.workerName.trim(),
      workerDni: newWorkerForm.workerDni.trim(),
      sector: newWorkerForm.sector?.trim() || 'Operaciones',
      acknowledgedDate: newWorkerForm.acknowledgedDate || getLocalTodayIso(),
      signed: !!newWorkerForm.signed
    };

    const updatedAcknowledgements = [...(activeProcedureForSign.acknowledgements || []), newAck];
    const updatedProc = { ...activeProcedureForSign, acknowledgements: updatedAcknowledgements };

    const updatedList = procedures.map(p => (p.id === activeProcedureForSign.id ? updatedProc : p));
    saveProceduresToStorage(updatedList);
    setActiveProcedureForSign(updatedProc);

    setNewWorkerForm({
      workerName: '',
      workerDni: '',
      sector: '',
      acknowledgedDate: getLocalTodayIso(),
      signed: true
    });
    toast.success('Trabajador registrado en la planilla de difusión');
  };

  const handleRemoveWorkerSign = (ackId: string) => {
    if (!activeProcedureForSign) return;
    const updatedAcknowledgements = (activeProcedureForSign.acknowledgements || []).filter(a => a.id !== ackId);
    const updatedProc = { ...activeProcedureForSign, acknowledgements: updatedAcknowledgements };

    const updatedList = procedures.map(p => (p.id === activeProcedureForSign.id ? updatedProc : p));
    saveProceduresToStorage(updatedList);
    setActiveProcedureForSign(updatedProc);
    toast.success('Registro de firma retirado');
  };

  // Generación de PDF
  const handleDownloadPdf = (proc: PTSProcedure) => {
    try {
      const companyName = activeCompany?.name || 'Establecimiento Industrial S.A.';
      const companyCuit = activeCompany?.cuit || '30-71234567-8';
      generatePTSDocumentPdf(proc, companyName, companyCuit);
      toast.success(`PDF de ${proc.code} generado y descargado`);
    } catch (e) {
      console.error('Error generando PDF de PTS:', e);
      toast.error('No se pudo generar el documento PDF');
    }
  };

  // Exportar a CSV (filtrado por empresa activa y fecha local)
  const handleExportCSV = () => {
    if (companyProcedures.length === 0) {
      toast.error('No hay procedimientos para exportar');
      return;
    }

    const headers = ['Código', 'Versión', 'Título', 'Categoría', 'Estado', 'Fecha Vigencia', 'Próxima Revisión', 'Cant. Pasos', 'Trabajadores Notificados'];
    const rows = companyProcedures.map(p => [
      p.code,
      p.version,
      `"${p.title.replace(/"/g, '""')}"`,
      p.categoryLabel,
      p.status,
      p.effectiveDate,
      p.nextReviewDate,
      p.steps.length,
      p.acknowledgements.length
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Inventario_Procedimientos_PTS_${getLocalTodayIso()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Inventario descargado en formato CSV');
  };

  const inputCls =
    'w-full px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors';

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        {/* Encabezado Industrial Técnico */}
        <ModuleHeader
          title="Procedimientos de Trabajo Seguro (PTS)"
          subtitle="Biblioteca y generador de procedimientos operativos estandarizados (SOP/POETS) bajo ISO 45001 y Ley 19.587 con matriz de control de riesgos y planilla de difusión."
          onBack={() => navigate('/')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowTemplateModal(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors"
              >
                <Layers className="w-4 h-4 text-[#F59E0B]" />
                Plantillas
              </button>
              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-[var(--color-text-muted)]" />
                Exportar CSV
              </button>
              <button
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Nuevo PTS
              </button>
            </div>
          }
        />

        {/* Tarjetas KPI de Estado */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setSelectedStatus('all')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              selectedStatus === 'all' ? 'border-[#F59E0B]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Total en Biblioteca</p>
              <p className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1">{totalProcedures}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Procedimientos normalizados</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus(selectedStatus === 'vigente' ? 'all' : 'vigente')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              selectedStatus === 'vigente' ? 'border-[#16A34A]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Vigentes</p>
              <p className="text-2xl font-bold font-mono text-[#16A34A] mt-1">{activeCount}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Aprobados para operación</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 flex items-center justify-center text-[#16A34A] shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus(selectedStatus === 'en_revision' ? 'all' : 'en_revision')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              selectedStatus === 'en_revision' ? 'border-[#D97706]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">En Revisión</p>
              <p className="text-2xl font-bold font-mono text-[#D97706] mt-1">{reviewCount}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Requieren auditoría HyS</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#D97706]/10 border border-[#D97706]/25 flex items-center justify-center text-[#D97706] shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </button>

          <div className="bg-[var(--color-surface)] p-4 rounded-lg border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Notificados</p>
              <p className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1">{totalSignedWorkers}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Firmas de difusión</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/25 flex items-center justify-center text-[#F59E0B] shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Barra de Filtros y Búsqueda */}
        <div className="bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por código, título o tarea..."
              className="w-full pl-9 pr-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              aria-label="Filtrar por rubro o categoría"
              className="px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
            >
              <option value="all">Todas las Categorías</option>
              {Object.entries(PTS_CATEGORY_LABELS).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              aria-label="Filtrar por estado del procedimiento"
              className="px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
            >
              <option value="all">Todos los Estados</option>
              <option value="vigente">Vigente</option>
              <option value="en_revision">En Revisión</option>
              <option value="obsoleto">Obsoleto</option>
            </select>
          </div>
        </div>

        {/* Listado de Procedimientos */}
        {filteredProcedures.length === 0 ? (
          <EmptyStateIllustrated
            title="No se encontraron procedimientos"
            description={searchTerm || selectedCategory !== 'all' || selectedStatus !== 'all' ? 'No hay registros que coincidan con los filtros seleccionados.' : 'Comience creando un nuevo Procedimiento de Trabajo Seguro o cargue una plantilla prediseñada.'}
            actionLabel="Crear Primer PTS"
            onAction={handleOpenCreateModal}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProcedures.map(proc => {
              const catInfo = PTS_CATEGORY_LABELS[proc.category] || { label: proc.categoryLabel, color: '#64748B' };
              const reviewEval = evaluatePtsReviewStatus(proc.nextReviewDate);
              const isExpired = reviewEval.status === 'overdue';
              const needsCapa = isExpired || proc.status === 'en_revision';

              const leftBorderClass = isExpired
                ? 'border-l-[#DC2626]'
                : proc.status === 'vigente'
                ? 'border-l-[#16A34A]'
                : proc.status === 'en_revision'
                ? 'border-l-[#D97706]'
                : 'border-l-slate-500';

              return (
                <div
                  key={proc.id}
                  className={`bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 ${leftBorderClass} rounded-lg p-4 flex flex-col justify-between transition-colors hover:border-[var(--color-text-muted)]`}
                >
                  <div>
                    {/* Header de la tarjeta */}
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)]">
                          {proc.code}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[var(--color-text-muted)]">
                          {proc.version}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider border ${
                          proc.status === 'vigente'
                            ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                            : proc.status === 'en_revision'
                            ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                            : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                        }`}
                      >
                        {proc.status === 'vigente' ? 'Vigente' : proc.status === 'en_revision' ? 'En Revisión' : 'Obsoleto'}
                      </span>
                    </div>

                    {/* Título y Categoría */}
                    <h3 className="font-bold text-[var(--color-text)] text-sm line-clamp-2 mb-1.5 leading-snug">
                      {proc.title}
                    </h3>

                    <div className="flex items-center gap-1.5 mb-3">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: catInfo.color }}
                      />
                      <span className="text-xs text-[var(--color-text-muted)] truncate">
                        {catInfo.label}
                      </span>
                    </div>

                    {/* Objetivo sintético */}
                    <p className="text-xs text-[var(--color-text-muted)] line-clamp-2 mb-3 leading-relaxed bg-[var(--color-background)] p-2.5 rounded-md border border-[var(--color-border)]">
                      {proc.objective || 'Sin objetivo detallado cargado.'}
                    </p>

                    {/* Fila de metadatos rápidos */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--color-text-muted)] mb-3.5 bg-[var(--color-background)] p-2.5 rounded-md border border-[var(--color-border)]">
                      <div className="flex items-center gap-1.5">
                        <CheckSquare className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                        <span><strong className="font-mono text-[var(--color-text)]">{proc.steps.length}</strong> pasos</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <HardHat className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                        <span><strong className="font-mono text-[var(--color-text)]">{proc.requiredPPE.length}</strong> EPP</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                        <span className={`font-mono truncate ${isExpired ? 'text-[#DC2626] font-semibold' : reviewEval.status === 'expiring' ? 'text-[#D97706] font-semibold' : ''}`}>
                          {isExpired ? reviewEval.label : reviewEval.status === 'expiring' ? reviewEval.label : `Rev: ${proc.nextReviewDate}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
                        <span><strong className="font-mono text-[var(--color-text)]">{proc.acknowledgements?.length || 0}</strong> firmas</span>
                      </div>
                    </div>
                  </div>

                  {/* Acciones del Procedimiento */}
                  <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <button
                        onClick={() => handleDownloadPdf(proc)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors"
                        title="Descargar documento oficial en formato PDF"
                      >
                        <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                        PDF
                      </button>

                      <button
                        onClick={() => handleOpenSignModal(proc)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[var(--color-background)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors"
                        title="Registrar firmas de notificación a trabajadores"
                      >
                        <Users className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
                        <span className="truncate">Difusión ({proc.acknowledgements?.length || 0})</span>
                      </button>

                      {needsCapa && (
                        <button
                          onClick={() => handleCreateCapa(proc)}
                          className="px-2 py-1.5 rounded-md bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 hover:bg-[#DC2626]/20 text-[10px] font-bold inline-flex items-center gap-1 transition-colors shrink-0"
                          title="Generar Acción Correctiva (CAPA) por revisión vencida o pendiente"
                        >
                          <ClipboardList className="w-3 h-3" />
                          CAPA
                        </button>
                      )}
                    </div>

                    <TableActions
                      actions={[
                        {
                          id: 'preview',
                          label: 'Vista rápida',
                          icon: <Eye className="w-4 h-4" />,
                          onClick: () => {
                            setActiveProcedureForPreview(proc);
                            setShowPreviewModal(true);
                          },
                        },
                        {
                          id: 'revision',
                          label: 'Crear nueva revisión',
                          icon: <Copy className="w-4 h-4" />,
                          onClick: () => handleNewRevision(proc),
                        },
                        {
                          id: 'edit',
                          label: 'Editar procedimiento',
                          icon: <Edit2 className="w-4 h-4" />,
                          onClick: () => handleEditProcedure(proc),
                        },
                        {
                          id: 'delete',
                          label: 'Eliminar procedimiento',
                          icon: <Trash2 className="w-4 h-4" />,
                          onClick: () => setConfirmDeleteId(proc.id),
                          danger: true,
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MODAL 1: CREAR / EDITAR PTS */}
        {showProcedureModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-4xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-text)] text-base">
                      {editingProcedure ? 'Editar Procedimiento de Trabajo Seguro' : 'Nuevo Procedimiento de Trabajo Seguro (PTS)'}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)]">Estructura normalizada ISO 45001 / Ley 19.587</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowProcedureModal(false)}
                  className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleSaveProcedure} className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* 1. Datos Identificatorios */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider flex items-center gap-1.5">
                    <BookmarkCheck className="w-4 h-4" /> 1. Datos Generales y Control Documental
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Código Oficial *</label>
                      <input
                        type="text"
                        required
                        value={formData.code || ''}
                        onChange={e => setFormData({ ...formData, code: e.target.value })}
                        placeholder="Ej: PTS-MEC-01"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Versión / Revisión</label>
                      <input
                        type="text"
                        value={formData.version || ''}
                        onChange={e => setFormData({ ...formData, version: e.target.value })}
                        placeholder="Rev. 01"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Categoría Operativa</label>
                      <select
                        value={formData.category || 'operaciones_generales'}
                        onChange={e => setFormData({ ...formData, category: e.target.value as PTSCategory })}
                        className={inputCls}
                      >
                        {Object.entries(PTS_CATEGORY_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Estado</label>
                      <select
                        value={formData.status || 'vigente'}
                        onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                        className={inputCls}
                      >
                        <option value="vigente">Vigente</option>
                        <option value="en_revision">En Revisión</option>
                        <option value="obsoleto">Obsoleto</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Título de la Tarea / Procedimiento *</label>
                    <input
                      type="text"
                      required
                      value={formData.title || ''}
                      onChange={e => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Ej: Operación Segura de Amoladora Angular y Corte de Metales"
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Fecha de Entrada en Vigencia</label>
                      <input
                        type="date"
                        value={formData.effectiveDate || ''}
                        onChange={e => setFormData({ ...formData, effectiveDate: e.target.value })}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Próxima Revisión Periódica</label>
                      <input
                        type="date"
                        value={formData.nextReviewDate || ''}
                        onChange={e => setFormData({ ...formData, nextReviewDate: e.target.value })}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Objetivo, Alcance y Responsabilidades */}
                <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                  <h4 className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider flex items-center gap-1.5">
                    <Info className="w-4 h-4" /> 2. Objetivo, Alcance y Responsabilidades
                  </h4>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Objetivo del Procedimiento</label>
                    <textarea
                      rows={2}
                      value={formData.objective || ''}
                      onChange={e => setFormData({ ...formData, objective: e.target.value })}
                      placeholder="Describir qué se busca prevenir y cuál es la finalidad operativa..."
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Alcance</label>
                      <textarea
                        rows={2}
                        value={formData.scope || ''}
                        onChange={e => setFormData({ ...formData, scope: e.target.value })}
                        placeholder="A quiénes y en qué sectores aplica..."
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Responsabilidades Asignadas</label>
                      <textarea
                        rows={2}
                        value={formData.responsibilities || ''}
                        onChange={e => setFormData({ ...formData, responsibilities: e.target.value })}
                        placeholder="Rol del operador, supervisor y Servicio HyS..."
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>

                {/* 3. EPP y Verificaciones Previas */}
                <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                  <h4 className="text-xs font-bold text-[#D97706] uppercase tracking-wider flex items-center gap-1.5">
                    <HardHat className="w-4 h-4" /> 3. EPP Requerido y Chequeo Pre-Operacional
                  </h4>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1.5">
                      Equipos de Protección Personal (EPP Obligatorio)
                    </label>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {(formData.requiredPPE || []).map((ppe, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[var(--color-text)] rounded-md text-xs"
                        >
                          <HardHat className="w-3.5 h-3.5 text-[#D97706]" />
                          {ppe}
                          <button
                            type="button"
                            onClick={() => handleRemovePPE(i)}
                            className="text-[var(--color-text-muted)] hover:text-[#DC2626] ml-1"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newPpeInput}
                        onChange={e => setNewPpeInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddPPE();
                          }
                        }}
                        placeholder="Agregar otro elemento de protección (ej: Protección auditiva > 25 dB)..."
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={handleAddPPE}
                        className="px-3.5 py-2 bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-lg text-xs font-semibold shrink-0 transition-colors"
                      >
                        Agregar
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Verificaciones Previas al Inicio de Tareas
                    </label>
                    <textarea
                      rows={3}
                      value={formData.preliminaryChecks || ''}
                      onChange={e => setFormData({ ...formData, preliminaryChecks: e.target.value })}
                      placeholder="Chequeos indispensables antes de encender o comenzar (cables, resguardos, 3 puntos de apoyo, etc.)..."
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* 4. Paso a Paso Seguro (Matriz de Control) */}
                <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#16A34A] uppercase tracking-wider flex items-center gap-1.5">
                      <CheckSquare className="w-4 h-4" /> 4. Pasos Operativos y Medidas de Control
                    </h4>
                    <button
                      type="button"
                      onClick={handleAddStep}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#16A34A]/10 hover:bg-[#16A34A]/20 text-[#16A34A] border border-[#16A34A]/30 rounded-md text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar Paso
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(formData.steps || []).map((step, idx) => (
                      <div
                        key={step.id || idx}
                        className="p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-[var(--color-text)] bg-[var(--color-surface)] px-2 py-0.5 rounded border border-[var(--color-border)]">
                            Paso #{step.stepNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveStep(idx)}
                            className="text-[var(--color-text-muted)] hover:text-[#DC2626] text-xs flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Quitar
                          </button>
                        </div>

                        <div>
                          <input
                            type="text"
                            value={step.activityTitle}
                            onChange={e => handleUpdateStep(idx, 'activityTitle', e.target.value)}
                            placeholder="Título de la acción (Ej: Sujeción de la pieza en morsa)"
                            className="w-full px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] font-medium"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-[#DC2626] font-semibold mb-1">
                              Peligro / Riesgo Asociado
                            </label>
                            <textarea
                              rows={2}
                              value={step.hazardRisk}
                              onChange={e => handleUpdateStep(idx, 'hazardRisk', e.target.value)}
                              placeholder="Ej: Atrapamiento o giro violento de la pieza"
                              className="w-full px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#DC2626]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#16A34A] font-semibold mb-1">
                              Medida de Prevención Obligatoria
                            </label>
                            <textarea
                              rows={2}
                              value={step.controlMeasure}
                              onChange={e => handleUpdateStep(idx, 'controlMeasure', e.target.value)}
                              placeholder="Ej: Utilizar mordazas fijas, prohibido sostener con las manos"
                              className="w-full px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#16A34A]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. Prohibiciones y Emergencias */}
                <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                  <h4 className="text-xs font-bold text-[#DC2626] uppercase tracking-wider flex items-center gap-1.5">
                    <Ban className="w-4 h-4" /> 5. Prohibiciones Expresas y Protocolo de Emergencia
                  </h4>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1.5">
                      Prácticas Expresamente Prohibidas
                    </label>
                    <div className="space-y-2 mb-2">
                      {(formData.prohibitions || []).map((proh, i) => (
                        <div
                          key={i}
                          className="flex items-start justify-between gap-2 p-2.5 bg-[#DC2626]/10 border border-[#DC2626]/25 text-[var(--color-text)] rounded-md text-xs"
                        >
                          <div className="flex items-start gap-2">
                            <AlertOctagon className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5" />
                            <span>{proh}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveProhibition(i)}
                            className="text-[#DC2626] hover:opacity-75 font-bold"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newProhibitionInput}
                        onChange={e => setNewProhibitionInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddProhibition();
                          }
                        }}
                        placeholder="PROHIBIDO operar sin la guarda colocada..."
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={handleAddProhibition}
                        className="px-3.5 py-2 bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 rounded-lg text-xs font-semibold shrink-0 transition-colors"
                      >
                        Agregar
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Protocolo de Actuación ante Emergencias y Accidentes
                    </label>
                    <textarea
                      rows={2}
                      value={formData.emergencyProtocol || ''}
                      onChange={e => setFormData({ ...formData, emergencyProtocol: e.target.value })}
                      placeholder="Medidas inmediatas de primeros auxilios y teléfonos de emergencia de ART..."
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* 6. Firmas de Control */}
                <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#16A34A]" /> 6. Firmantes Responsables (Digital o Convencional)
                    </h4>
                    <span className="text-[11px] text-[var(--color-text-muted)]">Opcional: si no firma en pantalla, se imprimirán recuadros físicos</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Título Profesional (Elaborador)</label>
                      <input
                        type="text"
                        value={formData.preparedByTitle || ''}
                        onChange={e => setFormData({ ...formData, preparedByTitle: e.target.value })}
                        placeholder="Ej: Lic. en Higiene y Seguridad"
                        className={`${inputCls} mb-2`}
                      />
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Elaboró (Servicio HyS)</label>
                      <input
                        type="text"
                        value={formData.preparedBy || ''}
                        onChange={e => setFormData({ ...formData, preparedBy: e.target.value })}
                        className={`${inputCls} mb-2`}
                      />
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Matrícula Profesional</label>
                      <input
                        type="text"
                        value={formData.preparedByLicense || ''}
                        onChange={e => setFormData({ ...formData, preparedByLicense: e.target.value })}
                        placeholder="Mat. Profesional"
                        className={`${inputCls} mb-3 font-mono`}
                      />
                      <div className="bg-[var(--color-background)] p-2 rounded-lg border border-[var(--color-border)]">
                        <SignatureCanvas
                          label="Firma Elaboró (HyS)"
                          initialImage={formData.preparedBySignature}
                          onSave={(sig) => setFormData(prev => ({ ...prev, preparedBySignature: sig || undefined }))}
                          height={100}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Revisó (Supervisión / Planta)</label>
                      <input
                        type="text"
                        value={formData.reviewedBy || ''}
                        onChange={e => setFormData({ ...formData, reviewedBy: e.target.value })}
                        className={`${inputCls} mb-3`}
                      />
                      <div className="bg-[var(--color-background)] p-2 rounded-lg border border-[var(--color-border)] md:mt-[106px]">
                        <SignatureCanvas
                          label="Firma Revisó (Supervisión)"
                          initialImage={formData.reviewedBySignature}
                          onSave={(sig) => setFormData(prev => ({ ...prev, reviewedBySignature: sig || undefined }))}
                          height={100}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Aprobó (Dirección / Gerencia)</label>
                      <input
                        type="text"
                        value={formData.approvedBy || ''}
                        onChange={e => setFormData({ ...formData, approvedBy: e.target.value })}
                        className={`${inputCls} mb-3`}
                      />
                      <div className="bg-[var(--color-background)] p-2 rounded-lg border border-[var(--color-border)] md:mt-[106px]">
                        <SignatureCanvas
                          label="Firma Aprobó (Dirección)"
                          initialImage={formData.approvedBySignature}
                          onSave={(sig) => setFormData(prev => ({ ...prev, approvedBySignature: sig || undefined }))}
                          height={100}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Modal Actions */}
                <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowProcedureModal(false)}
                    className="px-4 py-2 rounded-lg bg-[var(--color-background)] hover:border-[var(--color-text-muted)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-medium transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    {editingProcedure ? 'Guardar Cambios' : 'Crear Procedimiento'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 2: ASISTENTE DE PLANTILLAS */}
        {showTemplateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-2xl max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-text)] text-base">Plantillas Pre-armadas de PTS</h3>
                    <p className="text-xs text-[var(--color-text-muted)]">Seleccione un modelo para precargar la estructura del procedimiento</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowTemplateModal(false)}
                  className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-3 overflow-y-auto">
                {Object.entries(PTS_TEMPLATES).map(([key, tmpl]) => (
                  <div
                    key={key}
                    onClick={() => handleApplyTemplate(key)}
                    className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] cursor-pointer transition-colors flex items-start justify-between gap-4 group"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F59E0B]/10 text-[#D97706] border border-[#F59E0B]/30 uppercase tracking-wider">
                          {tmpl.categoryLabel}
                        </span>
                      </div>
                      <h4 className="font-bold text-[var(--color-text)] text-sm">
                        {tmpl.title}
                      </h4>
                      <p className="text-xs text-[var(--color-text-muted)] mt-1 line-clamp-2">
                        {tmpl.objective}
                      </p>
                      <div className="flex items-center gap-3 mt-2 text-[11px] font-mono text-[var(--color-text-muted)]">
                        <span>{tmpl.requiredPPE?.length || 0} EPP sugeridos</span>
                        <span>·</span>
                        <span>{tmpl.prohibitions?.length || 0} prohibiciones</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs transition-colors shrink-0 mt-1 flex items-center gap-1"
                    >
                      Cargar <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MODAL 3: REGISTRO DE DIFUSIÓN Y FIRMAS */}
        {showSignModal && activeProcedureForSign && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-text)] text-base">Planilla de Difusión y Toma de Conocimiento</h3>
                    <p className="text-xs text-[var(--color-text-muted)] font-mono">
                      {activeProcedureForSign.code} — {activeProcedureForSign.title}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSignModal(false)}
                  className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Formulario para añadir trabajador */}
                <form
                  onSubmit={handleAddWorkerSign}
                  className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-3"
                >
                  <h4 className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider flex items-center gap-1.5">
                    <Plus className="w-4 h-4" /> Registrar Trabajador Notificado
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Nombre y Apellido *</label>
                      <input
                        type="text"
                        required
                        value={newWorkerForm.workerName || ''}
                        onChange={e => setNewWorkerForm({ ...newWorkerForm, workerName: e.target.value })}
                        placeholder="Ej: Pérez Juan Carlos"
                        className="w-full px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">DNI / CUIL *</label>
                      <input
                        type="text"
                        required
                        value={newWorkerForm.workerDni || ''}
                        onChange={e => setNewWorkerForm({ ...newWorkerForm, workerDni: e.target.value })}
                        placeholder="Ej: 35.890.123"
                        className="w-full px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs font-mono text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Sector / Puesto</label>
                      <input
                        type="text"
                        value={newWorkerForm.sector || ''}
                        onChange={e => setNewWorkerForm({ ...newWorkerForm, sector: e.target.value })}
                        placeholder="Ej: Taller Metalúrgico"
                        className="w-full px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="date"
                        value={newWorkerForm.acknowledgedDate || ''}
                        onChange={e => setNewWorkerForm({ ...newWorkerForm, acknowledgedDate: e.target.value })}
                        className="px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs font-mono text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                      />
                      <label className="flex items-center gap-2 text-xs text-[var(--color-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newWorkerForm.signed || false}
                          onChange={e => setNewWorkerForm({ ...newWorkerForm, signed: e.target.checked })}
                          className="rounded accent-[#F59E0B]"
                        />
                        Constancia de firma asentada
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors"
                    >
                      Registrar Notificación
                    </button>
                  </div>
                </form>

                {/* Tabla de registros actuales */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">
                      Nómina de Personal Notificado (<span className="font-mono">{activeProcedureForSign.acknowledgements?.length || 0}</span>)
                    </h4>
                    <button
                      onClick={() => handleDownloadPdf(activeProcedureForSign)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#D97706] hover:underline font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" /> Descargar Planilla en PDF
                    </button>
                  </div>

                  {(!activeProcedureForSign.acknowledgements || activeProcedureForSign.acknowledgements.length === 0) ? (
                    <p className="text-xs text-[var(--color-text-muted)] italic py-6 text-center bg-[var(--color-background)] rounded-lg border border-[var(--color-border)]">
                      Aún no hay trabajadores registrados en la planilla de difusión para este procedimiento.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[var(--color-background)] text-[var(--color-text-muted)] uppercase font-semibold text-[10px]">
                          <tr>
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">Trabajador</th>
                            <th className="py-2.5 px-3">DNI</th>
                            <th className="py-2.5 px-3">Sector</th>
                            <th className="py-2.5 px-3">Fecha</th>
                            <th className="py-2.5 px-3">Firma</th>
                            <th className="py-2.5 px-3 text-right">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
                          {activeProcedureForSign.acknowledgements.map((ack, idx) => (
                            <tr key={ack.id} className="hover:bg-[var(--color-background)]/60">
                              <td className="py-2 px-3 text-[var(--color-text-muted)] font-mono">{idx + 1}</td>
                              <td className="py-2 px-3 font-medium">{ack.workerName}</td>
                              <td className="py-2 px-3 text-[var(--color-text-muted)] font-mono">{ack.workerDni}</td>
                              <td className="py-2 px-3 text-[var(--color-text-muted)]">{ack.sector}</td>
                              <td className="py-2 px-3 text-[var(--color-text-muted)] font-mono">{ack.acknowledgedDate}</td>
                              <td className="py-2 px-3">
                                <span className="inline-flex items-center gap-1 text-[#16A34A] text-[11px] font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Asentada
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right">
                                <button
                                  onClick={() => handleRemoveWorkerSign(ack.id)}
                                  className="text-[var(--color-text-muted)] hover:text-[#DC2626] p-1 rounded transition-colors"
                                  title="Quitar registro"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 4: VISTA RÁPIDA (PREVIEW) */}
        {showPreviewModal && activeProcedureForPreview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)] shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-[var(--color-text)] text-base truncate">
                      {activeProcedureForPreview.code} — {activeProcedureForPreview.title}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)] font-mono">
                      {activeProcedureForPreview.version} · Próx. revisión: {activeProcedureForPreview.nextReviewDate}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownloadPdf(activeProcedureForPreview)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> Descargar PDF
                  </button>
                  <button
                    onClick={() => setShowPreviewModal(false)}
                    className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-[var(--color-text)]">
                <div>
                  <h5 className="font-bold text-[#F59E0B] uppercase tracking-wider mb-1.5">Objetivo y Alcance</h5>
                  <p className="bg-[var(--color-background)] p-3 rounded-lg border border-[var(--color-border)] leading-relaxed">
                    {activeProcedureForPreview.objective}
                  </p>
                </div>

                <div>
                  <h5 className="font-bold text-[#D97706] uppercase tracking-wider mb-2">EPP Obligatorio</h5>
                  <div className="flex flex-wrap gap-2">
                    {activeProcedureForPreview.requiredPPE.map((ppe, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[var(--color-text)] rounded-md">
                        <HardHat className="w-3.5 h-3.5 text-[#D97706]" />
                        {ppe}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h5 className="font-bold text-[#16A34A] uppercase tracking-wider mb-2">
                    Paso a Paso Seguro ({activeProcedureForPreview.steps.length} etapas)
                  </h5>
                  <div className="space-y-2.5">
                    {activeProcedureForPreview.steps.map(step => (
                      <div key={step.id} className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg space-y-1.5">
                        <div className="font-bold text-[var(--color-text)] flex items-center gap-2">
                          <span className="w-5 h-5 rounded bg-[#16A34A]/15 text-[#16A34A] font-mono flex items-center justify-center text-[10px]">
                            {step.stepNumber}
                          </span>
                          {step.activityTitle}
                        </div>
                        <p className="text-[#DC2626] pl-7">
                          <strong>Peligro:</strong> {step.hazardRisk}
                        </p>
                        <p className="text-[#16A34A] pl-7">
                          <strong>Control:</strong> {step.controlMeasure}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h5 className="font-bold text-[#DC2626] uppercase tracking-wider mb-2">Prohibiciones Expresas</h5>
                  <div className="space-y-1.5">
                    {activeProcedureForPreview.prohibitions.map((proh, i) => (
                      <div key={i} className="p-2.5 bg-[#DC2626]/10 border border-[#DC2626]/25 text-[var(--color-text)] rounded-md flex items-center gap-2">
                        <AlertOctagon className="w-4 h-4 text-[#DC2626] shrink-0" />
                        <span>{proh}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h5 className="font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Protocolo ante Emergencias</h5>
                  <p className="bg-[var(--color-background)] p-3 rounded-lg border border-[var(--color-border)] leading-relaxed">
                    {activeProcedureForPreview.emergencyProtocol}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal de confirmación para eliminar */}
        <ConfirmModal
          isOpen={!!confirmDeleteId}
          title="¿Eliminar Procedimiento?"
          message="Esta acción removerá el PTS de la biblioteca. Las copias PDF ya emitidas conservarán su validez física."
          confirmText="Eliminar Definitivamente"
          onConfirm={handleDeleteProcedure}
          onClose={() => setConfirmDeleteId(null)}
          type="danger"
        />
      </div>
    </AnimatedPage>
  );
}
