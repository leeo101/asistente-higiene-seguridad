import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ClipboardCheck, Plus, Search, Printer, X,
  FileText, Eye, Edit3, Trash2, CheckCircle2,
  XCircle, Clock, User, Calendar,
  Shield, TrendingUp, AlertTriangle, BarChart3,
  Activity, CheckSquare, XSquare, Star, Target, Share2, ArrowLeft, Copy, Download, ArrowUpRight } from
'lucide-react';
import ShareModal from '../components/ShareModal';
import { printElementAsDocument } from '../utils/pdfHelper';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { useSync } from '../contexts/SyncContext';
import { downloadCSV } from '../services/exportCsv';
import {
  isFindingOverdue,
  buildCapaFromAuditFinding,
  cloneAuditForFollowUp
} from '../utils/auditHelpers';
import AuditPdf from '../components/AuditPdf';
import AuditFindingsList from '../components/AuditFindingsList';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ConfirmModal from '../components/ConfirmModal';
import PremiumHeader from '../components/PremiumHeader';
import Breadcrumbs from '../components/Breadcrumbs';
import AnimatedPage from '../components/AnimatedPage';

// Tipos de auditoría según ISO 45001 y SRT
const AUDIT_TYPES = [
  { id: 'internal', name: 'Auditoría Interna', icon: '📋', color: '#3b82f6' },
  { id: 'external', name: 'Auditoría Externa', icon: '🏢', color: '#8b5cf6' },
  { id: 'certification', name: 'Certificación', icon: '📜', color: '#10b981' },
  { id: 'surveillance', name: 'Seguimiento', icon: '👁️', color: '#f59e0b' },
  { id: 'compliance', name: 'Cumplimiento Legal SRT', icon: '⚖️', color: '#dc2626' },
  { id: 'supplier', name: 'Contratista / Proveedor', icon: '🤝', color: '#06b6d4' },
  { id: 'environmental', name: 'Ambiental ISO 14001', icon: '🌱', color: '#16a34a' }
];


// Áreas de auditoría ISO 45001
const AUDIT_AREAS = [
{ id: 'context', name: 'Contexto de la Organización', clause: '4' },
{ id: 'leadership', name: 'Liderazgo y Participación', clause: '5' },
{ id: 'planning', name: 'Planificación', clause: '6' },
{ id: 'support', name: 'Apoyo', clause: '7' },
{ id: 'operation', name: 'Operación', clause: '8' },
{ id: 'performance', name: 'Evaluación del Desempeño', clause: '9' },
{ id: 'improvement', name: 'Mejora', clause: '10' }];


// Estados de auditoría
const AUDIT_STATUS = {
  draft: { label: 'Borrador', color: '#6b7280', bg: '#f3f4f6' },
  planned: { label: 'Planificada', color: '#3b82f6', bg: '#eff6ff' },
  in_progress: { label: 'En Curso', color: '#f59e0b', bg: '#fffbeb' },
  completed: { label: 'Completada', color: '#16a34a', bg: '#f0fdf4' },
  cancelled: { label: 'Cancelada', color: '#dc2626', bg: '#fef2f2' }
};

// Estados de hallazgos
const FINDING_STATUS = {
  open: { label: 'ABIERTO', color: '#dc2626', bg: '#fef2f2' },
  in_progress: { label: 'EN PROGRESO', color: '#f59e0b', bg: '#fffbeb' },
  closed: { label: 'CERRADO', color: '#16a34a', bg: '#f0fdf4' },
  verified: { label: 'VERIFICADO', color: '#3b82f6', bg: '#eff6ff' }
};

// Severidad de hallazgos
const FINDING_SEVERITY = {
  critical: { label: 'CRÍTICO', color: '#dc2626', icon: '🔴' },
  major: { label: 'MAYOR', color: '#f59e0b', icon: '🟠' },
  minor: { label: 'MENOR', color: '#eab308', icon: '🟡' },
  observation: { label: 'OBSERVACIÓN', color: '#3b82f6', icon: '🔵' },
  opportunity: { label: 'OPORTUNIDAD', color: '#10b981', icon: '🟢' }
};

// Checklist base ISO 45001
const ISO_CHECKLIST = {
  context: [
  { id: '4.1', question: '¿Se determinaron las cuestiones internas y externas relevantes?', required: true },
  { id: '4.2', question: '¿Se identificaron las partes interesadas y sus necesidades?', required: true },
  { id: '4.3', question: '¿Está definido el alcance del SGSST?', required: true },
  { id: '4.4', question: '¿Está establecido el sistema de gestión SST?', required: true }],

  leadership: [
  { id: '5.1', question: '¿La dirección demuestra liderazgo y compromiso?', required: true },
  { id: '5.2', question: '¿Existe una política de SST documentada?', required: true },
  { id: '5.3', question: '¿Están asignados roles y responsabilidades?', required: true },
  { id: '5.4', question: '¿Se consulta y participa a los trabajadores?', required: true }],

  planning: [
  { id: '6.1', question: '¿Se identifican peligros y evalúan riesgos?', required: true },
  { id: '6.1.2', question: '¿Se determinan requisitos legales aplicables?', required: true },
  { id: '6.2', question: '¿Existen objetivos de SST medibles?', required: true },
  { id: '6.3', question: '¿Se planifica el cambio del sistema?', required: false }],

  support: [
  { id: '7.1', question: '¿Se proporcionan recursos necesarios?', required: true },
  { id: '7.2', question: '¿El personal es competente para sus tareas?', required: true },
  { id: '7.3', question: '¿Se sensibiliza a los trabajadores sobre SST?', required: true },
  { id: '7.4', question: '¿Existen procesos de comunicación interna/externa?', required: true },
  { id: '7.5', question: '¿Se controla la información documentada?', required: true }],

  operation: [
  { id: '8.1', question: '¿Se planifican y controlan los procesos operacionales?', required: true },
  { id: '8.1.1', question: '¿Existe jerarquía de controles de riesgo?', required: true },
  { id: '8.1.2', question: '¿Se gestiona el cambio operacional?', required: true },
  { id: '8.1.3', question: '¿Se gestionan compras y contratistas?', required: true },
  { id: '8.1.4', question: '¿Existe preparación y respuesta ante emergencias?', required: true }],

  performance: [
  { id: '9.1', question: '¿Se realiza seguimiento y medición del desempeño?', required: true },
  { id: '9.1.2', question: '¿Se evalúa el cumplimiento legal?', required: true },
  { id: '9.2', question: '¿Se realiza auditoría interna periódica?', required: true },
  { id: '9.3', question: '¿La dirección revisa el sistema anualmente?', required: true }],

  improvement: [
  { id: '10.1', question: '¿Se investigan incidentes y no conformidades?', required: true },
  { id: '10.2', question: '¿Se toman acciones correctivas?', required: true },
  { id: '10.3', question: '¿Existe mejora continua del sistema?', required: true }]

};

