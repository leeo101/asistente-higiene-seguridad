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
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import { DataTable } from '../components/DataTable';
import HotWorkPdf from '../components/HotWorkPdf';
import ShareModal from '../components/ShareModal';
import { HotWorkPermitData, HOT_WORK_ACTIVITIES } from '../data/hotWorkData';
import toast from 'react-hot-toast';

export default function HotWorkPermit(): React.ReactElement | null {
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
    URL.revokeObjectURL(url);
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
            <span className="font-black text-[13px] text-slate-900 dark:text-white">
              {act?.icon || '🔥'} {item.permitNumber} · {item.operatorName || 'Operador'}
            </span>
            <span className="font-semibold text-[11px] text-slate-500 dark:text-slate-400">
              📍 {item.location} {item.area ? `(${item.area})` : ''} · Vigía: {item.fireWatchName || '—'}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Fecha / Horario',
      accessor: 'date',
      render: (item: HotWorkPermitData) => (
        <div className="flex flex-col">
          <span className="font-extrabold text-xs text-slate-800 dark:text-slate-200">{item.date}</span>
          <span className="text-[11px] text-slate-500">
            {item.startTime} – {item.endTime} hs ({item.fireWatchPostCheckTime}m)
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
            className={`text-[11px] font-black ${
              evalRes.atmosphereSafe
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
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
          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
            item.status === 'active'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
              : item.status === 'completed'
              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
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
          <div className="flex items-center gap-1.5 flex-wrap">
            {evalRes.needsCapa && (
              <button
                onClick={() => handleCreateCapa(item)}
                style={{ padding: '4px 8px', minHeight: 'unset' }}
                className="rounded-md bg-rose-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
              >
                <ShieldAlert size={12} /> CAPA
              </button>
            )}
            {item.status === 'active' && (
              <button
                onClick={() => handleCompletePermit(item.id)}
                title="Cerrar permiso tras guardia post-trabajo"
                style={{ padding: '4px 8px', minHeight: 'unset' }}
                className="rounded-md bg-emerald-700 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
              >
                <CheckCircle2 size={12} /> Cerrar
              </button>
            )}
            <button
              onClick={() => setPreviewItem(item)}
              style={{ padding: '4px 8px', minHeight: 'unset' }}
              className="rounded-md bg-sky-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Eye size={12} /> Previa
            </button>
            <button
              onClick={() => handleDirectPrint(item)}
              style={{ padding: '4px 8px', minHeight: 'unset' }}
              className="rounded-md bg-teal-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Printer size={12} /> PDF
            </button>
            <button
              onClick={() => navigate('/hot-work/new', { state: { editData: item } })}
              style={{ padding: '4px 8px', minHeight: 'unset' }}
              className="rounded-md bg-amber-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Edit3 size={12} /> Editar
            </button>
            <button
              onClick={() => requirePro(() => setShareItem(item))}
              style={{ padding: '4px 8px', minHeight: 'unset' }}
              className="rounded-md bg-emerald-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Share2 size={12} />
            </button>
            <button
              onClick={() => setDeleteId(item.id)}
              style={{ padding: '4px 8px', minHeight: 'unset' }}
              className="rounded-md bg-red-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 size={12} />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        <PremiumHeader
          title="Trabajo en Caliente"
          subtitle="Control de riesgos de incendio, corte y soldadura • NFPA 51B & Dec. 351/79 Cap. 18"
          icon={<Flame size={36} color="#ffffff" />}
          logoSrc="/logos/trabajo-en-caliente.png"
        />

        {/* 5 Tarjetas KPI clicables — Estilo Aptitudes Médicas */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
          <div
            onClick={() => setFilterStatus('all')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 shadow-md'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-blue-400'
            }`}
          >
            <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total</span>
              <Flame size={18} />
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.total}</div>
            <span className="text-[11px] text-slate-500">Permisos registrados</span>
          </div>

          <div
            onClick={() => setFilterStatus('active')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterStatus === 'active'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-md'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400'
            }`}
          >
            <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider">Activos</span>
              <CheckCircle2 size={18} />
            </div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{metrics.active}</div>
            <span className="text-[11px] text-slate-500">En curso con fuego</span>
          </div>

          <div
            onClick={() => setFilterStatus('gas')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterStatus === 'gas'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 shadow-md'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-amber-400'
            }`}
          >
            <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider">Control LEL</span>
              <ShieldAlert size={18} />
            </div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{metrics.gasRequired}</div>
            <span className="text-[11px] text-slate-500">Explosímetro exigido</span>
          </div>

          <div
            onClick={() => setFilterStatus('completed')}
            className={`p-4 rounded-2xl border transition-all cursor-pointer ${
              filterStatus === 'completed'
                ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500 shadow-md'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-purple-400'
            }`}
          >
            <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider">Finalizados</span>
              <CheckSquare size={18} />
            </div>
            <div className="text-2xl font-black text-purple-600 dark:text-purple-400">{metrics.completed}</div>
            <span className="text-[11px] text-slate-500">Concluidos c/ vigía</span>
          </div>

          <div
            onClick={() => setFilterStatus('alerts')}
            className={`col-span-2 md:col-span-1 p-4 rounded-2xl border transition-all cursor-pointer ${
              filterStatus === 'alerts'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-md'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-rose-400'
            }`}
          >
            <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider">Desvíos NFPA</span>
              <XCircle size={18} />
            </div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{metrics.alerts}</div>
            <span className="text-[11px] text-slate-500">Requiere acción</span>
          </div>
        </div>

        {/* Buscador, Acciones, Filtros y Tabla / Tarjetas */}
        <div className="mt-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                size={16}
                className="text-slate-400 pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar por N°, lugar, operador o tarea..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', marginBottom: 0 }}
                className="w-full py-2 pr-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white shadow-xs focus:border-blue-500 outline-none transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportToCsv}
                style={{ padding: '8px 12px', minHeight: 'unset' }}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet size={14} /> CSV
              </button>

              <button
                type="button"
                onClick={() => navigate('/hot-work/new')}
                style={{ padding: '8px 14px', minHeight: 'unset' }}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus size={14} /> Nuevo Permiso en Caliente
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            {[
              { id: 'all', label: `Todos (${metrics.total})`, activeCls: 'bg-blue-600 text-white border-blue-600' },
              { id: 'active', label: `Activos (${metrics.active})`, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
              { id: 'gas', label: `Con LEL (${metrics.gasRequired})`, activeCls: 'bg-amber-500 text-white border-amber-500' },
              { id: 'completed', label: `Finalizados (${metrics.completed})`, activeCls: 'bg-purple-600 text-white border-purple-600' },
              { id: 'alerts', label: `Desvíos (${metrics.alerts})`, activeCls: 'bg-rose-600 text-white border-rose-600' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                style={{ padding: '6px 12px', minHeight: 'unset' }}
                className={`rounded-lg border font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                  filterStatus === tab.id
                    ? tab.activeCls
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Vista Móvil en Tarjetas vs DataTable Desktop */}
          {isMobile ? (
            <div className="space-y-3">
              {filteredPermits.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                  <div className="text-xs font-bold text-slate-500">
                    No hay permisos de trabajo en caliente cargados para este filtro.
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/hot-work/new')}
                    style={{ padding: '8px 16px', minHeight: 'unset' }}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} /> Nuevo Permiso en Caliente
                  </button>
                </div>
              ) : (
                filteredPermits.map((item) => {
                  const evalRes = evaluateHotWorkCompliance(item);
                  const act = HOT_WORK_ACTIVITIES.find((a) => a.id === item.activityType);
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="m-0 text-sm font-black text-slate-900 dark:text-white truncate">
                            {act?.icon || '🔥'} {item.permitNumber} · {item.operatorName}
                          </h3>
                          <p className="m-0 text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                            📍 {item.location} {item.area ? `· ${item.area}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            item.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {item.status === 'active' ? 'ACTIVO' : 'FINALIZADO'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span>{item.date} ({item.startTime}–{item.endTime})</span>
                        <span>Vigía: <strong>{item.fireWatchName}</strong></span>
                        <span className={evalRes.atmosphereSafe ? 'text-emerald-600 font-black' : 'text-rose-600 font-black'}>
                          {item.gasMeasurement?.required ? `${item.gasMeasurement.lelPercent}% LEL` : 'Sin LEL'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {evalRes.needsCapa && (
                          <button
                            onClick={() => handleCreateCapa(item)}
                            style={{ padding: '5px 8px', minHeight: 'unset' }}
                            className="rounded-md bg-rose-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldAlert size={12} /> CAPA
                          </button>
                        )}
                        {item.status === 'active' && (
                          <button
                            onClick={() => handleCompletePermit(item.id)}
                            style={{ padding: '5px 8px', minHeight: 'unset' }}
                            className="rounded-md bg-emerald-700 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                          >
                            <CheckCircle2 size={12} /> Cerrar
                          </button>
                        )}
                        <button
                          onClick={() => setPreviewItem(item)}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-sky-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye size={12} /> Previa
                        </button>
                        <button
                          onClick={() => handleDirectPrint(item)}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-teal-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <Printer size={12} /> PDF
                        </button>
                        <button
                          onClick={() => navigate('/hot-work/new', { state: { editData: item } })}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-amber-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <Edit3 size={12} /> Editar
                        </button>
                        <button
                          onClick={() => requirePro(() => setShareItem(item))}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-emerald-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <Share2 size={12} />
                        </button>
                        <button
                          onClick={() => setDeleteId(item.id)}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-red-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="glass-card p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
              <DataTable
                data={filteredPermits}
                columns={columns}
                hideHeader={true}
                emptyMessage="No hay permisos de trabajo en caliente cargados."
                emptyIcon={<Flame size={48} />}
              />
            </div>
          )}
        </div>
      </div>

      {/* Modal de Previsualización A4 */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-700/80 bg-slate-800/90 select-none gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-lg font-bold text-white leading-tight truncate m-0">
                    Vista Previa A4 • Permiso {previewItem.permitNumber}
                  </h2>
                  <p className="text-xs text-slate-400 truncate m-0">
                    {previewItem.operatorName} • {previewItem.location} • NFPA 51B
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    requirePro(() =>
                      printElementAsDocument(
                        'hot-work-table-preview',
                        `Permiso_Trabajo_Caliente_${previewItem.permitNumber}`,
                        false
                      )
                    )
                  }
                  style={{ padding: '8px 14px', minHeight: 'unset' }}
                  className="flex items-center gap-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-lg transition-all cursor-pointer"
                >
                  <Printer size={16} /> <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  onClick={() => setPreviewItem(null)}
                  style={{ padding: 0, minHeight: 'unset' }}
                  className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-950/70">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                <HotWorkPdf data={buildPdfData(previewItem)} customId="hot-work-table-preview" />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span>NFPA 51B &amp; Dec. 351/79 Cap. 18 • Formato A4 Vertical</span>
              <button
                onClick={() => setPreviewItem(null)}
                style={{ padding: '6px 12px', minHeight: 'unset' }}
                className="text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Cerrar
              </button>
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
