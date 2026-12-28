import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Siren, Plus, Calendar, AlertTriangle,
  FileText, CheckCircle2, Users, Map, Edit3, Trash2,
  Eye, Share2, Download, Clock, X, ClipboardList
} from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ConfirmModal from '../components/ConfirmModal';
import ShareModal from '../components/ShareModal';
import EvacuationPdfGenerator from '../components/EvacuationPdfGenerator';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import {
  formatEmergencyLocalDate,
  evaluateDrillSchedule,
  calculateTogawaEvacuationSeconds,
  filterEmergencyPlansByCompany,
  buildEmergencyPlanCapaPayload,
} from '../utils/emergencyPlanHelpers';

export default function EmergencyPlan(): React.ReactElement | null {
  useDocumentTitle('Planes de Emergencia y Evacuación');
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const [plans, setPlans] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  const [formData, setFormData] = useState({
    id: '',
    title: '',
    facility: activeCompany?.establishment || activeCompany?.name || '',
    meetingPoint: '',
    lastUpdate: getLocalTodayIso(),
    nextDrill: '',
    brigadeLeader: '',
    status: 'active',
    emergencyContacts: '',
    peopleCount: '50',
    exitWidth: '1.2',
    maxDistance: '30'
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadPlans = () => {
      const data = localStorage.getItem('ehs_emergency_plans');
      if (data !== null) {
        const parsed = safeJsonParse<any[]>(data, []);
        setPlans(Array.isArray(parsed) ? parsed : []);
      } else {
        const next30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const next30Iso = `${next30.getFullYear()}-${String(next30.getMonth() + 1).padStart(2, '0')}-${String(next30.getDate()).padStart(2, '0')}`;
        const defaultPlans = [
          {
            id: 'EMP-101',
            title: 'Plan de Evacuación y Respuesta a Emergencias',
            facility: 'Planta Industrial Principal',
            meetingPoint: 'Playón Norte / Acceso Principal',
            lastUpdate: getLocalTodayIso(),
            nextDrill: next30Iso,
            brigadeLeader: 'Ing. Carlos Mendoza',
            status: 'active',
            emergencyContacts: 'Bomberos: 100 | Ambulancia: 107 | Defensa Civil: 103',
            peopleCount: '120',
            exitWidth: '2.4',
            maxDistance: '45'
          }
        ];
        setPlans(defaultPlans);
        localStorage.setItem('ehs_emergency_plans', JSON.stringify(defaultPlans));
      }
    };

    loadPlans();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'ehs_emergency_plans') loadPlans();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const handleSave = () => {
    if (!formData.title || !formData.facility) {
      toast.error('Por favor complete el título y la instalación.');
      return;
    }

    const newRecord = {
      ...formData,
      id: formData.id || `EMP-${Date.now()}`,
      companyId: (formData as any).companyId || activeCompany?.id,
      companyName: (formData as any).companyName || activeCompany?.name || '',
    };

    let updated;
    if (formData.id) {
      updated = plans.map((p) => (p.id === formData.id ? newRecord : p));
      toast.success('Plan de Emergencia actualizado correctamente');
    } else {
      updated = [newRecord, ...plans];
      toast.success('Plan de Emergencia registrado exitosamente');
    }

    setPlans(updated);
    localStorage.setItem('ehs_emergency_plans', JSON.stringify(updated));
    syncCollection('ehs_emergency_plans', updated);
    setShowForm(false);
    resetForm();
  };

  const handleCreateCapa = (plan: any) => {
    const payload = buildEmergencyPlanCapaPayload(plan);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada para este Plan de Emergencia');
  };

  const resetForm = () => {
    setFormData({
      id: '',
      title: '',
      facility: activeCompany?.establishment || activeCompany?.name || '',
      meetingPoint: '',
      lastUpdate: getLocalTodayIso(),
      nextDrill: '',
      brigadeLeader: '',
      status: 'active',
      emergencyContacts: '',
      peopleCount: '50',
      exitWidth: '1.2',
      maxDistance: '30'
    });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = plans.filter((p) => p.id !== confirmModal.payload);
      setPlans(updated);
      localStorage.setItem('ehs_emergency_plans', JSON.stringify(updated));
      syncCollection('ehs_emergency_plans', updated);
      toast.success('Plan de emergencia eliminado correctamente');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const companyPlans = useMemo(
    () => filterEmergencyPlansByCompany(plans, activeCompany),
    [plans, activeCompany]
  );

  const filteredPlans = useMemo(() => {
    return companyPlans.filter((p) => {
      if (filterStatus === 'active') return p.status === 'active';
      if (filterStatus === 'review') return p.status === 'review';
      if (filterStatus === 'upcoming') {
        const st = evaluateDrillSchedule(p.nextDrill).status;
        return st === 'upcoming' || st === 'overdue';
      }
      return true;
    });
  }, [companyPlans, filterStatus]);

  const handleExportCSV = () => {
    const rows = filteredPlans.map((item) => {
      const ev = calculateTogawaEvacuationSeconds(item.peopleCount, item.exitWidth, item.maxDistance);
      return {
        'ID Plan': item.id || '',
        'Título del Plan': item.title || '',
        'Instalación / Sector': item.facility || '',
        'Punto de Encuentro': item.meetingPoint || '',
        'Líder de Brigada': item.brigadeLeader || '',
        'Estado': item.status === 'active' ? 'Vigente' : 'En Revisión',
        'Última Revisión': item.lastUpdate || '',
        'Próximo Simulacro': item.nextDrill || '',
        'Tiempo Evac. Est. (Togawa)': ev.formatted,
        'Contactos de Emergencia': item.emergencyContacts || ''
      };
    });
    downloadCSV(rows, `Planes_Emergencia_${getLocalTodayIso()}.csv`);
    toast.success('Planes de Emergencia exportados');
  };

  const stats = useMemo(() => {
    const total = companyPlans.length;
    const active = companyPlans.filter((p) => p.status === 'active').length;
    const review = companyPlans.filter((p) => p.status === 'review').length;
    const upcomingDrills = companyPlans.filter((p) => {
      const st = evaluateDrillSchedule(p.nextDrill).status;
      return st === 'upcoming' || st === 'overdue';
    }).length;
    return { total, active, review, upcomingDrills };
  }, [companyPlans]);

  const formEvacuation = useMemo(
    () => calculateTogawaEvacuationSeconds(formData.peopleCount, formData.exitWidth, formData.maxDistance),
    [formData.peopleCount, formData.exitWidth, formData.maxDistance]
  );

  const columns = [
    {
      header: 'Título / Instalación',
      accessor: 'title',
      sortable: true,
      render: (item: any) => (
        <div>
          <div className="font-bold text-xs sm:text-sm text-[var(--color-text)] leading-tight">
            {item.title}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 inline-flex items-center gap-1">
            <Map size={11} className="text-[#F59E0B]" /> {item.facility}
          </div>
        </div>
      )
    },
    {
      header: 'Última Revisión',
      accessor: 'lastUpdate',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--color-text)] whitespace-nowrap">
          <Calendar size={12} className="text-[var(--color-text-muted)]" />
          {formatEmergencyLocalDate(item.lastUpdate)}
        </span>
      )
    },
    {
      header: 'Líder de Brigada',
      accessor: 'brigadeLeader',
      render: (item: any) => (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text)]">
          <Users size={12} className="text-[#F59E0B]" />
          {item.brigadeLeader || 'No asignado'}
        </span>
      )
    },
    {
      header: 'Próximo Simulacro',
      accessor: 'nextDrill',
      render: (item: any) => {
        const drill = evaluateDrillSchedule(item.nextDrill);
        return (
          <div className="flex flex-col gap-1 items-start">
            <span
              className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
                drill.status === 'overdue'
                  ? 'text-[#DC2626]'
                  : item.nextDrill
                  ? 'text-[var(--color-text)]'
                  : 'text-[var(--color-text-muted)]'
              }`}
            >
              <Clock size={12} />
              {item.nextDrill ? formatEmergencyLocalDate(item.nextDrill) : 'Sin fecha'}
            </span>
            {drill.status === 'overdue' && (
              <span className="px-2 py-0.5 rounded bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 text-[10px] font-bold">
                Simulacro {drill.label}
              </span>
            )}
            {drill.status === 'upcoming' && (
              <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border border-[#F59E0B]/30 text-[10px] font-bold">
                Próximo ({drill.label})
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Estado',
      accessor: 'status',
      render: (item: any) => {
        const isActive = item.status === 'active';
        return (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
              isActive
                ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
            }`}
          >
            {isActive ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
            {isActive ? 'Vigente' : 'En Revisión'}
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const needsCapa = item.status === 'review' || evaluateDrillSchedule(item.nextDrill).status === 'overdue';
        return (
          <div className="flex items-center gap-1.5">
            {needsCapa && (
              <button
                onClick={() => handleCreateCapa(item)}
                title="Generar Acción Correctiva (CAPA) por simulacro vencido o plan en revisión"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 cursor-pointer transition-colors"
              >
                <ClipboardList size={12} /> CAPA
              </button>
            )}

            <button
              onClick={() => setSelectedPlan(item)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] cursor-pointer transition-colors"
            >
              <Eye size={13} /> Ver
            </button>

            <TableActions
              actions={[
                {
                  id: 'edit',
                  label: 'Editar plan',
                  icon: <Edit3 size={14} />,
                  onClick: () => {
                    setFormData({
                      meetingPoint: '',
                      peopleCount: '50',
                      exitWidth: '1.2',
                      maxDistance: '30',
                      ...item
                    });
                    setShowForm(true);
                  }
                },
                { id: 'pdf', label: 'Exportar / Compartir PDF', icon: <Share2 size={14} />, onClick: () => setShareItem(item) },
                { id: 'delete', label: 'Eliminar plan', icon: <Trash2 size={14} />, onClick: () => setConfirmModal({ isOpen: true, payload: item.id }), danger: true },
              ]}
            />
          </div>
        );
      }
    }
  ];

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col">
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Plan de Emergencia - ${shareItem?.title || ''}`}
          text={shareItem ? `🚨 Plan de Emergencias & Evacuación\n🏢 Instalación: ${shareItem.facility}\n👨‍🚒 Líder: ${shareItem.brigadeLeader}\n📅 Última Revisión: ${shareItem.lastUpdate}` : ''}
          rawMessage={shareItem ? `🚨 Plan de Emergencias & Evacuación\n🏢 Instalación: ${shareItem.facility}\n👨‍🚒 Líder: ${shareItem.brigadeLeader}\n📅 Última Revisión: ${shareItem.lastUpdate}` : ''}
          elementIdToPrint="pdf-content"
          fileName={`Plan_Emergencia_${shareItem?.facility || 'Documento'}.pdf`}
        />

        <div className="fixed left-0 opacity-0 top-0 pointer-events-none">
          {shareItem && <EvacuationPdfGenerator data={shareItem} />}
        </div>

        <ModuleHeader
          title="Planes de Emergencia y Evacuación"
          subtitle="Roles de brigada, cálculo Togawa NFPA 101 y cronograma de simulacros · Ley 19.587 / Dec. 351/79"
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Plan de Emergencia' },
          ]}
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <Download size={14} /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  resetForm();
                  setShowForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
              >
                <Plus size={15} /> Nuevo Plan
              </button>
            </div>
          }
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'all' ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30' : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Planes</span>
              <FileText size={16} className="text-[#F59E0B]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{stats.total}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('active')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'active' ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30' : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Vigentes</span>
              <CheckCircle2 size={16} className="text-[#16A34A]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#16A34A]">{stats.active}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('review')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'review' ? 'border-[#D97706] ring-1 ring-[#D97706]/30' : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">En Revisión</span>
              <AlertTriangle size={16} className="text-[#D97706]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#D97706]">{stats.review}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('upcoming')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'upcoming' ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30' : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Próximos Simulacros</span>
              <Clock size={16} className="text-[#DC2626]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#DC2626]">{stats.upcomingDrills}</div>
          </button>
        </div>

        {/* Filtros */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4 text-xs">
          {[
            { id: 'all', label: `Todos (${stats.total})` },
            { id: 'active', label: `Vigentes (${stats.active})` },
            { id: 'review', label: `En Revisión (${stats.review})` },
            { id: 'upcoming', label: `Próximos Simulacros (${stats.upcomingDrills})` }
          ].map((tab) => {
            const isSelected = filterStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B] font-bold'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Modal Formulario de Alta / Edición */}
        {showForm && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] rounded-lg max-w-2xl w-full p-5 shadow-2xl border border-[var(--color-border)] max-h-[90dvh] overflow-y-auto">
              <div className="flex justify-between items-center pb-3 border-b border-[var(--color-border)] mb-4">
                <h3 className="text-base font-bold text-[var(--color-text)] flex items-center gap-2 m-0">
                  <Siren size={18} className="text-[#F59E0B]" /> {formData.id ? 'Editar Plan de Emergencia' : 'Nuevo Plan de Emergencia'}
                </h3>
                <button
                  onClick={() => setShowForm(false)}
                  className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Título del Plan *</label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="Ej: Plan de Evacuación Sede Central"
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Instalación / Sector *</label>
                  <input
                    type="text"
                    value={formData.facility}
                    onChange={(e) => setFormData({ ...formData, facility: e.target.value })}
                    placeholder="Ej: Planta Industrial N° 1"
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Líder de Brigada</label>
                  <input
                    type="text"
                    value={formData.brigadeLeader}
                    onChange={(e) => setFormData({ ...formData, brigadeLeader: e.target.value })}
                    placeholder="Ej: Ing. Carlos Mendoza"
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Estado</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  >
                    <option value="active">Vigente</option>
                    <option value="review">En Revisión</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Última Revisión</label>
                  <input
                    type="date"
                    value={formData.lastUpdate}
                    onChange={(e) => setFormData({ ...formData, lastUpdate: e.target.value })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Próximo Simulacro</label>
                  <input
                    type="date"
                    value={formData.nextDrill}
                    onChange={(e) => setFormData({ ...formData, nextDrill: e.target.value })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Punto de Encuentro Seguro</label>
                  <input
                    type="text"
                    value={formData.meetingPoint || ''}
                    onChange={(e) => setFormData({ ...formData, meetingPoint: e.target.value })}
                    placeholder="Ej: Playón Norte frente a Portón 1"
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>

                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">Dotación (personas)</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.peopleCount}
                      onChange={(e) => setFormData({ ...formData, peopleCount: e.target.value })}
                      className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">Ancho Salida (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.6"
                      value={formData.exitWidth}
                      onChange={(e) => setFormData({ ...formData, exitWidth: e.target.value })}
                      className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">Distancia Máx. (m)</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.maxDistance}
                      onChange={(e) => setFormData({ ...formData, maxDistance: e.target.value })}
                      className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center justify-between pt-2 border-t border-[var(--color-border)] text-xs">
                    <span className="font-semibold text-[var(--color-text-muted)]">Tiempo Estimado de Evacuación (Togawa):</span>
                    <span
                      className={`font-mono font-bold px-2.5 py-0.5 rounded border ${
                        formEvacuation.exceedsLimit
                          ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                          : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                      }`}
                    >
                      {formEvacuation.formatted} {formEvacuation.exceedsLimit ? '· > 3 min' : '· Apto'}
                    </span>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-semibold text-[var(--color-text)] mb-1">Contactos de Emergencia</label>
                  <textarea
                    value={formData.emergencyContacts}
                    onChange={(e) => setFormData({ ...formData, emergencyContacts: e.target.value })}
                    rows={2}
                    placeholder="Bomberos: 100 | Ambulancia: 107 | Defensa Civil: 103"
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 mt-5 pt-4 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 py-2.5 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] rounded-md font-semibold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex-1 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-md font-bold text-xs border-none cursor-pointer transition-colors"
                >
                  Guardar Plan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Visualización de Detalle */}
        {selectedPlan && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] rounded-lg max-w-xl w-full p-5 shadow-2xl border border-[var(--color-border)]">
              <div className="flex justify-between items-start pb-3 border-b border-[var(--color-border)] mb-4">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase text-[#F59E0B] tracking-wider">Plan de Emergencias</span>
                  <h3 className="text-base font-bold text-[var(--color-text)] m-0 mt-0.5">{selectedPlan.title}</h3>
                </div>
                <button onClick={() => setSelectedPlan(null)} className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                  <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Instalación / Sector</span>
                  <span className="font-bold text-[var(--color-text)] text-sm">{selectedPlan.facility}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                    <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Líder de Brigada</span>
                    <span className="font-bold text-[var(--color-text)]">{selectedPlan.brigadeLeader || 'No asignado'}</span>
                  </div>
                  <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                    <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Estado</span>
                    <span className={`font-bold ${selectedPlan.status === 'active' ? 'text-[#16A34A]' : 'text-[#D97706]'}`}>
                      {selectedPlan.status === 'active' ? 'Vigente' : 'En Revisión'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                    <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Última Revisión</span>
                    <span className="font-mono font-bold text-[var(--color-text)]">{formatEmergencyLocalDate(selectedPlan.lastUpdate)}</span>
                  </div>
                  <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                    <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Próximo Simulacro</span>
                    <span className="font-mono font-bold text-[#F59E0B]">{selectedPlan.nextDrill ? formatEmergencyLocalDate(selectedPlan.nextDrill) : 'Sin fecha'}</span>
                  </div>
                </div>
                {(() => {
                  const ev = calculateTogawaEvacuationSeconds(selectedPlan.peopleCount, selectedPlan.exitWidth, selectedPlan.maxDistance);
                  return (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                        <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Punto de Encuentro</span>
                        <span className="font-bold text-[var(--color-text)]">{selectedPlan.meetingPoint || 'No especificado'}</span>
                      </div>
                      <div className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                        <span className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase block">Evacuación Est. (Togawa)</span>
                        <span className={`font-mono font-bold ${ev.exceedsLimit ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                          {ev.formatted} ({selectedPlan.peopleCount || 50} pers.)
                        </span>
                      </div>
                    </div>
                  );
                })()}
                {selectedPlan.emergencyContacts && (
                  <div className="p-3 bg-[#DC2626]/10 border border-[#DC2626]/30 rounded-md">
                    <span className="text-[10px] font-bold text-[#DC2626] uppercase block">Contactos de Emergencia</span>
                    <span className="font-mono font-bold text-[var(--color-text)]">{selectedPlan.emergencyContacts}</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2.5 mt-5 pt-4 border-t border-[var(--color-border)]">
                <button
                  onClick={() => setSelectedPlan(null)}
                  className="flex-1 py-2.5 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] rounded-md font-semibold text-xs cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  onClick={() => {
                    const planToShare = selectedPlan;
                    setSelectedPlan(null);
                    setShareItem(planToShare);
                  }}
                  className="flex-1 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-md font-bold text-xs border-none cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Share2 size={14} /> Exportar PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Data Table */}
        {filteredPlans.length === 0 ? (
          <EmptyStateIllustrated
            title="Sin Planes de Emergencia"
            description="Comenzá a registrar los planes de emergencia, roles de brigada y simulacros organizacionales."
            icon={<Siren />}
          />
        ) : (
          <DataTable
            data={filteredPlans}
            columns={columns}
            searchPlaceholder="Buscar por título, instalación, líder de brigada..."
            searchFields={['title', 'facility', 'brigadeLeader']}
          />
        )}

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar plan de emergencia?"
          message="Esta acción eliminará el plan de emergencia permanentemente."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}