export default function AuditManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const [audits, setAudits] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [findingSeverityFilter, setFindingSeverityFilter] = useState('all');
  const [findingStateFilter, setFindingStateFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('audits');
  const [showFindingModal, setShowFindingModal] = useState(false);
  const [currentAuditForFinding, setCurrentAuditForFinding] = useState<any>(null);
  const [findingDraft, setFindingDraft] = useState({
    title: '',
    description: '',
    severity: 'major',
    responsible: '',
    dueDate: ''
  });
  const [shareItem, setShareItem] = useState<any>(null);
  const [previewAudit, setPreviewAudit] = useState<any>(null);
  const [printAudit, setPrintAudit] = useState<any>(null);

  const handleDirectPrintFromManager = async (auditItem: any) => {
    setPrintAudit(auditItem);
    const toastId = toast.loading('Preparando impresión de auditoría...');
    try {
      await new Promise(r => setTimeout(r, 400));
      const element = document.getElementById('pdf-direct-audit-print');
      if (!element) throw new Error('No se pudo encontrar el elemento de impresión');
      await printElementAsDocument('pdf-direct-audit-print', `Auditoria - ${auditItem.title || 'EHS'}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[AuditManager] Error al imprimir:', err);
      toast.dismiss(toastId);
      window.print();
    } finally {
      setTimeout(() => setPrintAudit(null), 1500);
    }
  };
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [newAudit, setNewAudit] = useState({
    id: '',
    title: '',
    auditType: '',
    scope: '',
    leadAuditor: '',
    auditTeam: [],
    auditDate: '',
    duration: '',
    location: '',
    department: '',
    standard: 'ISO 45001:2018',
    areas: [],
    checklist: [],
    status: 'draft',
    createdAt: '',
    scheduledDate: '',
    completedDate: '',
    observations: '',
    conclusion: ''
  });

  useEffect(() => {
    setAudits(safeGetLocalStorage<any[]>('ehs_audits_db', []));
    setFindings(safeGetLocalStorage<any[]>('ehs_audit_findings_db', []));
  }, [syncPulse]);

  const saveAudits = (data: any) => {
    localStorage.setItem('ehs_audits_db', JSON.stringify(data));
    setAudits(data);
    syncCollection('ehs_audits_db', data);
  };

  const saveFindings = (data: any) => {
    localStorage.setItem('ehs_audit_findings_db', JSON.stringify(data));
    setFindings(data);
    syncCollection('ehs_audit_findings_db', data);
  };

  const escalateFindingToCapa = (finding: any) => {
    const parentAudit = audits.find((a: any) => a.id === finding.auditId);
    const capaRecord = buildCapaFromAuditFinding(finding, parentAudit?.title || 'Auditoría EHS');
    const existingCapas = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updatedCapas = [capaRecord, ...existingCapas];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updatedCapas));
    syncCollection('ehs_capa_db', updatedCapas);

    const updatedFindings = findings.map((f: any) =>
      f.id === finding.id ? { ...f, capaId: capaRecord.id, status: f.status === 'open' ? 'in_progress' : f.status } : f
    );
    saveFindings(updatedFindings);
    toast.success('Hallazgo escalado a CAPA correctamente ✅');
  };

  const handleCloneAudit = (auditItem: any) => {
    const cloned = cloneAuditForFollowUp(auditItem);
    navigate('/audit/new', { state: { cloneData: cloned } });
  };

  const handleExportCSV = () => {
    if (activeTab === 'findings') {
      if (findings.length === 0) {
        toast.error('No hay hallazgos para exportar.');
        return;
      }
      downloadCSV(
        findings.map((f: any) => {
          const parent = audits.find((a: any) => a.id === f.auditId);
          const ov = isFindingOverdue(f);
          return {
            auditoria: parent?.title || 'N/A',
            titulo: f.title || '',
            severidad: (FINDING_SEVERITY as any)[f.severity]?.label || f.severity,
            estado: ov.overdue ? `VENCIDO (+${ov.daysOverdue}d)` : (FINDING_STATUS as any)[f.status]?.label || f.status,
            responsable: f.responsible || '',
            vencimiento: f.dueDate || '',
            capa: f.capaId || ''
          };
        }),
        'auditorias_hallazgos',
        {
          auditoria: 'Auditoría',
          titulo: 'Hallazgo',
          severidad: 'Severidad',
          estado: 'Estado',
          responsable: 'Responsable',
          vencimiento: 'Vencimiento',
          capa: 'CAPA Vinculada'
        }
      );
      return;
    }

    if (audits.length === 0) {
      toast.error('No hay auditorías para exportar.');
      return;
    }
    downloadCSV(
      audits.map((a: any) => ({
        fecha: a.date || a.scheduledDate || '',
        titulo: a.title || '',
        empresa: a.facilityName || '',
        ubicacion: a.location || '',
        auditor: a.auditor || a.leadAuditor || '',
        norma: a.standard || '',
        estado: (AUDIT_STATUS as any)[a.status]?.label || a.status,
        cumplimiento: `${a.complianceRate ?? 0}%`,
        desvios: a.nonConformities ?? 0
      })),
      'auditorias_ehs_padron',
      {
        fecha: 'Fecha',
        titulo: 'Título',
        empresa: 'Empresa',
        ubicacion: 'Ubicación',
        auditor: 'Auditor',
        norma: 'Norma',
        estado: 'Estado',
        cumplimiento: 'Cumplimiento',
        desvios: 'Desvíos'
      }
    );
  };

  const handleCreateAudit = () => {
    navigate('/audit/new');
  };

  const buildChecklist = (selectedAreas: any) => {
    const checklist: any[] = [];
    selectedAreas.forEach((areaId: any) => {
      const areaChecklist = ISO_CHECKLIST[areaId] || [];
      areaChecklist.forEach((item: any) => {
        checklist.push({
          ...item,
          area: areaId,
          status: null, // null, conforming, nonconforming, notApplicable
          evidence: '',
          auditor: ''
        });
      });
    });
    return checklist;
  };

  const resetForm = () => {
    setNewAudit({
      id: '',
      title: '',
      auditType: '',
      scope: '',
      leadAuditor: '',
      auditTeam: [],
      auditDate: '',
      duration: '',
      location: '',
      department: '',
      standard: 'ISO 45001:2018',
      areas: [],
      checklist: [],
      status: 'draft',
      createdAt: '',
      scheduledDate: '',
      completedDate: '',
      observations: '',
      conclusion: ''
    });
  };

  const startAudit = (auditId: any) => {
    const updated = audits.map((a: any) =>
    a.id === auditId ? { ...a, status: 'in_progress' } : a
    );
    saveAudits(updated);
  };

  const completeAudit = (auditId: any) => {
    const updated = audits.map((a: any) =>
    a.id === auditId ? {
      ...a,
      status: 'completed',
      completedDate: new Date().toISOString()
    } : a
    );
    saveAudits(updated);
  };

  const deleteAudit = (id: any) => {
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      saveAudits(audits.filter((a) => a.id !== confirmModal.payload));
      saveFindings(findings.filter((f) => f.auditId !== confirmModal.payload));
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const addFinding = (finding: any) => {
    const newFinding = {
      ...finding,
      id: `FIND-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'open'
    };
    const updated = [newFinding, ...findings];
    saveFindings(updated);
    return newFinding;
  };

  const updateFindingStatus = (findingId: any, status: any) => {
    const updated = findings.map((f: any) =>
    f.id === findingId ? { ...f, status } : f
    );
    saveFindings(updated);
  };

  const filteredAudits = audits.filter((a: any) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      (a.title || '').toLowerCase().includes(term) ||
      (a.auditor || a.leadAuditor || '').toLowerCase().includes(term) ||
      (a.location || '').toLowerCase().includes(term) ||
      (a.facilityName || '').toLowerCase().includes(term);
    const matchesStatus = filterStatus === 'all' || a.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  // Calcular tasa de cumplimiento real promedio a partir de los checklists
  const avgChecklistCompliance = React.useMemo(() => {
    if (audits.length === 0) return 0;
    const rates = audits.map((a: any) => {
      if (typeof a.complianceRate === 'number') return a.complianceRate;
      const list = Array.isArray(a.checklist) ? a.checklist : [];
      const si = list.filter((i: any) => i.status === 'si').length;
      const no = list.filter((i: any) => i.status === 'no').length;
      return si + no > 0 ? Math.round((si / (si + no)) * 100) : 100;
    });
    return Math.round(rates.reduce((acc, r) => acc + r, 0) / rates.length);
  }, [audits]);

  const overdueFindingsCount = findings.filter((f: any) => isFindingOverdue(f).overdue).length;

  // Estadísticas
  const stats = {
    total: audits.length,
    inProgress: audits.filter((a: any) => a.status === 'in_progress').length,
    completed: audits.filter((a: any) => a.status === 'completed').length,
    findings: findings.length,
    openFindings: findings.filter((f: any) => f.status === 'open').length,
    overdueFindings: overdueFindingsCount,
    criticalFindings: findings.filter((f: any) => f.severity === 'critical').length,
    complianceRate: avgChecklistCompliance
  };

  return (
    <AnimatedPage>
      <div
        className="container pb-[6rem] min-h-[100vh] flex flex-col pt-28 sm:pt-32"
        style={{ paddingTop: '8.5rem' }}
      >
            <ShareModal
        isOpen={!!shareItem}
        open={!!shareItem}
        onClose={() => setShareItem(null)}
        title={`Informe Auditoría - ${shareItem?.auditTitle || shareItem?.title || ''}`}
        text={shareItem ? `📋 Informe de Auditoría EHS\n📌 Título: ${shareItem.auditTitle || shareItem.title}\n📍 Ubicación: ${shareItem.location}\n📅 Fecha: ${shareItem.date || shareItem.scheduledDate}` : ''}
        rawMessage={shareItem ? `📋 Informe de Auditoría EHS\n📌 Título: ${shareItem.auditTitle || shareItem.title}\n📍 Ubicación: ${shareItem.location}\n📅 Fecha: ${shareItem.date || shareItem.scheduledDate}` : ''}
        elementIdToPrint="pdf-content-audit"
        fileName={`Auditoria_${(shareItem?.auditTitle || shareItem?.title || 'Reporte').replace(/\s+/g, '_')}.pdf`} />

            <div id="pdf-content-audit" className="fixed left-0 opacity-0 top-0 pointer-events-none">
                {shareItem && <AuditPdf data={shareItem} />}
            </div>

            <PremiumHeader 
                title="Auditorías EHS" 
                subtitle="Gestión de auditorías internas, externas e inspecciones de cumplimiento ISO 45001"
                badge="ISO 45001:2018"
                icon={<ClipboardCheck size={36} color="#ffffff" />}
                gradient="linear-gradient(135deg, #2563eb 0%, #1d4ed8 50%, #1e40af 100%)"
                onBack={() => navigate('/')}
            />

            {/* Top Summary Cards (KPIs) igual que Aptitudes Médicas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 mb-6">
                <div 
                  onClick={() => setFilterStatus('all')}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    filterStatus === 'all' 
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 shadow-md' 
                      : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-blue-400'
                  }`}>
                  <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Total Auditorías</span>
                    <FileText size={20} />
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white">{stats.total}</div>
                  <span className="text-[11px] text-slate-500">Auditorías registradas</span>
                </div>

                <div 
                  onClick={() => setFilterStatus('in_progress')}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    filterStatus === 'in_progress' 
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 shadow-md' 
                      : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-amber-400'
                  }`}>
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">En Curso</span>
                    <Clock size={20} />
                  </div>
                  <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{stats.inProgress}</div>
                  <span className="text-[11px] text-slate-500">En ejecución activa</span>
                </div>

                <div 
                  onClick={() => setFilterStatus('completed')}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    filterStatus === 'completed' 
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-md' 
                      : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400'
                  }`}>
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Completadas</span>
                    <CheckCircle2 size={20} />
                  </div>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.completed}</div>
                  <span className="text-[11px] text-slate-500">Informes finalizados</span>
                </div>

                <div 
                  onClick={() => setActiveTab('findings')}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    activeTab === 'findings'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-md' 
                      : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-rose-400'
                  }`}>
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Hallazgos Abiertos</span>
                    <AlertTriangle size={20} />
                  </div>
                  <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{stats.openFindings}</div>
                  <span className="text-[11px] text-slate-500">Desviaciones a tratar</span>
                </div>
            </div>

            {/* Secondary Stats */}
            <div style={{

        gridTemplateColumns: isMobile ? 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))' : 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: isMobile ? '0.75rem' : '1rem',
        marginBottom: isMobile ? '1.5rem' : '2rem'
      }} className="grid">
                <div className={`bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl ${isMobile ? 'p-4' : 'p-5'}`}>
                    <div className="flex justify-between items-center mb-3">
                        <span className={`font-semibold text-slate-500 dark:text-slate-400 ${isMobile ? 'text-xs' : 'text-sm'}`}>Tasa de Cumplimiento</span>
                        <Target size={isMobile ? 18 : 20} color="#f59e0b" />
                    </div>
                    <div className={`font-black text-amber-500 ${isMobile ? 'text-3xl' : 'text-4xl'}`}>
                        {stats.complianceRate}%
                    </div>
                    <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full mt-3 overflow-hidden">
                        <div style={{ width: `${stats.complianceRate}%` }} className="h-[100%] bg-[linear-gradient(90deg,_#f59e0b,_#d97706)] rounded-[4px]" />
                    </div>
                </div>

                <div className={`bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xl ${isMobile ? 'p-4' : 'p-5'}`}>
                    <div className="flex justify-between items-center mb-3">
                        <span className={`font-semibold text-slate-500 dark:text-slate-400 ${isMobile ? 'text-xs' : 'text-sm'}`}>Total Hallazgos</span>
                        <AlertTriangle size={isMobile ? 18 : 20} color="#f59e0b" />
                    </div>
                    <div className={`font-black text-amber-500 ${isMobile ? 'text-3xl' : 'text-4xl'}`}>
                        {stats.findings}
                    </div>
                    <div style={{ fontSize: isMobile ? '0.75rem' : '0.85rem' }} className="text-[var(--color-text-muted)] mt-[0.5rem]">
                        {stats.criticalFindings} críticos{stats.overdueFindings > 0 ? ` • ${stats.overdueFindings} vencidos` : ''}
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="hide-scrollbar flex gap-[0.5rem] mb-[1.5rem] border-b-2 border-[var(--color-border)] pb-[0.5rem] overflow-x-auto webkit-overflow-scrolling-[touch]">
        
                <TabButton
          active={activeTab === 'audits'}
          onClick={() => setActiveTab('audits')}
          icon={<ClipboardCheck size={18} />}
          label="Auditorías"
          count={audits.length}
          isMobile={isMobile} />
        
                <TabButton
          active={activeTab === 'findings'}
          onClick={() => setActiveTab('findings')}
          icon={<AlertTriangle size={18} />}
          label="Hallazgos"
          count={findings.length}
          badge={stats.openFindings}
          isMobile={isMobile} />
        
                <TabButton
          active={activeTab === 'checklist'}
          onClick={() => setActiveTab('checklist')}
          icon={<CheckSquare size={18} />}
          label="Checklist ISO"
          isMobile={isMobile} />
        
            </div>

            {/* Content by Tab */}
            {activeTab === 'audits' &&
      <>
                    {/* Search & Filters igual que Aptitudes Médicas */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
                        <div className="relative w-full sm:flex-1 sm:max-w-xs" style={{ height: '38px', margin: 0 }}>
                            <Search 
                              size={16} 
                              className="text-slate-400 pointer-events-none z-10" 
                              style={{ 
                                position: 'absolute', 
                                left: '0.85rem', 
                                top: '50%', 
                                transform: 'translateY(-50%)', 
                                display: 'block' 
                              }} 
                            />
                            <input
                              type="text"
                              placeholder="Buscar por título, auditor, ubicación..."
                              value={searchTerm}
                              onChange={(e: any) => setSearchTerm(e.target.value)}
                              style={{ 
                                paddingLeft: '2.4rem', 
                                paddingRight: '0.75rem', 
                                height: '38px', 
                                minHeight: '38px', 
                                maxHeight: '38px', 
                                width: '100%', 
                                boxSizing: 'border-box', 
                                outline: 'none', 
                                margin: 0, 
                                marginBottom: 0 
                              }}
                              className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all" 
                            />
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto" style={{ margin: 0 }}>
                            <select
                                value={filterStatus}
                                onChange={(e: any) => setFilterStatus(e.target.value)}
                                style={{ 
                                  height: '38px', 
                                  minHeight: '38px', 
                                  maxHeight: '38px', 
                                  padding: '0 1.25rem 0 0.85rem', 
                                  margin: 0, 
                                  boxSizing: 'border-box', 
                                  fontSize: '12px', 
                                  fontWeight: 700
                                }}
                                className="flex-1 sm:flex-initial bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 outline-none cursor-pointer shadow-sm focus:border-blue-500 transition-all">
                                <option value="all">Todos los Estados</option>
                                {Object.entries(AUDIT_STATUS).map(([key, value]: any) =>
                                  <option key={key} value={key}>{value.label}</option>
                                )}
                            </select>

                            <button
                              type="button"
                              onClick={handleExportCSV}
                              title="Exportar Auditorías a Excel/CSV"
                              style={{
                                backgroundColor: '#0284c7',
                                color: '#ffffff',
                                border: 'none',
                                padding: '0 14px',
                                fontSize: '12px',
                                fontWeight: 800,
                                borderRadius: '8px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                whiteSpace: 'nowrap',
                                height: '38px',
                                minHeight: '38px',
                                maxHeight: '38px',
                                margin: 0,
                                boxSizing: 'border-box',
                                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)'
                              }}
                            >
                              <Download size={14} />
                              <span>CSV</span>
                            </button>

                            {/* Botón Nueva Auditoría perfectamente alineado */}
                            <button 
                              onClick={() => navigate('/audit/new')} 
                              style={{
                                backgroundColor: '#059669',
                                color: '#ffffff',
                                border: 'none',
                                padding: '0 16px',
                                fontSize: '12px',
                                fontWeight: 800,
                                borderRadius: '8px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                whiteSpace: 'nowrap',
                                height: '38px',
                                minHeight: '38px',
                                maxHeight: '38px',
                                lineHeight: '38px',
                                margin: 0,
                                marginBottom: 0,
                                boxSizing: 'border-box',
                                boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)'
                              }}
                              className="flex-1 sm:flex-initial"
                            >
                              <Plus size={15} />
                              <span>Nueva Auditoría</span>
                            </button>
                        </div>
                    </div>

                    {/* Píldoras de filtro rápido */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 scrollbar-none">
                      {[
                        { id: 'all', label: 'Todas' },
                        { id: 'planned', label: 'Planificadas' },
                        { id: 'in_progress', label: 'En Curso' },
                        { id: 'completed', label: 'Completadas' },
                        { id: 'draft', label: 'Borradores' }
                      ].map((pill) => (
                        <button
                          key={pill.id}
                          onClick={() => setFilterStatus(pill.id)}
                          style={{
                            backgroundColor: filterStatus === pill.id ? '#2563eb' : '#ffffff',
                            color: filterStatus === pill.id ? '#ffffff' : '#475569',
                            border: filterStatus === pill.id ? '1px solid #2563eb' : '1px solid #cbd5e1',
                            padding: '5px 12px',
                            borderRadius: '9999px',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            display: 'inline-flex',
                            alignItems: 'center',
                            transition: 'all 0.15s ease',
                            boxShadow: filterStatus === pill.id ? '0 2px 6px rgba(37,99,235,0.25)' : 'none'
                          }}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    {/* Audits List */}
                    {filteredAudits.length === 0 ?
        <EmptyStateIllustrated
          title="Sin Auditorías Registradas"
          description="Planificá y gestioná auditorías internas y externas según ISO 45001."
          actionLabel="+ Nueva Auditoría"
          onAction={() => navigate('/audit/new')}
          icon={<ClipboardCheck />} /> :


        <div className="flex flex-col gap-3">
                            {filteredAudits.map((audit: any) =>
          <AuditCard
            key={audit.id}
            audit={audit}
            findings={findings}
            AUDIT_TYPES={AUDIT_TYPES}
            statusConfig={AUDIT_STATUS[audit.status] || AUDIT_STATUS.draft}
            onStart={() => startAudit(audit.id)}
            onComplete={() => completeAudit(audit.id)}
            onView={() => navigate(`/audit/${audit.id}`)}
            onEdit={() => navigate('/audit/new', { state: { editData: audit } })}
            onClone={() => handleCloneAudit(audit)}
            onShare={() => setShareItem(audit)}
            onPrint={() => handleDirectPrintFromManager(audit)}
            onPreview={() => setPreviewAudit(audit)}
            onAddFinding={() => {
              setCurrentAuditForFinding(audit);
              setShowFindingModal(true);
            }}
            onDelete={() => deleteAudit(audit.id)}
            isMobile={isMobile} />

          )}
                        </div>
        }
                </>
      }

            {activeTab === 'findings' &&
      <AuditFindingsList
        findings={findings}
        audits={audits}
        onUpdateStatus={updateFindingStatus}
        onEscalateCapa={escalateFindingToCapa}
        onOpenCapa={() => navigate('/capa')}
        onExportCsv={handleExportCSV}
        severityFilter={findingSeverityFilter}
        onSeverityFilterChange={setFindingSeverityFilter}
        stateFilter={findingStateFilter}
        onStateFilterChange={setFindingStateFilter}
        severityConfig={FINDING_SEVERITY}
        statusConfig={FINDING_STATUS}
        isMobile={isMobile} />

      }

            {activeTab === 'checklist' &&
      <ISOChecklistPanel
        checklist={ISO_CHECKLIST}
        areas={AUDIT_AREAS}
        onStartAuditWithAreas={(areaIds: string[]) => navigate('/audit/new', { state: { selectedAreas: areaIds } })} />

      }

            {/* Contenedor oculto para impresión directa desde tarjetas */}
            <div className="ats-pdf-offscreen" id="pdf-direct-audit-print">
              {printAudit && <AuditPdf data={printAudit} />}
            </div>

            {/* Modal de Previsualización A4 */}
            {previewAudit && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
                <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
                  <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/80 bg-slate-800/90 select-none">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-500/20 text-blue-400 rounded-xl">
                        <ClipboardCheck size={20} />
                      </div>
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                          Vista Previa del Informe Oficial de Auditoría
                        </h2>
                        <p className="text-xs text-slate-400">{previewAudit.title}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          const target = previewAudit;
                          setPreviewAudit(null);
                          handleDirectPrintFromManager(target);
                        }}
                        className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-lg cursor-pointer"
                      >
                        <Printer size={16} /> Imprimir / PDF
                      </button>
                      <button
                        onClick={() => setPreviewAudit(null)}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl cursor-pointer"
                      >
                        <X size={20} />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-950/70 flex justify-center">
                    <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                      <AuditPdf data={previewAudit} customId="pdf-preview-manager-audit" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Modal para agregar Hallazgo rápido */}
            {showFindingModal && currentAuditForFinding && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
                <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-extrabold text-white m-0">
                      Registrar Hallazgo — {currentAuditForFinding.title}
                    </h3>
                    <button
                      onClick={() => setShowFindingModal(false)}
                      className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 mb-1">Título del Hallazgo *</label>
                      <input
                        type="text"
                        value={findingDraft.title}
                        onChange={(e) => setFindingDraft({ ...findingDraft, title: e.target.value })}
                        className="module-form-input"
                        style={{ padding: '10px 12px', margin: 0 }}
                        placeholder="Ej: Tablero eléctrico sin contratapa ni disyuntor"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-400 mb-1">Severidad</label>
                        <select
                          value={findingDraft.severity}
                          onChange={(e) => setFindingDraft({ ...findingDraft, severity: e.target.value })}
                          className="module-form-input"
                          style={{ padding: '10px 12px', margin: 0 }}
                        >
                          {Object.entries(FINDING_SEVERITY).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.icon} {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-400 mb-1">Fecha Compromiso</label>
                        <input
                          type="date"
                          value={findingDraft.dueDate}
                          onChange={(e) => setFindingDraft({ ...findingDraft, dueDate: e.target.value })}
                          className="module-form-input"
                          style={{ padding: '10px 12px', margin: 0 }}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-400 mb-1">Responsable</label>
                      <input
                        type="text"
                        value={findingDraft.responsible}
                        onChange={(e) => setFindingDraft({ ...findingDraft, responsible: e.target.value })}
                        className="module-form-input"
                        style={{ padding: '10px 12px', margin: 0 }}
                        placeholder="Ej: Jefe de Mantenimiento"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-400 mb-1">Evidencia y Acción Correctiva</label>
                      <textarea
                        rows={3}
                        value={findingDraft.description}
                        onChange={(e) => setFindingDraft({ ...findingDraft, description: e.target.value })}
                        className="module-form-input"
                        style={{ padding: '10px 12px', margin: 0 }}
                        placeholder="Detalle del desvío observado y medida correctiva requerida..."
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowFindingModal(false)}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!findingDraft.title.trim()) {
                            toast.error('Ingresá el título del hallazgo.');
                            return;
                          }
                          addFinding({
                            ...findingDraft,
                            auditId: currentAuditForFinding.id
                          });
                          setFindingDraft({
                            title: '',
                            description: '',
                            severity: 'major',
                            responsible: '',
                            dueDate: ''
                          });
                          setShowFindingModal(false);
                          toast.success('Hallazgo registrado correctamente');
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 text-white cursor-pointer"
                      >
                        Guardar Hallazgo
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, payload: null })}
        onConfirm={executeDelete}
        title="¿Eliminar auditoría?"
        message="Esta acción no se puede deshacer."
        iconEmoji="🗑️" />
      
        </div>
    </AnimatedPage>
  );

}

