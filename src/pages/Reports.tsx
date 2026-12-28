import React, { useState, useEffect, useMemo } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Save, FileText, AlertCircle, GraduationCap, ClipboardCheck,
  Package, Plus, Trash2, History, Share2, Printer, Clock, Edit2, CheckCircle2,
  Download, Calendar, X, Copy, Eye, Building2, User, Sparkles, Filter,
  FileCheck, ShieldAlert, Award, FileSpreadsheet
} from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import toast from 'react-hot-toast';
import { summarizeReportsHistory, buildReportCapaPayload, formatReportsCsv } from '../utils/reportsHelpers';
import PhotoAttachments from '../components/PhotoAttachments';
import CompanyLogo from '../components/CompanyLogo';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import ModuleHeader from '../components/ModuleHeader';
import { DataTable } from '../components/DataTable';
import { ModuleActionBar } from '../components/module/ModuleActionBar';

import ShareModal from '../components/ShareModal';
import ProfessionalReportPdfGenerator from '../components/ProfessionalReportPdfGenerator';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import { printElementAsDocument } from '../utils/pdfHelper';
import ReportRichEditor from '../components/reports/ReportRichEditor';
import ReportPreviewModal from '../components/reports/ReportPreviewModal';
import { safeJsonParse, safeGetLocalStorage } from '../utils/storageHelper';
import { formatProfessionTitle, DEFAULT_PROFESSION } from '../data/professionOptions';
import { getLocalTodayIso, formatDisplayDate } from '../utils/dateHelper';

class ReportErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  override render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '2rem', background: '#fee2e2', color: '#991b1b', margin: '2rem', borderRadius: '12px' }}>
          <h2>Algo salió mal al abrir el formulario:</h2>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{this.state.error?.message}</pre>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{this.state.error?.stack}</pre>
          <button onClick={() => window.location.reload()} style={{ marginTop: '1rem', padding: '0.5rem 1rem', background: '#dc2626', color: 'white', borderRadius: '6px' }}>Recargar</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function DeleteConfirm({ onConfirm, onCancel }: any) {
  return (
    <ConfirmModal
      isOpen={true}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="¿Eliminar informe?"
      message="Esta acción no se puede deshacer. Se eliminará del historial local y de la nube."
      iconEmoji="🗑️"
    />
  );
}

const TEMPLATE_STRUCTURES: Record<string, string> = {
  general: `<h3>1. Objeto y Alcance</h3><p>El presente informe documenta el relevamiento de condiciones de Higiene y Seguridad realizado en el establecimiento, evaluando condiciones edilicias, instalaciones, puestos de trabajo y cumplimiento normativo vigente (Ley N° 19.587 y Decreto 351/79).</p><h3>2. Hallazgos y Observaciones Técnicas</h3><ul><li><strong>Condiciones generales / Orden y limpieza:</strong> </li><li><strong>Instalaciones eléctricas y tableros:</strong> </li><li><strong>Protección contra incendios y salidas de emergencia:</strong> </li><li><strong>Uso de EPP y señalización:</strong> </li></ul><h3>3. Medidas Correctivas y Plazos</h3><p>Indicar acciones prioritarias, responsable de ejecución y fecha compromiso de cierre.</p><h3>4. Conclusión Profesional</h3><p>Se deja constancia del relevamiento efectuado y se recomienda seguimiento de las adecuaciones indicadas.</p>`,
  accident: `<h3>1. Descripción Cronológica del Evento</h3><p>Describir qué tarea se realizaba, cómo ocurrió el incidente/accidente, testigos presentes y condiciones del entorno.</p><h3>2. Consecuencias y Atención Médica</h3><p>Detalle de lesiones, derivación a ART / centro asistencial y días de baja estimados.</p><h3>3. Análisis de Causas (Inmediatas y Básicas)</h3><ul><li><strong>Actos / Condiciones inseguras (causas inmediatas):</strong> </li><li><strong>Factores personales / del trabajo (causas raíz):</strong> </li></ul><h3>4. Plan de Acciones Correctivas y Preventivas (CAPA)</h3><p>Medidas de ingeniería, administrativas y de capacitación para evitar la recurrencia, con responsables y plazos.</p>`,
  training: `<h3>1. Objetivos de la Capacitación</h3><p>Brindar al personal los conocimientos teóricos y prácticos sobre prevención de riesgos laborales conforme Ley 19.587 (Dec. 351/79 Cap. 21) y Res. SRT 905/15.</p><h3>2. Contenidos Desarrollados</h3><ul><li>Marco normativo y responsabilidades.</li><li>Identificación de peligros y evaluación de riesgos en el puesto.</li><li>Procedimientos seguros de trabajo y uso correcto de EPP.</li><li>Actuación ante emergencias y evacuación.</li></ul><h3>3. Metodología y Evaluación</h3><p>Exposición teórico-práctica con instancia de consultas y verificación de comprensión del personal asistente.</p>`,
  rgrl: `<h3>1. Alcance del Relevamiento General de Riesgos Laborales (Res. SRT 463/09)</h3><p>Relevamiento integral de agentes de riesgo, infraestructura, máquinas, herramientas, protección contra incendios, instalaciones eléctricas y servicios de Medicina e Higiene y Seguridad.</p><h3>2. Desvíos Detectados por Capítulo (Dec. 351/79)</h3><ul><li><strong>Cap. 5/6/7 (Infraestructura y provisión de agua):</strong> </li><li><strong>Cap. 12/13/14 (Iluminación, ruido, instalaciones eléctricas):</strong> </li><li><strong>Cap. 18 (Protección contra incendios):</strong> </li></ul><h3>3. Cronograma de Regularización</h3><p>Detalle de plazos acordados con el empleador para subsanar las no conformidades registradas.</p>`,
  epp: `<h3>1. Constancia de Entrega de Elementos de Protección Personal (Res. SRT 299/11)</h3><p>Se deja constancia de la entrega gratuita de los Elementos de Protección Personal certificados (Sello IRAM / homologación vigente) detallados en el presente registro, adecuados a los riesgos del puesto de trabajo.</p><h3>2. Instrucciones de Uso, Mantenimiento y Reposición</h3><ul><li>Uso obligatorio durante toda la jornada en las áreas señalizadas.</li><li>Inspección visual previa a cada uso y conservación en lugar limpio y seco.</li><li>Solicitud inmediata de recambio ante deterioro, rotura o vencimiento.</li></ul>`
};

