import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ClipboardCheck, Plus, Search,
  FileText, Eye, Edit3, Trash2, CheckCircle2, Printer,
  XCircle, Clock, User, Calendar,
  Shield, TrendingUp, AlertTriangle, BarChart3,
  Activity, CheckSquare, Target, Layers,
  Zap, AlertCircle, RefreshCw, ThumbsUp, Share2, ArrowLeft, Download } from
'lucide-react';
import ShareModal from '../components/ShareModal';
import CAPAPdf, { formatCapaShortCode } from '../components/CAPAPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { useSync } from '../contexts/SyncContext';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import {
  normalizeCapaRecord,
  isCapaOverdue,
  CAPA_STATUS_ES,
  CAPA_SOURCE_ES,
  CAPA_PRIORITY_ES
} from '../utils/capaWorkflow';

// Form styles
const labelStyle = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: 700,
  marginBottom: '0.4rem',
  color: 'var(--color-text-muted)',
  textTransform: 'uppercase' as const,
  letterSpacing: '0.05em'
};

const inputStyle = {
  width: '100%',
  padding: '0.75rem',
  borderRadius: 'var(--radius-lg)',
  border: '1px solid var(--color-border)',
  background: 'var(--color-background)',
  color: 'var(--color-text)',
  fontSize: '0.9rem',
  outline: 'none',
  boxSizing: 'border-box' as const
};

// Tipos de acción CAPA
const CAPA_TYPES = [
{ id: 'corrective', name: 'Acción Correctiva', code: 'COR', color: '#dc2626', description: 'Eliminar causa de no conformidad detectada' },
{ id: 'preventive', name: 'Acción Preventiva', code: 'PRE', color: '#475569', description: 'Prevenir ocurrencia de no conformidad potencial' },
{ id: 'improvement', name: 'Mejora Continua', code: 'MEJ', color: '#16a34a', description: 'Mejorar procesos existentes' },
{ id: 'containment', name: 'Contención', code: 'CON', color: '#d97706', description: 'Acción inmediata para contener problema' }];


// Origen de CAPA
const CAPA_SOURCES = [
{ id: 'audit', name: 'Auditoría' },
{ id: 'incident', name: 'Incidente / Accidente' },
{ id: 'complaint', name: 'Queja / Reclamo' },
{ id: 'observation', name: 'Observación' },
{ id: 'inspection', name: 'Inspección' },
{ id: 'management', name: 'Revisión Dirección' },
{ id: 'indicator', name: 'Indicadores' },
{ id: 'other', name: 'Otro' }];


// Estados de CAPA
const CAPA_STATUS = {
  draft: { label: 'BORRADOR', color: '#6b7280', bg: '#f3f4f6' },
  open: { label: 'ABIERTA', color: '#dc2626', bg: '#fef2f2' },
  analysis: { label: 'EN ANÁLISIS', color: '#f59e0b', bg: '#fffbeb' },
  in_progress: { label: 'EN PROGRESO', color: '#3b82f6', bg: '#eff6ff' },
  review: { label: 'EN REVISIÓN', color: '#8b5cf6', bg: '#f5f3ff' },
  completed: { label: 'COMPLETADA', color: '#16a34a', bg: '#f0fdf4' },
  closed: { label: 'CERRADA', color: '#059669', bg: '#ecfdf5' }
};

// Prioridad
const PRIORITY = {
  critical: { label: 'CRÍTICA', color: '#dc2626', days: 3 },
  high: { label: 'ALTA', color: '#d97706', days: 7 },
  medium: { label: 'MEDIA', color: '#475569', days: 15 },
  low: { label: 'BAJA', color: '#16a34a', days: 30 }
};

// Métodos de análisis de causa raíz
const ROOT_CAUSE_METHODS = [
{ id: '5why', name: '5 Porqués' },
{ id: 'fishbone', name: 'Diagrama Ishikawa' },
{ id: 'fault_tree', name: 'Árbol de Fallas' },
{ id: 'taproot', name: 'TapRooT' },
{ id: 'other', name: 'Otro' }];


// Jerarquía de controles
const CONTROL_HIERARCHY = [
{ id: 'elimination', name: 'Eliminación', level: 1, effective: 'Más efectivo' },
{ id: 'substitution', name: 'Sustitución', level: 2, effective: 'Muy efectivo' },
{ id: 'engineering', name: 'Controles Ingeniería', level: 3, effective: 'Efectivo' },
{ id: 'administrative', name: 'Controles Admin.', level: 4, effective: 'Moderado' },
{ id: 'ppe', name: 'EPP', level: 5, effective: 'Menos efectivo' }];