// Componentes Auxiliares
function StatCard({ icon, label, value, color, gradient, isMobile }: any) {
  const [isHovered, setIsHovered] = useState(false);
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 backdrop-blur-xl ${isMobile ? 'flex items-center gap-3 p-3' : 'block p-5'}`}>
      
            <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full blur-xl opacity-10 group-hover:opacity-25 transition-opacity duration-500" style={{ background: gradient }} />
            <div style={{ marginBottom: isMobile ? '0' : '0.75rem' }} className="flex items-center gap-[0.75rem] shrink-0">
                <div className={`flex items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6 ${isMobile ? 'w-10 h-10' : 'w-12 h-12'}`} style={{ background: gradient, boxShadow: `0 4px 15px ${color}40` }}>
                    {React.cloneElement(icon, { color: '#ffffff', size: isMobile ? 20 : 24 })}
                </div>
            </div>
            <div className="min-w-0 flex-[1]">
                <div className={`font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide truncate ${isMobile ? 'text-xs' : 'text-[0.82rem]'}`}>
                    {label}
                </div>
                <div className={`font-black text-black dark:text-white leading-none tracking-tight ${isMobile ? 'text-2xl mt-1' : 'text-4xl'}`}>
                    {value}
                </div>
            </div>
        </div>);

}

function TabButton({ active, onClick, icon, label, count, badge, isMobile }: any) {
  const [isHovered, setIsHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 whitespace-nowrap cursor-pointer font-extrabold text-sm transition-all duration-300 relative border-none ${isMobile ? 'px-4 py-3' : 'px-6 py-3.5'} ${active ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-b-2 border-b-amber-500 shadow-[inset_0_-4px_10px_rgba(245,158,11,0.05)]' : 'bg-transparent text-slate-500 dark:text-slate-400 border-b-2 border-b-transparent hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
      
            <span className={`flex items-center transition-transform duration-300 ${active ? 'scale-110' : 'scale-100'}`}>
                {icon}
            </span>
            <span>{label}</span>
            {count !== undefined &&
      <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold transition-colors ${active ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'}`}>
                    {count}
                </span>
      }
            {badge > 0 &&
      <span className="absolute top-[4px] right-[6px] w-[18px] h-[18px] bg-[#ef4444] text-[#fff] rounded-[50%] flex items-center justify-center text-[0.65rem] font-[900] shadow-sm">














        
                    {badge}
                </span>
      }
        </button>);

}

