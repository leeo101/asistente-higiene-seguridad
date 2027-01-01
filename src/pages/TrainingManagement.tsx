import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  evaluateTrainingSessionCompliance,
  evaluateAnnualTrainingPlanCompliance,
  calculateTrainingManHours
} from '../utils/srtProtocols';
import { MANDATORY_TRAINING_TOPICS } from '../types/training';
import type { TrainingComplianceResult, AnnualPlanCompliance } from '../types/training';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Save, Users, Calendar, Clock, BookOpen,
  UserPlus, Trash2, CheckCircle2, FileText, Briefcase,
  Plus, Share2, Printer, Pencil, QrCode, Timer, Download, Filter, Eye,
  Sparkles, Camera, ScanLine, Copy, RotateCcw
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import TrainingPdfGenerator, { buildTrainingPdfFileName } from '../components/TrainingPdfGenerator';
import TrainingExamPdfGenerator from '../components/TrainingExamPdfGenerator';
import TrainingScannerModal, { ExtractedTrainingData } from '../components/TrainingScannerModal';
import TrainingExamAiGeneratorModal, { GeneratedExamData } from '../components/TrainingExamAiGeneratorModal';

import { useAuth } from '../contexts/AuthContext';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  buildTrainingDraftFromMandatoryTopic,
  cloneTrainingForNewShift,
  buildRetrainingDraftForFailed,
  loadCombinedWorkersForTraining
} from '../utils/trainingHelpers';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import toast from 'react-hot-toast';
import { usePaywall } from '../hooks/usePaywall';
import AdBanner from '../components/AdBanner';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import QRModal from '../components/QRModal';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import { ModuleFormLayout, ModuleFormToolbar, ModuleActionBar } from '../components/module';
import { downloadCSV } from '../services/exportCsv';

function KpiCard({ label, value, sub, dotColor, valueColor }: {
  label: string;
  value: string | number;
  sub?: string;
  dotColor: string;
  valueColor?: string;
}) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
          {label}
        </span>
      </div>
      <div
        className="text-2xl font-bold leading-tight text-[var(--color-text)]"
        style={valueColor ? { color: valueColor } : undefined}
      >
        {value}
      </div>
      {sub && <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{sub}</div>}
    </div>
  );
}

const defaultDemoTrainings = [
  {
    id: 'demo-tr-1',
    fecha: '2026-07-22',
    tema: 'Uso y Cuidado de Equipos de Protección Personal (EPP)',
    tipoCapacitacion: 'Seguridad e Higiene',
    duracion: '1.5',
    expositor: 'Lic. Roberto Gómez',
    lugar: 'Planta Industrial - Sector A',
    empresa: 'Servicios Industriales S.A.',
    objetivo: 'Capacitar al personal en la correcta selección, colocación y mantenimiento de los EPP.',
    asistentes: [
      { nombre: 'Carlos Rodríguez', dni: '32.456.789', puesto: 'Operario de Planta', nota: '10' },
      { nombre: 'María Fernández', dni: '29.876.543', puesto: 'Supervisora de Calidad', nota: '9' },
      { nombre: 'Juan Pérez', dni: '35.123.987', puesto: 'Mantenimiento Mecánico', nota: '10' }
    ]
  },
  {
    id: 'demo-tr-2',
    fecha: '2026-07-18',
    tema: 'Prevención de Incendios y Manejo de Extintores Portátiles',
    tipoCapacitacion: 'Emergencias',
    duracion: '2.0',
    expositor: 'Ing. Alejandro Silva',
    lugar: 'Sector Depósito Principal',
    empresa: 'Logística & Almacenes S.R.L.',
    objetivo: 'Instruir sobre la clasificación de fuegos y la técnica correcta de extinción.',
    asistentes: [
      { nombre: 'Ana Martínez', dni: '31.654.987', puesto: 'Logística', nota: '9' },
      { nombre: 'Diego López', dni: '34.987.654', puesto: 'Operario', nota: '8' }
    ]
  },
  {
    id: 'demo-tr-3',
    fecha: '2026-07-10',
    tema: 'Ergonomía en Puestos de Trabajo y Pausas Activas',
    tipoCapacitacion: 'Ergonomía',
    duracion: '1.0',
    expositor: 'Lic. Sofía Rossi',
    lugar: 'Oficinas Administrativas',
    empresa: 'Servicios Industriales S.A.',
    objetivo: 'Posturas adecuadas y prevención de trastornos musculoesqueléticos en puestos de pantallas.',
    asistentes: [
      { nombre: 'Lucía Benítez', dni: '36.789.123', puesto: 'Administrativa', nota: '10' },
      { nombre: 'Gonzalo Morales', dni: '33.456.123', puesto: 'Analista de Datos', nota: '9' },
      { nombre: 'Patricia Romero', dni: '28.901.234', puesto: 'Recursos Humanos', nota: '10' }
    ]
  }
];

// Vibrant category colors for pills
const categoryColorMap: Record<string, { activeBg: string; activeText: string; inactiveBg: string; inactiveText: string; border: string }> = {
  'todos': {
    activeBg: '#10b981',
    activeText: '#ffffff',
    inactiveBg: '#ecfdf5',
    inactiveText: '#047857',
    border: '#10b981'
  },
  'Seguridad e Higiene': {
    activeBg: '#2563eb',
    activeText: '#ffffff',
    inactiveBg: '#eff6ff',
    inactiveText: '#1d4ed8',
    border: '#3b82f6'
  },
  'Emergencias': {
    activeBg: '#dc2626',
    activeText: '#ffffff',
    inactiveBg: '#fef2f2',
    inactiveText: '#b91c1c',
    border: '#ef4444'
  },
  'Ergonomía': {
    activeBg: '#9333ea',
    activeText: '#ffffff',
    inactiveBg: '#faf5ff',
    inactiveText: '#6b21a8',
    border: '#a855f7'
  },
  'Medio Ambiente': {
    activeBg: '#059669',
    activeText: '#ffffff',
    inactiveBg: '#f0fdf4',
    inactiveText: '#15803d',
    border: '#10b981'
  }
};