export default function CAPAManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { syncCollection, syncPulse } = useSync();
  const [capas, setCapas] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedCapa, setSelectedCapa] = useState(null);
  const [activeTab, setActiveTab] = useState('all');
  const [showActionModal, setShowActionModal] = useState(false);
  const [currentCapaForAction, setCurrentCapaForAction] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const [printItem, setPrintItem] = useState(null);

  const handleDirectPrint = (capa: any) => {
    setPrintItem(capa);
    const docCode = formatCapaShortCode(capa?.code || capa?.id);
    setTimeout(() => {
      printElementAsDocument('capa-manager-direct-print', docCode, false);
    }, 150);
  };
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [newCapa, setNewCapa] = useState({
    id: '',
    title: '',
    description: '',
    capaType: '',
    source: '',
    priority: 'medium',
    originDate: new Date().toISOString().split('T')[0],
    dueDate: '',
    responsible: '',
    team: [],
    relatedProcess: '',
    problemStatement: '',
    rootCauseMethod: '',
    rootCauseAnalysis: '',
    immediateActions: [],
    correctiveActions: [],
    controlType: '',
    effectivenessCriteria: '',
    status: 'draft',
    createdAt: '',
    openedAt: '',
    completedAt: '',
    closedAt: '',
    observations: ''
  });

  useEffect(() => {
    const ai = (location.state as any)?.prefillFromAI;
    if (!ai) return;
    const due = new Date();
    due.setDate(due.getDate() + 7);
    setNewCapa((prev) => ({
      ...prev,
      title: ai.task ? `Control preventivo: ${ai.task}` : prev.title,
      description: Array.isArray(ai.recomendaciones) && ai.recomendaciones.length > 0
        ? ai.recomendaciones.slice(0, 4).join('\n• ')
        : prev.description,
      problemStatement: Array.isArray(ai.riesgos) && ai.riesgos.length > 0
        ? `Riesgos detectados por Asesor IA:\n• ${ai.riesgos.slice(0, 4).join('\n• ')}`
        : prev.problemStatement,
      capaType: 'preventive',
      source: 'observation',
      priority: 'high',
      dueDate: due.toISOString().split('T')[0],
      observations: Array.isArray(ai.normativa) && ai.normativa.length > 0
        ? `Normativa aplicable: ${ai.normativa.slice(0, 2).join(' | ')}`
        : prev.observations
    }));
    setShowAddModal(true);
  }, [location.state]);

  useEffect(() => {
    const loadCapas = () => {
      const rawList = safeGetLocalStorage<any[]>('ehs_capa_db', []);
      setCapas(rawList.map(normalizeCapaRecord));
    };

    loadCapas();

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'ehs_capa_db') {
        loadCapas();
      }
    };

    window.addEventListener('storage', handleStorageChange);

    const params = new URLSearchParams(window.location.search);
    if (params.get('created')) {
      loadCapas();
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncPulse]);

  const saveCapas = (data: any[]) => {
    const normalized = data.map(normalizeCapaRecord);
    localStorage.setItem('ehs_capa_db', JSON.stringify(normalized));
    setCapas(normalized);
    syncCollection('ehs_capa_db', normalized);
  };

  const handleCreateCapa = () => {
    navigate('/capa/new');
  };

  const resetForm = () => {
    setNewCapa({
      id: '',
      title: '',
      description: '',
      capaType: '',
      source: '',
      priority: 'medium',
      originDate: new Date().toISOString().split('T')[0],
      dueDate: '',
      responsible: '',
      team: [],
      relatedProcess: '',
      problemStatement: '',
      rootCauseMethod: '',
      rootCauseAnalysis: '',
      immediateActions: [],
      correctiveActions: [],
      controlType: '',
      effectivenessCriteria: '',
      status: 'draft',
      createdAt: '',
      openedAt: '',
      completedAt: '',
      closedAt: '',
      observations: ''
    });
  };

  const updateCapaStatus = (capaId: string, status: string) => {
    const target = capas.find((c) => c.id === capaId);
    if (status === 'closed' && target && !target.effectivenessVerified) {
      toast('ISO 45001 Cláusula 10.2: Recordá verificar la eficacia de la CAPA antes o al momento del cierre.', {
        icon: '⚠️',
        duration: 4500
      });
    }
    const updated = capas.map((c) => {
      if (c.id === capaId) {
        const timeline = [...(c.timeline || []), {
          date: new Date().toISOString(),
          event: `Estado cambiado a ${(CAPA_STATUS as any)[status]?.label || status}`,
          user: 'Usuario'
        }];
        return {
          ...c,
          status,
          openedAt: status === 'open' ? new Date().toISOString() : c.openedAt,
          completedAt: status === 'completed' ? new Date().toISOString() : c.completedAt,
          closedAt: status === 'closed' ? new Date().toISOString() : c.closedAt,
          timeline
        };
      }
      return c;
    });
    saveCapas(updated);
  };

  const addAction = (capaId, action) => {
    const updated = capas.map((c) => {
      if (c.id === capaId) {
        const newAction = {
          ...action,
          id: `ACT-${Date.now()}`,
          createdAt: new Date().toISOString(),
          status: 'pending'
        };
        const actions = [...(c.actions || []), newAction];
        const timeline = [...(c.timeline || []), {
          date: new Date().toISOString(),
          event: `Acción agregada: ${action.description}`,
          user: 'Usuario'
        }];
        return { ...c, actions, timeline };
      }
      return c;
    });
    saveCapas(updated);
  };

  const verifyEffectiveness = (capaId) => {
    const updated = capas.map((c) => {
      if (c.id === capaId) {
        const timeline = [...(c.timeline || []), {
          date: new Date().toISOString(),
          event: `Eficacia de la CAPA verificada`,
          user: 'Usuario'
        }];
        return { ...c, effectivenessVerified: true, effectivenessVerificationDate: new Date().toISOString(), timeline };
      }
      return c;
    });
    saveCapas(updated);
  };

  const updateActionStatus = (capaId, actionId, status) => {
    const updated = capas.map((c) => {
      if (c.id === capaId) {
        const actions = (c.actions || []).map((a) =>
        a.id === actionId ? { ...a, status, completedAt: status === 'completed' ? new Date().toISOString() : a.completedAt } : a
        );
        const timeline = [...(c.timeline || []), {
          date: new Date().toISOString(),
          event: `Acción ${status}: ${actions.find((a) => a.id === actionId)?.description}`,
          user: 'Usuario'
        }];
        return { ...c, actions, timeline };
      }
      return c;
    });
    saveCapas(updated);
  };

  const deleteCapa = (id) => {
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      saveCapas(capas.filter((c) => c.id !== confirmModal.payload));
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const handleExportCSV = () => {
    if (capas.length === 0) {
      toast.error('No hay acciones CAPA para exportar.');
      return;
    }
    downloadCSV(
      capas.map((c) => {
        const ov = isCapaOverdue(c);
        return {
          id: c.id || '',
          titulo: c.title || '',
          origen: CAPA_SOURCE_ES[c.source] || c.source || '',
          prioridad: CAPA_PRIORITY_ES[c.priority] || c.priority || '',
          estado: ov.overdue ? `VENCIDA (+${ov.daysOverdue}d)` : CAPA_STATUS_ES[c.status] || c.status || '',
          responsable: c.responsible || '',
          apertura: c.originDate || '',
          vencimiento: c.dueDate || '',
          eficacia: c.effectivenessVerified ? 'Verificada' : 'Pendiente'
        };
      }),
      'tablero_capa_ehs',
      {
        id: 'ID CAPA',
        titulo: 'Hallazgo / Título',
        origen: 'Origen',
        prioridad: 'Prioridad',
        estado: 'Estado',
        responsable: 'Responsable',
        apertura: 'Fecha Apertura',
        vencimiento: 'Fecha Límite',
        eficacia: 'Eficacia ISO 45001'
      }
    );
  };

  const filteredCapas = capas.filter((c) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (c.title || '').toLowerCase().includes(q) ||
      (c.responsible || '').toLowerCase().includes(q) ||
      (c.id || '').toLowerCase().includes(q) ||
      (c.description || '').toLowerCase().includes(q);
    const matchesStatus = filterStatus === 'all' || c.status === filterStatus;
    const matchesType = filterType === 'all' || c.capaType === filterType;
    const matchesPriority = filterPriority === 'all' || c.priority === filterPriority;
    const matchesTab =
      activeTab === 'all'
        ? true
        : activeTab === 'overdue'
        ? isCapaOverdue(c).overdue
        : activeTab === 'open'
        ? c.status === 'open' || c.status === 'analysis' || c.status === 'in_progress' || c.status === 'review' || c.status === 'draft'
        : c.status === 'completed' || c.status === 'closed';
    return matchesSearch && matchesStatus && matchesType && matchesPriority && matchesTab;
  });

  // Estadísticas
  const stats = {
    total: capas.length,
    open: capas.filter((c) => c.status === 'open' || c.status === 'analysis' || c.status === 'in_progress' || c.status === 'review' || c.status === 'draft').length,
    completed: capas.filter((c) => c.status === 'completed' || c.status === 'closed').length,
    overdue: capas.filter((c) => isCapaOverdue(c).overdue).length,
    critical: capas.filter((c) => c.priority === 'critical' && c.status !== 'closed' && c.status !== 'completed').length,
    onTime: capas.filter((c) => c.status === 'completed' && c.dueDate && new Date(c.completedAt) <= new Date(c.dueDate)).length,
    effectivenessRate: capas.filter((c) => c.status === 'closed').length > 0 ?
    Math.round(capas.filter((c) => c.status === 'closed' && c.effectivenessVerified).length / capas.filter((c) => c.status === 'closed').length * 100) :
    0
  };

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 pt-2">
      <ShareModal
        isOpen={!!shareItem}
        open={!!shareItem}
        onClose={() => setShareItem(null)}
        title={`Acción CAPA - ${shareItem?.title || ''}`}
        text={shareItem ? `Acción CAPA\nHallazgo: ${shareItem.title}\nOrigen: ${shareItem.source || '-'}\nFecha: ${shareItem.originDate || '-'}` : ''}
        rawMessage={shareItem ? `Acción CAPA\nHallazgo: ${shareItem.title}\nOrigen: ${shareItem.source || '-'}\nFecha: ${shareItem.originDate || '-'}` : ''}
        elementIdToPrint="pdf-content"
        fileName={`${formatCapaShortCode(shareItem?.code || shareItem?.id)}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="pdf-content" aria-hidden="true">
        {shareItem && <CAPAPdf data={shareItem} />}
      </div>

      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'CAPA — Acciones Correctivas' }
        ]}
        title="CAPA — Acciones Correctivas"
        subtitle="ISO 9001 / ISO 45001 · Gestión de no conformidades, causa raíz y verificación de eficacia"
        action={
          <button
            type="button"
            onClick={() => navigate('/capa/new')}
            style={{ boxShadow: 'none' }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors"
          >
            <Plus size={16} strokeWidth={2.5} /> Nueva CAPA
          </button>
        }
      />

      {/* 4 Tarjetas KPI uniformes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <KpiCard
          label="Total CAPA"
          value={stats.total}
          sub={`Efectividad: ${stats.effectivenessRate}%`}
          dotColor="#64748b"
        />
        <KpiCard
          label="Abiertas"
          value={stats.open}
          sub={stats.critical > 0 ? `${stats.critical} críticas pendientes` : 'En seguimiento'}
          dotColor="#f59e0b"
          valueColor={stats.open > 0 ? '#d97706' : undefined}
        />
        <KpiCard
          label="Vencidas"
          value={stats.overdue}
          sub={stats.overdue > 0 ? 'Fuera de término' : 'Sin atrasos'}
          dotColor="#dc2626"
          valueColor={stats.overdue > 0 ? '#dc2626' : undefined}
        />
        <KpiCard
          label="Cerradas"
          value={stats.completed}
          sub={`${stats.onTime} entregadas a tiempo`}
          dotColor="#16a34a"
          valueColor={stats.completed > 0 ? '#16a34a' : undefined}
        />
      </div>

      {/* Tabs sobrios con indicador amarillo */}
      <div className="flex items-center gap-1 border-b border-[var(--color-border)] mb-4 overflow-x-auto">
        <TabButton
          active={activeTab === 'all'}
          onClick={() => setActiveTab('all')}
          icon={<Layers size={15} />}
          label="Todas"
          count={capas.length}
        />
        <TabButton
          active={activeTab === 'open'}
          onClick={() => setActiveTab('open')}
          icon={<Clock size={15} />}
          label="Abiertas"
          count={stats.open}
        />
        <TabButton
          active={activeTab === 'overdue'}
          onClick={() => setActiveTab('overdue')}
          icon={<AlertTriangle size={15} />}
          label="Vencidas"
          count={stats.overdue}
        />
        <TabButton
          active={activeTab === 'completed'}
          onClick={() => setActiveTab('completed')}
          icon={<CheckCircle2 size={15} />}
          label="Completadas"
          count={stats.completed}
        />
      </div>

      {/* Barra de filtros y exportación */}
      <div className="flex flex-wrap items-center gap-2.5 mb-5">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
          />
          <input
            type="text"
            placeholder="Buscar por ID, título o responsable..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0, height: '40px' }}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors"
          />
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          style={{ marginBottom: 0, height: '40px' }}
          className="px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-semibold outline-none cursor-pointer focus:border-[#F59E0B]"
        >
          <option value="all">Todos los estados</option>
          {Object.entries(CAPA_STATUS).map(([key, value]) => (
            <option key={key} value={key}>{value.label}</option>
          ))}
        </select>

        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          style={{ marginBottom: 0, height: '40px' }}
          className="px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-semibold outline-none cursor-pointer focus:border-[#F59E0B]"
        >
          <option value="all">Todas las prioridades</option>
          {Object.entries(PRIORITY).map(([key, value]) => (
            <option key={key} value={key}>{value.label}</option>
          ))}
        </select>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          style={{ marginBottom: 0, height: '40px' }}
          className="px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-semibold outline-none cursor-pointer focus:border-[#F59E0B]"
        >
          <option value="all">Todos los tipos</option>
          {CAPA_TYPES.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={handleExportCSV}
          style={{ boxShadow: 'none', height: '40px', padding: '0 0.85rem' }}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
        >
          <Download size={14} /> CSV
        </button>
      </div>

      {/* Lista de CAPAs */}
      {filteredCapas.length === 0 ? (
        <EmptyStateIllustrated
          title="Sin Acciones CAPA"
          description="Registrá y hacé seguimiento de acciones correctivas y preventivas para la mejora continua."
          icon={<RefreshCw />}
          onAction={() => navigate('/capa/new')}
          actionLabel="Crear Nueva CAPA"
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredCapas.map((capa) => (
            <CapaCard
              key={capa.id}
              capa={capa}
              statusConfig={(CAPA_STATUS as any)[capa.status] || CAPA_STATUS.draft}
              priorityConfig={(PRIORITY as any)[capa.priority] || PRIORITY.medium}
              capaType={CAPA_TYPES.find((t) => t.id === capa.capaType)}
              onUpdateStatus={updateCapaStatus}
              onView={() => setSelectedCapa(capa)}
              onEdit={() => navigate('/capa/new', { state: { editData: capa } })}
              onPreview={() => setPreviewItem(capa)}
              onPrint={() => handleDirectPrint(capa)}
              onShare={() => setShareItem(capa)}
              onAddAction={() => {
                setCurrentCapaForAction(capa);
                setShowActionModal(true);
              }}
              onDelete={() => deleteCapa(capa.id)}
              isMobile={isMobile}
            />
          ))}
        </div>
      )}

      {/* Modal de Crear CAPA rápida */}
      {showAddModal && (
        <CreateCapaModal
          capa={newCapa}
          setCapa={setNewCapa}
          onSave={() => {
            const nowIso = new Date().toISOString();
            const created = normalizeCapaRecord({
              ...newCapa,
              id: newCapa.id || `CAPA-${Date.now()}`,
              status: newCapa.status === 'draft' ? 'open' : newCapa.status || 'open',
              createdAt: newCapa.createdAt || nowIso,
              openedAt: newCapa.openedAt || nowIso
            });
            saveCapas([created, ...capas]);
            setShowAddModal(false);
            resetForm();
            toast.success('Acción CAPA creada correctamente');
          }}
          onClose={() => {
            setShowAddModal(false);
            resetForm();
          }}
          CAPA_TYPES={CAPA_TYPES}
          CAPA_SOURCES={CAPA_SOURCES}
          PRIORITY={PRIORITY}
          ROOT_CAUSE_METHODS={ROOT_CAUSE_METHODS}
        />
      )}

      {/* Modal de Detalle */}
      {selectedCapa && (
        <CapaDetailModal
          capa={selectedCapa}
          statusConfig={(CAPA_STATUS as any)[(selectedCapa as any).status] || CAPA_STATUS.draft}
          priorityConfig={(PRIORITY as any)[(selectedCapa as any).priority] || PRIORITY.medium}
          capaType={CAPA_TYPES.find((t) => t.id === (selectedCapa as any).capaType)}
          onClose={() => setSelectedCapa(null)}
          onPreview={(item: any) => {
            setSelectedCapa(null);
            setPreviewItem(item);
          }}
          onPrint={handleDirectPrint}
          onUpdateStatus={updateCapaStatus}
          onVerifyEffectiveness={verifyEffectiveness}
          CAPA_TYPES={CAPA_TYPES}
          CAPA_SOURCES={CAPA_SOURCES}
          CONTROL_HIERARCHY={CONTROL_HIERARCHY}
        />
      )}

      {/* Modal de Vista Previa A4 */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/70"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex-wrap gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)]">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--color-text)] m-0">Vista Previa A4 — Acción CAPA</h2>
                  <p className="text-xs text-[var(--color-text-muted)] m-0 truncate font-mono">{previewItem.id} · {previewItem.title || 'Sin título'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDirectPrint(previewItem)}
                  style={{ boxShadow: 'none', padding: '0.5rem 0.9rem' }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-md transition-colors cursor-pointer border-none"
                >
                  <Printer size={15} /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  style={{ boxShadow: 'none', padding: '0.45rem' }}
                  className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border border-[var(--color-border)] rounded-md transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <XCircle size={18} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[var(--color-background)]">
              <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md border border-[var(--color-border)] h-fit">
                <CAPAPdf data={previewItem} customId="capa-preview-modal-content" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contenedor Offscreen para Impresión Directa */}
      {printItem && (
        <div className="ats-pdf-offscreen" aria-hidden="true">
          <CAPAPdf data={printItem} customId="capa-manager-direct-print" />
        </div>
      )}

      {/* Modal de Acción */}
      {showActionModal && currentCapaForAction && (
        <CreateActionModal
          capa={currentCapaForAction}
          onSave={(action: any) => {
            addAction(currentCapaForAction.id, action);
            setShowActionModal(false);
          }}
          onClose={() => {
            setShowActionModal(false);
            setCurrentCapaForAction(null);
          }}
          CONTROL_HIERARCHY={CONTROL_HIERARCHY}
        />
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, payload: null })}
        onConfirm={executeDelete}
        title="¿Eliminar CAPA?"
        message="Esta acción no se puede deshacer."
      />
    </div>
  );
}

// KPI Card uniforme (estándar Industrial Técnico)
function KpiCard({ label, value, sub, dotColor, valueColor }: {
  label: string;
  value: number | string;
  sub: string;
  dotColor: string;
  valueColor?: string;
}) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center gap-2 mb-1.5">
        <span
          className="inline-block w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: dotColor }}
        />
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
      <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{sub}</div>
    </div>
  );
}

function TabButton({ active, onClick, icon, label, count }: any) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        boxShadow: 'none',
        padding: '0.6rem 0.9rem',
        borderBottom: active ? '2px solid #F59E0B' : '2px solid transparent',
        borderRadius: 0
      }}
      className={`inline-flex items-center gap-2 bg-transparent border-x-0 border-t-0 cursor-pointer text-xs font-semibold whitespace-nowrap transition-colors ${
        active ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
      }`}
    >
      {icon}
      <span>{label}</span>
      {count !== undefined && (
        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
          {count}
        </span>
      )}
    </button>
  );
}

function CapaCard({
  capa,
  statusConfig,
  priorityConfig,
  capaType,
  onUpdateStatus,
  onView,
  onEdit,
  onPreview,
  onPrint,
  onShare,
  onAddAction,
  onDelete
}: any) {
  const isOverdue = capa.dueDate && new Date(capa.dueDate) < new Date() && capa.status !== 'closed';
  const daysUntilDue = capa.dueDate
    ? Math.ceil((new Date(capa.dueDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
    : null;

  const actions: TableActionItem[] = [
    ...(capa.status === 'open'
      ? [{
          id: 'start',
          label: 'Iniciar CAPA',
          icon: <Clock size={15} />,
          onClick: () => onUpdateStatus(capa.id, 'in_progress'),
          highlight: true
        }]
      : []),
    ...(capa.status === 'in_progress'
      ? [{
          id: 'add-action',
          label: 'Agregar acción al plan',
          icon: <Plus size={15} />,
          onClick: onAddAction,
          highlight: true
        }]
      : []),
    { id: 'view', label: 'Ver detalles', icon: <Eye size={15} />, onClick: onView },
    { id: 'pdf', label: 'Imprimir / PDF', icon: <Printer size={15} />, onClick: onPrint },
    { id: 'preview', label: 'Vista previa A4', icon: <FileText size={15} />, onClick: onPreview },
    { id: 'edit', label: 'Editar', icon: <Edit3 size={15} />, onClick: onEdit },
    { id: 'share', label: 'Compartir', icon: <Share2 size={15} />, onClick: onShare },
    { id: 'delete', label: 'Eliminar', icon: <Trash2 size={15} />, onClick: onDelete, danger: true }
  ];

  return (
    <div
      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors"
      style={{ borderLeft: `3px solid ${isOverdue ? '#dc2626' : statusConfig.color}` }}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)]">
            {capa.id}
          </span>
          {capaType && (
            <span className="font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
              {capaType.code || capaType.name}
            </span>
          )}
          <span
            className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
            style={{
              color: statusConfig.color,
              backgroundColor: `${statusConfig.color}14`,
              border: `1px solid ${statusConfig.color}30`
            }}
          >
            {statusConfig.label}
          </span>
          <span
            className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
            style={{
              color: priorityConfig.color,
              backgroundColor: `${priorityConfig.color}12`,
              border: `1px solid ${priorityConfig.color}28`
            }}
          >
            {priorityConfig.label}
          </span>
          {isOverdue && (
            <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-red-500/10 text-red-600 border border-red-500/25 inline-flex items-center gap-1">
              <AlertTriangle size={11} />
              VENCIDA
            </span>
          )}
        </div>

        <h3 className="m-0 text-sm font-bold text-[var(--color-text)] truncate mb-1.5">
          {capa.title}
        </h3>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <User size={13} />
            {capa.responsible || 'Sin asignar'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar size={13} />
            {capa.dueDate ? new Date(capa.dueDate).toLocaleDateString('es-AR') : 'Sin fecha'}
          </span>
          {daysUntilDue !== null && daysUntilDue >= 0 && capa.status !== 'closed' && (
            <span
              className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded"
              style={{
                color: daysUntilDue <= 3 ? '#dc2626' : daysUntilDue <= 7 ? '#d97706' : '#16a34a',
                backgroundColor: daysUntilDue <= 3 ? 'rgba(220,38,38,0.08)' : daysUntilDue <= 7 ? 'rgba(217,119,6,0.08)' : 'rgba(22,163,74,0.08)'
              }}
            >
              {daysUntilDue === 0 ? 'Vence hoy' : daysUntilDue === 1 ? 'Vence mañana' : `Vence en ${daysUntilDue}d`}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end pt-2 md:pt-0 border-t md:border-t-0 border-[var(--color-border)] shrink-0">
        <TableActions actions={actions} />
      </div>
    </div>
  );
}

// Modal de Crear CAPA rápida
function CreateCapaModal({ capa, setCapa, onSave, onClose, CAPA_TYPES, CAPA_SOURCES, PRIORITY }: any) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65" onClick={onClose}>
      <div
        className="w-full max-w-[660px] max-h-[90dvh] overflow-y-auto rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-3 border-b border-[var(--color-border)]">
          <h2 className="m-0 text-base font-bold text-[var(--color-text)] flex items-center gap-2">
            <RefreshCw size={18} className="text-[#F59E0B]" />
            Nueva Acción CAPA
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: 'none', padding: '0.35rem' }}
            className="bg-transparent border border-[var(--color-border)] rounded-md cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <XCircle size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label style={labelStyle}>Título *</label>
            <input
              type="text"
              value={capa.title}
              onChange={(e) => setCapa({ ...capa, title: e.target.value })}
              style={inputStyle}
              placeholder="Ej: Fugas detectadas en sector de químicos"
            />
          </div>
          <div>
            <label style={labelStyle}>Tipo de Acción *</label>
            <select
              value={capa.capaType}
              onChange={(e) => setCapa({ ...capa, capaType: e.target.value })}
              style={inputStyle}
            >
              {CAPA_TYPES.map((t: any) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Origen</label>
            <select
              value={capa.source}
              onChange={(e) => setCapa({ ...capa, source: e.target.value })}
              style={inputStyle}
            >
              {CAPA_SOURCES.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Prioridad</label>
            <select
              value={capa.priority}
              onChange={(e) => setCapa({ ...capa, priority: e.target.value })}
              style={inputStyle}
            >
              {Object.entries(PRIORITY).map(([k, v]: [string, any]) => (
                <option key={k} value={k}>{v.label} ({v.days} días)</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Fecha Límite</label>
            <input
              type="date"
              value={capa.dueDate}
              onChange={(e) => setCapa({ ...capa, dueDate: e.target.value })}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Responsable</label>
            <input
              type="text"
              value={capa.responsible}
              onChange={(e) => setCapa({ ...capa, responsible: e.target.value })}
              style={inputStyle}
              placeholder="Nombre del responsable"
            />
          </div>
          <div>
            <label style={labelStyle}>Proceso Relacionado</label>
            <input
              type="text"
              value={capa.relatedProcess}
              onChange={(e) => setCapa({ ...capa, relatedProcess: e.target.value })}
              style={inputStyle}
              placeholder="Ej: Gestión de Compras"
            />
          </div>
        </div>

        <div className="mt-4">
          <label style={labelStyle}>Descripción del Problema *</label>
          <textarea
            value={capa.problemStatement}
            onChange={(e) => setCapa({ ...capa, problemStatement: e.target.value })}
            style={{ ...inputStyle, minHeight: '80px' }}
            placeholder="Describí claramente el problema o no conformidad detectada..."
          />
        </div>
        <div className="mt-3">
          <label style={labelStyle}>Descripción Adicional</label>
          <textarea
            value={capa.description}
            onChange={(e) => setCapa({ ...capa, description: e.target.value })}
            style={{ ...inputStyle, minHeight: '60px' }}
            placeholder="Información complementaria..."
          />
        </div>

        <div className="flex gap-3 mt-6 pt-4 border-t border-[var(--color-border)]">
          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: 'none' }}
            className="flex-1 py-2.5 bg-transparent border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-sm font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onSave}
            style={{ boxShadow: 'none' }}
            className="flex-1 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-sm font-bold cursor-pointer"
          >
            Crear CAPA
          </button>
        </div>
      </div>
    </div>
  );
}

// Modal de Detalle
function CapaDetailModal({
  capa,
  statusConfig,
  priorityConfig,
  capaType,
  onClose,
  onPreview,
  onPrint,
  onUpdateStatus,
  CAPA_SOURCES,
  onVerifyEffectiveness
}: any) {
  const [showTimeline, setShowTimeline] = useState(false);
  const isOverdue = capa.dueDate && new Date(capa.dueDate) < new Date() && capa.status !== 'closed';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65" onClick={onClose}>
      <div
        className="w-full max-w-[720px] max-h-[90dvh] flex flex-col rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header plano */}
        <div
          className="px-6 py-4 border-b border-[var(--color-border)] flex justify-between items-start gap-4"
          style={{ borderTop: `3px solid ${statusConfig.color}` }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)]">
                {capa.id}
              </span>
              <span
                className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                style={{ color: statusConfig.color, backgroundColor: `${statusConfig.color}14` }}
              >
                {statusConfig.label}
              </span>
              <span
                className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                style={{ color: priorityConfig.color, backgroundColor: `${priorityConfig.color}14` }}
              >
                {priorityConfig.label}
              </span>
            </div>
            <h2 className="m-0 text-base font-bold text-[var(--color-text)]">{capa.title}</h2>
            <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">{capaType?.name || 'Acción CAPA'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: 'none', padding: '0.35rem' }}
            className="bg-transparent border border-[var(--color-border)] rounded-md cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)] shrink-0"
          >
            <XCircle size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {/* Info Grid */}
          <div className="grid grid-cols-2 gap-4 mb-5 p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
            <InfoDetail label="Origen" value={capa.source ? CAPA_SOURCES.find((s: any) => s.id === capa.source)?.name || capa.source : '-'} />
            <InfoDetail label="Responsable" value={capa.responsible || '-'} />
            <InfoDetail label="Prioridad" value={<span style={{ color: priorityConfig.color }} className="font-bold">{priorityConfig.label}</span>} />
            <InfoDetail label="Fecha Límite" value={capa.dueDate ? new Date(capa.dueDate).toLocaleDateString('es-AR') : '-'} />
            {isOverdue && <InfoDetail label="Estado de Plazo" value={<span className="text-red-600 font-bold">VENCIDA</span>} />}
          </div>

          {/* Problem Statement */}
          <div className="mb-5">
            <h3 className="font-mono text-[11px] font-bold mb-2 uppercase text-[var(--color-text-muted)] tracking-wider">Declaración del Problema</h3>
            <div className="p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
              <p className="m-0 text-sm text-[var(--color-text)] leading-relaxed">{capa.problemStatement || capa.description || 'No especificado'}</p>
            </div>
          </div>

          {/* Root Cause Analysis */}
          {capa.rootCause && (capa.rootCause.why1 || capa.rootCause.finalCause) && (
            <div className="mb-5">
              <h3 className="font-mono text-[11px] font-bold mb-2 uppercase text-[var(--color-text-muted)] tracking-wider">Análisis de Causa Raíz (5 Porqués)</h3>
              <div className="flex flex-col gap-2">
                {[1, 2, 3, 4, 5].map((num) => capa.rootCause[`why${num}`] && (
                  <div key={num} className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-start gap-3">
                    <span className="font-mono text-xs font-bold w-6 h-6 rounded bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center shrink-0 text-[var(--color-text)]">
                      {num}
                    </span>
                    <div className="text-sm text-[var(--color-text)]">{capa.rootCause[`why${num}`]}</div>
                  </div>
                ))}
                {capa.rootCause.finalCause && (
                  <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[#16a34a]/40">
                    <div className="font-mono text-[10px] font-bold text-[#16a34a] uppercase mb-1">Causa Raíz Final</div>
                    <div className="text-sm font-semibold text-[var(--color-text)]">{capa.rootCause.finalCause}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          {capa.actions && capa.actions.length > 0 && (
            <div className="mb-5">
              <h3 className="font-mono text-[11px] font-bold mb-2 uppercase text-[var(--color-text-muted)] tracking-wider">Acciones del Plan ({capa.actions.length})</h3>
              <div className="flex flex-col gap-2">
                {capa.actions.map((action: any, idx: number) => (
                  <div key={action.id} className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center gap-3">
                    <span className="font-mono text-xs font-bold w-6 h-6 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-[var(--color-text)] truncate">{action.description}</div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        Responsable: {action.responsible || 'N/A'} · Vence: {action.dueDate ? new Date(action.dueDate).toLocaleDateString('es-AR') : 'N/A'}
                      </div>
                    </div>
                    <span
                      className="font-mono text-[10px] font-bold px-2 py-0.5 rounded"
                      style={{
                        color: action.status === 'completed' ? '#16a34a' : '#d97706',
                        backgroundColor: action.status === 'completed' ? 'rgba(22,163,74,0.1)' : 'rgba(217,119,6,0.1)'
                      }}
                    >
                      {action.status === 'completed' ? 'COMPLETADA' : 'PENDIENTE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline */}
          {capa.timeline && capa.timeline.length > 0 && (
            <div className="mb-5">
              <button
                type="button"
                onClick={() => setShowTimeline(!showTimeline)}
                style={{ boxShadow: 'none', padding: 0 }}
                className="inline-flex items-center gap-1.5 bg-transparent border-none cursor-pointer text-[var(--color-text)] font-semibold text-xs"
              >
                <Clock size={14} />
                <span>{showTimeline ? 'Ocultar' : 'Ver'} historial del proceso ({capa.timeline.length})</span>
              </button>
              {showTimeline && (
                <div className="mt-2.5 p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg flex flex-col gap-2.5">
                  {capa.timeline.map((event: any, idx: number) => (
                    <div key={idx} className="flex gap-2.5 text-xs border-b last:border-b-0 border-[var(--color-border)] pb-2 last:pb-0">
                      <span className="w-2 h-2 rounded-full bg-[#F59E0B] mt-1 shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--color-text)]">{event.event}</div>
                        <div className="text-[var(--color-text-muted)]">{new Date(event.date).toLocaleString()} · {event.user}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Verificación de Eficacia */}
          {capa.status === 'closed' && (
            <div className="mb-5 p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex justify-between items-center gap-3 flex-wrap">
              <div>
                <h3
                  className="text-sm font-bold m-0"
                  style={{ color: capa.effectivenessVerified ? '#16a34a' : '#d97706' }}
                >
                  {capa.effectivenessVerified ? 'Eficacia Verificada' : 'Eficacia Pendiente de Verificación'}
                </h3>
                {capa.effectivenessVerified && (
                  <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Verificado el {new Date(capa.effectivenessVerificationDate || capa.closedAt).toLocaleDateString('es-AR')}
                  </div>
                )}
              </div>
              {!capa.effectivenessVerified && (
                <button
                  type="button"
                  onClick={() => onVerifyEffectiveness(capa.id)}
                  style={{ boxShadow: 'none' }}
                  className="px-3.5 py-2 bg-[#16a34a] hover:bg-[#15803d] text-white border-none rounded-md text-xs font-bold cursor-pointer"
                >
                  Verificar Eficacia
                </button>
              )}
            </div>
          )}

          {/* Acciones de flujo */}
          <div className="flex gap-2.5 flex-wrap pt-4 border-t border-[var(--color-border)]">
            {capa.status === 'draft' && (
              <button type="button" onClick={() => onUpdateStatus(capa.id, 'open')} style={{ boxShadow: 'none' }} className="flex-1 py-2.5 px-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold cursor-pointer">
                Abrir CAPA
              </button>
            )}
            {capa.status === 'open' && (
              <button type="button" onClick={() => onUpdateStatus(capa.id, 'in_progress')} style={{ boxShadow: 'none' }} className="flex-1 py-2.5 px-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold cursor-pointer">
                Iniciar CAPA
              </button>
            )}
            {capa.status === 'in_progress' && (
              <button type="button" onClick={() => onUpdateStatus(capa.id, 'review')} style={{ boxShadow: 'none' }} className="flex-1 py-2.5 px-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold cursor-pointer">
                Enviar a Revisión
              </button>
            )}
            {capa.status === 'review' && (
              <button type="button" onClick={() => onUpdateStatus(capa.id, 'completed')} style={{ boxShadow: 'none' }} className="flex-1 py-2.5 px-4 bg-[#16a34a] hover:bg-[#15803d] text-white border-none rounded-md text-xs font-bold cursor-pointer">
                Marcar Completada
              </button>
            )}
            {capa.status === 'completed' && (
              <button type="button" onClick={() => onUpdateStatus(capa.id, 'closed')} style={{ boxShadow: 'none' }} className="flex-1 py-2.5 px-4 bg-[#16a34a] hover:bg-[#15803d] text-white border-none rounded-md text-xs font-bold cursor-pointer">
                Cerrar CAPA
              </button>
            )}
          </div>

          <div className="flex gap-2.5 mt-3">
            <button
              type="button"
              onClick={() => onPreview?.(capa)}
              style={{ boxShadow: 'none' }}
              className="flex-1 py-2.5 px-3 bg-[var(--color-background)] hover:bg-[var(--color-border)]/40 text-[var(--color-text)] border border-[var(--color-border)] rounded-md font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye size={15} /> Vista Previa A4
            </button>
            <button
              type="button"
              onClick={() => onPrint?.(capa)}
              style={{ boxShadow: 'none' }}
              className="flex-1 py-2.5 px-3 bg-[var(--color-background)] hover:bg-[var(--color-border)]/40 text-[var(--color-text)] border border-[var(--color-border)] rounded-md font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer size={15} /> Imprimir / PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Modal de Acción
function CreateActionModal({ onSave, onClose, CONTROL_HIERARCHY }: any) {
  const [action, setAction] = useState({ description: '', responsible: '', dueDate: '', controlType: '', expectedResult: '' });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65" onClick={onClose}>
      <div
        className="w-full max-w-[560px] rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-3 border-b border-[var(--color-border)]">
          <h2 className="m-0 text-base font-bold text-[var(--color-text)] flex items-center gap-2">
            <Plus size={18} className="text-[#F59E0B]" />
            Nueva Acción en Plan
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: 'none', padding: '0.35rem' }}
            className="bg-transparent border border-[var(--color-border)] rounded-md cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <XCircle size={18} />
          </button>
        </div>

        <div className="mb-4">
          <label style={labelStyle}>Descripción de la Acción *</label>
          <textarea
            value={action.description}
            onChange={(e) => setAction({ ...action, description: e.target.value })}
            style={{ ...inputStyle, minHeight: '80px' }}
            placeholder="Describí la acción a implementar..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label style={labelStyle}>Responsable</label>
            <input
              type="text"
              value={action.responsible}
              onChange={(e) => setAction({ ...action, responsible: e.target.value })}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Fecha Límite</label>
            <input
              type="date"
              value={action.dueDate}
              onChange={(e) => setAction({ ...action, dueDate: e.target.value })}
              style={inputStyle}
            />
          </div>
        </div>

        <div className="mb-6">
          <label style={labelStyle}>Jerarquía de Control</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CONTROL_HIERARCHY.map((ctrl: any) => {
              const isActive = action.controlType === ctrl.id;
              return (
                <button
                  key={ctrl.id}
                  type="button"
                  onClick={() => setAction({ ...action, controlType: ctrl.id })}
                  style={{
                    boxShadow: 'none',
                    borderColor: isActive ? '#F59E0B' : 'var(--color-border)',
                    backgroundColor: isActive ? 'rgba(245, 158, 11, 0.1)' : 'var(--color-background)'
                  }}
                  className="p-2.5 rounded-md border cursor-pointer flex flex-col items-start gap-0.5 text-left transition-colors"
                >
                  <span className="font-mono text-[10px] font-bold text-[var(--color-text-muted)]">NIVEL {ctrl.level}</span>
                  <span className="text-xs font-semibold text-[var(--color-text)]">{ctrl.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-3 border-t border-[var(--color-border)] pt-4">
          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: 'none' }}
            className="flex-1 py-2.5 bg-transparent border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-sm font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onSave(action)}
            style={{ boxShadow: 'none' }}
            className="flex-1 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-sm font-bold cursor-pointer"
          >
            Agregar Acción
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoDetail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="font-mono text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">{label}</div>
      <div className="text-sm font-semibold text-[var(--color-text)]">{value}</div>
    </div>
  );
}