function AuditCard({ audit, findings, statusConfig, onEdit, onClone, onStart, onComplete, onView, onShare, onAddFinding, onDelete, onPrint, onPreview, isMobile }: any) {
  const auditType = AUDIT_TYPES.find((t: any) => t.id === audit.auditType);
  const auditFindings = findings.filter((f: any) => f.auditId === audit.id);
  const openFindings = auditFindings.filter((f: any) => f.status === 'open').length;
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      className="card premium-glow-card flex bg-[var(--gradient-card)] border border-[var(--glass-border)] rounded-[var(--radius-xl)] transition-all duration-300 relative overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        padding: isMobile ? '1rem' : '1.5rem 1.25rem',

        flexDirection: isMobile ? 'column' : 'row',
        alignItems: isMobile ? 'stretch' : 'center',
        gap: isMobile ? '1rem' : '1.25rem',


        borderLeft: `5px solid ${statusConfig.color}`,

        boxShadow: isHovered ?
        `0 8px 20px rgba(0, 0, 0, 0.04), 0 0 1px 1px ${statusConfig.color}15, var(--glass-shadow)` :
        'var(--glass-shadow)',
        transform: isHovered ? 'translateY(-2px)' : 'translateY(0)'



      }}>
      
            <div style={{





        background: `linear-gradient(90deg, ${statusConfig.color}05, transparent)`,
        opacity: isHovered ? 1 : 0


      }} className="absolute top-0 left-0 w-full h-full transition-opacity duration-300 pointer-events-none" />

            {/* Top row: Icon + Info */}
            <div style={{ gap: isMobile ? '0.75rem' : '1rem' }} className="flex flex-[1] min-w-0 items-center">
                {/* Icono */}
                <div style={{
          width: isMobile ? '44px' : '56px',
          height: isMobile ? '44px' : '56px',
          background: `${statusConfig.color}10`,
          border: `1px solid ${statusConfig.color}20`,





          transform: isHovered ? 'scale(1.05)' : 'scale(1)'

        }} className="rounded-[var(--radius-xl)] flex items-center justify-center shrink-0 transition-[all_0.3s_ease]">
                    <ClipboardCheck size={isMobile ? 22 : 28} color={statusConfig.color} strokeWidth={2} />
                </div>

                {/* Información */}
                <div className="flex-[1] min-w-0">
                <div className="flex items-center gap-[0.85rem] mb-[0.5rem] flex-wrap">
                    <h3 className="m-[0] text-[1.15rem] font-[950] text-[var(--color-text)] truncate">








              
                        {auditType?.icon} {audit.title}
                    </h3>
                    <span className="badge-status p-[0.25rem_0.65rem] text-[0.68rem] font-[900]" style={{
              borderColor: `${statusConfig.color}30`,
              background: `${statusConfig.color}12`,
              color: statusConfig.color



            }}>
                        {statusConfig.label}
                    </span>
                </div>
                <div className="flex flex-wrap gap-[1rem] row-gap-[0.4rem] text-[0.82rem] text-[var(--color-text-muted)] font-[600]">







            
                    <span className="flex items-center gap-[0.35rem]">
                        <User size={13} className="text-[var(--color-text-muted)]" />
                        {audit.auditor || audit.leadAuditor || 'Sin auditor'}
                    </span>
                    <span className="flex items-center gap-[0.35rem]">
                        <Calendar size={13} className="text-[var(--color-text-muted)]" />
                        {(audit.date || audit.scheduledDate)
                          ? new Date(
                              (audit.date || audit.scheduledDate) +
                                ((audit.date || audit.scheduledDate).length === 10 ? 'T12:00:00' : '')
                            ).toLocaleDateString('es-AR')
                          : '-'}
                    </span>
                    <span className="flex items-center gap-[0.35rem]">
                        <Shield size={13} className="text-[var(--color-text-muted)]" />
                        {audit.standard || 'Ley 19.587 / ISO 45001'}
                    </span>
                    {typeof audit.complianceRate === 'number' && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-500/15 text-blue-600 dark:text-blue-400">
                        {audit.complianceRate}% Cumplimiento
                      </span>
                    )}
                    {openFindings > 0 &&
            <span className="p-[0.2rem_0.5rem] bg-[#fef2f2] border-[1px_solid_#fecaca] text-[#dc2626] rounded-[var(--radius-full)] text-[0.7rem] font-[800] inline-flex items-center gap-[0.25rem]">










              
                            <AlertTriangle size={11} />
                            {openFindings} hallazgos abiertos
                        </span>
            }
                </div>
                </div>
            </div>

            {/* Acciones */}
            <div className={`relative z-[2] flex items-center gap-1.5 flex-wrap sm:flex-nowrap ${isMobile ? 'w-full justify-between pt-3 border-t border-slate-200 dark:border-slate-800' : 'justify-end'}`}>
                {audit.status === 'planned' && (
                  <button
                    onClick={onStart}
                    title="Iniciar Auditoría"
                    style={{
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      padding: '0 12px',
                      fontSize: '12px',
                      fontWeight: 800,
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      height: '32px',
                      boxSizing: 'border-box'
                    }}
                    className="flex-1 sm:flex-initial"
                  >
                    <Clock size={14} /> Iniciar
                  </button>
                )}
        {audit.status === 'in_progress' && (
          <button
            onClick={onAddFinding}
            style={{ backgroundColor: '#f59e0b', color: '#ffffff', border: 'none', padding: '0 12px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', height: '32px', boxSizing: 'border-box' }}
            title="Agregar Hallazgo"
            className="flex-1 sm:flex-initial"
          >
            <AlertTriangle size={14} /> Hallazgo
          </button>
        )}

        <button
          onClick={onEdit}
          title="Editar Auditoría"
          style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '0 12px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', height: '32px', boxSizing: 'border-box' }}
          className="flex-1 sm:flex-initial"
        >
          <Edit3 size={14} /> Editar
        </button>

        {onClone && (
          <button
            onClick={onClone}
            title="Clonar como Auditoría de Seguimiento"
            style={{ backgroundColor: '#4f46e5', color: '#ffffff', border: 'none', padding: '0 10px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', height: '32px', boxSizing: 'border-box' }}
            className="flex-1 sm:flex-initial"
          >
            <Copy size={13} /> Clonar
          </button>
        )}

        <button
          onClick={onPreview}
          title="Vista Previa A4"
          style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '0 12px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', height: '32px', boxSizing: 'border-box' }}
          className="flex-1 sm:flex-initial"
        >
          <Eye size={14} /> Previa
        </button>

        <button
          onClick={onPrint}
          title="Imprimir / Exportar PDF"
          style={{ backgroundColor: '#8b5cf6', color: '#ffffff', border: 'none', padding: '0 12px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', height: '32px', boxSizing: 'border-box' }}
          className="flex-1 sm:flex-initial"
        >
          <Printer size={14} /> PDF
        </button>

        <button
          onClick={onShare}
          title="Compartir Informe"
          style={{ backgroundColor: '#10b981', color: '#ffffff', border: 'none', padding: '0 12px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', height: '32px', boxSizing: 'border-box' }}
          className="flex-1 sm:flex-initial"
        >
          <Share2 size={14} /> Compartir
        </button>

        <button
          onClick={onDelete}
          title="Eliminar Auditoría"
          style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '0 10px', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px', height: '32px', boxSizing: 'border-box' }}
          className="shrink-0"
        >
          <Trash2 size={14} />
        </button>
            </div>
        </div>);

}

