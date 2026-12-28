import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Flame,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Eye,
  Share2,
  ShieldAlert,
  FileSpreadsheet,
  FileText,
  X,
  Printer,
  Edit3,
  CheckSquare,
  XCircle,
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { usePaywall } from '../hooks/usePaywall';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  getHotWorkLocalTodayIso,
  evaluateHotWorkCompliance,
  filterHotWorkByCompany,
  buildHotWorkCapaPayload,
} from '../utils/hotWorkHelpers';
import { printElementAsDocument } from '../utils/pdfHelper';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import { DataTable } from '../components/DataTable';
import HotWorkPdf from '../components/HotWorkPdf';
import ShareModal from '../components/ShareModal';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { HotWorkPermitData, HOT_WORK_ACTIVITIES } from '../data/hotWorkData';
import toast from 'react-hot-toast';

export default function HotWorkPermit(): React.ReactElement | null {
  useDocumentTitle('Trabajo en Caliente — Permisos Hot Work (NFPA 51B)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const { requirePro } = usePaywall();
  const [permits, setPermits] = useState<HotWorkPermitData[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<HotWorkPermitData | null>(null);
  const [directPrintItem, setDirectPrintItem] = useState<HotWorkPermitData | null>(null);
  const [shareItem, setShareItem] = useState<HotWorkPermitData | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadPermits = () => {
      const parsed = safeGetLocalStorage<HotWorkPermitData[]>('hot_work_permits_db', []);
      setPermits(Array.isArray(parsed) ? parsed : []);
    };
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    loadPermits();
    window.addEventListener('storage', loadPermits);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('storage', loadPermits);
      window.removeEventListener('resize', handleResize);
    };
  }, [syncPulse]);

  const companyPermits = useMemo(
    () => filterHotWorkByCompany(permits, activeCompany),
    [permits, activeCompany]
  );

  const metrics = useMemo(() => {
    const total = companyPermits.length;
    const active = companyPermits.filter((p) => p.status === 'active').length;
    const gasRequired = companyPermits.filter((p) => p.gasMeasurement?.required).length;
    const completed = companyPermits.filter((p) => p.status === 'completed').length;
    const alerts = companyPermits.filter((p) => evaluateHotWorkCompliance(p).needsCapa).length;
    return { total, active, gasRequired, completed, alerts };
  }, [companyPermits]);

  const filteredPermits = useMemo(() => {
    return companyPermits.filter((p) => {
      if (filterStatus === 'gas') {
        if (!p.gasMeasurement?.required) return false;
      } else if (filterStatus === 'alerts') {
        if (!evaluateHotWorkCompliance(p).needsCapa) return false;
      } else if (filterStatus !== 'all') {
        if (p.status !== filterStatus) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          (p.permitNumber || '').toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q) ||
          (p.area || '').toLowerCase().includes(q) ||
          (p.operatorName || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companyPermits, filterStatus, searchTerm]);

  const handleCompletePermit = (id: string) => {
    const updated = permits.map((p) => (p.id === id ? { ...p, status: 'completed' as const } : p));
    setPermits(updated);
    localStorage.setItem('hot_work_permits_db', JSON.stringify(updated));
    syncCollection('hot_work_permits_db', updated);
    toast.success('Permiso finalizado y cerrado con guardia post-trabajo');
  };

  const handleCreateCapa = (permit: HotWorkPermitData) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildHotWorkCapaPayload(permit, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada por desvío en ${permit.permitNumber}`);
  };

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = permits.filter((p) => p.id !== deleteId);
    setPermits(updated);
    localStorage.setItem('hot_work_permits_db', JSON.stringify(updated));
    syncCollection('hot_work_permits_db', updated);
    setDeleteId(null);
    toast.success('Permiso de trabajo en caliente eliminado');
  };

  const handleDirectPrint = (item: HotWorkPermitData) => {
    requirePro(() => {
      setDirectPrintItem(item);
      setTimeout(() => {
        printElementAsDocument('hot-work-direct-print', `Permiso_Trabajo_Caliente_${item.permitNumber}`, false);
      }, 150);
    });
  };

  const buildPdfData = (p: HotWorkPermitData) => ({
    ...p,
    companyName: activeCompany?.name || p.location || 'Establecimiento',
    cuit: activeCompany?.cuit || '',
    art: activeCompany?.art || '',
  });

  const exportToCsv = () => {
    if (companyPermits.length === 0) {
      toast.error('No hay permisos en caliente para exportar.');
      return;
    }
    const headers = [
      'Nro Permiso',
      'Fecha',
      'Hora Inicio',
      'Hora Fin',
      'Ubicacion',
      'Area',
      'Tipo Actividad',
      'Operador',
      'CUIL Operador',
      'Supervisor',
      'Vigia Fuego',
      'Control Post (min)',
      'Medicion Gas Requerida',
      'LEL %',
      'Oxigeno %',
      'Estado',
    ];

    const rows = companyPermits.map((p) => {
      const act = HOT_WORK_ACTIVITIES.find((a) => a.id === p.activityType)?.name || p.activityType;
      return [
        `"${p.permitNumber}"`,
        `"${p.date}"`,
        `"${p.startTime}"`,
        `"${p.endTime}"`,
        `"${p.location}"`,
        `"${p.area}"`,
        `"${act}"`,
        `"${p.operatorName}"`,
        `"${p.operatorCuil || ''}"`,
        `"${p.supervisorName}"`,
        `"${p.fireWatchName}"`,
        p.fireWatchPostCheckTime,
        p.gasMeasurement?.required ? 'SI' : 'NO',
        p.gasMeasurement?.required ? p.gasMeasurement.lelPercent : 'N/A',
        p.gasMeasurement?.required ? p.gasMeasurement.oxygenPercent : 'N/A',
        `"${p.status}"`,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Permisos_Trabajo_Caliente_${getHotWorkLocalTodayIso()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('CSV de Permisos en Caliente exportado con éxito');
  };

  const columns = [
    {
      header: 'Permiso / Actividad',
      accessor: 'permitNumber',
      render: (item: HotWorkPermitData) => {
        const act = HOT_WORK_ACTIVITIES.find((a) => a.id === item.activityType);
        return (
          <div className="flex flex-col">
            <span className="font-bold text-sm text-[var(--color-text)] leading-tight">
              <span className="font-mono text-[#D97706]">{item.permitNumber}</span> · {item.operatorName || 'Operador'}
            </span>
            <span className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {act?.name || item.activityType} · {item.location} {item.area ? `(${item.area})` : ''} · Vigía: {item.fireWatchName || '—'}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Fecha / Horario',
      accessor: 'date',
      render: (item: HotWorkPermitData) => (
        <div className="flex flex-col font-mono">
          <span className="font-semibold text-xs text-[var(--color-text)]">{item.date}</span>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            {item.startTime}–{item.endTime} hs ({item.fireWatchPostCheckTime}m)
          </span>
        </div>
      ),
    },
    {
      header: 'Atmósfera',
      accessor: 'gasMeasurement',
      render: (item: HotWorkPermitData) => {
        const evalRes = evaluateHotWorkCompliance(item);
        return (
          <span
            className={`font-mono text-xs font-bold ${
              item.gasMeasurement?.required
                ? evalRes.atmosphereSafe
                  ? 'text-[#16A34A]'
                  : 'text-[#DC2626]'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            {item.gasMeasurement?.required
              ? `${evalRes.atmosphereSafe ? '✓' : '✗'} ${item.gasMeasurement.lelPercent}% LEL`
              : 'No requerida'}
          </span>
        );
      },
    },
    {
      header: 'Estado',
      accessor: 'status',
      render: (item: HotWorkPermitData) => (
        <span
          className={`inline-flex px-2.5 py-0.5 rounded-md border font-mono text-[10px] font-bold uppercase ${
            item.status === 'active'
              ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
              : item.status === 'completed'
              ? 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
              : 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
          }`}
        >
          {item.status === 'active' ? 'ACTIVO' : item.status === 'completed' ? 'FINALIZADO' : item.status}
        </span>
      ),
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: HotWorkPermitData) => {
        const evalRes = evaluateHotWorkCompliance(item);
        return (
          <div className="flex items-center gap-1.5 justify-end">
            {evalRes.needsCapa && (
              <button
                type="button"
                onClick={() => handleCreateCapa(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer transition-colors"
              >
                <ShieldAlert size={13} /> CAPA
              </button>
            )}
            {item.status === 'active' && (
              <button
                type="button"
                onClick={() => handleCompletePermit(item.id)}
                title="Cerrar permiso tras guardia post-trabajo"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#16A34A]/10 hover:bg-[#16A34A]/20 text-[#16A34A] border border-[#16A34A]/30 text-xs font-bold cursor-pointer transition-colors"
              >
                <CheckCircle2 size={13} /> Cerrar
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewItem(item)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Eye size={13} /> Ver PDF
            </button>
            <TableActions
              actions={[
                {
                  id: 'print',
                  label: 'Imprimir PDF directo',
                  icon: <Printer size={14} />,
                  onClick: () => handleDirectPrint(item),
                },
                {
                  id: 'edit',
                  label: 'Editar permiso',
                  icon: <Edit3 size={14} />,
                  onClick: () => navigate('/hot-work/new', { state: { editData: item } }),
                },
                {
                  id: 'share',
                  label: 'Compartir / Exportar',
                  icon: <Share2 size={14} />,
                  onClick: () => requirePro(() => setShareItem(item)),
                },
                {
                  id: 'delete',
                  label: 'Eliminar permiso',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onClick: () => setDeleteId(item.id),
                },
              ]}
            />
          </div>
        );
      },
    },
  ];

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title="Trabajo en Caliente"
          subtitle="Control de riesgos de incendio, corte y soldadura · NFPA 51B y Dec. 351/79 Cap. 18"
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportToCsv}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <FileSpreadsheet size={15} /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => navigate('/hot-work/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} /> Nuevo Permiso en Caliente
              </button>
            </div>
          }
        />

        {/* KPIs Industrial Técnico */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total</span>
              <Flame size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{metrics.total}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Permisos registrados</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('active')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'active'
                ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30'
                : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Activos</span>
              <CheckCircle2 size={15} className="text-[#16A34A]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#16A34A]">{metrics.active}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">En curso con fuego</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('gas')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'gas'
                ? 'border-[#D97706] ring-1 ring-[#D97706]/30'
                : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Control LEL</span>
              <ShieldAlert size={15} className="text-[#D97706]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#D97706]">{metrics.gasRequired}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Explosímetro exigido</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('completed')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'completed'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Finalizados</span>
              <CheckSquare size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{metrics.completed}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Concluidos c/ vigía</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('alerts')}
            className={`col-span-2 md:col-span-1 text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'alerts'
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30'
                : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Desvíos NFPA</span>
              <XCircle size={15} className="text-[#DC2626]" />
            </div>
            <div className={`font-mono text-2xl font-bold ${metrics.alerts > 0 ? 'text-[#DC2626]' : 'text-[var(--color-text)]'}`}>
              {metrics.alerts}
            </div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Requiere acción</span>
          </button>
        </div>

        {/* Filtros y Buscador */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 text-xs">
              {[
                { id: 'all', label: `Todos (${metrics.total})` },
                { id: 'active', label: `Activos (${metrics.active})` },
                { id: 'gas', label: `Con LEL (${metrics.gasRequired})` },
                { id: 'completed', label: `Finalizados (${metrics.completed})` },
                { id: 'alerts', label: `Desvíos (${metrics.alerts})` },
              ].map((tab) => {
                const isSelected = filterStatus === tab.id;
                const isAlert = tab.id === 'alerts';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id)}
                    className={`px-3.5 py-2 rounded-md border font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      isSelected
                        ? isAlert
                          ? 'bg-[#DC2626] text-white border-[#DC2626]'
                          : 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                        : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative md:w-72">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar por N°, lugar, operador o tarea..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs text-[var(--color-text)] focus:border-[#F59E0B] outline-none transition-colors"
              />
            </div>
          </div>

          {/* Vista Móvil en Tarjetas vs DataTable Desktop */}
          {isMobile ? (
            <div className="space-y-3">
              {filteredPermits.length === 0 ? (
                <div className="p-8 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-center space-y-3">
                  <div className="text-xs font-semibold text-[var(--color-text-muted)]">
                    No hay permisos de trabajo en caliente cargados para este filtro.
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/hot-work/new')}
                    className="px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} /> Nuevo Permiso en Caliente
                  </button>
                </div>
              ) : (
                filteredPermits.map((item) => {
                  const evalRes = evaluateHotWorkCompliance(item);
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="m-0 text-sm font-bold text-[var(--color-text)] truncate">
                            <span className="font-mono text-[#D97706]">{item.permitNumber}</span> · {item.operatorName}
                          </h3>
                          <p className="m-0 text-xs text-[var(--color-text-muted)] truncate">
                            {item.location} {item.area ? `· ${item.area}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold uppercase ${
                            item.status === 'active'
                              ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                              : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                          }`}
                        >
                          {item.status === 'active' ? 'ACTIVO' : 'FINALIZADO'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--color-text-muted)] bg-[var(--color-background)] p-2.5 rounded-md border border-[var(--color-border)]">
                        <span>{item.date} ({item.startTime}–{item.endTime})</span>
                        <span>Vigía: <strong className="text-[var(--color-text)]">{item.fireWatchName}</strong></span>
                        <span className={evalRes.atmosphereSafe ? 'text-[#16A34A] font-bold' : 'text-[#DC2626] font-bold'}>
                          {item.gasMeasurement?.required ? `${item.gasMeasurement.lelPercent}% LEL` : 'Sin LEL'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {evalRes.needsCapa && (
                            <button
                              type="button"
                              onClick={() => handleCreateCapa(item)}
                              className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <ShieldAlert size={12} /> CAPA
                            </button>
                          )}
                          {item.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => handleCompletePermit(item.id)}
                              className="px-2.5 py-1.5 rounded-md bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/30 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <CheckCircle2 size={12} /> Cerrar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye size={12} /> Ver PDF
                          </button>
                        </div>
                        <TableActions
                          actions={[
                            { id: 'print', label: 'Imprimir PDF', icon: <Printer size={14} />, onClick: () => handleDirectPrint(item) },
                            { id: 'edit', label: 'Editar', icon: <Edit3 size={14} />, onClick: () => navigate('/hot-work/new', { state: { editData: item } }) },
                            { id: 'share', label: 'Compartir', icon: <Share2 size={14} />, onClick: () => requirePro(() => setShareItem(item)) },
                            { id: 'delete', label: 'Eliminar', icon: <Trash2 size={14} />, danger: true, onClick: () => setDeleteId(item.id) },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <DataTable
              data={filteredPermits}
              columns={columns}
              hideHeader={true}
              emptyMessage="No hay permisos de trabajo en caliente cargados."
              emptyIcon={<Flame size={44} className="text-[#F59E0B]" />}
            />
          )}
        </div>
      </div>

      {/* Modal de Previsualización A4 */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#0B0D10]/85 backdrop-blur-sm">
          <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#0B0D10] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0B0D10] select-none gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-[#F59E0B]/15 text-[#F59E0B] rounded-md border border-[#F59E0B]/30 shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white leading-tight truncate m-0">
                    Vista Previa A4 · Permiso {previewItem.permitNumber}
                  </h2>
                  <p className="text-[11px] font-mono text-slate-400 truncate m-0">
                    {previewItem.operatorName} · {previewItem.location} · NFPA 51B
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    requirePro(() =>
                      printElementAsDocument(
                        'hot-work-table-preview',
                        `Permiso_Trabajo_Caliente_${previewItem.permitNumber}`,
                        false
                      )
                    )
                  }
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-md transition-colors cursor-pointer"
                >
                  <Printer size={15} /> <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="px-3 py-2 text-xs font-semibold text-slate-200 bg-[#161B22] hover:bg-[#1F2630] border border-slate-700 rounded-md transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#11151C]">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-md shadow-2xl overflow-hidden border border-slate-300">
                <HotWorkPdf data={buildPdfData(previewItem)} customId="hot-work-table-preview" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Offscreen Direct Print */}
      <div className="ats-pdf-offscreen" aria-hidden="true">
        {directPrintItem && (
          <HotWorkPdf data={buildPdfData(directPrintItem)} customId="hot-work-direct-print" />
        )}
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={!!shareItem}
        open={!!shareItem}
        onClose={() => setShareItem(null)}
        elementIdToPrint="hot-work-share-print"
        title={`Permiso Trabajo en Caliente ${shareItem?.permitNumber || ''}`}
        text={shareItem ? `🔥 Permiso en Caliente ${shareItem.permitNumber} · ${shareItem.location}` : ''}
        rawMessage={shareItem ? `🔥 Permiso Trabajo en Caliente ${shareItem.permitNumber}\n📍 Sector: ${shareItem.location} - ${shareItem.area}\n👷 Operador: ${shareItem.operatorName}` : ''}
        fileName={`Permiso_Trabajo_Caliente_${shareItem?.permitNumber || 'PDF'}.pdf`}
      />

      <div className="ats-pdf-offscreen" aria-hidden="true">
        {shareItem && <HotWorkPdf data={buildPdfData(shareItem)} customId="hot-work-share-print" />}
      </div>

      <ConfirmModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="¿Eliminar Permiso en Caliente?"
        message="Esta acción eliminará el registro de trabajo en caliente y no se puede deshacer."
        iconEmoji="🔥"
      />
    </AnimatedPage>
  );
}