export default function TrainingManagement(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();
  const { syncCollection, syncing } = useSync();

  // Core state
  const [history, setHistory] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [selectedTraining, setSelectedTraining] = useState<any>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [printType, setPrintType] = useState<'asistencia' | 'examen'>('asistencia');
  const [showExamForm, setShowExamForm] = useState(false);
  const [selectedTipoFilter, setSelectedTipoFilter] = useState<string>('todos');
  const [showAiExamModal, setShowAiExamModal] = useState(false);
  const [aiExamTopic, setAiExamTopic] = useState('');
  const [aiExamTarget, setAiExamTarget] = useState<any>(null);

  const savedProfile = (() => {
    try {
      const raw = localStorage.getItem('personalData');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const initialFormState = {
    tema: '',
    tipoCapacitacion: 'Seguridad e Higiene',
    expositor: savedProfile?.fullName || savedProfile?.name || currentUser?.displayName || '',
    matriculaExpositor: savedProfile?.matricula || savedProfile?.license || '',
    fecha: new Date().toISOString().split('T')[0],
    duracion: '1',
    empresa: '',
    ubicacion: '',
    temario: '',
    modalidad: 'Teórico-Práctica',
    materialDidactico: 'Sí',
    materialDetalle: '',
    objetivo: '',
    observaciones: '',
    preguntas: [
      { texto: '¿Comprendió los riesgos asociados a la tarea?' },
      { texto: '¿Identificó las medidas preventivas correctas?' }
    ],
    asistentes: [{ nombre: '', dni: '', puesto: '', nota: '', firma: '', showSignatureModal: false }],
    operatorSignature: '',
    signature: '',
    supervisorSignature: '',
    showSignatures: { operator: false, professional: true, supervisor: false }
  };

  const [formData, setFormData] = useState(initialFormState);
  const [showSignatures, setShowSignatures] = useState(initialFormState.showSignatures);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);

  const sessionCompliance = useMemo<TrainingComplianceResult>(() => {
    return evaluateTrainingSessionCompliance(formData);
  }, [formData]);

  const annualPlan = useMemo<AnnualPlanCompliance>(() => {
    return evaluateAnnualTrainingPlanCompliance(history);
  }, [history]);

  const handleApplyScannedData = (scannedData: ExtractedTrainingData, imageBase64: string) => {
    setFormData((prev) => {
      const newAsistentes = (scannedData.asistentes || []).map((a) => ({
        nombre: a.nombre || '',
        dni: a.dni || '',
        puesto: a.puesto || '',
        nota: a.nota || '',
        firma: '',
        showSignatureModal: false
      }));

      return {
        ...prev,
        tema: scannedData.tema || prev.tema,
        tipoCapacitacion: scannedData.tipoCapacitacion || prev.tipoCapacitacion || 'Seguridad e Higiene',
        fecha: scannedData.fecha || prev.fecha,
        duracion: scannedData.duracion || prev.duracion,
        expositor: scannedData.expositor || prev.expositor,
        empresa: scannedData.empresa || prev.empresa,
        ubicacion: scannedData.lugar || prev.ubicacion,
        objetivo: scannedData.objetivo || prev.objetivo,
        asistentes: newAsistentes.length > 0 ? newAsistentes : prev.asistentes,
        fotoPlanillaOriginal: imageBase64 || (prev as any).fotoPlanillaOriginal
      };
    });
    if (!showForm) {
      setShowForm(true);
    }
  };

  const [professional, setProfessional] = useState({ name: '', license: '', signature: '', stamp: '' });
  const [isMobile, setIsMobile] = useState(false);


  useDocumentTitle(showExamForm ? 'Generador de Exámenes' : showForm ? editingId ? 'Editar Capacitación' : 'Nueva Capacitación' : 'Gestión de Capacitaciones');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [showForm, showExamForm]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    try {
      const personal = localStorage.getItem('personalData');
      const stamp = localStorage.getItem('signatureStampData');
      if (personal) {
        const p = JSON.parse(personal);
        setProfessional((prev) => ({
          ...prev,
          name: p.fullName || p.name || '',
          license: p.matricula || p.license || ''
        }));
      }
      if (stamp) {
        const s = JSON.parse(stamp);
        setProfessional((prev) => ({ ...prev, signature: s.signature || '', stamp: s.stamp || '' }));
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('training_history');
      if (raw && raw !== 'undefined') {
        const h = JSON.parse(raw);
        setHistory(Array.isArray(h) && h.length > 0 ? h.sort((a, b) => (new Date(b.fecha) as any) - (new Date(a.fecha) as any)) : defaultDemoTrainings);
      } else {
        setHistory(defaultDemoTrainings);
        localStorage.setItem('training_history', JSON.stringify(defaultDemoTrainings));
      }
    } catch (e) {
      setHistory(defaultDemoTrainings);
    }
  }, [syncing]);

  useEffect(() => {
    const editData = location.state?.editData;
    if (editData && !showForm) {
      setFormData(editData);
      setShowSignatures(editData.showSignatures || initialFormState.showSignatures);
      setEditingId(editData.id);
      setShowForm(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state, showForm]);

  const availableWorkers = useMemo(() => loadCombinedWorkersForTraining(), [showForm]);

  const buildFreshForm = () => ({
    ...initialFormState,
    expositor: professional.name || currentUser?.displayName || '',
    matriculaExpositor: professional.license || '',
    empresa: activeCompany?.name || '',
    ubicacion: activeCompany?.establishment || activeCompany?.address || ''
  });

  const handleStartMandatoryTopic = (topicKey: any) => {
    const draft = buildTrainingDraftFromMandatoryTopic(topicKey, {
      expositor: professional.name || currentUser?.displayName || '',
      matriculaExpositor: professional.license || '',
      empresa: activeCompany?.name || ''
    });
    setEditingId(null);
    setFormData({
      ...buildFreshForm(),
      ...draft
    });
    setShowForm(true);
    toast.success(`Temática obligatoria precargada: ${draft.tema}`);
  };

  const handleCloneTraining = (item: any) => {
    const cloned = cloneTrainingForNewShift(item);
    setEditingId(null);
    setFormData({ ...buildFreshForm(), ...cloned });
    setShowSignatures(item.showSignatures || initialFormState.showSignatures);
    setShowForm(true);
    toast.success('Capacitación clonada para nuevo turno (firmas y asistentes reiniciados)');
  };

  const handleRetrainFailed = (item: any) => {
    const { failedCount, draft } = buildRetrainingDraftForFailed(item, 7);
    if (!draft || failedCount === 0) {
      toast('No hay asistentes desaprobados (< 7) en esta capacitación.', { icon: 'ℹ️' });
      return;
    }
    setEditingId(null);
    setFormData({ ...buildFreshForm(), ...draft });
    setShowForm(true);
    toast.success(`Re-capacitación precargada con ${failedCount} asistente(s) desaprobado(s)`);
  };

  const handleImportWorker = (workerDniOrName: string) => {
    const found = availableWorkers.find((w) => (w.dni || w.nombre) === workerDniOrName);
    if (!found) return;
    setFormData((prev) => {
      const exists = prev.asistentes.some(
        (a) =>
          (found.dni && a.dni === found.dni) ||
          (found.nombre && a.nombre.toLowerCase() === found.nombre.toLowerCase())
      );
      if (exists) {
        toast('Ese trabajador ya está en la planilla.', { icon: 'ℹ️' });
        return prev;
      }
      const cleaned = prev.asistentes.filter((a) => a.nombre.trim() !== '' || a.dni.trim() !== '');
      return {
        ...prev,
        asistentes: [
          ...cleaned,
          { nombre: found.nombre, dni: found.dni, puesto: found.puesto, nota: '', firma: '', showSignatureModal: false }
        ]
      };
    });
    toast.success(`${found.nombre} agregado a la planilla`);
  };

  const handlePrint = (type: 'asistencia' | 'examen' = 'asistencia') =>
    requirePro(async () => {
      if (type === 'asistencia') {
        const missing: string[] = [];
        if (!(formData.temario || formData.objetivo || '').trim()) missing.push('Temario / Contenidos');
        const hasAnyScore = (formData.asistentes || []).some((a: any) => String(a?.nota || '').trim() !== '');
        if (!hasAnyScore && (formData.asistentes || []).length > 0) missing.push('Notas de evaluación');
        if (missing.length > 0) {
          toast(`Aviso SRT 905/15: faltan cargar ${missing.join(' y ')} (el PDF saldrá limpio).`, { icon: '⚠️', duration: 4500 });
        }
      }
      setPrintType(type);
      await new Promise((r) => setTimeout(r, 120));
      const targetId = 'pdf-content';
      const title =
        type === 'examen'
          ? `Examen_${(formData.tema || 'Capacitacion').replace(/\s+/g, '_')}`
          : buildTrainingPdfFileName(formData);
      try {
        await printElementAsDocument(targetId, title, false);
      } catch {
        window.print();
      }
    });

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleArrayChange = (index: number, field: string, value: any) => {
    setFormData((prev) => {
      const newAsistentes = [...prev.asistentes];
      newAsistentes[index] = { ...newAsistentes[index], [field]: value };
      return { ...prev, asistentes: newAsistentes };
    });
  };

  const addAsistente = () => setFormData((prev) => ({ ...prev, asistentes: [...prev.asistentes, { nombre: '', dni: '', puesto: '', nota: '', firma: '', showSignatureModal: false }] }));
  const removeAsistente = (index: number) => setFormData((prev) => ({ ...prev, asistentes: prev.asistentes.filter((_, i) => i !== index) }));

  const handlePreguntaChange = (index: number, value: string) => {
    setFormData((prev) => {
      const newPreguntas = [...(prev.preguntas || [])];
      newPreguntas[index] = { ...newPreguntas[index], texto: value };
      return { ...prev, preguntas: newPreguntas };
    });
  };

  const addPregunta = () => setFormData((prev) => ({ ...prev, preguntas: [...(prev.preguntas || []), { texto: '' }] }));
  const removePregunta = (index: number) => setFormData((prev) => ({ ...prev, preguntas: (prev.preguntas || []).filter((_, i) => i !== index) }));

  const handleSave = () => {
    if (!formData.tema || !formData.fecha) {
      toast.error('El tema y la fecha son obligatorios.');
      return;
    }

    const asistentesValidos = formData.asistentes.filter((a) => a.nombre.trim() !== '' || a.dni.trim() !== '');
    if (asistentesValidos.length === 0) {
      toast.error('Debe ingresar al menos 1 asistente a la capacitación.');
      return;
    }

    const report = {
      id: editingId || Date.now().toString(),
      date: editingId ? (formData as any).date : new Date().toISOString(),
      ...formData,
      showSignatures,
      asistentes: asistentesValidos
    };

    let updatedHistory;
    if (editingId) {
      updatedHistory = history.map((item) => item.id === editingId ? report : item);
    } else {
      updatedHistory = [report, ...history];
    }

    localStorage.setItem('training_history', JSON.stringify(updatedHistory));
    syncCollection('training_history', updatedHistory);
    setHistory(updatedHistory);

    toast.success(editingId ? 'Capacitación actualizada correctamente.' : 'Capacitación registrada correctamente.');
    setShowForm(false);
    setEditingId(null);
    setFormData(initialFormState);
    setShowSignatures(initialFormState.showSignatures);
  };

  const confirmDelete = () => {
    const updated = history.filter((item) => item.id !== deleteTarget);
    setHistory(updated);
    localStorage.setItem('training_history', JSON.stringify(updated));
    syncCollection('training_history', updated);
    setDeleteTarget(null);
    toast.success("Capacitación eliminada.");
  };

  const handleEdit = (item: any) => {
    setFormData(item);
    setShowSignatures(item.showSignatures || initialFormState.showSignatures);
    setEditingId(item.id);
    setShowForm(true);
  };

  const handleExportCSV = () => {
    if (!history || history.length === 0) {
      toast.error("No hay capacitaciones para exportar.");
      return;
    }
    const exportRows = history.map((h) => {
      const comp = evaluateTrainingSessionCompliance(h);
      return {
        Fecha: h.fecha ? new Date(h.fecha + 'T12:00:00Z').toLocaleDateString('es-AR') : '—',
        Tema: h.tema || '—',
        Tipo: h.tipoCapacitacion || 'Seguridad e Higiene',
        Expositor: h.expositor || '—',
        Matricula: h.matriculaExpositor || '—',
        Empresa: h.empresa || '—',
        Lugar: h.lugar || h.ubicacion || '—',
        DuracionHoras: h.duracion || '0',
        CantidadAsistentes: h.asistentes?.length || 0,
        HorasHombreCapacitacion: comp.manHours,
        PromedioCalificacion: comp.averageScore > 0 ? comp.averageScore : 'Sin examen',
        TasaAprobacion: comp.averageScore > 0 ? `${comp.passRatePercent}%` : '—',
        DictamenLegal: comp.dictamen,
        TematicaObligatoriaSRT: comp.detectedMandatoryTopic || 'No catalogada',
        Objetivo: h.objetivo || '—'
      };
    });

    downloadCSV(exportRows, `Capacitaciones_EHS_Res905_${new Date().toISOString().split('T')[0]}`, null, "Reporte de Capacitaciones EHS - Res. SRT 905/15");
    toast.success("Historial normativo exportado correctamente.");
  };

  if (selectedTraining) {
    return <TrainingPdfGenerator data={selectedTraining} onBack={() => setSelectedTraining(null)} />;
  }

  const filteredHistory = selectedTipoFilter === 'todos' 
    ? history 
    : history.filter(item => (item.tipoCapacitacion || 'Seguridad e Higiene').toLowerCase() === selectedTipoFilter.toLowerCase());

  const totalCharlas = history.length;
  const totalAsistentes = history.reduce((acc, item) => acc + (item.asistentes?.length || 0), 0);
  const totalHours = history.reduce((acc, item) => acc + (parseFloat(item.duracion) || 0), 0);
  const avgDuration = totalCharlas > 0 ? (totalHours / totalCharlas).toFixed(1) : '0';

  const columns = [
    {
      header: 'Fecha',
      accessor: 'fecha',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-semibold text-[var(--color-text)]">
          <Calendar size={14} className="text-[var(--color-text-muted)] shrink-0" />
          {item.fecha ? new Date(item.fecha + 'T12:00:00Z').toLocaleDateString('es-AR') : '—'}
        </span>
      )
    },
    {
      header: 'Tema y Categoría',
      accessor: 'tema',
      sortable: true,
      render: (item: any) => (
        <div className="flex flex-col gap-1 py-0.5 min-w-[200px]">
          <span className="font-semibold text-sm text-[var(--color-text)] leading-snug">
            {item.tema}
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] w-fit">
            {item.tipoCapacitacion || 'Seguridad e Higiene'}
          </span>
        </div>
      )
    },
    {
      header: 'Expositor / Lugar',
      accessor: 'expositor',
      sortable: true,
      render: (item: any) => (
        <div className="flex flex-col text-xs gap-0.5">
          <span className="font-semibold text-[var(--color-text)]">
            {item.expositor || '—'}
          </span>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            {item.lugar || item.ubicacion || 'Planta Industrial'}
          </span>
        </div>
      )
    },
    {
      header: 'Asistentes',
      accessor: 'asistentes',
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          <Users size={13} className="text-[var(--color-text-muted)] shrink-0" />
          {item.asistentes?.length || 0}
        </span>
      )
    },
    {
      header: 'Duración',
      accessor: 'duracion',
      render: (item: any) => (
        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          <Timer size={13} className="text-[var(--color-text-muted)] shrink-0" />
          {item.duracion} hs
        </span>
      )
    },
    {
      header: 'HHC',
      accessor: 'manHours',
      render: (item: any) => {
        const hhc = calculateTrainingManHours(item.asistentes?.length || 0, item.duracion);
        return (
          <span className="inline-flex items-center font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] whitespace-nowrap">
            {hhc} HHC
          </span>
        );
      }
    },
    {
      header: 'Dictamen Res. 905/15',
      accessor: 'dictamen',
      render: (item: any) => {
        const comp = evaluateTrainingSessionCompliance(item);
        const isOk = comp.dictamen === 'CONFORME';
        const isWarn = comp.dictamen === 'OBSERVADO';
        const color = isOk ? '#16a34a' : isWarn ? '#d97706' : '#dc2626';
        return (
          <span
            className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded whitespace-nowrap"
            style={{
              color,
              backgroundColor: `${color}14`,
              border: `1px solid ${color}30`
            }}
          >
            {comp.dictamen}
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const failedCount = buildRetrainingDraftForFailed(item, 7).failedCount;
        const actions: TableActionItem[] = [
          {
            id: 'preview',
            label: 'Vista previa / Planilla PDF',
            icon: <Eye size={15} />,
            onClick: () => setSelectedTraining(item)
          },
          {
            id: 'edit',
            label: 'Editar capacitación',
            icon: <Pencil size={15} />,
            onClick: () => handleEdit(item)
          },
          {
            id: 'exam-ai',
            label: 'Generar Examen IA',
            icon: <Sparkles size={15} />,
            onClick: () => {
              setSelectedTraining(null);
              setAiExamTopic(item.tema);
              setAiExamTarget(item);
              setShowAiExamModal(true);
            },
            highlight: true
          },
          {
            id: 'clone',
            label: 'Clonar para otro turno',
            icon: <Copy size={15} />,
            onClick: () => handleCloneTraining(item)
          },
          ...(failedCount > 0
            ? [{
                id: 'retrain',
                label: `Re-capacitar desaprobados (${failedCount})`,
                icon: <RotateCcw size={15} />,
                onClick: () => handleRetrainFailed(item),
                highlight: true
              }]
            : []),
          {
            id: 'qr',
            label: 'Código QR',
            icon: <QrCode size={15} />,
            onClick: () => requirePro(() => {
              const url = `${window.location.origin}/v/${currentUser?.uid}/training/${item.id}?print=true`;
              setQrTarget({ text: url, title: `Capacitación — ${item.tema}` });
            })
          },
          {
            id: 'share',
            label: 'Compartir / PDF',
            icon: <Share2 size={15} />,
            onClick: () => requirePro(() => setShareItem(item))
          },
          {
            id: 'delete',
            label: 'Eliminar',
            icon: <Trash2 size={15} />,
            onClick: () => setDeleteTarget(item.id),
            danger: true
          }
        ];
        return <TableActions actions={actions} />;
      }
    }
  ];

  const inputBaseClass =
    'w-full px-3.5 h-10 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors';
  const labelBaseClass =
    'font-mono text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wider flex items-center gap-1.5';

  return (
    <AnimatedPage>
      {/* Modal de confirmación de borrado */}
      {deleteTarget && (
        <div
          className="fixed inset-0 bg-black/65 z-[1000] flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-[var(--color-surface)] max-w-[380px] w-full text-center p-6 rounded-lg border border-[var(--color-border)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-md bg-red-500/10 border border-red-500/20 text-red-600 flex items-center justify-center mx-auto mb-4">
              <Trash2 size={22} />
            </div>
            <h3 className="m-0 text-base font-bold text-[var(--color-text)]">¿Eliminar capacitación?</h3>
            <p className="text-xs text-[var(--color-text-muted)] mt-1.5 mb-5">
              Esta acción es permanente y no se podrá deshacer.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                style={{ boxShadow: 'none' }}
                className="flex-1 py-2.5 rounded-md bg-transparent border border-[var(--color-border)] cursor-pointer text-[var(--color-text)] text-xs font-semibold hover:bg-[var(--color-background)] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                style={{ boxShadow: 'none' }}
                className="flex-1 py-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white border-none cursor-pointer text-xs font-bold transition-colors"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF offscreen para compartir/imprimir desde la lista */}
      <div className="ats-pdf-offscreen" aria-hidden="true">
        {shareItem && (
          printType === 'examen'
            ? <TrainingExamPdfGenerator data={shareItem} />
            : <TrainingPdfGenerator data={shareItem} isHeadless={true} id="pdf-content-share" />
        )}
      </div>

      {/* PDF offscreen para imprimir desde el formulario */}
      <div id="pdf-content" className="ats-pdf-offscreen" aria-hidden="true">
        {(showForm || showExamForm) && (
          printType === 'examen'
            ? <TrainingExamPdfGenerator data={{ ...formData, showSignatures }} />
            : <TrainingPdfGenerator data={{ ...formData, showSignatures }} isHeadless={true} />
        )}
      </div>

      {shareItem && (
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Capacitación - ${shareItem?.tema || ''}`}
          text={`Capacitación\nTema: ${shareItem.tema}\nExpositor: ${shareItem.expositor}\nFecha: ${shareItem.fecha}\nAsistentes: ${shareItem.asistentes?.length || 0}`}
          rawMessage={''}
          elementIdToPrint="pdf-content-share"
          fileName={`${buildTrainingPdfFileName(shareItem)}.pdf`}
        />
      )}

      {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}

      <div className="container min-h-screen bg-[var(--color-background)] pb-[8rem]">
        {(!showForm && !showExamForm) ? (
          /* ==================== HISTORY / MAIN VIEW ==================== */
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-2 pb-8">
            <ModuleHeader
              breadcrumbs={[
                { label: 'Inicio', to: '/' },
                { label: 'Capacitar — Gestión de Capacitaciones' }
              ]}
              title="Gestión de Capacitaciones"
              subtitle="Res. SRT 905/15 · Dec. 351/79 Cap. 21 · Planillas de asistencia, horas-hombre y evaluaciones"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setFormData(buildFreshForm());
                    setShowForm(true);
                  }}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Plus size={16} strokeWidth={2.5} /> Nueva Capacitación
                </button>
              }
            />

            {/* 4 KPI Cards uniformes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
              <KpiCard label="Charlas Dictadas" value={totalCharlas} sub="Sesiones registradas" dotColor="#64748b" />
              <KpiCard label="Personal Capacitado" value={totalAsistentes} sub="Asistentes totales" dotColor="#16a34a" valueColor={totalAsistentes > 0 ? '#16a34a' : undefined} />
              <KpiCard label="Horas Totales" value={`${totalHours} hs`} sub={`${annualPlan.totalManHours} HHC acumuladas`} dotColor="#f59e0b" />
              <KpiCard label="Duración Promedio" value={`${avgDuration} hs`} sub="Por sesión formativa" dotColor="#64748b" />
            </div>

            {/* Widget Programa Anual Res. SRT 905/15 */}
            <div className="mb-5 p-5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
              <div className="flex items-start justify-between flex-wrap gap-3 mb-4 pb-3 border-b border-[var(--color-border)]">
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      PROGRAMA ANUAL · RES. SRT 905/15
                    </span>
                    <span
                      className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                      style={{
                        color: annualPlan.dictamen === 'CONFORME' ? '#16a34a' : annualPlan.dictamen === 'OBSERVADO' ? '#d97706' : '#64748b',
                        backgroundColor: annualPlan.dictamen === 'CONFORME' ? 'rgba(22,163,74,0.12)' : annualPlan.dictamen === 'OBSERVADO' ? 'rgba(217,119,6,0.12)' : 'rgba(100,116,139,0.12)'
                      }}
                    >
                      {annualPlan.dictamen}
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-bold text-[var(--color-text)]">
                    Seguimiento Normativo de Formación Anual (Dec. 351/79 Cap. 21)
                  </h3>
                </div>

                <div className="flex items-center gap-2 text-xs flex-wrap">
                  <span className="font-mono px-2.5 py-1 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]">
                    <strong>{annualPlan.totalManHours}</strong> HHC
                  </span>
                  <span className="font-mono px-2.5 py-1 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]">
                    Prom: <strong style={{ color: annualPlan.averageHoursPerWorker >= 12 ? '#16a34a' : '#d97706' }}>{annualPlan.averageHoursPerWorker} hs/op</strong> (mín 12)
                  </span>
                  <span className="font-mono px-2.5 py-1 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]">
                    Temáticas: <strong style={{ color: '#16a34a' }}>{annualPlan.coveredMandatoryTopics.length}/6 ({annualPlan.coveragePercent}%)</strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {MANDATORY_TRAINING_TOPICS.map((topic) => {
                  const isCovered = annualPlan.coveredMandatoryTopics.includes(topic.key);
                  return (
                    <div
                      key={topic.key}
                      className="px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-[var(--color-text)] truncate" title={topic.title}>
                        {topic.title}
                      </span>
                      {isCovered ? (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#16a34a]/12 text-[#16a34a] border border-[#16a34a]/30 shrink-0">
                          CUBIERTO
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartMandatoryTopic(topic.key)}
                          style={{ padding: '2px 8px', margin: 0, boxShadow: 'none' }}
                          className="font-mono text-[10px] font-bold rounded shrink-0 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer transition-colors"
                        >
                          + Dictar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {annualPlan.alerts.length > 0 && (
                <div className="mt-3 text-xs text-[var(--color-text-muted)] bg-[var(--color-background)] px-3 py-2 rounded-md border-l-2 border-[#F59E0B]">
                  {annualPlan.alerts.join(' ')}
                </div>
              )}
            </div>

            {/* Barra de herramientas secundaria + filtros por categoría */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-1.5 flex-wrap">
                {['todos', 'Seguridad e Higiene', 'Emergencias', 'Ergonomía', 'Medio Ambiente'].map((cat) => {
                  const isActive = selectedTipoFilter.toLowerCase() === cat.toLowerCase();
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedTipoFilter(cat)}
                      style={{
                        boxShadow: 'none',
                        padding: '0.45rem 0.8rem',
                        backgroundColor: isActive ? '#F59E0B' : 'var(--color-surface)',
                        color: isActive ? '#0B0D10' : 'var(--color-text-muted)',
                        borderColor: isActive ? '#F59E0B' : 'var(--color-border)'
                      }}
                      className="rounded-md border text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {cat === 'todos' ? 'Todas' : cat}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsScannerModalOpen(true)}
                  style={{ boxShadow: 'none', padding: '0.45rem 0.85rem' }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <ScanLine size={14} /> Escanear Planilla IA
                </button>
                <button
                  type="button"
                  onClick={() => setShowExamForm(true)}
                  style={{ boxShadow: 'none', padding: '0.45rem 0.85rem' }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <FileText size={14} /> Crear Examen
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  style={{ boxShadow: 'none', padding: '0.45rem 0.85rem' }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Download size={14} /> CSV
                </button>
              </div>
            </div>

            {/* Tabla de Resultados */}
            <div className="bg-[var(--color-surface)] p-4 sm:p-5 rounded-lg border border-[var(--color-border)] overflow-hidden">
              <DataTable
                data={filteredHistory}
                columns={columns}
                searchPlaceholder="Buscar por tema, expositor, empresa o lugar..."
                searchFields={['tema', 'expositor', 'empresa', 'lugar', 'ubicacion']}
                emptyMessage="No hay capacitaciones registradas en esta categoría."
                emptyIcon={<BookOpen size={40} className="text-[var(--color-text-muted)] opacity-50" />}
              />
            </div>
          </div>
        ) : (
          /* ==================== FORM / EXAM VIEW ==================== */
          <>
            <ModuleFormToolbar
              title={showExamForm ? 'Generador de Exámenes' : (editingId ? 'Editar Capacitación' : 'Nueva Capacitación')}
              subtitle={showExamForm ? 'Cree plantillas en blanco para evaluar capacitaciones' : 'Complete los detalles y la asistencia de la charla'}
              icon={showExamForm ? <FileText size={20} /> : <BookOpen size={20} />}
              onBack={() => { setShowForm(false); setShowExamForm(false); }}
            />

            <ModuleFormLayout>
              <div className="p-4 sm:p-6 max-w-5xl mx-auto flex flex-col relative">
                {showExamForm ? (
                  /* ===== EXAM BUILDER FORM ===== */
                  <div className="w-full">
                    <div className="bg-[var(--color-surface)] p-6 mb-5 rounded-lg border border-[var(--color-border)]">
                      <h2 className="text-sm font-bold mb-4 flex items-center gap-2 text-[var(--color-text)] uppercase font-mono tracking-wider">
                        <BookOpen size={16} className="text-[#F59E0B]" /> Metadatos del Examen
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="col-span-full flex flex-col gap-1.5">
                          <label className={labelBaseClass}>Tema / Título de la Capacitación</label>
                          <input type="text" placeholder="Ej. Inducción de Seguridad..." value={formData.tema} onChange={(e) => handleInputChange('tema', e.target.value)} className={inputBaseClass} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}>Expositor / Instructor</label>
                          <input type="text" value={formData.expositor} onChange={(e) => handleInputChange('expositor', e.target.value)} className={inputBaseClass} />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}>Fecha de Evaluación</label>
                          <input type="date" value={formData.fecha} onChange={(e) => handleInputChange('fecha', e.target.value)} className={inputBaseClass} />
                        </div>
                        <div className="col-span-full flex flex-col gap-1.5">
                          <label className={labelBaseClass}>Empresa / Contratista</label>
                          <input type="text" placeholder="Si aplica a una subcontratista" value={formData.empresa} onChange={(e) => handleInputChange('empresa', e.target.value)} className={inputBaseClass} />
                        </div>
                      </div>
                    </div>

                    <div className="bg-[var(--color-surface)] p-6 mb-5 rounded-lg border border-[var(--color-border)]">
                      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
                        <h2 className="m-0 text-sm font-bold flex items-center gap-2 text-[var(--color-text)] uppercase font-mono tracking-wider">
                          <FileText size={16} className="text-[#F59E0B]" /> Preguntas de Evaluación
                        </h2>
                        <button
                          type="button"
                          onClick={addPregunta}
                          style={{ boxShadow: 'none', padding: '0.45rem 0.85rem' }}
                          className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Plus size={14} /> Agregar Pregunta
                        </button>
                      </div>

                      {(!formData.preguntas || formData.preguntas.length === 0) && (
                        <p className="text-xs text-[var(--color-text-muted)] italic m-0">No se cargaron preguntas. El examen saldrá solo con un renglón.</p>
                      )}

                      <div className="flex flex-col gap-3">
                        {(formData.preguntas || []).map((pregunta, idx) => (
                          <div key={idx} className="flex gap-2.5 items-center">
                            <span className="font-mono text-xs font-bold text-[var(--color-text-muted)] w-6">{idx + 1}.</span>
                            <input
                              type="text"
                              value={pregunta.texto}
                              onChange={(e) => handlePreguntaChange(idx, e.target.value)}
                              placeholder="Escriba la pregunta a evaluar..."
                              style={{ marginBottom: 0 }}
                              className={`flex-1 ${inputBaseClass}`}
                            />
                            <button
                              type="button"
                              onClick={() => removePregunta(idx)}
                              style={{ boxShadow: 'none', padding: 0, width: '38px', height: '38px' }}
                              className="bg-transparent hover:bg-red-500/10 text-[var(--color-text-muted)] hover:text-red-600 rounded-md border border-[var(--color-border)] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <ModuleActionBar actions={[
                      { id: 'print', label: 'IMPRIMIR EXAMEN', icon: <FileText size={18} />, variant: 'primary', onClick: () => handlePrint('examen') }
                    ]} />
                  </div>
                ) : (
                  /* ===== REGULAR TRAINING FORM ===== */
                  <div className="w-full">
                    {/* Banner Normativo de la Sesión Res. SRT 905/15 */}
                    <div className="mb-5 p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] tracking-wider">
                            AUDITORÍA DE SESIÓN · RES. SRT 905/15
                          </span>
                          <span
                            className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                            style={{
                              color: sessionCompliance.dictamen === 'CONFORME' ? '#16a34a' : sessionCompliance.dictamen === 'OBSERVADO' ? '#d97706' : '#dc2626',
                              backgroundColor: sessionCompliance.dictamen === 'CONFORME' ? 'rgba(22,163,74,0.12)' : sessionCompliance.dictamen === 'OBSERVADO' ? 'rgba(217,119,6,0.12)' : 'rgba(220,38,38,0.12)'
                            }}
                          >
                            {sessionCompliance.dictamen}
                          </span>
                        </div>
                        <p className="m-0 text-xs font-medium text-[var(--color-text)]">
                          {sessionCompliance.dictamen === 'CONFORME'
                            ? 'Sesión formativa con registro reglamentario y horas válidas'
                            : sessionCompliance.alerts[0] || sessionCompliance.recommendations[0] || 'Completar datos'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
                        <span className="bg-[var(--color-background)] px-2.5 py-1 rounded border border-[var(--color-border)] text-[var(--color-text)]">
                          <strong>{sessionCompliance.manHours}</strong> HHC
                        </span>
                        <span className="bg-[var(--color-background)] px-2.5 py-1 rounded border border-[var(--color-border)] text-[var(--color-text)]">
                          <strong>{sessionCompliance.totalAttendees}</strong> asistentes
                        </span>
                        {sessionCompliance.averageScore > 0 && (
                          <span className="bg-[var(--color-background)] px-2.5 py-1 rounded border border-[var(--color-border)] text-[var(--color-text)]">
                            Aprobación: <strong style={{ color: '#16a34a' }}>{sessionCompliance.passRatePercent}%</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* General Metadata Panel */}
                    <div className="bg-[var(--color-surface)] p-6 mb-5 rounded-lg border border-[var(--color-border)]">
                      <div className="flex items-center justify-between mb-5 flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
                        <h2 className="m-0 text-sm font-bold flex items-center gap-2 text-[var(--color-text)] uppercase font-mono tracking-wider">
                          <BookOpen size={16} className="text-[#F59E0B]" /> Metadatos de la Charla
                        </h2>
                        <button
                          type="button"
                          onClick={() => setIsScannerModalOpen(true)}
                          style={{ boxShadow: 'none', padding: '0.45rem 0.85rem' }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <ScanLine size={15} /> Escanear Foto de Planilla IA
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="col-span-full flex flex-col gap-1.5">
                          <label className={labelBaseClass}><BookOpen size={13} /> Tema / Título de la Capacitación</label>
                          <input type="text" placeholder="Ej. Inducción de Seguridad..." value={formData.tema} onChange={(e) => handleInputChange('tema', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><Filter size={13} /> Tipo de Capacitación</label>
                          <select value={formData.tipoCapacitacion || 'Seguridad e Higiene'} onChange={(e) => handleInputChange('tipoCapacitacion', e.target.value)} className={inputBaseClass}>
                            <option value="Seguridad e Higiene">Seguridad e Higiene</option>
                            <option value="Emergencias">Emergencias / Incendios</option>
                            <option value="Ergonomía">Ergonomía / Salud Ocupacional</option>
                            <option value="Medio Ambiente">Medio Ambiente</option>
                            <option value="Calidad / Operaciones">Calidad / Operaciones</option>
                          </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><Users size={13} /> Expositor / Instructor</label>
                          <input type="text" value={formData.expositor} onChange={(e) => handleInputChange('expositor', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><FileText size={13} /> Matrícula Profesional (Res. SRT 905/15)</label>
                          <input type="text" placeholder="Ej. COPIME / CIEC / Mat. N°..." value={(formData as any).matriculaExpositor || ''} onChange={(e) => handleInputChange('matriculaExpositor', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><Briefcase size={13} /> Sector / Lugar de Dictado</label>
                          <input type="text" placeholder="Ej. Sala de Reuniones 1" value={formData.ubicacion} onChange={(e) => handleInputChange('ubicacion', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><Calendar size={13} /> Fecha</label>
                          <input type="date" value={formData.fecha} onChange={(e) => handleInputChange('fecha', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><Clock size={13} /> Duración (Horas)</label>
                          <input type="number" min="0.5" step="0.5" value={formData.duracion} onChange={(e) => handleInputChange('duracion', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="col-span-full flex flex-col gap-1.5">
                          <label className={labelBaseClass}><FileText size={13} /> Empresa / Contratista (Opcional)</label>
                          <input type="text" placeholder="Si aplica a una subcontratista específica" value={formData.empresa} onChange={(e) => handleInputChange('empresa', e.target.value)} className={inputBaseClass} />
                        </div>

                        <div className="col-span-full flex flex-col gap-1.5">
                          <label className={labelBaseClass}><BookOpen size={13} /> Temario / Contenidos Desarrollados (Cap. 21 / Res. 905/15)</label>
                          <textarea
                            rows={2}
                            placeholder="Ej. 1) Identificación de riesgos eléctricos; 2) Uso y inspección de EPP; 3) Protocolo de actuación ante emergencias."
                            value={(formData as any).temario || ''}
                            onChange={(e) => handleInputChange('temario', e.target.value)}
                            className={inputBaseClass}
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className={labelBaseClass}><Filter size={13} /> Modalidad</label>
                          <select
                            value={(formData as any).modalidad || 'Teórico-Práctica'}
                            onChange={(e) => handleInputChange('modalidad', e.target.value)}
                            className={inputBaseClass}
                          >
                            <option value="Teórica">Teórica</option>
                            <option value="Práctica">Práctica</option>
                            <option value="Teórico-Práctica">Teórico-Práctica</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1.5">
                            <label className={labelBaseClass}><FileText size={13} /> Material Didáctico Entregado</label>
                            <select
                              value={(formData as any).materialDidactico || 'Sí'}
                              onChange={(e) => handleInputChange('materialDidactico', e.target.value)}
                              className={inputBaseClass}
                            >
                              <option value="Sí">Sí</option>
                              <option value="No">No</option>
                            </select>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <label className={labelBaseClass}>Detalle Material (Opcional)</label>
                            <input
                              type="text"
                              placeholder="Ej. Folleto, Manual PDF"
                              value={(formData as any).materialDetalle || ''}
                              onChange={(e) => handleInputChange('materialDetalle', e.target.value)}
                              className={inputBaseClass}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Attendee Planilla Panel */}
                    <div className="bg-[var(--color-surface)] p-6 mb-5 rounded-lg border border-[var(--color-border)]">
                      <div className="flex justify-between items-center mb-5 flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
                        <h2 className="m-0 text-sm font-bold flex items-center gap-2 text-[var(--color-text)] uppercase font-mono tracking-wider">
                          <Users size={16} className="text-[#F59E0B]" /> Planilla de Asistentes
                        </h2>
                        <div className="flex gap-2 items-center flex-wrap">
                          {availableWorkers.length > 0 && (
                            <select
                              defaultValue=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  handleImportWorker(e.target.value);
                                  e.target.value = '';
                                }
                              }}
                              style={{ marginBottom: 0, height: '34px' }}
                              className="px-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-semibold text-[var(--color-text)] outline-none cursor-pointer"
                            >
                              <option value="">+ Importar trabajador del padrón ({availableWorkers.length})</option>
                              {availableWorkers.map((w, idx) => (
                                <option key={`${w.dni || w.nombre}-${idx}`} value={w.dni || w.nombre}>
                                  {w.nombre} {w.dni ? `(${w.dni})` : ''} — {w.puesto}
                                </option>
                              ))}
                            </select>
                          )}
                          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]">
                            {formData.asistentes.length} {formData.asistentes.length === 1 ? 'asistente' : 'asistentes'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-3">
                        {formData.asistentes.map((asistente, i) => (
                          <div key={i} className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-background)]">
                            <div className="font-mono text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-2">
                              Asistente #{i + 1}
                            </div>
                            <div className={`grid gap-3 items-end ${isMobile ? 'grid-cols-1' : 'grid-cols-[2fr_1.2fr_1.5fr_1fr_auto_auto]'}`}>
                              <div className="flex flex-col gap-1">
                                <label className={labelBaseClass}>Nombre Completo</label>
                                <input type="text" placeholder="Apellido y Nombre" value={asistente.nombre} onChange={(e) => handleArrayChange(i, 'nombre', e.target.value)} style={{ marginBottom: 0 }} className={inputBaseClass} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className={labelBaseClass}>DNI / CUIL</label>
                                <input type="text" placeholder="Documento" value={asistente.dni} onChange={(e) => handleArrayChange(i, 'dni', e.target.value)} style={{ marginBottom: 0 }} className={inputBaseClass} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className={labelBaseClass}>Puesto / Sector</label>
                                <input type="text" placeholder="Ej. Operario" value={asistente.puesto} onChange={(e) => handleArrayChange(i, 'puesto', e.target.value)} style={{ marginBottom: 0 }} className={inputBaseClass} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className={labelBaseClass}>Nota / Eval.</label>
                                <input type="text" placeholder="Ej. 8" value={asistente.nota || ''} onChange={(e) => handleArrayChange(i, 'nota', e.target.value)} style={{ marginBottom: 0 }} className={inputBaseClass} />
                              </div>
                              <div className="flex flex-col gap-1">
                                <label className={labelBaseClass}>Firma</label>
                                {asistente.firma ? (
                                  <button
                                    type="button"
                                    style={{ boxShadow: 'none', height: '40px', padding: '0 0.75rem' }}
                                    className="border border-[#16a34a]/50 bg-[#16a34a]/10 rounded-md inline-flex items-center justify-center gap-1.5 text-[#16a34a] text-xs font-semibold cursor-pointer shrink-0"
                                    onClick={() => handleArrayChange(i, 'showSignatureModal', true)}
                                  >
                                    <CheckCircle2 size={14} /> Firmado
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    style={{ boxShadow: 'none', height: '40px', padding: '0 0.75rem' }}
                                    className="rounded-md inline-flex items-center justify-center gap-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer shrink-0"
                                    onClick={() => handleArrayChange(i, 'showSignatureModal', true)}
                                  >
                                    <Pencil size={13} /> Firmar
                                  </button>
                                )}
                              </div>

                              {formData.asistentes.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => removeAsistente(i)}
                                  title="Eliminar Asistente"
                                  style={{ boxShadow: 'none', padding: 0, width: isMobile ? '100%' : '40px', height: '40px' }}
                                  className="rounded-md bg-transparent hover:bg-red-500/10 border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-red-600 flex items-center justify-center cursor-pointer transition-colors"
                                >
                                  <Trash2 size={15} />
                                </button>
                              ) : (
                                <div className="hidden sm:block w-[40px]" />
                              )}
                            </div>

                            {asistente.showSignatureModal && (
                              <div className="p-4 mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
                                <div className="flex justify-between items-center mb-3">
                                  <span className="font-semibold text-xs text-[var(--color-text)]">
                                    Firma de {asistente.nombre || `Asistente #${i + 1}`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleArrayChange(i, 'showSignatureModal', false)}
                                    style={{ boxShadow: 'none', padding: '0.3rem 0.65rem' }}
                                    className="bg-transparent border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-md cursor-pointer font-semibold text-xs"
                                  >
                                    Cerrar
                                  </button>
                                </div>
                                <SignatureCanvas
                                  onSave={(sig) => { handleArrayChange(i, 'firma', sig); handleArrayChange(i, 'showSignatureModal', false); }}
                                  initialImage={asistente.firma}
                                  title={`Firmar asistencia - ${asistente.nombre || 'Asistente'}`}
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={addAsistente}
                        style={{ boxShadow: 'none' }}
                        className="w-full py-3 border border-dashed border-[var(--color-border)] hover:border-[#F59E0B] rounded-md flex items-center justify-center gap-2 mt-4 text-[var(--color-text)] bg-[var(--color-background)] text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <UserPlus size={15} /> Añadir Fila de Asistente
                      </button>
                    </div>

                    {/* Signatures & Approvals Panel */}
                    <div className="bg-[var(--color-surface)] p-6 mb-5 rounded-lg border border-[var(--color-border)]">
                      <h3 className="m-0 mb-4 flex items-center gap-2 text-[var(--color-text)] font-mono font-bold text-sm uppercase tracking-wider">
                        <Pencil size={16} className="text-[#F59E0B]" /> Firmas y Autorizaciones
                      </h3>

                      <div className={`no-print mb-5 p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md flex items-center justify-between gap-3 ${isMobile ? 'flex-col' : 'flex-row'}`}>
                        <div className="font-mono text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
                          Incluir Firmas en el Documento:
                        </div>
                        <div className="flex gap-2 flex-wrap justify-center">
                          {[
                            { key: 'operator', label: 'Delegado / Asistente', active: showSignatures.operator },
                            { key: 'professional', label: 'Instructor / Expositor', active: showSignatures.professional },
                            { key: 'supervisor', label: 'Supervisión / Verificador', active: showSignatures.supervisor }
                          ].map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => setShowSignatures((s) => ({ ...s, [item.key]: !s[item.key as keyof typeof s] }))}
                              style={{
                                boxShadow: 'none',
                                padding: '0.4rem 0.75rem',
                                borderColor: item.active ? '#F59E0B' : 'var(--color-border)',
                                backgroundColor: item.active ? 'rgba(245, 158, 11, 0.12)' : 'var(--color-surface)'
                              }}
                              className="rounded-md border text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 size={14} style={{ color: item.active ? '#F59E0B' : 'var(--color-text-muted)', opacity: item.active ? 1 : 0.4 }} />
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mb-6">
                        <PdfSignatures
                          data={{ ...formData, professionalSignature: professional.signature, professionalName: professional.name, professionalLicense: professional.license, professionalStamp: professional.stamp }}
                          box1={showSignatures.operator ? { title: 'DELEGADO / ASISTENTE', subtitle: 'En representación de asistentes', signatureUrl: formData.operatorSignature || null, isProfessional: false } : null}
                          box2={showSignatures.professional ? { title: 'INSTRUCTOR / EXPOSITOR', subtitle: (professional.name || 'Profesional').toUpperCase(), signatureUrl: formData.signature || professional.signature || null, stampUrl: professional.stamp || null, isProfessional: true, license: professional.license } : null}
                          box3={showSignatures.supervisor ? { title: 'SUPERVISIÓN / VERIFICADOR', subtitle: 'Verificación de Capacitación', signatureUrl: formData.supervisorSignature || null, isProfessional: false } : null}
                        />

                        <PdfBrandingFooter />
                      </div>

                      {(showSignatures.operator || showSignatures.professional || showSignatures.supervisor) && (
                        <div className="no-print mt-5 pt-5 border-t border-[var(--color-border)] grid gap-4" style={{ gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                          {showSignatures.operator && (
                            <div className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-background)]">
                              <SignatureCanvas onSave={(sig) => setFormData((prev) => ({ ...prev, operatorSignature: sig || '' }))} initialImage={formData.operatorSignature} label="Firma de Delegado / Asistente" />
                            </div>
                          )}
                          {showSignatures.professional && (
                            <div className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-background)]">
                              <SignatureCanvas onSave={(sig) => setFormData((prev) => ({ ...prev, signature: sig || '' }))} initialImage={formData.signature} label="Firma de Instructor / Expositor" />
                            </div>
                          )}
                          {showSignatures.supervisor && (
                            <div className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-background)]">
                              <SignatureCanvas onSave={(sig) => setFormData((prev) => ({ ...prev, supervisorSignature: sig || '' }))} initialImage={formData.supervisorSignature} label="Firma de Supervisión / Verificador" />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <ModuleActionBar actions={[
                      { id: 'save', label: 'GUARDAR', icon: <Save size={18} />, variant: 'primary', onClick: (e) => { e.preventDefault(); requirePro(handleSave); } },
                      { id: 'share', label: 'COMPARTIR', icon: <Share2 size={18} />, variant: 'secondary', onClick: () => requirePro(() => setShareItem(formData)) },
                      { id: 'print', label: 'IMPRIMIR PDF', icon: <Printer size={18} />, variant: 'secondary', onClick: () => handlePrint('asistencia') }
                    ]} />
                  </div>
                )}
              </div>
            </ModuleFormLayout>
          </>
        )}
      </div>

      {!showForm && !showExamForm && <AdBanner />}

      <TrainingScannerModal
        isOpen={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        onApplyData={handleApplyScannedData}
      />

      <TrainingExamAiGeneratorModal
        isOpen={showAiExamModal}
        onClose={() => {
          setShowAiExamModal(false);
          setAiExamTarget(null);
        }}
        initialTopic={aiExamTopic || formData.tema}
        initialObjective={aiExamTarget?.objetivo || formData.objetivo}
        trainingContext={aiExamTarget || (showForm || showExamForm ? formData : null)}
        onSaveExam={(exam) => {
          const mappedPreguntas = exam.questions.map((q) => ({
            texto: q.question,
            opciones: q.options,
            respuestaCorrecta: q.correctAnswerIndex,
            justificacion: q.justification
          }));

          setFormData((prev: any) => ({
            ...prev,
            tema: prev.tema || exam.topic,
            preguntas: mappedPreguntas
          }));

          if (aiExamTarget?.id) {
            const updatedHistory = history.map((h: any) =>
              h.id === aiExamTarget.id
                ? { ...h, preguntas: mappedPreguntas, examDifficulty: exam.difficulty }
                : h
            );
            setHistory(updatedHistory);
            localStorage.setItem('training_history', JSON.stringify(updatedHistory));
            syncCollection('training_history', updatedHistory);
          }

          toast.success(`Examen de ${exam.questions.length} preguntas guardado en la capacitación`);
        }}
      />
    </AnimatedPage>
  );
}