function EmptyState({ onAdd }: any) {
  return (
    <div className="p-[4rem_2rem] text-center bg-[var(--gradient-card)] rounded-[var(--radius-2xl)] border-[2px_dashed_var(--color-border)]">





      
            <div className="w-[80px] h-[80px] m-[0_auto_1.5rem] bg-[var(--color-background)] rounded-[50%] flex items-center justify-center">








        
                <ClipboardCheck size={40} color="var(--color-text-muted)" />
            </div>
            <h3 className="m-[0_0_0.5rem_0] text-[1.25rem] font-[800] text-[var(--color-text)]">




        
                Sin Auditorías
            </h3>
            <p className="m-[0_0_1.5rem_0] text-[var(--color-text-muted)] text-[0.95rem]">



        
                Creá auditorías EHS según ISO 45001:2018
            </p>
            <button
        onClick={onAdd}
        className="btn-primary w-[auto] m-[0]">

        
                <Plus size={20} className="mr-[0.5rem]" />
                Primera Auditoría
            </button>
        </div>);

}

// ... más componentes (FindingsList, CreateAuditModal, AuditDetailModal, etc.)

const labelStyle = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: 700,
  color: 'var(--color-text-muted)',
  textTransform: 'uppercase',
  marginBottom: '0.5rem'
};

