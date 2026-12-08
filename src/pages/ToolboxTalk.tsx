import React, { useState, useEffect, useMemo } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  MessageSquare, Plus, Trash2, Save, Share2, Printer,
  Users, Calendar, User, Building2, FileText, ChevronDown,
  CheckCircle2, Clock, Search, Eye, Edit3, History, Pencil,
  Briefcase, MapPin, Award, UserCheck, Download, ArrowLeft, Sparkles, Loader2, QrCode, X, Copy, UserPlus } from
'lucide-react';
import { API_BASE_URL } from '../config';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { usePaywall } from '../hooks/usePaywall';
import ShareModal from '../components/ShareModal';
import Breadcrumbs from '../components/Breadcrumbs';
import CompanyLogo from '../components/CompanyLogo';
import ToolboxTalkPdfGenerator from '../components/ToolboxTalkPdfGenerator';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  TOOLBOX_TOPICS_TEMPLATES,
  mergeWorkersDirectory,
  mergeImportedAttendees,
  cloneToolboxTalkForShift,
  validateToolboxTalkForm,
  type DirectoryWorker,
} from '../utils/toolboxHelpers';
import toast from 'react-hot-toast';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import { DataTable } from '../components/DataTable';
import { downloadCSV } from '../services/exportCsv';
import PremiumHeader from '../components/PremiumHeader';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import QRSignatureModal from '../components/QRSignatureModal';
import { ModuleFormLayout, ModuleFormToolbar, ModuleActionBar } from '../components/module';
import { validateWorkerMedicalStatus } from '../utils/workerValidation';

function DeleteConfirm({ onConfirm, onCancel }: any) {
  return (
    <ConfirmModal
      isOpen={true}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="¿Eliminar registro?"
      message="Esta acción no se puede deshacer."
      iconEmoji="🗑️" />);


}

const STORAGE_KEY = 'ehs_toolbox_talks';

const TOPICS_TEMPLATES = TOOLBOX_TOPICS_TEMPLATES;

interface Attendee {
  id: string;
  nombre: string;
  dni: string;
  firma: boolean;
  firmaImagen?: string;
}

interface ToolboxTalk {
  id: string;
  fecha: string;
  empresa: string;
  area: string;
  responsable: string;
  cargoResponsable: string;
  tema: string;
  desarrollo: string;
  observaciones: string;
  asistentes: Attendee[];
  createdAt: string;
  operatorSignature?: string;
  signature?: string;
  supervisorSignature?: string;
  professionalName?: string;
  professionalLicense?: string;
  showSignatures?: {operator: boolean;professional: boolean;supervisor: boolean;};
}

const emptyTalk = (defaults?: { empresa?: string; responsable?: string; cargoResponsable?: string }): ToolboxTalk => ({
  id: '',
  fecha: new Date().toISOString().split('T')[0],
  empresa: defaults?.empresa || '',
  area: '',
  responsable: defaults?.responsable || '',
  cargoResponsable: defaults?.cargoResponsable || '',
  tema: '',
  desarrollo: '',
  observaciones: '',
  asistentes: [{ id: `att-${Date.now()}`, nombre: '', dni: '', firma: false }],
  createdAt: '',
  operatorSignature: '',
  signature: '',
  supervisorSignature: '',
  showSignatures: { operator: false, professional: true, supervisor: false }
});

const printStyles = `
@media print {
    .no-print { display: none !important; }
    .print-area { 
        display: block !important; 
        width: 100% !important; 
        position: static !important;
        background: white !important; 
        color: black !important;
        opacity: 1 !important;
        visibility: visible !important;
    }
    .print-area * { color: black !important; }
    body { background: white !important; color: black !important; }
    @page { size: A4 portrait; margin: 10mm; }
}
`;

/* ── Premium Stat Card ── */
function ToolboxStatCard({ icon, label, value, color, gradient }: {icon: React.ReactNode;label: string;value: string | number;color: string;gradient: string;}) {
  return (
    <div style={{ backgroundColor: 'var(--color-background)', borderColor: 'var(--color-border)' }} className="rounded-[16px] p-[1rem] border-[1px] shadow-sm relative overflow-hidden transition-all hover:-translate-y-1 hover:shadow-md">
            <div className="absolute top-0 right-0 w-[100px] h-[100px] rounded-full opacity-10 pointer-events-none -mt-4 -mr-4 blur-xl" style={{ background: color }} />
            <div className="flex items-center gap-3 mb-3 relative z-[1]">
                <div style={{
          background: gradient,
          boxShadow: `0 4px 12px ${color}40`
        }} className="w-[48px] h-[48px] rounded-[12px] flex items-center justify-center text-white shrink-0">
                    {icon}
                </div>
                <div className="relative z-[1] text-[0.8rem] font-[800] uppercase tracking-wide leading-tight" style={{ color: 'var(--color-text-muted)' }}>
                    {label}
                </div>
            </div>
            <div className="relative z-[1] text-[2rem] font-[900] leading-none" style={{ color: 'var(--color-text)' }}>
                {value}
            </div>
        </div>);
}

/* ── Section Header ── */
function SectionHeader({ icon, title, rightContent }: {icon: React.ReactNode;title: string;rightContent?: React.ReactNode;}) {
  return (
    <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
            <h3 className="m-[0] font-[900] text-[1.1rem] text-[var(--color-text)] flex items-center gap-[0.6rem] uppercase tracking-wider">




        
                <div className="w-[36] h-[36] bg-[linear-gradient(135deg,_#0052CC,_#0077ff)] rounded-[10] flex items-center justify-center shadow-sm">





          
                    {icon}
                </div>
                {title}
            </h3>
            {rightContent}
        </div>);

}

/* ── Input with Icon ── */
function IconInput({ icon, label, ...props }: {icon: React.ReactNode;label: string;[key: string]: any;}) {
  return (
    <div style={{ position: 'relative' }}>
            <label className="toolbox-input-label">{label}</label>
            <div className="relative">
                <div style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748b', display: 'flex', alignItems: 'center', pointerEvents: 'none' }}>
                    {icon}
                </div>
                <input className="toolbox-input-pro toolbox-focus-glow" style={{ paddingLeft: '44px' }} {...props} />
            </div>
        </div>);

}