export default function Reports(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  // Core state
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [reportsHistory, setReportsHistory] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [filterTemplate, setFilterTemplate] = useState<string>('all');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);

  // Form state
  const [template, setTemplate] = useState('general'); // general, accident, training, rgrl, epp
  const [projectData, setProjectData] = useState<{
    id?: number | string;
    companyId?: string;
    reportCode?: string;
    cuit?: string;
    verdict?: 'conforme' | 'observaciones' | 'critico';
    title: string;
    company: string;
    location: string;
    date: string;
    responsable: string;
  }>({
    reportCode: `INF-${new Date().getFullYear()}-${String(Date.now()).slice(-3)}`,
    cuit: '',
    verdict: 'conforme',
    title: '',
    company: '',
    location: '',
    date: getLocalTodayIso(),
    responsable: ''
  });

  const [content, setContent] = useState('');
  const [photos, setPhotos] = useState<any[]>([]);
  const [extraFields, setExtraFields] = useState<Record<string, any>>({});
  const [personnel, setPersonnel] = useState(() => [{ id: Date.now(), name: '', dni: '' }]);

  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });
  const [operatorSignature, setOperatorSignature] = useState('');
  const [signature, setSignature] = useState('');
  const [supervisorSignature, setSupervisorSignature] = useState('');
  
  const [isPrinting, setIsPrinting] = useState(false);
  const [printData, setPrintData] = useState<any>(null);
  const [professional, setProfessional] = useState({ 
    name: '', 
    license: '', 
    profession: DEFAULT_PROFESSION, 
    signature: null as string | null, 
    stamp: null as string | null 
  });

  const loadHistory = () => {
    try {
      const hist = JSON.parse(localStorage.getItem('reports_history') || '[]');
      setReportsHistory(Array.isArray(hist) ? hist : []);
    } catch {
      setReportsHistory([]);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    loadHistory();

    const parsed = safeGetLocalStorage<Record<string, any>>('personalData', {});
    const initialProfTitle = formatProfessionTitle(parsed.profession);

    const sd = localStorage.getItem('signatureStampData');
    const lg = localStorage.getItem('capturedSignature');
    let sig = lg || null;
    let stamp = null;
    if (sd) {
      const p = safeJsonParse<any>(sd, null);
      if (p && typeof p === 'object') {
        sig = p.signature || sig;
        stamp = p.stamp || null;
      }
    }

    const proName = parsed.fullName || parsed.name || '';
    const proLicense = parsed.matricula || parsed.license || '';

    setProfessional({
      name: proName,
      license: proLicense,
      profession: initialProfTitle,
      signature: sig,
      stamp
    });

    if (location.state?.editData) {
      setIsFormVisible(true);
      const data = location.state.editData;
      setTemplate(data.template || 'general');
      setProjectData({
        id: data.id,
        companyId: data.companyId,
        reportCode: data.reportCode || `INF-${new Date().getFullYear()}-${String(data.id || Date.now()).slice(-3)}`,
        cuit: data.cuit || activeCompany?.cuit || '',
        verdict: data.verdict || 'conforme',
        title: data.title || '',
        company: data.company || '',
        location: data.location || '',
        date: data.date || getLocalTodayIso(),
        responsable: data.responsable || data.professionalName || proName || ''
      });
      setContent(data.content || '');
      setExtraFields(data.extraFields || {});
      setPhotos(data.photos || []);
      if (data.personnel && data.personnel.length > 0) {
        setPersonnel(data.personnel);
      }
      if (data.showSignatures !== undefined) {
        if (typeof data.showSignatures === 'object') setShowSignatures(data.showSignatures);
        else if (typeof data.showSignatures === 'boolean') setShowSignatures({ operator: data.showSignatures, supervisor: data.showSignatures, professional: data.showSignatures });
      }
      setOperatorSignature(data.operatorSignature || '');
      setSignature(data.signature || data.professionalSignature || sig || '');
      setSupervisorSignature(data.supervisorSignature || '');
    } else {
      if (proName) {
        setProjectData((prev) => ({ ...prev, responsable: prev.responsable || proName }));
      }
    }
  }, [location.state]);

  useEffect(() => {
    loadHistory();
  }, [syncPulse]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'reports_history') loadHistory();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const companyReports = useMemo(() => {
    if (!activeCompany) return reportsHistory;
    const targetId = String(activeCompany.id || '').trim();
    const targetName = String(activeCompany.name || '').trim().toLowerCase();
    return reportsHistory.filter((r) => {
      if (targetId && r.companyId && String(r.companyId) === targetId) return true;
      const comp = String(r.company || '').trim().toLowerCase();
      return !comp || (targetName && comp.includes(targetName));
    });
  }, [reportsHistory, activeCompany]);

  // Métricas calculadas para el dashboard
  const metrics = useMemo(() => summarizeReportsHistory(companyReports), [companyReports]);

  // Filtrado de historial
  const filteredHistory = useMemo(() => {
    if (filterTemplate === 'all') return companyReports;
    return companyReports.filter(r => (r.template || 'general') === filterTemplate);
  }, [companyReports, filterTemplate]);

  const handleDirectPrintFromHistory = async (item: any) => {
    setPrintData(item);
    setIsPrinting(true);
    const toastId = toast.loading('Preparando impresión del informe...');
    try {
      await new Promise((r) => setTimeout(r, 400));
      const element = document.getElementById('pdf-direct-print');
      if (!element) {
        throw new Error('No se pudo generar el documento para imprimir.');
      }
      await printElementAsDocument('pdf-direct-print', `Informe - ${item.title || 'Profesional'}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[Reports] Error al imprimir:', err);
      toast.dismiss(toastId);
      const element = document.getElementById('pdf-direct-print');
      if (element) {
        document.body.classList.add('printing-isolated');
        element.classList.add('isolated-print-target');
      }
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-isolated');
        if (element) element.classList.remove('isolated-print-target');
      }, 1000);
    } finally {
      setIsPrinting(false);
      setTimeout(() => {
        setPrintData(null);
      }, 1500);
    }
  };

  const getLiveContent = () => {
    try {
      const editorEl = document.querySelector('.word-page-sheet') as HTMLElement;
      if (editorEl && editorEl.innerHTML && editorEl.innerHTML !== '<p><br></p>' && editorEl.innerHTML.trim() !== '') {
        return editorEl.innerHTML;
      }
    } catch {}
    return content;
  };

  const buildReportData = (customId?: any, overrideContent?: string) => {
    const entryId = customId || projectData.id || Date.now();
    const finalResponsable = projectData.responsable || professional?.name || 'Profesional Actuante';
    const profTitle = professional?.profession || DEFAULT_PROFESSION;
    const finalContent = overrideContent !== undefined ? overrideContent : getLiveContent();

    return {
      id: entryId,
      companyId: projectData.companyId || activeCompany?.id || undefined,
      template,
      ...projectData,
      title: projectData.title.trim(),
      company: projectData.company.trim(),
      date: projectData.date || getLocalTodayIso(),
      responsable: finalResponsable,
      professionalName: finalResponsable,
      professionalLicense: professional?.license || '',
      professionalTitle: profTitle,
      profession: profTitle,
      professionalSignature: signature || professional?.signature || null,
      professionalStamp: professional?.stamp || null,
      content: finalContent,
      extraFields,
      photos,
      personnel: template === 'training' || template === 'epp' ? personnel : [],
      createdAt: projectData.id ? (location.state?.editData?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      showSignatures,
      operatorSignature,
      signature: signature || professional?.signature || null,
      supervisorSignature
    };
  };

  const handlePrintFromForm = async () => {
    const liveContent = getLiveContent();
    setContent(liveContent);
    const data = buildReportData(undefined, liveContent);

    setPrintData(data);
    setIsPrinting(true);
    const toastId = toast.loading('Preparando impresión...');
    try {
      await new Promise((r) => setTimeout(r, 400));
      const element = document.getElementById('pdf-direct-print');
      if (!element) {
        throw new Error('No se pudo generar el documento para imprimir.');
      }
      await printElementAsDocument('pdf-direct-print', `Informe - ${projectData.title || 'Profesional'}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[Reports] Error al imprimir:', err);
      toast.dismiss(toastId);
      const element = document.getElementById('pdf-direct-print');
      if (element) {
        document.body.classList.add('printing-isolated');
        element.classList.add('isolated-print-target');
      }
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-isolated');
        if (element) element.classList.remove('isolated-print-target');
      }, 1000);
    } finally {
      setIsPrinting(false);
      setTimeout(() => {
        setPrintData(null);
      }, 1500);
    }
  };

  const handleOpenPreview = () => {
    const liveContent = getLiveContent();
    setContent(liveContent);
    const data = buildReportData(undefined, liveContent);
    setPreviewData(data);
    setPreviewModalOpen(true);
  };

  const handleStartEdit = (item: any) => {
    setTemplate(item.template || 'general');
    setProjectData({
      id: item.id,
      companyId: item.companyId,
      title: item.title || '',
      company: item.company || '',
      location: item.location || '',
      date: item.date || getLocalTodayIso(),
      responsable: item.responsable || item.professionalName || professional?.name || ''
    });
    setContent(item.content || '');
    setExtraFields(item.extraFields || {});
    setPhotos(item.photos || []);
    if (item.personnel && item.personnel.length > 0) {
      setPersonnel(item.personnel);
    } else {
      setPersonnel([{ id: Date.now(), name: '', dni: '' }]);
    }
    if (item.showSignatures !== undefined) {
      if (typeof item.showSignatures === 'object') setShowSignatures(item.showSignatures);
      else if (typeof item.showSignatures === 'boolean') setShowSignatures({ operator: item.showSignatures, supervisor: item.showSignatures, professional: item.showSignatures });
    }
    setOperatorSignature(item.operatorSignature || '');
    setSignature(item.signature || item.professionalSignature || professional?.signature || '');
    setSupervisorSignature(item.supervisorSignature || '');
    setIsFormVisible(true);
  };

  const handleDuplicateReport = (item: any) => {
    setProjectData({
      title: `${item.title || 'Informe'} (Copia)`,
      company: item.company || '',
      location: item.location || '',
      date: getLocalTodayIso(),
      responsable: professional?.name || item.responsable || ''
    });
    setTemplate(item.template || 'general');
    setContent(item.content || '');
    setExtraFields(item.extraFields ? { ...item.extraFields } : {});
    setPhotos([]); // Se limpian fotos para nueva inspección
    if (item.personnel && item.personnel.length > 0) {
      setPersonnel(item.personnel.map((p: any) => ({ ...p, id: Date.now() + Math.random() })));
    } else {
      setPersonnel([{ id: Date.now(), name: '', dni: '' }]);
    }
    setShowSignatures(item.showSignatures || { operator: true, supervisor: true, professional: true });
    setOperatorSignature('');
    setSignature('');
    setSupervisorSignature('');
    setIsFormVisible(true);
    toast.success('Informe duplicado como nuevo borrador.');
  };

  const handleExportCSV = () => {
    if (companyReports.length === 0) {
      toast.error('No hay informes registrados para exportar.');
      return;
    }

    const csvContent = formatReportsCsv(companyReports);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Historial_Informes_HYS_${getLocalTodayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Historial exportado en formato CSV / Excel');
  };

  const handleCreateCapa = async (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildReportCapaPayload(item, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    await syncCollection('ehs_capa_db', updated);
    toast.success('Acción CAPA generada a partir del informe.');
  };

  const handleAddPerson = () => {
    setPersonnel([...personnel, { id: Date.now(), name: '', dni: '' }]);
  };

  const handleRemovePerson = (id: any) => {
    if (personnel.length > 1) {
      setPersonnel(personnel.filter((p) => p.id !== id));
    }
  };

  const handlePersonChange = (id: any, field: string, value: string) => {
    setPersonnel(personnel.map((p) => p.id === id ? { ...p, [field]: value } : p));
  };

  const handleSave = async () => {
    if (!projectData.title.trim() || !projectData.company.trim()) {
      toast.error('Por favor, complete al menos el título y la empresa.');
      return;
    }

    const liveContent = getLiveContent();
    setContent(liveContent);
    const entryId = projectData.id || Date.now();
    const newReport = buildReportData(entryId, liveContent);

    const history = safeGetLocalStorage<any[]>('reports_history', []);
    let updated;
    if (projectData.id) {
      updated = history.map((h: any) => h.id === entryId ? newReport : h);
    } else {
      updated = [newReport, ...history];
    }

    await syncCollection('reports_history', updated);
    localStorage.setItem('reports_history', JSON.stringify(updated));
    localStorage.setItem('current_report', JSON.stringify(newReport));
    setReportsHistory(updated);
    toast.success('Informe guardado con éxito');
    setIsFormVisible(false);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const current = safeGetLocalStorage<any[]>('reports_history', []);
    const updated = current.filter((item: any) => String(item.id) !== String(deleteTarget));
    localStorage.setItem('reports_history', JSON.stringify(updated));
    syncCollection('reports_history', updated);
    setReportsHistory(updated);
    setDeleteTarget(null);
    toast.success('Informe eliminado del registro.');
  };

  const templates = [
    { id: 'general', label: 'Informe Técnico', desc: 'Relevamiento general de condiciones de seguridad', icon: <FileText size={22} />, color: '#3b82f6' },
    { id: 'accident', label: 'Incidente / Accidente', desc: 'Investigación con análisis de causas inmediatas y básicas', icon: <AlertCircle size={22} />, color: '#ef4444' },
    { id: 'training', label: 'Capacitación', desc: 'Registro de charla con nómina de participantes y firma', icon: <GraduationCap size={22} />, color: '#10b981' },
    { id: 'rgrl', label: 'RGRL', desc: 'Protocolo de Relevamiento General de Riesgos Laborales', icon: <ClipboardCheck size={22} />, color: '#f59e0b' },
    { id: 'epp', label: 'Entrega EPP', desc: 'Constancia de entrega y reposición de protección personal', icon: <Package size={22} />, color: '#8b5cf6' }
  ];

  // ==========================================
  // VISTA 1: DASHBOARD E HISTORIAL DE INFORMES
  // ==========================================
  const handleStartNewReport = () => {
    setProjectData({
      companyId: activeCompany?.id,
      reportCode: `INF-${new Date().getFullYear()}-${String(reportsHistory.length + 1).padStart(3, '0')}`,
      cuit: activeCompany?.cuit || '',
      verdict: 'conforme',
      title: '',
      company: activeCompany?.name || '',
      location: activeCompany?.address || '',
      date: getLocalTodayIso(),
      responsable: professional?.name || ''
    });
    setContent('');
    setPhotos([]);
    setTemplate('general');
    setPersonnel([{ id: Date.now(), name: '', dni: '' }]);
    setShowSignatures({ operator: true, supervisor: true, professional: true });
    setOperatorSignature('');
    setSignature('');
    setSupervisorSignature('');
    setExtraFields({});
    setIsFormVisible(true);
  };

  if (!isFormVisible) {
    return (
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 min-h-screen bg-[var(--color-background)] pb-24 space-y-5">
        {/* Contenedor offscreen para impresión vectorizada */}
        <div className="absolute left-[0] opacity-[0.01] top-[-9999px] pointer-events-none">
          {printData && <ProfessionalReportPdfGenerator currentReport={printData} customId="pdf-direct-print" />}
        </div>

        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Informes Técnicos' }
          ]}
          title="Módulo de Informes Técnicos"
          subtitle="Redacción profesional con editor enriquecido, exportación A4 vectorizada y archivo digital."
          action={
            <button
              type="button"
              onClick={handleStartNewReport}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} strokeWidth={2.5} /> Nuevo Informe
            </button>
          }
        />

        {deleteTarget && <DeleteConfirm onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}
        
        {/* Modal para previsualizar documento en tamaño real */}
        <ReportPreviewModal
          isOpen={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          reportData={previewData}
          onPrint={() => {
            setPreviewModalOpen(false);
            if (previewData) handleDirectPrintFromHistory(previewData);
          }}
        />

        {/* Modal de Compartir */}
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Informe - ${shareItem?.data?.title || ''}`}
          text={shareItem ? `Informe Profesional de Higiene y Seguridad\nTítulo: ${shareItem.data.title || 'Sin título'}\nEmpresa: ${shareItem.data.company || '-'}\nFecha: ${formatDisplayDate(shareItem.data.date || shareItem.data.createdAt)}` : ''}
          rawMessage={shareItem ? `Informe Profesional de Higiene y Seguridad\nTítulo: ${shareItem.data.title || 'Sin título'}\nEmpresa: ${shareItem.data.company || '-'}\nFecha: ${formatDisplayDate(shareItem.data.date || shareItem.data.createdAt)}` : ''}
          elementIdToPrint="pdf-content"
          isLandscape={false}
          fileName={`Informe_${shareItem?.data?.title || 'Profesional'}.pdf`}
        />

        <div className="absolute left-[0] opacity-[0.01] top-[-9999px] pointer-events-none">
          {shareItem?.type === 'report' && <ProfessionalReportPdfGenerator currentReport={shareItem.data} />}
        </div>

        <main className="p-0 w-full space-y-4">
          
          {/* TARJETAS DE MÉTRICAS EJECUTIVAS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider">Total Informes</span>
                <FileCheck size={16} className="text-[#F59E0B]" />
              </div>
              <div className="font-mono text-2xl font-black text-[var(--color-text)]">{metrics.total}</div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Registrados en el sistema</span>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider">Este Mes</span>
                <Calendar size={16} className="text-[var(--color-text-muted)]" />
              </div>
              <div className="font-mono text-2xl font-black text-[var(--color-text)]">{metrics.thisMonth}</div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-0.5 capitalize">Generados en {new Date().toLocaleDateString('es-AR', { month: 'long' })}</span>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider">Empresas</span>
                <Building2 size={16} className="text-[#16A34A]" />
              </div>
              <div className="font-mono text-2xl font-black text-[var(--color-text)]">{metrics.companies}</div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Clientes auditados</span>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider">Más Frecuente</span>
                <Award size={16} className="text-[#F59E0B]" />
              </div>
              <div className="text-lg sm:text-xl font-black text-[var(--color-text)] truncate">{metrics.topTemplate}</div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Tipo de informe principal</span>
            </div>
          </div>

          {/* BARRA DE ACCIÓN PRINCIPAL */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            {/* Píldoras de Filtro por tipo de informe */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'general', label: 'Técnico' },
                { id: 'accident', label: 'Accidente' },
                { id: 'training', label: 'Capacitación' },
                { id: 'rgrl', label: 'RGRL' },
                { id: 'epp', label: 'EPP' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTemplate(tab.id)}
                  style={{ boxShadow: 'none', marginBottom: 0, minHeight: 'unset' }}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                    filterTemplate === tab.id
                      ? 'bg-[#F59E0B] text-[#0B0D10] border-[#D97706]'
                      : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Botón exportar */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleExportCSV}
                style={{ boxShadow: 'none', marginBottom: 0, minHeight: 'unset' }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold border border-[var(--color-border)] rounded-md text-xs transition-colors cursor-pointer"
                title="Descargar listado en formato Excel / CSV"
              >
                <FileSpreadsheet size={15} className="text-[#16A34A]" /> Exportar Excel
              </button>
            </div>
          </div>

          {/* TABLA DE HISTORIAL CON DATATABLE */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-3 sm:p-4">
            <DataTable
              data={filteredHistory}
              searchPlaceholder="Buscar por título, empresa o responsable..."
              searchFields={['title', 'company', 'responsable']}
              emptyMessage="No se encontraron informes con los filtros aplicados."
              emptyIcon={<FileText size={48} className="text-slate-400 dark:text-slate-600" />}
              columns={[
                {
                  header: 'Fecha',
                  accessor: 'createdAt',
                  sortable: true,
                  render: (item: any) => (
                    <span className="flex items-center gap-1.5 text-xs text-black dark:text-slate-100 font-extrabold whitespace-nowrap">
                      <Calendar size={14} className="text-amber-600 shrink-0 stroke-[2.5]" /> 
                      {formatDisplayDate(item.date || item.createdAt)}
                    </span>
                  )
                },
                {
                  header: 'Título y Tipo',
                  accessor: 'title',
                  sortable: true,
                  render: (item: any) => {
                    const tpl = templates.find(t => t.id === (item.template || 'general'));
                    return (
                      <div className="flex items-center gap-3">
                        <div
                          className="p-2.5 rounded-xl flex items-center justify-center shrink-0 shadow-sm text-white"
                          style={{
                            backgroundColor: tpl?.color || '#3b82f6'
                          }}
                        >
                          <FileText size={20} className="text-white" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-black text-black dark:text-white text-sm hover:text-amber-600 dark:hover:text-amber-400 transition-colors line-clamp-2">
                            {item.title || 'Sin Título'}
                          </div>
                          <div className="text-[11px] font-black text-slate-800 dark:text-slate-300 uppercase tracking-wider mt-0.5">
                            {tpl?.label || 'INFORME GENERAL'}
                          </div>
                        </div>
                      </div>
                    );
                  }
                },
                {
                  header: 'Empresa / Ubicación',
                  accessor: 'company',
                  sortable: true,
                  render: (item: any) => (
                    <div>
                      <div className="font-black text-black dark:text-white text-sm">
                        {item.company || '-'}
                      </div>
                      <div className="text-xs text-slate-800 dark:text-slate-300 flex items-center gap-1 mt-0.5 font-bold">
                        <Building2 size={13} className="text-slate-600 dark:text-slate-400 shrink-0 stroke-[2.2]" /> 
                        <span>{item.location || 'Sede principal'}</span>
                      </div>
                    </div>
                  )
                },
                {
                  header: 'Acciones',
                  accessor: 'id',
                  render: (item: any) => (
                    <div className="flex items-center gap-1.5 flex-nowrap">
                      <button
                        onClick={() => {
                          setPreviewData(item);
                          setPreviewModalOpen(true);
                        }}
                        style={{
                          backgroundColor: '#0284c7',
                          color: '#ffffff',
                          minHeight: 'unset'
                        }}
                        title="Vista Previa A4"
                        className="p-2 rounded-xl hover:opacity-90 border border-sky-700 transition-all shadow-sm cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <Eye size={16} color="#ffffff" className="stroke-[2.5]" />
                      </button>

                      <button
                        onClick={() => handleDirectPrintFromHistory(item)}
                        style={{
                          backgroundColor: '#7c3aed',
                          color: '#ffffff',
                          minHeight: 'unset'
                        }}
                        title="Imprimir / Descargar PDF"
                        className="px-2.5 py-2 rounded-xl hover:opacity-90 border border-purple-700 transition-all shadow-sm cursor-pointer flex items-center gap-1 hover:scale-105 active:scale-95"
                      >
                        <Printer size={16} color="#ffffff" className="stroke-[2.5]" />
                        <span style={{ color: '#ffffff' }} className="text-[11px] font-black tracking-wide">PDF</span>
                      </button>

                      <button
                        onClick={() => {
                          handleStartEdit(item);
                        }}
                        style={{
                          backgroundColor: '#f59e0b',
                          color: '#000000',
                          minHeight: 'unset'
                        }}
                        title="Editar Informe"
                        className="p-2 rounded-xl hover:opacity-90 border border-amber-600 transition-all shadow-sm cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <Edit2 size={16} color="#000000" className="stroke-[2.5]" />
                      </button>

                      <button
                        onClick={() => handleDuplicateReport(item)}
                        style={{
                          backgroundColor: '#4f46e5',
                          color: '#ffffff',
                          minHeight: 'unset'
                        }}
                        title="Duplicar como nuevo borrador"
                        className="p-2 rounded-xl hover:opacity-90 border border-indigo-700 transition-all shadow-sm cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <Copy size={16} color="#ffffff" className="stroke-[2.5]" />
                      </button>

                      <button
                        onClick={() => handleCreateCapa(item)}
                        style={{
                          backgroundColor: '#ea580c',
                          color: '#ffffff',
                          minHeight: 'unset'
                        }}
                        title="Generar acción CAPA desde este informe"
                        className="p-2 rounded-xl hover:opacity-90 border border-orange-700 transition-all shadow-sm cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <ShieldAlert size={16} color="#ffffff" className="stroke-[2.5]" />
                      </button>

                      <button
                        onClick={() => setShareItem({ type: 'report', data: item })}
                        style={{
                          backgroundColor: '#059669',
                          color: '#ffffff',
                          minHeight: 'unset'
                        }}
                        title="Compartir (WhatsApp / Email)"
                        className="p-2 rounded-xl hover:opacity-90 border border-emerald-700 transition-all shadow-sm cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <Share2 size={16} color="#ffffff" className="stroke-[2.5]" />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(item.id);
                        }}
                        style={{
                          backgroundColor: '#dc2626',
                          color: '#ffffff',
                          minHeight: 'unset'
                        }}
                        title="Eliminar Informe"
                        className="p-2 rounded-xl hover:opacity-90 border border-rose-700 transition-all shadow-sm cursor-pointer hover:scale-105 active:scale-95"
                      >
                        <Trash2 size={16} color="#ffffff" className="stroke-[2.5]" />
                      </button>
                    </div>
                  )
                }
              ]}
            />
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // VISTA 2: FORMULARIO Y EDITOR TIPO WORD
  // ==========================================
  return (
    <ReportErrorBoundary>
      <div className="min-h-screen bg-[var(--color-background)] pb-24">
        {/* Contenedor offscreen para impresión */}
        <div className="absolute left-[0] opacity-[0.01] top-[-9999px] pointer-events-none">
          {shareItem?.type === 'report' && <ProfessionalReportPdfGenerator currentReport={shareItem.data} />}
          {printData && <ProfessionalReportPdfGenerator currentReport={printData} customId="pdf-direct-print" />}
        </div>

        {/* Modal de Previsualización */}
        <ReportPreviewModal
          isOpen={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          reportData={previewData}
          onPrint={() => {
            setPreviewModalOpen(false);
            handlePrintFromForm();
          }}
        />

        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Informe - ${shareItem?.data?.title || ''}`}
          text={shareItem ? `📄 Informe Profesional de Higiene y Seguridad\n📌 Título: ${shareItem.data.title || 'Sin título'}\n🏢 Empresa: ${shareItem.data.company || '-'}\n📅 Fecha: ${formatDisplayDate(shareItem.data.date || shareItem.data.createdAt)}` : ''}
          rawMessage={shareItem ? `📄 Informe Profesional de Higiene y Seguridad\n📌 Título: ${shareItem.data.title || 'Sin título'}\n🏢 Empresa: ${shareItem.data.company || '-'}\n📅 Fecha: ${formatDisplayDate(shareItem.data.date || shareItem.data.createdAt)}` : ''}
          elementIdToPrint="pdf-content"
          isLandscape={false}
          fileName={`Informe_${shareItem?.data?.title || 'Profesional'}.pdf`}
        />

        <div className="container max-w-[1100px] mx-auto px-4 sm:px-6 no-print">
          <ModuleHeader
            breadcrumbs={[
              { label: 'Inicio', to: '/' },
              { label: 'Informes Técnicos', onClick: () => setIsFormVisible(false) },
              { label: projectData.id ? 'Editar Informe' : 'Nuevo Informe' }
            ]}
            title={projectData.id ? 'Editando Informe Técnico' : 'Nuevo Informe Técnico'}
            subtitle="Redacción profesional con editor enriquecido, espaciado de renglones y firmas digitales."
            action={
              <button
                type="button"
                onClick={() => setIsFormVisible(false)}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-3.5 py-2 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold text-xs border border-[var(--color-border)] cursor-pointer transition-colors"
              >
                ← Volver al listado
              </button>
            }
          />
        </div>

        <main className="p-4 sm:p-6 max-w-[1100px] mx-auto">
          {/* SELECTOR DE PLANTILLAS INDUSTRIAL TÉCNICO */}
          <div className="mb-6">
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2.5">
              Tipo de Documento / Plantilla Base
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {templates.map((t) => {
                const isSelected = template === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      setTemplate(t.id);
                      if ((t.id === 'training' || t.id === 'epp') && personnel.length === 0) {
                        setPersonnel([{ id: Date.now(), name: '', dni: '' }]);
                      }
                    }}
                    className={`p-3.5 rounded-lg cursor-pointer transition-colors flex flex-col items-center text-center border ${
                      isSelected
                        ? 'bg-amber-500/10 border-[#F59E0B]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[#F59E0B]/60'
                    }`}
                  >
                    <div
                      className={`p-2.5 rounded-md mb-2 transition-colors ${
                        isSelected ? 'bg-[#F59E0B] text-[#0B0D10]' : 'bg-[var(--color-background)] text-[var(--color-text-muted)]'
                      }`}
                    >
                      {t.icon}
                    </div>
                    <div className={`text-xs font-bold ${isSelected ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'}`}>
                      {t.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* DATOS GENERALES */}
          <div className="mb-6 p-4 sm:p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2 mb-4 pb-2.5 border-b border-[var(--color-border)]">
              <FileText size={16} className="text-[#F59E0B]" /> 01 · Datos Generales e Identificación del Informe
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="md:col-span-2">
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Título del Informe *
                </label>
                <input
                  type="text"
                  value={projectData.title}
                  onChange={(e) => setProjectData({ ...projectData, title: e.target.value })}
                  placeholder="Ej: Relevamiento de Condiciones de Seguridad e Higiene"
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Código / N° de Informe
                </label>
                <input
                  type="text"
                  value={projectData.reportCode || ''}
                  onChange={(e) => setProjectData({ ...projectData, reportCode: e.target.value.toUpperCase() })}
                  placeholder="Ej: INF-2026-001"
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Empresa / Cliente
                </label>
                <input
                  type="text"
                  value={projectData.company}
                  onChange={(e) => setProjectData({ ...projectData, company: e.target.value })}
                  placeholder="Nombre de la empresa o cliente"
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  CUIT / Identificación Fiscal
                </label>
                <input
                  type="text"
                  value={projectData.cuit || ''}
                  onChange={(e) => setProjectData({ ...projectData, cuit: e.target.value })}
                  placeholder="Ej: 30-71234567-8"
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs font-medium focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Ubicación / Planta / Sector
                </label>
                <input
                  type="text"
                  value={projectData.location}
                  onChange={(e) => setProjectData({ ...projectData, location: e.target.value })}
                  placeholder="Ej: Sede Central / Depósito Logístico"
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Fecha del Relevamiento
                </label>
                <input
                  type="date"
                  value={projectData.date}
                  onChange={(e) => setProjectData({ ...projectData, date: e.target.value })}
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs font-medium focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Profesional Actuante
                </label>
                <input
                  type="text"
                  value={projectData.responsable}
                  onChange={(e) => setProjectData({ ...projectData, responsable: e.target.value })}
                  placeholder="Nombre y apellido del profesional"
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium focus:border-[#F59E0B] transition-colors outline-none"
                />
              </div>

              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Dictamen / Estado General
                </label>
                <select
                  value={projectData.verdict || 'conforme'}
                  onChange={(e) => setProjectData({ ...projectData, verdict: e.target.value as any })}
                  className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-bold focus:border-[#F59E0B] transition-colors outline-none"
                >
                  <option value="conforme">Conforme / Condiciones Adecuadas</option>
                  <option value="observaciones">Con Observaciones / Mejoras Pendientes</option>
                  <option value="critico">Crítico / Riesgo Inminente</option>
                </select>
              </div>
            </div>
          </div>

          {/* CAMPOS ESPECÍFICOS SEGÚN PLANTILLA SELECCIONADA */}
          {template === 'training' && (
            <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
              <h3 className="text-emerald-600 dark:text-emerald-400 font-black text-base uppercase tracking-wider flex items-center gap-2 mb-4">
                <GraduationCap size={20} /> Datos Específicos de la Capacitación
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Tema Central de Capacitación
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Uso seguro de extintores, plan de evacuación y primeros auxilios"
                    value={extraFields.topic || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, topic: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-emerald-500 outline-none shadow-xs"
                  />
                </div>
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Duración (minutos)
                  </label>
                  <input
                    type="number"
                    placeholder="60"
                    value={extraFields.duration || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, duration: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-emerald-500 outline-none shadow-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {template === 'accident' && (
            <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
              <h3 className="text-red-600 dark:text-red-400 font-black text-base uppercase tracking-wider flex items-center gap-2 mb-4">
                <AlertCircle size={20} /> Datos del Incidente / Accidente
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Hora del Evento
                  </label>
                  <input
                    type="time"
                    value={extraFields.eventTime || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, eventTime: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-red-500 outline-none shadow-xs"
                  />
                </div>
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Trabajador / Damnificado
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre completo del damnificado"
                    value={extraFields.affectedPerson || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, affectedPerson: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-red-500 outline-none shadow-xs"
                  />
                </div>
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Puesto / Tarea
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Operador de autoelevador"
                    value={extraFields.jobRole || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, jobRole: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-red-500 outline-none shadow-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {template === 'rgrl' && (
            <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
              <h3 className="text-amber-600 dark:text-amber-400 font-black text-base uppercase tracking-wider flex items-center gap-2 mb-4">
                <ClipboardCheck size={20} /> Parámetros del Protocolo RGRL
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Marco Normativo
                  </label>
                  <input
                    type="text"
                    placeholder="Resolución SRT 463/09 - Dec. 351/79"
                    value={extraFields.rgrlNorm || 'Resolución SRT 463/09 - Dec. 351/79'}
                    onChange={(e) => setExtraFields({ ...extraFields, rgrlNorm: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-amber-500 outline-none shadow-xs"
                  />
                </div>
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    CIIU / Rama de Actividad
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Industria Metalúrgica / Construcción"
                    value={extraFields.jobRole || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, jobRole: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-amber-500 outline-none shadow-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {template === 'epp' && (
            <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
              <h3 className="text-purple-600 dark:text-purple-400 font-black text-base uppercase tracking-wider flex items-center gap-2 mb-4">
                <Package size={20} /> Detalle de Elementos de Protección Personal (Res. SRT 299/11)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Elementos Entregados
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Casco IRAM, Guantes de nitrilo, Botines con puntera"
                    value={extraFields.eppType || ''}
                    onChange={(e) => setExtraFields({ ...extraFields, eppType: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-purple-500 outline-none shadow-xs"
                  />
                </div>
                <div>
                  <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Norma / Certificación de Calidad
                  </label>
                  <input
                    type="text"
                    placeholder="IRAM / Sello IRAM / Certificación CE"
                    value={extraFields.eppNorm || 'IRAM - Homologación SRT'}
                    onChange={(e) => setExtraFields({ ...extraFields, eppNorm: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-purple-500 outline-none shadow-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* NÓMINA DE PERSONAL INTERVINIENTE (CAPACITACIÓN / ENTREGA EPP) */}
          {(template === 'training' || template === 'epp') && (
            <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
              <div className="flex justify-between items-center mb-4">
                <label className="text-sm font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                  Nómina de Personal Interviniente / Firmas
                </label>
                <button
                  type="button"
                  onClick={handleAddPerson}
                  className="px-3.5 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 border border-amber-300 dark:border-slate-700 rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                >
                  <Plus size={14} className="stroke-[2.5]" /> Añadir Persona
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {personnel.map((p) => (
                  <div key={p.id} className="flex gap-2 sm:gap-4 items-center">
                    <div className="flex-[2]">
                      <input
                        type="text"
                        placeholder="Nombre completo del trabajador"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-amber-500 outline-none shadow-xs"
                        value={p.name}
                        onChange={(e) => handlePersonChange(p.id, 'name', e.target.value)}
                      />
                    </div>
                    <div className="flex-[1]">
                      <input
                        type="text"
                        placeholder="DNI / CUIL"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-amber-500 outline-none shadow-xs"
                        value={p.dni}
                        onChange={(e) => handlePersonChange(p.id, 'dni', e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePerson(p.id)}
                      disabled={personnel.length === 1}
                      className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40 rounded-xl transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shadow-xs"
                      title="Eliminar fila"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECCIÓN DEL EDITOR DE TEXTO ENRIQUECIDO TIPO WORD */}
          <div className="mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <label className="block font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                  02 · Desarrollo del Informe (Editor Enriquecido)
                </label>
                <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
                  Podés insertar una estructura base profesional según la plantilla elegida o redactar libremente.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const tplHtml = TEMPLATE_STRUCTURES[template] || TEMPLATE_STRUCTURES.general;
                    setContent((prev) => (prev && prev.trim() ? `${prev}<p><br></p>${tplHtml}` : tplHtml));
                    toast.success('Estructura profesional insertada en el editor');
                  }}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                >
                  <FileCheck size={14} /> Insertar Estructura Base
                </button>
                <button
                  type="button"
                  onClick={handleOpenPreview}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[var(--color-text)] bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] rounded-md transition-colors cursor-pointer"
                >
                  <Eye size={14} className="text-[#F59E0B]" /> Vista Previa A4
                </button>
              </div>
            </div>

            {/* EDITOR ENRIQUECIDO */}
            <ReportRichEditor
              value={content}
              onChange={setContent}
              templateType={template}
              placeholder="Comience a redactar su informe aquí. Puede aplicar negrita, títulos, cambiar fuentes, colores, insertar tablas y dejar renglones..."
            />
          </div>

          {/* FOTOS DE EVIDENCIA */}
          <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
            <PhotoAttachments
              photos={photos}
              onChange={setPhotos}
              maxPhotos={8}
              label="Registro Fotográfico de Evidencia"
            />
          </div>

          {/* FIRMAS Y AUTORIZACIONES */}
          <div className="mb-8 p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-xl backdrop-blur-md">
            <h3 className="text-amber-600 dark:text-amber-400 font-black text-base uppercase tracking-wider flex items-center gap-2 mb-6">
              ✍️ Firmas Digitales y Sellos
            </h3>

            {/* Conmutadores de firmas a incluir */}
            <div className="mb-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Firmas a incluir en el documento impreso:
              </span>
              <div className="flex gap-2 flex-wrap justify-center">
                {[
                  { id: 'operator', label: 'Operador / Trabajador' },
                  { id: 'supervisor', label: 'Supervisor' },
                  { id: 'professional', label: 'Profesional HYS' }
                ].map((sig) => {
                  const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <label
                      key={sig.id}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-all border ${
                        isChecked
                          ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-400 shadow-xs'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => setShowSignatures((s) => ({ ...s, [sig.id]: e.target.checked }))}
                        className="hidden"
                      />
                      <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${isChecked ? 'bg-amber-500 border-amber-500' : 'border-slate-400 dark:border-slate-500'}`}>
                        {isChecked && <CheckCircle2 size={10} className="text-slate-950 font-bold" />}
                      </div>
                      {sig.label}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Previsualización de los bloques de firma */}
            <div className="mb-8 p-4 rounded-xl bg-white border border-slate-200">
              <PdfSignatures
                data={{
                  ...projectData,
                  responsable: projectData.responsable || professional?.name,
                  professionalName: projectData.responsable || professional?.name,
                  professionalSignature: signature || professional?.signature,
                  professionalStamp: professional?.stamp,
                  professionalLicense: professional?.license,
                  professionalTitle: professional?.profession,
                  profession: professional?.profession
                }}
                box1={showSignatures?.operator ? {
                  title: 'OPERADOR / TRABAJADOR',
                  subtitle: 'Firma / Aclaración',
                  signatureUrl: operatorSignature || null,
                  isProfessional: false
                } : null}
                box2={showSignatures?.professional ? {
                  title: (professional?.profession || 'Técnico Universitario en Higiene y Seguridad Laboral').toUpperCase(),
                  subtitle: (projectData.responsable || professional?.name || 'Profesional').toUpperCase(),
                  signatureUrl: signature || professional?.signature || null,
                  isProfessional: true,
                  license: professional?.license,
                  profession: professional?.profession
                } : null}
                box3={showSignatures?.supervisor ? {
                  title: 'SUPERVISOR / JEFE DE PLANTA',
                  subtitle: 'Aprobación y Validación',
                  signatureUrl: supervisorSignature || null,
                  isProfessional: false
                } : null}
              />
              <PdfBrandingFooter />
            </div>

            {/* PADS DE DIBUJO DE FIRMAS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {showSignatures?.operator && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <SignatureCanvas
                    onSave={(sig) => setOperatorSignature(sig || '')}
                    initialImage={operatorSignature}
                    title="Firma Operador"
                  />
                </div>
              )}
              {showSignatures?.supervisor && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <SignatureCanvas
                    onSave={(sig) => setSupervisorSignature(sig || '')}
                    initialImage={supervisorSignature}
                    title="Firma Supervisor"
                  />
                </div>
              )}
              {showSignatures?.professional && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <SignatureCanvas
                    onSave={(sig) => setSignature(sig || '')}
                    initialImage={signature}
                    title="Firma Profesional"
                  />
                </div>
              )}
            </div>
          </div>

          {/* BARRA DE ACCIÓN INFERIOR PRINCIPAL (UNIFICADA Y 100% RESPONSIVE) */}
          <div className="mt-8 p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-3 sm:gap-4 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setIsFormVisible(false)}
              className="w-full lg:w-auto px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-xs"
            >
              <X size={16} /> Cancelar / Volver
            </button>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto justify-end">
              {/* Botón Previsualizar */}
              <button
                type="button"
                onClick={handleOpenPreview}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs active:scale-95"
              >
                <Eye size={17} className="text-amber-500 stroke-[2.2]" />
                <span>Previsualizar</span>
              </button>

              {/* Botón Compartir */}
              <button
                type="button"
                onClick={() => {
                  const liveContent = getLiveContent();
                  const data = buildReportData(undefined, liveContent);
                  setShareItem({ type: 'report', data });
                }}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 dark:text-sky-300 border border-sky-300 dark:border-sky-800 text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs active:scale-95"
              >
                <Share2 size={17} className="text-sky-600 dark:text-sky-400 stroke-[2.2]" />
                <span>Compartir</span>
              </button>

              {/* Botón Imprimir PDF */}
              <button
                type="button"
                onClick={handlePrintFromForm}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-amber-500/25 transition-all cursor-pointer active:scale-95"
              >
                <Printer size={17} className="stroke-[2.2]" />
                <span>Imprimir PDF</span>
              </button>

              {/* Botón Guardar */}
              <button
                type="button"
                onClick={() => requirePro(handleSave)}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 sm:gap-2 px-5 sm:px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-xs sm:text-sm font-black shadow-lg shadow-emerald-500/25 transition-all cursor-pointer active:scale-95"
              >
                <Save size={17} className="stroke-[2.2]" />
                <span>Guardar Informe</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    </ReportErrorBoundary>
  );
}