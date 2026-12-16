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
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';

// Tipos de auditoría según ISO 45001 y SRT
const AUDIT_TYPES = [
  { id: 'internal', name: 'Auditoría Interna', color: '#3b82f6' },
  { id: 'external', name: 'Auditoría Externa', color: '#8b5cf6' },
  { id: 'certification', name: 'Certificación', color: '#16a34a' },
  { id: 'surveillance', name: 'Seguimiento', color: '#f59e0b' },
  { id: 'compliance', name: 'Cumplimiento Legal SRT', color: '#dc2626' },
  { id: 'supplier', name: 'Contratista / Proveedor', color: '#06b6d4' },
  { id: 'environmental', name: 'Ambiental ISO 14001', color: '#16a34a' }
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
  critical: { label: 'CRÍTICO', color: '#dc2626' },
  major: { label: 'MAYOR', color: '#f59e0b' },
  minor: { label: 'MENOR', color: '#eab308' },
  observation: { label: 'OBSERVACIÓN', color: '#3b82f6' },
  opportunity: { label: 'OPORTUNIDAD', color: '#16a34a' }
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
      <div className="container max-w-[1200px] pb-24 min-h-[100vh] flex flex-col">
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Informe Auditoría - ${shareItem?.auditTitle || shareItem?.title || ''}`}
          text={shareItem ? `Informe de Auditoría EHS\nTítulo: ${shareItem.auditTitle || shareItem.title}\nUbicación: ${shareItem.location}\nFecha: ${shareItem.date || shareItem.scheduledDate}` : ''}
          rawMessage={shareItem ? `Informe de Auditoría EHS\nTítulo: ${shareItem.auditTitle || shareItem.title}\nUbicación: ${shareItem.location}\nFecha: ${shareItem.date || shareItem.scheduledDate}` : ''}
          elementIdToPrint="pdf-content-audit"
          fileName={`Auditoria_${(shareItem?.auditTitle || shareItem?.title || 'Reporte').replace(/\s+/g, '_')}.pdf`}
        />

        <div id="pdf-content-audit" className="fixed left-0 opacity-0 top-0 pointer-events-none">
          {shareItem && <AuditPdf data={shareItem} />}
        </div>

        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Auditorías EHS' }
          ]}
          title="Auditorías EHS"
          subtitle="Gestión de auditorías internas, externas e inspecciones de cumplimiento · ISO 45001:2018 · Ley 19.587"
          action={
            <button
              type="button"
              onClick={() => navigate('/audit/new')}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} />
              <span>Nueva Auditoría</span>
            </button>
          }
        />

        {/* 4 Tarjetas KPI uniformes */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mb-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('audits');
              setFilterStatus('all');
            }}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              activeTab === 'audits' && filterStatus === 'all'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                Total Auditorías
              </span>
              <FileText size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-[var(--color-text)]">{stats.total}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Cumplimiento prom.: {stats.complianceRate}%</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('audits');
              setFilterStatus('in_progress');
            }}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              activeTab === 'audits' && filterStatus === 'in_progress'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                En Curso
              </span>
              <Clock size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-[#D97706] dark:text-[#F59E0B]">{stats.inProgress}</div>
            <span className="text-xs text-[var(--color-text-muted)]">En ejecución activa</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('audits');
              setFilterStatus('completed');
            }}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              activeTab === 'audits' && filterStatus === 'completed'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                Completadas
              </span>
              <CheckCircle2 size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-[#16A34A]">{stats.completed}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Informes finalizados</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('findings')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              activeTab === 'findings'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                Hallazgos Abiertos
              </span>
              <AlertTriangle size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-red-600 dark:text-red-400">{stats.openFindings}</div>
            <span className="text-xs text-[var(--color-text-muted)]">
              {stats.criticalFindings} críticos{stats.overdueFindings > 0 ? ` · ${stats.overdueFindings} vencidos` : ''}
            </span>
          </button>
        </div>

        {/* Tabs */}
        <div className="hide-scrollbar flex gap-1 mb-5 border-b border-[var(--color-border)] overflow-x-auto">
          <TabButton
            active={activeTab === 'audits'}
            onClick={() => setActiveTab('audits')}
            icon={<ClipboardCheck size={16} />}
            label="Auditorías"
            count={audits.length}
            isMobile={isMobile}
          />
          <TabButton
            active={activeTab === 'findings'}
            onClick={() => setActiveTab('findings')}
            icon={<AlertTriangle size={16} />}
            label="Hallazgos"
            count={findings.length}
            badge={stats.openFindings}
            isMobile={isMobile}
          />
          <TabButton
            active={activeTab === 'checklist'}
            onClick={() => setActiveTab('checklist')}
            icon={<CheckSquare size={16} />}
            label="Checklist ISO 45001"
            isMobile={isMobile}
          />
        </div>

        {/* Content by Tab */}
        {activeTab === 'audits' && (
          <>
            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 mb-3.5">
              <div className="relative flex-1 min-w-[220px] max-w-md h-[40px]">
                <Search
                  size={15}
                  className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="text"
                  placeholder="Buscar por título, auditor, empresa o ubicación..."
                  value={searchTerm}
                  onChange={(e: any) => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0 }}
                  className="w-full h-[40px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-sm text-[var(--color-text)] outline-none focus:border-[#F59E0B] transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={filterStatus}
                  onChange={(e: any) => setFilterStatus(e.target.value)}
                  style={{ marginBottom: 0 }}
                  className="h-[40px] px-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs font-semibold text-[var(--color-text)] outline-none focus:border-[#F59E0B] cursor-pointer"
                >
                  <option value="all">Todos los Estados</option>
                  {Object.entries(AUDIT_STATUS).map(([key, value]: any) => (
                    <option key={key} value={key}>{value.label}</option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleExportCSV}
                  title="Exportar Auditorías a CSV"
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Download size={14} />
                  <span>Exportar CSV</span>
                </button>
              </div>
            </div>

            {/* Píldoras de filtro rápido */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4 scrollbar-none">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'planned', label: 'Planificadas' },
                { id: 'in_progress', label: 'En Curso' },
                { id: 'completed', label: 'Completadas' },
                { id: 'draft', label: 'Borradores' }
              ].map((pill) => {
                const active = filterStatus === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilterStatus(pill.id)}
                    style={{ boxShadow: 'none' }}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                        : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Audits List */}
            {filteredAudits.length === 0 ? (
              <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
                <EmptyStateIllustrated
                  title="Sin Auditorías Registradas"
                  description="Planificá y gestioná auditorías internas y externas según ISO 45001."
                  actionLabel="+ Nueva Auditoría"
                  onAction={() => navigate('/audit/new')}
                  icon={<ClipboardCheck />}
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredAudits.map((audit: any) => (
                  <AuditCard
                    key={audit.id}
                    audit={audit}
                    findings={findings}
                    statusConfig={(AUDIT_STATUS as any)[audit.status] || AUDIT_STATUS.draft}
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
                    isMobile={isMobile}
                  />
                ))}
              </div>
            )}
          </>
        )}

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
              <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#0B0D10]/85">
                <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-[#13161B] border border-[#232830] rounded-lg overflow-hidden">
                  <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#13161B] select-none">
                    <div className="flex items-center gap-2.5">
                      <ClipboardCheck size={17} className="text-[#F59E0B]" />
                      <div>
                        <h2 className="text-sm font-bold text-[#F8FAFC] leading-tight m-0">
                          Vista Previa del Informe Oficial de Auditoría
                        </h2>
                        <p className="font-mono text-[11px] text-[#94A3B8] m-0">{previewAudit.title}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = previewAudit;
                          setPreviewAudit(null);
                          handleDirectPrintFromManager(target);
                        }}
                        style={{ boxShadow: 'none' }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md cursor-pointer transition-colors"
                      >
                        <Printer size={14} /> Imprimir / PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewAudit(null)}
                        style={{ padding: 0, width: '32px', height: '32px', boxShadow: 'none' }}
                        className="inline-flex items-center justify-center bg-[#1E242D] text-[#F8FAFC] border border-[#2D3542] rounded-md cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center">
                    <div className="w-full max-w-[210mm] bg-white rounded-md overflow-hidden border border-[#232830]">
                      <AuditPdf data={previewAudit} customId="pdf-preview-manager-audit" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Modal para agregar Hallazgo rápido */}
            {showFindingModal && currentAuditForFinding && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0D10]/85">
                <div className="w-full max-w-lg bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5">
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-[var(--color-border)]">
                    <h3 className="text-sm font-bold text-[var(--color-text)] m-0">
                      Registrar Hallazgo — {currentAuditForFinding.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowFindingModal(false)}
                      style={{ padding: 0, width: '30px', height: '30px', boxShadow: 'none' }}
                      className="inline-flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border border-[var(--color-border)] rounded-md cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                        Título del Hallazgo *
                      </label>
                      <input
                        type="text"
                        value={findingDraft.title}
                        onChange={(e) => setFindingDraft({ ...findingDraft, title: e.target.value })}
                        style={{ padding: '9px 12px', margin: 0 }}
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B]"
                        placeholder="Ej: Tablero eléctrico sin contratapa ni disyuntor"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                          Severidad
                        </label>
                        <select
                          value={findingDraft.severity}
                          onChange={(e) => setFindingDraft({ ...findingDraft, severity: e.target.value })}
                          style={{ padding: '9px 12px', margin: 0 }}
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B]"
                        >
                          {Object.entries(FINDING_SEVERITY).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                          Fecha Compromiso
                        </label>
                        <input
                          type="date"
                          value={findingDraft.dueDate}
                          onChange={(e) => setFindingDraft({ ...findingDraft, dueDate: e.target.value })}
                          style={{ padding: '9px 12px', margin: 0 }}
                          className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                        Responsable
                      </label>
                      <input
                        type="text"
                        value={findingDraft.responsible}
                        onChange={(e) => setFindingDraft({ ...findingDraft, responsible: e.target.value })}
                        style={{ padding: '9px 12px', margin: 0 }}
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B]"
                        placeholder="Ej: Jefe de Mantenimiento"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                        Evidencia y Acción Correctiva
                      </label>
                      <textarea
                        rows={3}
                        value={findingDraft.description}
                        onChange={(e) => setFindingDraft({ ...findingDraft, description: e.target.value })}
                        style={{ padding: '9px 12px', margin: 0 }}
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B]"
                        placeholder="Detalle del desvío observado y medida correctiva requerida..."
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowFindingModal(false)}
                        style={{ boxShadow: 'none' }}
                        className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] cursor-pointer"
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
                        style={{ boxShadow: 'none' }}
                        className="px-4 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer"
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
            />
        </div>
    </AnimatedPage>
  );
}

// Componentes Auxiliares
function TabButton({ active, onClick, icon, label, count, badge, isMobile }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ boxShadow: 'none' }}
      className={`flex items-center gap-2 whitespace-nowrap cursor-pointer font-semibold text-xs sm:text-sm transition-colors relative border-0 border-b-2 bg-transparent ${
        isMobile ? 'px-3 py-2.5' : 'px-4 py-3'
      } ${
        active
          ? 'text-[var(--color-text)] border-b-[#F59E0B]'
          : 'text-[var(--color-text-muted)] border-b-transparent hover:text-[var(--color-text)]'
      }`}
    >
      <span className={active ? 'text-[#F59E0B]' : 'text-[var(--color-text-muted)]'}>{icon}</span>
      <span>{label}</span>
      {count !== undefined && (
        <span
          className={`font-mono px-1.5 py-0.5 rounded text-[11px] font-bold ${
            active
              ? 'bg-[#F59E0B] text-[#0B0D10]'
              : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]'
          }`}
        >
          {count}
        </span>
      )}
      {badge > 0 && (
        <span className="font-mono px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
          {badge}
        </span>
      )}
    </button>
  );
}

function AuditCard({
  audit,
  findings,
  statusConfig,
  onEdit,
  onClone,
  onStart,
  onShare,
  onAddFinding,
  onDelete,
  onPrint,
  onPreview,
  isMobile
}: any) {
  const auditFindings = findings.filter((f: any) => f.auditId === audit.id);
  const openFindings = auditFindings.filter((f: any) => f.status === 'open').length;

  return (
    <div
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg flex justify-between gap-3.5"
      style={{
        padding: isMobile ? '0.9rem' : '1rem 1.25rem',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: isMobile ? 'stretch' : 'center',
        borderLeft: `3px solid ${statusConfig.color}`
      }}
    >
      {/* Info */}
      <div className="flex flex-1 min-w-0 items-start sm:items-center gap-3">
        <div className="w-9 h-9 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
          <ClipboardCheck size={17} style={{ color: statusConfig.color }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="m-0 text-sm sm:text-base font-bold text-[var(--color-text)] truncate">
              {audit.title}
            </h3>
            <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]">
              {statusConfig.label}
            </span>
            {typeof audit.complianceRate === 'number' && (
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-[#16A34A] border border-emerald-500/30">
                {audit.complianceRate}% CUMPLIMIENTO
              </span>
            )}
            {openFindings > 0 && (
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 inline-flex items-center gap-1">
                <AlertTriangle size={10} /> {openFindings} abiertos
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <User size={12} />
              {audit.auditor || audit.leadAuditor || 'Sin auditor'}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px]">
              <Calendar size={12} />
              {(audit.date || audit.scheduledDate)
                ? new Date(
                    (audit.date || audit.scheduledDate) +
                      ((audit.date || audit.scheduledDate).length === 10 ? 'T12:00:00' : '')
                  ).toLocaleDateString('es-AR')
                : '-'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Shield size={12} />
              {audit.standard || 'Ley 19.587 / ISO 45001'}
            </span>
          </div>
        </div>
      </div>

      {/* Acciones compactas monocromáticas */}
      <div
        className={`flex items-center shrink-0 ${
          isMobile ? 'w-full justify-end pt-2.5 border-t border-[var(--color-border)]' : 'justify-end'
        }`}
      >
        <TableActions
          actions={[
            ...(audit.status === 'planned'
              ? [
                  {
                    id: 'start',
                    icon: <Clock size={15} />,
                    label: 'Iniciar auditoría',
                    onClick: onStart,
                    highlight: true
                  }
                ]
              : []),
            ...(audit.status === 'in_progress'
              ? [
                  {
                    id: 'finding',
                    icon: <AlertTriangle size={15} />,
                    label: 'Registrar hallazgo',
                    onClick: onAddFinding
                  }
                ]
              : []),
            {
              id: 'preview',
              icon: <Eye size={15} />,
              label: 'Vista previa A4',
              onClick: onPreview
            },
            {
              id: 'print',
              icon: <Printer size={15} />,
              label: 'Imprimir / PDF',
              onClick: onPrint
            },
            {
              id: 'edit',
              icon: <Edit3 size={15} />,
              label: 'Editar auditoría',
              onClick: onEdit
            },
            ...(onClone
              ? [
                  {
                    id: 'clone',
                    icon: <Copy size={15} />,
                    label: 'Clonar para seguimiento',
                    onClick: onClone
                  }
                ]
              : []),
            {
              id: 'share',
              icon: <Share2 size={15} />,
              label: 'Compartir informe',
              onClick: onShare
            },
            {
              id: 'delete',
              icon: <Trash2 size={15} />,
              label: 'Eliminar auditoría',
              onClick: onDelete,
              danger: true
            }
          ]}
        />
      </div>
    </div>
  );
}

function ISOChecklistPanel({ checklist, onStartAuditWithAreas }: any) {
  return (
    <div className="flex flex-col gap-4">
      <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="m-0 text-sm font-bold text-[var(--color-text)]">
            Guía de Cláusulas ISO 45001:2018 (Cláusulas 4 a 10)
          </h3>
          <p className="m-0 mt-0.5 text-xs text-[var(--color-text-muted)]">
            Podés iniciar una auditoría con todas las cláusulas ISO 45001 o con una cláusula específica.
          </p>
        </div>
        {onStartAuditWithAreas && (
          <button
            type="button"
            onClick={() => onStartAuditWithAreas(AUDIT_AREAS.map((a) => a.id))}
            style={{ boxShadow: 'none' }}
            className="px-4 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] cursor-pointer border-none shrink-0 transition-colors"
          >
            + Auditar Norma Completa
          </button>
        )}
      </div>

      {AUDIT_AREAS.map((area: any) => (
        <div
          key={area.id}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-3.5 pb-2.5 border-b border-[var(--color-border)] flex-wrap">
            <h3 className="m-0 text-sm font-bold text-[var(--color-text)] flex items-center gap-2">
              <Shield size={15} className="text-[#F59E0B]" />
              <span className="font-mono text-xs text-[var(--color-text-muted)]">CLÁUSULA {area.clause}</span>
              <span>{area.name}</span>
            </h3>
            {onStartAuditWithAreas && (
              <button
                type="button"
                onClick={() => onStartAuditWithAreas([area.id])}
                style={{ boxShadow: 'none' }}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-background)] text-[var(--color-text)] hover:border-[#F59E0B] cursor-pointer border border-[var(--color-border)] transition-colors"
              >
                Auditar Cláusula {area.clause}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {checklist[area.id]?.map((item: any) => (
              <div
                key={item.id}
                className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center gap-3"
              >
                <span className="font-mono text-xs font-bold text-[var(--color-text-muted)] shrink-0">
                  {item.id}
                </span>
                <span className="flex-1 text-xs sm:text-sm text-[var(--color-text)]">
                  {item.question}
                </span>
                {item.required && (
                  <span className="font-mono text-[10px] font-bold text-red-600 dark:text-red-400 px-2 py-0.5 bg-red-500/10 border border-red-500/30 rounded shrink-0">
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