export default function ToolboxTalk(): React.ReactElement {
  const { requirePro } = usePaywall();
  useDocumentTitle('Charla de 5 Minutos');
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  const [talks, setTalks] = useState<ToolboxTalk[]>([]);
  const [form, setForm] = useState<ToolboxTalk>(() => emptyTalk({ empresa: activeCompany?.name || '' }));
  const [shareItem, setShareItem] = useState<ToolboxTalk | null>(null);
  const [showTopics, setShowTopics] = useState(false);
  const [showForm, setShowForm] = useState(Boolean(location.state?.prefillFromAI));
  const [showImportModal, setShowImportModal] = useState(false);
  const [importSearch, setImportSearch] = useState('');
  const [selectedImportKeys, setSelectedImportKeys] = useState<string[]>([]);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const workersDirectory = useMemo<DirectoryWorker[]>(() => {
    const med = safeGetLocalStorage<any[]>('ehs_medical_db', []);
    const roster = safeGetLocalStorage<any[]>('ehs_workers_roster', []);
    return mergeWorkersDirectory(med, roster);
  }, [syncPulse, showImportModal]);

  useEffect(() => {
    const ai = location.state?.prefillFromAI;
    if (!ai) return;
    const desarrolloParts: string[] = [];
    if (ai.riesgos?.length) {
      desarrolloParts.push(`RIESGOS CLAVE:\n- ${ai.riesgos.slice(0, 5).join('\n- ')}`);
    }
    if (ai.epp?.length) {
      desarrolloParts.push(`EPP OBLIGATORIO:\n- ${ai.epp.slice(0, 5).join('\n- ')}`);
    }
    if (ai.recomendaciones?.length) {
      desarrolloParts.push(`MEDIDAS PREVENTIVAS:\n- ${ai.recomendaciones.slice(0, 5).join('\n- ')}`);
    }
    setForm((prev) => ({
      ...prev,
      tema: ai.task ? `Seguridad en: ${ai.task}` : prev.tema,
      desarrollo: desarrolloParts.join('\n\n') || prev.desarrollo,
      observaciones: ai.normativa?.length ? `Marco legal: ${ai.normativa.slice(0, 2).join(' | ')}` : prev.observaciones
    }));
    setShowForm(true);
    toast.success('Charla de 5 minutos pre-cargada desde el Asesor IA');
  }, [location.state]);
  const [searchTerm, setSearchTerm] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [professional, setProfessional] = useState({ name: '', license: '', signature: null as string | null, stamp: null as string | null });

  const [showSignatures, setShowSignatures] = useState({
    operator: false,
    professional: true,
    supervisor: false
  });

  const [isMobile, setIsMobile] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [qrAttendee, setQrAttendee] = useState<Attendee | null>(null);
  const [previewTalk, setPreviewTalk] = useState<ToolboxTalk | null>(null);
  const [printTalk, setPrintTalk] = useState<ToolboxTalk | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  const handleDirectPrintTalk = async (talkItem: ToolboxTalk) => {
    setPrintTalk(talkItem);
    setIsPrinting(true);
    const toastId = toast.loading('Preparando impresión de charla...');
    try {
      await new Promise((r) => setTimeout(r, 350));
      const element = document.getElementById('pdf-direct-talk-print');
      if (!element) throw new Error('Elemento de impresión no encontrado');
      await printElementAsDocument('pdf-direct-talk-print', `Charla - ${talkItem.tema || '5 Minutos'}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[ToolboxTalk] Error al imprimir:', err);
      toast.dismiss(toastId);
      window.print();
    } finally {
      setIsPrinting(false);
      setTimeout(() => setPrintTalk(null), 1500);
    }
  };

  const handleDownloadTalkPdf = async (talkItem: ToolboxTalk, existingElementId?: string) => {
    requirePro(async () => {
      setDownloadingPdf(true);
      const toastId = toast.loading('Generando PDF de charla...');
      try {
        let targetId = existingElementId || 'pdf-direct-talk-print';
        if (!existingElementId) {
          setPrintTalk(talkItem);
          await new Promise((r) => setTimeout(r, 350));
        }
        const blob = await generatePdfBlob(targetId, false);
        const safeTema = String(talkItem.tema || 'Charla').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40);
        const safeFecha = talkItem.fecha || new Date().toISOString().slice(0, 10);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Charla_5min_${safeTema}_${safeFecha}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success('PDF descargado correctamente', { id: toastId });
      } catch (err) {
        console.error('[ToolboxTalk] Error descargando PDF:', err);
        toast.error('No se pudo generar el PDF', { id: toastId });
      } finally {
        setDownloadingPdf(false);
        if (!existingElementId) {
          setTimeout(() => setPrintTalk(null), 1200);
        }
      }
    });
  };

  const handleGenerateAiTalk = async () => {
    if (!form.tema.trim()) {
      toast.error('Primero ingresá o seleccioná un tema para la charla');
      return;
    }

    setIsGeneratingAi(true);
    toast.loading('Redactando charla técnica con IA...', { id: 'ai-talk' });

    try {
      const prompt = `Actúa como especialista senior en Higiene y Seguridad Laboral. Redacta una Charla de 5 Minutos (Toolbox Talk) para el tema: "${form.tema}". Sector/Área: "${form.area || 'General'}".
Estructura clara:
1. OBJETIVO Y RIESGOS CLAVE: Breve explicación del peligro.
2. MEDIDAS PREVENTIVAS (3 a 5 puntos directos y claros para los trabajadores).
3. EPP OBLIGATORIO REQUERIDO.
4. PREGUNTA CLAVE DE COMPROBACIÓN para hacerle al equipo antes de iniciar.
Tono directo, profesional y aplicable a campo.`;

      const token = await currentUser?.getIdToken();
      const response = await fetch(`${API_BASE_URL}/api/ai-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ message: prompt })
      });

      if (response.ok) {
        const data = await response.json();
        const text = data.reply || data.response || data.message || '';
        if (text) {
          setForm(f => ({
            ...f,
            desarrollo: text
          }));
          toast.success('¡Charla redactada con éxito por IA!', { id: 'ai-talk' });
          setIsGeneratingAi(false);
          return;
        }
      }
    } catch (e) {
      console.warn('Fallback a generador normativo local:', e);
    }

    // Fallback estructurado de alta calidad
    const fallbackTemplate = `📌 TEMA: ${form.tema.toUpperCase()}
📍 ÁREA / SECTOR: ${form.area || 'General'}

1. OBJETIVO Y CONTEXTO DE RIESGO:
El propósito de esta charla es concientizar a todo el equipo sobre los riesgos inmediatos asociados a ${form.tema.toLowerCase()}, asegurando que las actividades se desarrollen sin incidentes ni desvíos operativos.

2. NORMAS Y MEDIDAS PREVENTIVAS BÁSICAS:
• Inspección previa: Verificar el estado de herramientas, equipos y el área de trabajo antes de iniciar la labor.
• Delimitación y orden: Mantener las vías de circulación despejadas y las áreas de maniobra señalizadas.
• Concentración y comunicación: Informar de inmediato al responsable ante cualquier condición o acto inseguro detectado.
• Cumplimiento estricto de procedimientos de trabajo seguro (PTS) aprobados.

3. EQUIPO DE PROTECCIÓN PERSONAL (EPP):
• Obligatorio uso de casco con barbijo (en altura/izaje), calzado de seguridad con puntera de acero, lentes de impacto y guantes específicos para la tarea.

4. COMPROMISO DEL EQUIPO:
Ninguna tarea es tan urgente como para realizarla sin las condiciones de seguridad adecuadas. Si algo no es seguro: ¡PARE LA TAREA!`;

    setForm(f => ({
      ...f,
      desarrollo: fallbackTemplate
    }));
    toast.success('Charla generada exitosamente', { id: 'ai-talk' });
    setIsGeneratingAi(false);
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [showForm]);

  useEffect(() => {
    if (form.showSignatures) {
      setShowSignatures(form.showSignatures);
    }
  }, [form.showSignatures]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && !raw.startsWith('data:')) setTalks(JSON.parse(raw));
    } catch {}

    // Load professional data (fullName / matricula compatible)
    try {
      const pd = localStorage.getItem('personalData');
      const sd = localStorage.getItem('signatureStampData');
      const lg = localStorage.getItem('capturedSignature');
      let sig = lg || null;
      let stamp = null as string | null;
      if (sd && !sd.startsWith('data:')) {
        const p = JSON.parse(sd);
        sig = p.signature || sig;
        stamp = p.stamp || null;
      }
      const parsedPd = pd && !pd.startsWith('data:') ? JSON.parse(pd) : {};
      const name = parsedPd.fullName || parsedPd.name || '';
      const license = parsedPd.matricula || parsedPd.license || '';
      const cargo = parsedPd.profession || parsedPd.cargo || 'Responsable H&S';
      setProfessional({ name, license, signature: sig, stamp });

      // Prefill responsable / empresa si están vacíos en el borrador inicial
      setForm((prev) => ({
        ...prev,
        empresa: prev.empresa || activeCompany?.name || '',
        responsable: prev.responsable || name,
        cargoResponsable: prev.cargoResponsable || (name ? cargo : ''),
      }));
    } catch {}
  }, [syncPulse, activeCompany?.name]);

  const save = (data: ToolboxTalk[]) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    setTalks(data);
    syncCollection(STORAGE_KEY, data);
  };

  const handleSave = () => {
    const validation = validateToolboxTalkForm(form);
    if (!validation.valid) {
      toast.error(validation.errors[0]);
      return;
    }
    const entry: ToolboxTalk = {
      ...form,
      id: editId || `talk-${Date.now()}`,
      createdAt: form.createdAt || new Date().toISOString(),
      professionalName: form.professionalName || professional.name || form.responsable,
      professionalLicense: form.professionalLicense || professional.license || '',
      showSignatures
    };
    let updated: ToolboxTalk[];
    if (editId) {
      updated = talks.map((t) => t.id === editId ? entry : t);
      toast.success('Charla actualizada ✅');
    } else {
      updated = [entry, ...talks];
      toast.success('Charla de 5 minutos guardada 📋');
    }
    save(updated);
    setEditId(null);
    setForm(emptyTalk({
      empresa: activeCompany?.name || '',
      responsable: professional.name || '',
      cargoResponsable: professional.name ? 'Responsable H&S' : '',
    }));
    setShowSignatures({ operator: false, professional: true, supervisor: false });
    setShowForm(false);
  };

  const handleCloneTalk = (talk: ToolboxTalk) => {
    const cloned = cloneToolboxTalkForShift(talk) as ToolboxTalk;
    setForm(cloned);
    setEditId(null);
    setShowSignatures(talk.showSignatures || { operator: false, professional: true, supervisor: false });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast.success('Charla clonada para nuevo turno/cuadrilla. Cargá los asistentes y guardá.');
  };

  const handleMarkAllSigned = () => {
    setForm((f) => ({
      ...f,
      asistentes: f.asistentes.map((a) => (a.nombre.trim() ? { ...a, firma: true } : a)),
    }));
    toast.success('Todos los asistentes con nombre marcados como firmados');
  };

  const handleConfirmImportWorkers = () => {
    const chosen = workersDirectory.filter((w) =>
      selectedImportKeys.includes(`${w.dni || ''}|${w.nombre}`)
    );
    if (chosen.length === 0) {
      toast.error('Seleccioná al menos un trabajador para importar');
      return;
    }
    const { merged, addedCount } = mergeImportedAttendees(form.asistentes, chosen);
    setForm((f) => ({ ...f, asistentes: merged }));
    setSelectedImportKeys([]);
    setImportSearch('');
    setShowImportModal(false);
    if (addedCount > 0) {
      toast.success(`${addedCount} trabajador(es) importado(s) a la charla`);
    } else {
      toast('Los trabajadores seleccionados ya estaban en la lista');
    }
  };

  const handleEdit = (talk: ToolboxTalk) => {
    setForm(talk);
    setEditId(talk.id);
    setShowSignatures(talk.showSignatures || { operator: false, professional: true, supervisor: false });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    save(talks.filter((t) => t.id !== deleteTarget));
    setDeleteTarget(null);
    toast.success('Charla eliminada');
  };

  const addAttendee = () => {
    setForm((f) => ({
      ...f,
      asistentes: [...f.asistentes, { id: `att-${Date.now()}`, nombre: '', dni: '', firma: false }]
    }));
  };

  const removeAttendee = (id: string) => {
    setForm((f) => ({ ...f, asistentes: f.asistentes.filter((a) => a.id !== id) }));
  };

  const updateAttendee = (id: string, field: keyof Attendee, value: any) => {
    setForm((f) => ({ ...f, asistentes: f.asistentes.map((a) => a.id === id ? { ...a, [field]: value } : a) }));
  };

  const filteredTalks = talks.filter((t) =>
  t.tema.toLowerCase().includes(searchTerm.toLowerCase()) ||
  t.area.toLowerCase().includes(searchTerm.toLowerCase()) ||
  t.responsable.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExportCSV = () => {
    downloadCSV(talks.map((i) => ({
      fecha: new Date(i.fecha).toLocaleDateString(),
      tema: i.tema || '',
      area: i.area || '',
      responsable: i.responsable || '',
      asistentes: i.asistentes.filter((a) => a.nombre).length,
      firmas: i.asistentes.filter((a) => a.firma).length
    })), 'charlas_5min', {
      fecha: 'Fecha', tema: 'Tema', area: 'Área', responsable: 'Responsable', asistentes: 'Cant. Asistentes', firmas: 'Firmas Recabadas'
    });
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'fecha',
      sortable: true,
      render: (item: ToolboxTalk) => (
        <span className="text-slate-900 dark:text-white font-black text-[13px] block">
          {new Date(item.fecha + 'T12:00').toLocaleDateString('es-AR')}
        </span>
      )
    },
    {
      header: 'Tema / Área',
      accessor: 'tema',
      sortable: true,
      render: (item: ToolboxTalk) => (
        <div>
          <div className="text-slate-900 dark:text-white font-black text-[14px] leading-tight">{item.tema || 'Sin tema'}</div>
          <div className="text-slate-500 dark:text-slate-400 font-bold text-[12px] mt-0.5">{item.area ? `${item.area} • ` : ''}Resp: {item.responsable || '-'}</div>
        </div>
      )
    },
    {
      header: 'Asistencia y Firmas',
      accessor: 'asistentes',
      render: (item: ToolboxTalk) => {
        const asis = item.asistentes.filter((a) => a.nombre).length;
        const firm = item.asistentes.filter((a) => a.firma).length;
        const isComplete = firm === asis && asis > 0;
        return (
          <div className="flex items-center gap-2">
            <span style={{ backgroundColor: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Users size={14} /> {asis} asist.
            </span>
            <span style={{ backgroundColor: isComplete ? '#f0fdf4' : '#fffbeb', color: isComplete ? '#16a34a' : '#d97706', border: `1px solid ${isComplete ? '#bbf7d0' : '#fde68a'}`, padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <CheckCircle2 size={14} /> {firm} firm.
            </span>
          </div>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: ToolboxTalk) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button 
            onClick={() => setPreviewTalk(item)} 
            title="Vista previa A4"
            style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '4px 8px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Eye size={12} /> Previa
          </button>
          <button 
            onClick={() => handleDirectPrintTalk(item)} 
            title="Imprimir PDF directo"
            style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', padding: '4px 8px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Printer size={12} /> PDF
          </button>
          <button 
            onClick={() => handleCloneTalk(item)} 
            title="Clonar charla para otro turno / cuadrilla"
            style={{ backgroundColor: '#4f46e5', color: '#ffffff', border: 'none', padding: '4px 8px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Copy size={12} /> Clonar
          </button>
          <button 
            onClick={() => handleEdit(item)} 
            style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '4px 8px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Edit3 size={12} /> Editar
          </button>
          <button 
            onClick={() => requirePro(() => setShareItem(item))} 
            title="Compartir"
            style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '4px 8px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Share2 size={12} />
          </button>
          <button 
            onClick={() => setDeleteTarget(item.id)} 
            title="Eliminar"
            style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '4px 8px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Trash2 size={12} />
          </button>
        </div>
      )
    }
  ];

  // Dashboard stats
  const totalCharlas = talks.length;
  const totalAsistentes = talks.reduce((acc, t) => acc + t.asistentes.filter((a) => a.nombre).length, 0);
  const totalFirmados = talks.reduce((acc, t) => acc + t.asistentes.filter((a) => a.firma).length, 0);
  const tasaFirma = totalAsistentes > 0 ? Math.round(totalFirmados / totalAsistentes * 100) : 0;

  return (
    <>
      <style>{printStyles}</style>
      <div className="container no-print pb-[6rem] max-w-[1200px] mx-auto">
        <Breadcrumbs />

        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Charla de 5 Minutos — ${shareItem?.tema}`}
          text={shareItem ? `📋 Charla de 5 Minutos\n📅 Fecha: ${shareItem.fecha}\n👷 Responsable: ${shareItem.responsable}\n🏢 Área: ${shareItem.area}\n📌 Tema: ${shareItem.tema}\n👥 Asistentes: ${shareItem.asistentes.filter((a) => a.nombre).length}` : ''}
          rawMessage={shareItem ? `📋 Charla de 5 Minutos\n📅 Fecha: ${shareItem.fecha}\n👷 Responsable: ${shareItem.responsable}\n🏢 Área: ${shareItem.area}\n📌 Tema: ${shareItem.tema}\n👥 Asistentes: ${shareItem.asistentes.filter((a) => a.nombre).length}` : ''}
          elementIdToPrint="pdf-content"
          fileName={`Charla_5min_${shareItem?.tema?.replace(/\s+/g, '_') || 'sin_tema'}.pdf`} 
        />
        
        {deleteTarget && <DeleteConfirm onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}

        {!showForm ? (
          <div className="w-full">
            <div className="no-print">
              <PremiumHeader
                title="Charla de 5 Minutos"
                subtitle="Registro de asistentes y firma digital"
                icon={<MessageSquare size={36} color="#ffffff" />}
              />
            </div>
            
            <div className="p-4 sm:p-6 max-w-[1200px] mx-auto flex flex-col relative">

              {/* Top Summary Cards (KPIs) - Estilo Aptitudes Médicas */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-2">
                <div className="p-4 rounded-2xl border transition-all bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
                  <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Charlas Dictadas</span>
                    <MessageSquare size={20} />
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white">{totalCharlas}</div>
                  <span className="text-[11px] text-slate-500">Registradas en sistema</span>
                </div>

                <div className="p-4 rounded-2xl border transition-all bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Personal Capacitado</span>
                    <Users size={20} />
                  </div>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{totalAsistentes}</div>
                  <span className="text-[11px] text-slate-500">Trabajadores alcanzados</span>
                </div>

                <div className="p-4 rounded-2xl border transition-all bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Firmas Obtenidas</span>
                    <CheckCircle2 size={20} />
                  </div>
                  <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{totalFirmados}</div>
                  <span className="text-[11px] text-slate-500">Registros validados</span>
                </div>

                <div className="p-4 rounded-2xl border transition-all bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
                  <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Tasa de Firma</span>
                    <Award size={20} />
                  </div>
                  <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{tasaFirma}%</div>
                  <span className="text-[11px] text-slate-500">Cumplimiento digital</span>
                </div>
              </div>

              {/* Barra de Búsqueda y Botón Nueva Charla al lado - Estilo Aptitudes Médicas */}
              <div className="flex flex-row items-center justify-between gap-3 mt-6 mb-4">
                <div className="relative flex-1 max-w-xs h-[38px]">
                  <Search 
                    size={16} 
                    className="text-slate-400 pointer-events-none z-10" 
                    style={{ 
                      position: 'absolute', 
                      left: '0.75rem', 
                      top: 0, 
                      bottom: 0, 
                      marginTop: 'auto', 
                      marginBottom: 'auto', 
                      display: 'block' 
                    }} 
                  />
                  <input 
                    type="text" 
                    placeholder="Buscar tema, área o responsable..." 
                    value={searchTerm} 
                    onChange={(e) => setSearchTerm(e.target.value)} 
                    style={{ paddingLeft: '2.25rem', paddingRight: '0.75rem', height: '38px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
                    className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all" 
                  />
                </div>

                <div className="flex items-center gap-2">
                  {talks.length > 0 && (
                    <button 
                      onClick={handleExportCSV}
                      style={{
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: '800',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        whiteSpace: 'nowrap',
                        height: '34px',
                        boxShadow: '0 2px 6px rgba(37, 99, 235, 0.3)'
                      }}>
                      <Download size={14} />
                      <span>Excel</span>
                    </button>
                  )}

                  <button 
                    onClick={() => {
                      setForm(emptyTalk({
                        empresa: activeCompany?.name || '',
                        responsable: professional.name || '',
                        cargoResponsable: professional.name ? 'Responsable H&S' : '',
                      }));
                      setEditId(null);
                      setShowForm(true);
                    }} 
                    style={{
                      backgroundColor: '#059669',
                      color: '#ffffff',
                      border: 'none',
                      padding: '6px 14px',
                      fontSize: '12px',
                      fontWeight: '800',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                      height: '34px',
                      boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)'
                    }}>
                    <Plus size={14} />
                    <span>Nueva Charla</span>
                  </button>
                </div>
              </div>

              <DataTable
                data={filteredTalks}
                columns={columns}
                searchPlaceholder="Buscar..."
                emptyMessage="No hay charlas registradas."
                emptyIcon={<MessageSquare size={48} />} 
              />
            </div>
          </div>
        ) : (
        <div className="w-full">
            <ModuleFormLayout>
                <ModuleFormToolbar
                    title={editId ? 'Editar Charla' : 'Nueva Charla'}
                    subtitle="Registro de asistentes y firma digital"
                    icon={<MessageSquare size={36} color="#ffffff" />}
                    onBack={() => {setShowForm(false);}}
                />
                <div className="p-[2rem] max-w-[1200px] m-[0_auto] flex flex-col relative">
                        <div className="mt-[1.5rem] mb-[1.5rem] z-[10]">
                            <></>
                        </div>

                        {/* ═══ DATOS GENERALES ═══ */}
                        <div className="toolbox-glass-section no-print mb-6">
                            <SectionHeader
              icon={<Building2 size={18} color="#fff" />}
              title="Datos Generales" />
            
                            <div style={{ gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(200px, 1fr))' }} className="grid gap-[1rem]">
                                <IconInput icon={<Calendar size={16} />} label="Fecha"
              type="date" value={form.fecha}
              onChange={(e: any) => setForm((f) => ({ ...f, fecha: e.target.value }))} />
              
                                <IconInput icon={<Building2 size={16} />} label="Empresa / Establecimiento"
              type="text" value={form.empresa}
              onChange={(e: any) => setForm((f) => ({ ...f, empresa: e.target.value }))}
              placeholder="Nombre de la empresa" />
              
                                <IconInput icon={<MapPin size={16} />} label="Área / Sector"
              type="text" value={form.area}
              onChange={(e: any) => setForm((f) => ({ ...f, area: e.target.value }))}
              placeholder="Ej: Producción, Almacén..." />
              
                                <IconInput icon={<User size={16} />} label="Responsable de la Charla"
              type="text" value={form.responsable}
              onChange={(e: any) => setForm((f) => ({ ...f, responsable: e.target.value }))}
              placeholder="Nombre y apellido" />
              
                                <IconInput icon={<Briefcase size={16} />} label="Cargo del Responsable"
              type="text" value={form.cargoResponsable}
              onChange={(e: any) => setForm((f) => ({ ...f, cargoResponsable: e.target.value }))}
              placeholder="Ej: Supervisor, HSYMA..." />
              
                            </div>

                            {/* ── Tema con plantillas ── */}
                            <div className="mt-[1.25rem]">
                                <label className="toolbox-input-label">Tema de la Charla *</label>
                                <div className="relative flex items-center">
                                    <input type="text" value={form.tema}
                onChange={(e) => setForm((f) => ({ ...f, tema: e.target.value }))}
                placeholder="Ingresá o seleccioná un tema..."
                style={{ paddingRight: '110px' }}
                className="toolbox-input-plain toolbox-focus-glow" />

                
                                    <button
                  onClick={() => setShowTopics((s) => !s)}
                  style={{
                    position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)',
                    background: showTopics ? 'rgba(0,82,204,0.1)' : 'linear-gradient(135deg, #0052CC, #0077ff)',
                    color: showTopics ? '#0052CC' : '#fff',
                    boxShadow: showTopics ? 'none' : '0 2px 8px rgba(0,82,204,0.25)',
                    padding: '6px 12px', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px'
                  }}>
                  
                                        <ChevronDown size={14} style={{
                    transform: showTopics ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.25s'
                  }} /> 
                                        {showTopics ? 'Cerrar' : 'Plantillas'}
                                    </button>
                                </div>

                                {/* ── Topic Chips Gallery ── */}
                                {showTopics &&
              <div className="mt-[0.85rem] grid grid-template-columns-[repeat(auto-fill,_minmax(210px,_1fr))] gap-[0.6rem] animation-[fadeIn_0.25s_ease-out]">





                
                                        {TOPICS_TEMPLATES.map((t) =>
                <button key={t.label}
                type="button"
                className="toolbox-topic-chip"
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    tema: t.label,
                    desarrollo: f.desarrollo.trim() ? f.desarrollo : t.script,
                  }));
                  setShowTopics(false);
                  toast.success(`Plantilla "${t.label}" aplicada`);
                }}>
                  
                                                <span>{t.icon}</span> <span className="flex-[1] text-left">{t.label}</span>
                                            </button>
                )}
                                    </div>
              }
                            </div>

                            {/* ── Desarrollo ── */}
                            <div className="mt-[1.25rem]">
                                <div className="flex items-center justify-between mb-2">
                                  <label className="toolbox-input-label m-0">Desarrollo / Puntos Tratados</label>
                                  <button
                                    type="button"
                                    onClick={handleGenerateAiTalk}
                                    disabled={isGeneratingAi}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer border-0 disabled:opacity-50"
                                  >
                                    {isGeneratingAi ? (
                                      <>
                                        <Loader2 size={13} className="animate-spin" />
                                        <span>Redactando...</span>
                                      </>
                                    ) : (
                                      <>
                                        
                                        <span>Redactar con IA</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <textarea value={form.desarrollo}
              onChange={(e) => setForm((f) => ({ ...f, desarrollo: e.target.value }))}
              placeholder="Describí los puntos principales de la charla, o presioná 'Redactar con IA' para autogenerarla..."
              className="toolbox-input-plain toolbox-focus-glow min-h-[140px] resize-[vertical] leading-tight" />
                            </div>

                            {/* ── Observaciones ── */}
                            <div className="mt-[1rem]">
                                <label className="block text-[0.7rem] font-[800] uppercase tracking-wider text-[var(--color-text-muted)] mb-[0.4rem]">



                
                                    Observaciones
                                </label>
                                <textarea value={form.observaciones}
              onChange={(e) => setForm((f) => ({ ...f, observaciones: e.target.value }))}
              placeholder="Dudas, compromisos, acciones a tomar..."
              className="toolbox-input-plain toolbox-focus-glow min-h-[70] resize-[vertical]" />

              
                            </div>
                        </div>

                        {/* ═══ LISTA DE ASISTENTES ═══ */}
                        <div className="toolbox-glass-section no-print mb-6">
                            <SectionHeader
              icon={<Users size={18} color="#fff" />}
              title={`Lista de Asistentes (${form.asistentes.filter((a) => a.nombre).length})`}
              rightContent={
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImportKeys([]);
                      setImportSearch('');
                      setShowImportModal(true);
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer border-0"
                  >
                    <UserPlus size={15} /> Importar Personal ({workersDirectory.length})
                  </button>
                  {form.asistentes.some((a) => a.nombre.trim() && !a.firma) && (
                    <button
                      type="button"
                      onClick={handleMarkAllSigned}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer border-0"
                    >
                      <CheckCircle2 size={15} /> Todos firmaron
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addAttendee}
                    className="p-[0.5rem_1.1rem] bg-[linear-gradient(135deg,_#0052CC,_#0077ff)] text-[#fff] border-none rounded-[12px] font-[700] cursor-pointer flex items-center gap-[0.4rem] text-[0.82rem] shadow-sm transition-[all_0.2s]"
                  >
                    <Plus size={16} /> Agregar
                  </button>
                </div>
              } />
            

                            <div className="flex flex-col gap-[0.25rem]">
                                {form.asistentes.map((att, idx) => {
                                  const searchTarget = att.dni || att.nombre;
                                  const med = searchTarget ? validateWorkerMedicalStatus(searchTarget, 'general') : null;
                                  return (
                                    <div key={att.id} className="toolbox-asistente-card">
                                        <span className="toolbox-asistente-badge">Asistente #{idx + 1}</span>
                                        <div style={{
                                          gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr auto auto auto'
                                        }} className="grid gap-[0.6rem] items-center">
                                            <input type="text" value={att.nombre}
                                              onChange={(e) => updateAttendee(att.id, 'nombre', e.target.value)}
                                              placeholder={`Nombre completo`}
                                              className="toolbox-input-plain toolbox-focus-glow" />
                                            
                                            <input type="text" value={att.dni}
                                              onChange={(e) => updateAttendee(att.id, 'dni', e.target.value)}
                                              placeholder="DNI"
                                              className="toolbox-input-plain toolbox-focus-glow" />
                                            
                                            <button
                                              type="button"
                                              onClick={() => setQrAttendee(att)}
                                              title="Firma remota escaneando QR o enviando enlace por WhatsApp"
                                              className="toolbox-signature-pill"
                                              style={{ border: '1.5px solid #2563eb', background: 'rgba(37,99,235,0.08)', color: '#2563eb', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}>
                                                <QrCode size={16} /> QR / WhatsApp
                                            </button>

                                            <button
                                              type="button"
                                              onClick={() => updateAttendee(att.id, 'firma', !att.firma)}
                                              className={`toolbox-signature-pill ${att.firma ? 'toolbox-signature-pill-active' : ''}`}
                                              style={{ border: att.firma ? '1.5px solid #10b981' : '1.5px solid #f59e0b', background: att.firma ? 'rgba(16,185,129,0.08)' : 'rgba(245,158,11,0.08)', color: att.firma ? '#10b981' : '#f59e0b', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px', fontWeight: 'bold' }}>
                                                <CheckCircle2 size={16} /> {att.firma ? 'Firmó ✓' : 'Sin firma'}
                                            </button>
                                            <button type="button" onClick={() => removeAttendee(att.id)}
                                              onMouseEnter={(e) => {e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = 'white';}}
                                              onMouseLeave={(e) => {e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; e.currentTarget.style.color = '#dc2626';}}
                                              style={{ background: 'rgba(239,68,68,0.1)', border: '1.5px solid #ef4444', color: '#dc2626', borderRadius: '10px', padding: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                        {med && searchTarget.trim().length > 1 && (
                                          <div style={{
                                            marginTop: '0.4rem',
                                            padding: '0.35rem 0.7rem',
                                            borderRadius: '8px',
                                            fontSize: '0.75rem',
                                            fontWeight: 700,
                                            background: med.status === 'apto' ? 'rgba(16, 185, 129, 0.08)' : med.status === 'vencido' || med.status === 'no_apto' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(245, 158, 11, 0.08)',
                                            color: med.status === 'apto' ? '#047857' : med.status === 'vencido' || med.status === 'no_apto' ? '#b91c1c' : '#b45309'
                                          }}>
                                            {med.message}
                                          </div>
                                        )}
                                    </div>
                                  );
                                })}
                            </div>
                        </div>

                        {/* ═══ FIRMAS Y AUTORIZACIONES ═══ */}
                        <div className="toolbox-glass-section mb-6">
                            <SectionHeader
              icon={<Pencil size={18} color="#fff" />}
              title="Firmas y Autorizaciones" />
            

                            {/* Signature toggles - Premium Pills */}
                            <div className="no-print flex gap-[0.75rem] mb-[2rem] p-[1.25rem] rounded-[16] bg-[var(--color-background)] border-[1px_solid_var(--color-border)] items-center justify-center flex-wrap" style={{
              flexDirection: isMobile ? 'column' : 'row'





            }}>
                                <span className="text-[0.7rem] font-[800] uppercase tracking-wider text-[var(--color-text-muted)] whitespace-nowrap">



                
                                    Incluir firmas:
                                </span>
                                <div className="flex gap-[0.5rem] flex-wrap justify-center">
                                    {[
                { key: 'operator' as const, label: 'Delegado / Operador' },
                { key: 'professional' as const, label: 'Responsable / Expositor' },
                { key: 'supervisor' as const, label: 'Supervisión / Verificador' }].
                map((sig) =>
                <button
                  key={sig.key}
                  onClick={() => setShowSignatures((s) => ({ ...s, [sig.key]: !s[sig.key] }))}
                  className={`toolbox-signature-pill ${showSignatures[sig.key] ? 'toolbox-signature-pill-active' : ''}`}>
                  
                                            <CheckCircle2 size={15} />
                                            {sig.label}
                                        </button>
                )}
                                </div>
                            </div>

                            {/* On-Sheet Visual Preview of PDF signature blocks */}
                            <div className="mb-[2.5rem]">
                                <PdfSignatures
                data={{
                  ...form,
                  professionalSignature: professional.signature,
                  professionalName: professional.name,
                  professionalLicense: professional.license,
                  professionalStamp: professional.stamp
                }}
                box1={showSignatures.operator ? {
                  title: 'DELEGADO / OPERADOR',
                  subtitle: 'En representación de asistentes',
                  signatureUrl: form.operatorSignature || null,
                  isProfessional: false
                } : null}
                box2={showSignatures.professional ? {
                  title: 'RESPONSABLE / EXPOSITOR',
                  subtitle: (professional.name || 'Profesional').toUpperCase(),
                  signatureUrl: form.signature || professional.signature || null,
                  stampUrl: professional.stamp || null,
                  isProfessional: true,
                  license: professional.license
                } : null}
                box3={showSignatures.supervisor ? {
                  title: 'SUPERVISIÓN / VERIFICADOR',
                  subtitle: 'Cierre / Control de Charla',
                  signatureUrl: form.supervisorSignature || null,
                  isProfessional: false
                } : null} />
              
            <PdfBrandingFooter />
                            </div>

                            {/* Interactive Signature Drawing Pads */}
                            <div className="no-print grid gap-[2rem] pt-[2rem] border-t border-[var(--color-border)]" style={{

              gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr'



            }}>
                                {showSignatures.operator &&
              <SignatureCanvas
                onSave={(sig) => setForm((prev) => ({ ...prev, operatorSignature: sig || '' }))}
                initialImage={form.operatorSignature}
                label="Firma de Delegado / Operador" />

              }

                                {showSignatures.professional &&
              <SignatureCanvas
                onSave={(sig) => setForm((prev) => ({ ...prev, signature: sig || '' }))}
                initialImage={form.signature}
                label="Firma de Responsable / Expositor" />

              }

                                {showSignatures.supervisor &&
              <SignatureCanvas
                onSave={(sig) => setForm((prev) => ({ ...prev, supervisorSignature: sig || '' }))}
                initialImage={form.supervisorSignature}
                label="Firma de Supervisión / Verificador" />

              }
                            </div>
                        </div>
                        <div className="no-print w-full flex flex-wrap gap-3 items-center justify-end p-6 mt-4 border-t border-slate-200 dark:border-slate-700">
                            <button
                                type="button"
                                onClick={() => setPreviewTalk({ ...form, showSignatures })}
                                style={{ backgroundColor: '#475569', color: 'white', padding: '12px 18px', borderRadius: '12px', border: 'none', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                                <Eye size={18} /> PREVISUALIZAR
                            </button>
                            <button
                                type="button"
                                disabled={downloadingPdf}
                                onClick={() => handleDownloadTalkPdf({ ...form, showSignatures })}
                                style={{ backgroundColor: '#2563eb', color: 'white', padding: '12px 20px', borderRadius: '12px', border: 'none', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', opacity: downloadingPdf ? 0.6 : 1 }}>
                                {downloadingPdf ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} DESCARGAR PDF
                            </button>
                            <button
                                type="button"
                                onClick={() => requirePro(() => handleDirectPrintTalk({ ...form, showSignatures }))}
                                style={{ backgroundColor: '#0ea5e9', color: 'white', padding: '12px 20px', borderRadius: '12px', border: 'none', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                                <Printer size={18} /> IMPRIMIR
                            </button>
                            <button
                                type="button"
                                onClick={(e) => { e.preventDefault(); requirePro(handleSave); }}
                                style={{ backgroundColor: '#16a34a', color: 'white', padding: '12px 24px', borderRadius: '12px', border: 'none', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                                <Save size={18} /> GUARDAR
                            </button>
                        </div>
                    </div>
            </ModuleFormLayout>
        </div>
        )}
            <div className="print-area ats-pdf-offscreen">
                <ToolboxTalkPdfGenerator data={{ ...(shareItem || form), showSignatures: (shareItem || form).showSignatures || showSignatures }} professional={professional} />
            </div>

            {previewTalk && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in no-print">
                <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
                  <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/80 bg-slate-800/90 select-none">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
                        <FileText size={20} />
                      </div>
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                          Vista Previa de Impresión A4
                        </h2>
                        <p className="text-xs text-slate-400">
                          Charla de 5 Minutos • {previewTalk.tema || 'Sin tema'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={downloadingPdf}
                        onClick={() => handleDownloadTalkPdf(previewTalk, 'pdf-modal-preview-talk')}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-lg transition-all cursor-pointer"
                      >
                        {downloadingPdf ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Descargar PDF
                      </button>
                      <button
                        onClick={() => handleDirectPrintTalk(previewTalk)}
                        className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                      >
                        <Printer size={16} /> Imprimir
                      </button>
                      <button
                        onClick={() => setPreviewTalk(null)}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                        title="Cerrar vista previa"
                      >
                        <X size={20} />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-950/70 flex justify-center">
                    <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                      <ToolboxTalkPdfGenerator
                        data={{ ...previewTalk, showSignatures: previewTalk.showSignatures || showSignatures }}
                        professional={professional}
                        customId="pdf-modal-preview-talk"
                      />
                    </div>
                  </div>

                  <div className="px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
                    <span>Formato A4 vertical • Registro de asistencia y firmas según ley 19.587 / dec. 351/79</span>
                    <button
                      onClick={() => setPreviewTalk(null)}
                      className="px-3 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {printTalk && (
              <div className="ats-pdf-offscreen">
                <ToolboxTalkPdfGenerator
                  data={{ ...printTalk, showSignatures: printTalk.showSignatures || showSignatures }}
                  professional={professional}
                  customId="pdf-direct-talk-print"
                />
              </div>
            )}

            {qrAttendee && (
              <QRSignatureModal
                isOpen={!!qrAttendee}
                onClose={() => setQrAttendee(null)}
                role="operator"
                roleTitle={`Asistencia Charla - ${qrAttendee.nombre || 'Operario'}`}
                permitId={`talk_${form.id || 'draft'}_${qrAttendee.id}`}
                onSignatureReceived={(sig) => {
                  setForm((f) => ({
                    ...f,
                    asistentes: f.asistentes.map((a) =>
                      a.id === qrAttendee.id
                        ? { ...a, firma: true, firmaImagen: sig || a.firmaImagen }
                        : a
                    ),
                  }));
                  setQrAttendee(null);
                  toast.success(`¡Firma de asistencia de ${qrAttendee.nombre || 'operario'} recibida!`);
                }}
              />
            )}

            {showImportModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm no-print">
                <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <UserPlus size={18} className="text-indigo-500" /> Importar Personal desde Nómina
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Aptitudes Médicas y Nómina de Trabajadores ({workersDirectory.length} disponibles)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowImportModal(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer border-0 bg-transparent"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                    <input
                      type="text"
                      value={importSearch}
                      onChange={(e) => setImportSearch(e.target.value)}
                      placeholder="Filtrar por nombre, DNI o sector..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const filtered = workersDirectory.filter((w) => {
                          const q = importSearch.toLowerCase();
                          return (
                            w.nombre.toLowerCase().includes(q) ||
                            w.dni.toLowerCase().includes(q) ||
                            (w.sector || '').toLowerCase().includes(q)
                          );
                        });
                        const keys = filtered.map((w) => `${w.dni || ''}|${w.nombre}`);
                        setSelectedImportKeys(keys);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer border-0"
                    >
                      Sel. todos
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                    {workersDirectory.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        No hay trabajadores cargados en Aptitudes Médicas ni en Nómina de Personal.
                      </div>
                    ) : (
                      workersDirectory
                        .filter((w) => {
                          const q = importSearch.toLowerCase();
                          return (
                            w.nombre.toLowerCase().includes(q) ||
                            w.dni.toLowerCase().includes(q) ||
                            (w.sector || '').toLowerCase().includes(q)
                          );
                        })
                        .map((w) => {
                          const key = `${w.dni || ''}|${w.nombre}`;
                          const checked = selectedImportKeys.includes(key);
                          return (
                            <label
                              key={key}
                              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400'
                                  : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedImportKeys((prev) =>
                                      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                                    )
                                  }
                                  className="rounded text-indigo-600"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{w.nombre}</div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {w.dni ? `DNI: ${w.dni}` : 'Sin DNI'}{w.sector ? ` • ${w.sector}` : ''}
                                  </div>
                                </div>
                              </div>
                            </label>
                          );
                        })
                    )}
                  </div>

                  <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      {selectedImportKeys.length} seleccionado(s)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowImportModal(false)}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer border-0 bg-transparent"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmImportWorkers}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer border-0"
                      >
                        Importar seleccionados
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
        </div>
        </>
    );
}