const inputStyle = {
  width: '100%',
  padding: '0.75rem 1rem',
  borderRadius: 'var(--radius-lg)',
  border: '1px solid var(--color-input-border)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: '0.95rem',
  fontWeight: 500,
  outline: 'none',
  transition: 'all var(--transition-fast)',
  boxSizing: 'border-box'
};

// Componentes restantes simplificados por espacio
function FindingsList({ findings, audits, onUpdateStatus, severityConfig, statusConfig, isMobile }: any) {
  if (findings.length === 0) {
    return (
      <div className="p-[3rem_2rem] text-center bg-[var(--gradient-card)] rounded-[var(--radius-2xl)] border-[2px_dashed_var(--color-border)]">
                <CheckCircle2 size={48} color="#16a34a" className="mb-[1rem]" />
                <h3 className="m-[0_0_0.5rem_0] text-[1.1rem] font-[800]">¡Sin Hallazgos!</h3>
                <p className="text-[var(--color-text-muted)] text-[0.95rem]">No hay hallazgos registrados en las auditorías.</p>
            </div>);

  }

  return (
    <div className="flex flex-col gap-3">
            {findings.map((finding: any) => {
        const audit = audits.find((a: any) => a.id === finding.auditId);
        const severity = severityConfig[finding.severity] || severityConfig.observation;
        const status = statusConfig[finding.status] || statusConfig.open;

        return (
          <div key={finding.id} className="card" style={{ padding: isMobile ? '1rem' : '1.25rem', borderLeft: `4px solid ${severity.color}` }}>
                        <div style={{ flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? '0.75rem' : '1rem' }} className="flex">
                            <div style={{ gap: isMobile ? '0.75rem' : '1rem', width: isMobile ? '100%' : 'auto' }} className="flex items-center flex-[1] min-w-0">
                                <span style={{ fontSize: isMobile ? '1.5rem' : '2rem' }}>{severity.icon}</span>
                                <div className="flex-[1] min-w-0">
                                    <div className="flex items-center gap-[0.5rem] mb-[0.5rem] flex-wrap">
                                        <h4 style={{ fontSize: isMobile ? '0.95rem' : '1rem' }} className="m-[0] font-[800]">{finding.title}</h4>
                                        <span style={{ background: severity.bg, color: severity.color }} className="p-[0.2rem_0.5rem] rounded-[var(--radius-full)] text-[0.65rem] font-[800]">{severity.label}</span>
                                        <span style={{ background: status.bg, color: status.color }} className="p-[0.2rem_0.5rem] rounded-[var(--radius-full)] text-[0.65rem] font-[800]">{status.label}</span>
                                    </div>
                                    <p className="m-[0_0_0.5rem_0] text-[0.85rem] text-[var(--color-text-muted)]">{finding.description}</p>
                                    <div style={{ gap: isMobile ? '0.5rem 1rem' : '1rem' }} className="flex flex-wrap text-[0.8rem] text-[var(--color-text-muted)]">
                                        <span>Auditoría: {audit?.title || 'N/A'}</span>
                                        <span>Fecha: {new Date(finding.createdAt).toLocaleDateString('es-AR')}</span>
                                    </div>
                                </div>
                            </div>
                            <div style={{ width: isMobile ? '100%' : 'auto', borderTop: isMobile ? '1px solid var(--color-border)' : 'none', paddingTop: isMobile ? '0.5rem' : '0' }} className="flex">
                                <select
                                  value={finding.status}
                                  onChange={(e: any) => onUpdateStatus(finding.id, e.target.value)}
                                  style={{ margin: 0, marginBottom: 0 }}
                                  className="p-[0.6rem] rounded-[var(--radius-md)] border-[1px_solid_var(--color-border)] text-[0.8rem] font-[600] w-[100%] bg-[var(--color-background)]">

                  
                                    {Object.entries(statusConfig).map(([key, value]: any) =>
                  <option key={key} value={key}>{value.label}</option>
                  )}
                                </select>
                            </div>
                        </div>
                    </div>);

      })}
        </div>);

}

function ISOChecklistPanel({ checklist, onStartAuditWithAreas }: any) {
  return (
    <div className="flex flex-col gap-[1.5rem]">
      <div className="p-4 rounded-2xl bg-blue-600/10 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="m-0 text-sm font-extrabold text-blue-400">
            Guía de Cláusulas ISO 45001:2018 (Cláusulas 4 a 10)
          </h3>
          <p className="m-0 mt-0.5 text-xs text-slate-400">
            Podés iniciar una auditoría con todas las cláusulas ISO 45001 o con una cláusula específica.
          </p>
        </div>
        {onStartAuditWithAreas && (
          <button
            type="button"
            onClick={() => onStartAuditWithAreas(AUDIT_AREAS.map((a) => a.id))}
            className="px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer border-none shrink-0"
          >
            + Auditar Norma ISO 45001 Completa
          </button>
        )}
      </div>

      {AUDIT_AREAS.map((area: any) => (
        <div
          key={area.id}
          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-6"
        >
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <h3 className="m-0 text-[1rem] font-[800] flex items-center gap-[0.5rem]">
              <Shield size={18} color="#f59e0b" />
              Cláusula {area.clause}: {area.name}
            </h3>
            {onStartAuditWithAreas && (
              <button
                type="button"
                onClick={() => onStartAuditWithAreas([area.id])}
                className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 cursor-pointer border border-slate-300 dark:border-slate-600"
              >
                Auditar Cláusula {area.clause}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-[0.5rem]">
            {checklist[area.id]?.map((item: any) => (
              <div
                key={item.id}
                style={{
                  background: item.required ? '#f8fafc' : 'var(--color-background)',
                  border: `1px solid ${item.required ? '#e2e8f0' : 'var(--color-border)'}`
                }}
                className="p-[0.75rem] rounded-[var(--radius-lg)] flex items-center gap-[0.75rem]"
              >
                <span className="text-[0.75rem] font-[800] text-[var(--color-text-muted)]">
                  {item.id}
                </span>
                <span className="flex-[1] text-[0.9rem] font-[500] text-slate-800">
                  {item.question}
                </span>
                {item.required && (
                  <span className="text-[0.7rem] font-[700] text-[#dc2626] p-[0.2rem_0.5rem] bg-[#fef2f2] rounded-[var(--radius-full)]">
                    REQUERIDO
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function InfoDetail({ label, value }: any) {
  return (
    <div>
            <div className="text-[0.7rem] font-[700] text-[var(--color-text-muted)] uppercase mb-[0.25rem]">{label}</div>
            <div className="text-[0.95rem] font-[600] text-[var(--color-text)]">{value}</div>
        </div>);

}