import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Pickaxe, Plus, Search, Calendar, FileText, Download,
  Trash2, AlertTriangle, CheckCircle2, Clock, Ruler, ShieldAlert,
  FileSpreadsheet, Eye, X, ShieldCheck, Layers, MapPin, Loader2,
  Pencil, Copy, PauseCircle, PlayCircle
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ExcavationPdf from '../components/ExcavationPdf';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { ExcavationPermitData, SOIL_TYPES_INFO } from '../data/excavationData';
import {
  getShoringLabel,
  EXCAVATION_STATUS_LABELS,
  formatExcavationDateAr,
  cloneExcavationPermitForNextDay,
  buildExcavationCapaPayload,
  hasExcavationSafetyAlert,
  formatExcavationCsv
} from '../utils/excavationHelpers';
import toast from 'react-hot-toast';

export default function ExcavationSafetyManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [permits, setPermits] = useState<ExcavationPermitData[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewPermit, setViewPermit] = useState<ExcavationPermitData | null>(null);
  const [printPermit, setPrintPermit] = useState<ExcavationPermitData | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    const load = () => {
      const raw = localStorage.getItem('excavation_permits_db');
      if (raw) {
        try {
          setPermits(JSON.parse(raw));
        } catch (e) {
          console.error('Error loading excavation permits', e);
        }
      } else {
        setPermits([]);
      }
    };
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, [syncPulse]);

  const companyPermits = useMemo(() => {
    if (!activeCompany) return permits;
    const compName = (activeCompany.name || '').trim().toLowerCase();
    return permits.filter((p) => {
      if (p.companyId) return p.companyId === activeCompany.id;
      const pName = (p.companyName || p.projectOrSite || '').toLowerCase();
      return !pName || !compName || pName.includes(compName);
    });
  }, [permits, activeCompany]);

  // Métricas para las 4 KPI cards (filtradas por empresa activa)
  const metrics = useMemo(() => {
    const total = companyPermits.length;
    const active = companyPermits.filter(p => p.status === 'active').length;
    const deep = companyPermits.filter(p => p.depthMeters > 1.20).length;
    const completed = companyPermits.filter(p => p.status === 'completed').length;

    return { total, active, deep, completed };
  }, [companyPermits]);

  const filteredPermits = useMemo(() => {
    return companyPermits.filter(p => {
      if (filterStatus === 'deep') {
        if (p.depthMeters <= 1.20) return false;
      } else if (filterStatus !== 'all') {
        if (p.status !== filterStatus) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          (p.permitNumber || '').toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q) ||
          (p.projectOrSite || '').toLowerCase().includes(q) ||
          (p.competentPersonName || '').toLowerCase().includes(q) ||
          (p.supervisorName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companyPermits, filterStatus, searchTerm]);

  const persistPermits = (updated: ExcavationPermitData[]) => {
    setPermits(updated);
    localStorage.setItem('excavation_permits_db', JSON.stringify(updated));
    syncCollection('excavation_permits_db', updated);
  };

  const handleDelete = () => {
    if (!deleteId) return;
    persistPermits(permits.filter(p => p.id !== deleteId));
    setDeleteId(null);
    toast.success('Permiso de excavación eliminado');
  };

  const updatePermitStatus = (permit: ExcavationPermitData, nextStatus: ExcavationPermitData['status']) => {
    const updated = permits.map(p => (p.id === permit.id ? { ...p, status: nextStatus } : p));
    persistPermits(updated);
    if (viewPermit?.id === permit.id) {
      setViewPermit({ ...permit, status: nextStatus });
    }
    const label = EXCAVATION_STATUS_LABELS[nextStatus] || nextStatus;
    toast.success(`Permiso ${permit.permitNumber} marcado como ${label}`);
  };

  const handleClone = (permit: ExcavationPermitData) => {
    const cloned = cloneExcavationPermitForNextDay(permit);
    navigate('/excavations/new', { state: { cloneData: cloned } });
    toast.success('Permiso clonado para nueva jornada (re-verificar controles diarios)');
  };

  const handleCreateCapa = (permit: ExcavationPermitData) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildExcavationCapaPayload(permit, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('CAPA creada por desvío en Excavaciones y Zanjas');
  };

  const exportToCsv = () => {
    if (companyPermits.length === 0) {
      toast.error('No hay permisos de excavación para exportar.');
      return;
    }

    const csvContent = formatExcavationCsv(companyPermits);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Permisos_Excavacion_Dec911_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast.success('Padrón de permisos de excavación exportado en CSV.');
  };

  const handleDownloadPdf = (permit: ExcavationPermitData) => {
    setIsPrinting(true);
    setPrintPermit(permit);
    const toastId = toast.loading('Generando archivo PDF A4...');

    setTimeout(async () => {
      try {
        const blob = await generatePdfBlob('pdf-sheet-manager-excavation');
        toast.dismiss(toastId);
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir A4.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Permiso_Excavacion_${permit.permitNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.success('PDF descargado correctamente');
      } catch (e) {
        console.error(e);
        toast.dismiss(toastId);
        toast.error('Error al generar el PDF del permiso');
      } finally {
        setIsPrinting(false);
      }
    }, 250);
  };

  const handlePrint = (permit: ExcavationPermitData) => {
    setIsPrinting(true);
    setPrintPermit(permit);
    const toastId = toast.loading('Preparando impresión del Permiso Oficial...');

    setTimeout(async () => {
      try {
        await printElementAsDocument('pdf-sheet-manager-excavation', `Permiso_Excavacion_${permit.permitNumber}`, false);
        toast.dismiss(toastId);
        toast.success('Documento enviado a impresión');
      } catch (e) {
        console.error(e);
        toast.dismiss(toastId);
        toast.error('Error al generar la impresión del permiso');
      } finally {
        setIsPrinting(false);
      }
    }, 250);
  };

  return (
    <AnimatedPage>
      <div className="container pb-[5.5rem] min-h-[100vh] flex flex-col" style={{ paddingTop: '6.25rem' }}>
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Excavaciones y Zanjas' }
          ]}
          title="Seguridad en Excavaciones y Zanjas"
          subtitle="Habilitación geotécnica, taludes y entibados reglamentarios · Dec. 911/96 y Res. SRT 550/11"
          action={
            <button
              type="button"
              onClick={() => navigate('/excavations/new')}
              style={{
                background: '#F59E0B',
                color: '#0B0D10',
                border: '1px solid #D97706',
                padding: '9px 16px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0,
                whiteSpace: 'nowrap'
              }}
            >
              <Plus size={16} />
              <span>Nuevo Permiso</span>
            </button>
          }
        />

        {/* 4 Tarjetas KPI Uniformes */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(
            [
              {
                key: 'all',
                label: 'Total Permisos',
                value: metrics.total,
                desc: 'Zanjas registradas',
                dot: '#64748B',
                numColor: 'var(--color-text)',
                icon: <Layers size={15} style={{ color: 'var(--color-text-muted)' }} />
              },
              {
                key: 'active',
                label: 'Permisos Activos',
                value: metrics.active,
                desc: 'Trabajos en curso',
                dot: '#16A34A',
                numColor: '#16A34A',
                icon: <CheckCircle2 size={15} style={{ color: 'var(--color-text-muted)' }} />
              },
              {
                key: 'deep',
                label: 'Profundas (>1.20m)',
                value: metrics.deep,
                desc: 'Entibado reglamentario',
                dot: '#F59E0B',
                numColor: '#D97706',
                icon: <Ruler size={15} style={{ color: 'var(--color-text-muted)' }} />
              },
              {
                key: 'completed',
                label: 'Finalizados',
                value: metrics.completed,
                desc: 'Tapadas y concluidas',
                dot: '#64748B',
                numColor: 'var(--color-text)',
                icon: <Clock size={15} style={{ color: 'var(--color-text-muted)' }} />
              }
            ] as const
          ).map((kpi) => {
            const isActive = filterStatus === kpi.key;
            return (
              <button
                key={kpi.key}
                type="button"
                onClick={() => setFilterStatus(kpi.key)}
                className="text-left p-3.5 rounded-lg transition-colors cursor-pointer"
                style={{
                  background: 'var(--color-surface)',
                  border: isActive ? '1.5px solid #F59E0B' : '1px solid var(--color-border)',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
                    {kpi.label}
                  </span>
                  {kpi.icon}
                </div>
                <div className="text-2xl font-extrabold leading-tight tabular-nums" style={{ color: kpi.numColor }}>
                  {kpi.value}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">{kpi.desc}</span>
              </button>
            );
          })}
        </div>

        {/* Toolbar de Búsqueda y Exportación */}
        <div className="mt-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md h-[36px]">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar por N°, lugar, obra o persona..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                style={{
                  paddingLeft: '2.25rem',
                  paddingRight: '0.75rem',
                  height: '36px',
                  width: '100%',
                  boxSizing: 'border-box',
                  outline: 'none',
                  marginBottom: 0,
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text)',
                  borderRadius: '6px'
                }}
                className="text-xs font-medium"
              />
            </div>

            <button
              type="button"
              onClick={exportToCsv}
              title="Exportar listado de permisos de excavación en CSV"
              style={{
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '7px 12px',
                fontSize: '12px',
                fontWeight: 600,
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                height: '36px',
                boxShadow: 'none',
                minHeight: 'unset',
                marginBottom: 0
              }}
            >
              <FileSpreadsheet size={14} />
              <span>Exportar CSV</span>
            </button>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {[
              { id: 'all', label: `Todos (${metrics.total})` },
              { id: 'active', label: `Activos (${metrics.active})` },
              { id: 'deep', label: `Profundas >1.20m (${metrics.deep})` },
              { id: 'completed', label: `Finalizados (${metrics.completed})` }
            ].map((tab) => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  style={{
                    backgroundColor: active ? '#F59E0B' : 'var(--color-surface)',
                    color: active ? '#0B0D10' : 'var(--color-text-muted)',
                    border: active ? '1px solid #D97706' : '1px solid var(--color-border)',
                    padding: '6px 11px',
                    borderRadius: '6px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    minHeight: 'unset',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Listado de Permisos */}
          {filteredPermits.length === 0 ? (
            <div
              className="rounded-lg p-8 text-center"
              style={{ background: 'var(--color-surface)', border: '1px dashed var(--color-border)' }}
            >
              <EmptyStateIllustrated
                title="No hay permisos de excavación registrados"
                description="Habilita nuevas excavaciones y zanjas verificando pendientes seguras, presencia de interferencias enterradas y sistemas de entibado reglamentario."
                actionLabel="Nuevo Permiso Excavación"
                onAction={() => navigate('/excavations/new')}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPermits.map(permit => {
                const soil = SOIL_TYPES_INFO[permit.soilType];
                const isDeep = permit.depthMeters > 1.20;
                const statusStyle =
                  permit.status === 'active'
                    ? { bg: 'rgba(22, 163, 74, 0.1)', color: '#16A34A', border: '1px solid rgba(22, 163, 74, 0.3)' }
                    : permit.status === 'suspended'
                    ? { bg: 'rgba(220, 38, 38, 0.1)', color: '#DC2626', border: '1px solid rgba(220, 38, 38, 0.3)' }
                    : { bg: 'var(--color-background)', color: 'var(--color-text-muted)', border: '1px solid var(--color-border)' };

                return (
                  <div
                    key={permit.id}
                    className="rounded-lg p-4 flex flex-col justify-between"
                    style={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="p-2 rounded-md shrink-0"
                            style={{
                              background: 'var(--color-background)',
                              border: '1px solid var(--color-border)',
                              color: 'var(--color-text-muted)'
                            }}
                          >
                            <Pickaxe size={18} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-bold text-[var(--color-text)] text-sm m-0 font-mono">
                              {permit.permitNumber}
                            </h3>
                            <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5 truncate max-w-[160px]">
                              {permit.location}
                            </p>
                          </div>
                        </div>
                        <span
                          className="text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase tracking-wider shrink-0"
                          style={{ background: statusStyle.bg, color: statusStyle.color, border: statusStyle.border }}
                        >
                          {EXCAVATION_STATUS_LABELS[permit.status] || permit.status}
                        </span>
                      </div>

                      <div className="mt-3.5 space-y-1.5 text-xs text-[var(--color-text-muted)]">
                        <div className="flex items-center gap-2">
                          <Ruler size={13} className="shrink-0" />
                          <span>Profundidad: <strong className="text-[var(--color-text)] font-mono">{permit.depthMeters} m</strong> ({permit.widthMeters}m x {permit.lengthMeters}m)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <ShieldAlert size={13} className="shrink-0" />
                          <span>Suelo: <strong className="text-[var(--color-text)]">Tipo {permit.soilType}</strong> (Talud máx: {soil?.maxSlope})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar size={13} className="shrink-0" />
                          <span>Habilitado: {permit.competentPersonName} ({formatExcavationDateAr(permit.date)})</span>
                        </div>
                      </div>

                      <div
                        className="mt-3.5 pt-3 flex items-center justify-between text-xs gap-2"
                        style={{ borderTop: '1px solid var(--color-border)' }}
                      >
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                          style={
                            isDeep
                              ? { background: 'rgba(245, 158, 11, 0.12)', color: '#D97706', border: '1px solid rgba(245, 158, 11, 0.35)' }
                              : { background: 'var(--color-background)', color: 'var(--color-text-muted)', border: '1px solid var(--color-border)' }
                          }
                        >
                          {isDeep ? 'Entibado (>1.2m)' : 'Superficial'}
                        </span>
                        <span className="text-[var(--color-text-muted)] text-[11px] font-medium truncate" title={getShoringLabel(permit.shoringType)}>
                          {getShoringLabel(permit.shoringType)}
                        </span>
                      </div>
                    </div>

                    {/* Acciones Monocromáticas Sobrias */}
                    <div
                      className="mt-4 pt-3 flex justify-end items-center gap-1 flex-wrap"
                      style={{ borderTop: '1px solid var(--color-border)' }}
                    >
                      {permit.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => updatePermitStatus(permit, 'completed')}
                            title="Finalizar y cerrar excavación"
                            style={{ background: 'var(--color-background)', color: '#16A34A', border: '1px solid var(--color-border)', padding: '5px 8px', fontSize: '11px', fontWeight: 600, borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                          >
                            <CheckCircle2 size={13} /> Finalizar
                          </button>
                          <button
                            type="button"
                            onClick={() => updatePermitStatus(permit, 'suspended')}
                            title="Suspender por lluvia o inestabilidad"
                            style={{ background: 'var(--color-background)', color: '#D97706', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                          >
                            <PauseCircle size={13} />
                          </button>
                        </>
                      )}
                      {permit.status === 'suspended' && (
                        <button
                          type="button"
                          onClick={() => updatePermitStatus(permit, 'active')}
                          title="Reactivar permiso"
                          style={{ background: 'var(--color-background)', color: '#16A34A', border: '1px solid var(--color-border)', padding: '5px 8px', fontSize: '11px', fontWeight: 600, borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                        >
                          <PlayCircle size={13} /> Reactivar
                        </button>
                      )}
                      {hasExcavationSafetyAlert(permit) && (
                        <button
                          type="button"
                          onClick={() => handleCreateCapa(permit)}
                          title="Crear CAPA por incumplimiento o suspensión"
                          style={{ background: 'rgba(220, 38, 38, 0.08)', color: '#DC2626', border: '1px solid rgba(220, 38, 38, 0.3)', padding: '5px 7px', fontSize: '10px', fontWeight: 700, borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                        >
                          <ShieldAlert size={13} /> CAPA
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewPermit(permit)}
                        title="Ver detalles"
                        style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(permit)}
                        disabled={isPrinting}
                        title="Descargar PDF A4"
                        style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: isPrinting ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0, opacity: isPrinting ? 0.6 : 1 }}
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrint(permit)}
                        disabled={isPrinting}
                        title="Imprimir Permiso A4"
                        style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: isPrinting ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0, opacity: isPrinting ? 0.6 : 1 }}
                      >
                        {isPrinting ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/excavations/new', { state: { editData: permit } })}
                        title="Editar Permiso"
                        style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClone(permit)}
                        title="Clonar para nueva jornada"
                        style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteId(permit.id)}
                        title="Eliminar Permiso"
                        style={{ background: 'var(--color-background)', color: '#DC2626', border: '1px solid var(--color-border)', padding: '5px', borderRadius: '5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', minHeight: 'unset', boxShadow: 'none', marginBottom: 0 }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal de Detalle / Ver Permiso de Excavación */}
        {viewPermit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
            style={{ backgroundColor: 'rgba(11, 13, 16, 0.72)' }}
          >
            <div
              className="rounded-lg max-w-2xl w-full p-5 sm:p-6 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div
                className="flex items-center justify-between pb-3"
                style={{ borderBottom: '1px solid var(--color-border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="p-2 rounded-md"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  >
                    <Pickaxe size={18} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-[var(--color-text)] m-0 font-mono">
                      Permiso: {viewPermit.permitNumber}
                    </h3>
                    <span className="text-xs text-[var(--color-text-muted)] font-mono">
                      {viewPermit.location} · Fecha: {formatExcavationDateAr(viewPermit.date)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewPermit(null)}
                  style={{
                    padding: 0,
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { label: 'Profundidad', value: `${viewPermit.depthMeters} metros`, accent: true },
                  { label: 'Tipo de Suelo', value: `Tipo ${viewPermit.soilType}` },
                  { label: 'Entibado', value: getShoringLabel(viewPermit.shoringType) },
                  { label: 'Persona Competente', value: viewPermit.competentPersonName },
                  { label: 'Supervisor', value: viewPermit.supervisorName },
                  { label: 'Estado', value: EXCAVATION_STATUS_LABELS[viewPermit.status] || viewPermit.status.toUpperCase() }
                ].map((info) => (
                  <div
                    key={info.label}
                    className="p-3 rounded-md"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                  >
                    <span className="text-[var(--color-text-muted)] block text-[10px] font-mono uppercase font-bold">{info.label}</span>
                    <span className={`text-xs font-bold truncate block mt-0.5 ${info.accent ? 'text-[#D97706] font-mono' : 'text-[var(--color-text)]'}`}>
                      {info.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Checklist */}
              <div
                className="p-4 rounded-md space-y-2"
                style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
              >
                <span className="text-[11px] font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck size={15} style={{ color: 'var(--color-text-muted)' }} />
                  Controles de Seguridad (Dec. 911/96)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--color-text)] pt-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: viewPermit.checklist?.utilitiesLocated ? '#16A34A' : '#DC2626' }} />
                    <span>Interferencias sondeadas</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: viewPermit.checklist?.spoilDistance1m ? '#16A34A' : '#DC2626' }} />
                    <span>Acopio tierra &gt; 1m del borde</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: viewPermit.checklist?.safeAccessLadders7m ? '#16A34A' : '#DC2626' }} />
                    <span>Escaleras cada 7.5m</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: viewPermit.checklist?.perimeterBarricades ? '#16A34A' : '#DC2626' }} />
                    <span>Vallado perimetral</span>
                  </div>
                </div>
              </div>

              {/* Botones del Modal */}
              <div
                className="flex items-center justify-end gap-2 pt-3 flex-wrap"
                style={{ borderTop: '1px solid var(--color-border)' }}
              >
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(viewPermit)}
                  disabled={isPrinting}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    padding: '8px 14px',
                    fontSize: '12px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    cursor: isPrinting ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    minHeight: 'unset',
                    boxShadow: 'none',
                    marginBottom: 0,
                    opacity: isPrinting ? 0.6 : 1
                  }}
                >
                  <Download size={14} />
                  <span>Descargar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrint(viewPermit)}
                  disabled={isPrinting}
                  style={{
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    padding: '8px 14px',
                    fontSize: '12px',
                    fontWeight: 700,
                    borderRadius: '6px',
                    cursor: isPrinting ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    minHeight: 'unset',
                    boxShadow: 'none',
                    marginBottom: 0,
                    opacity: isPrinting ? 0.6 : 1
                  }}
                >
                  {isPrinting ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                  <span>Imprimir A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewPermit(null)}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    padding: '8px 14px',
                    fontSize: '12px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    cursor: 'pointer',
                    minHeight: 'unset',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Componente PDF fuera de pantalla para impresión A4 de alta fidelidad */}
        {printPermit && (
          <div className="ats-pdf-offscreen" id="pdf-manager-excavation">
            <ExcavationPdf data={printPermit} customId="pdf-sheet-manager-excavation" />
          </div>
        )}

        {/* Modal de confirmación de eliminación */}
        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Permiso de Excavación"
          message="¿Estás seguro de que deseas eliminar este registro de permiso de excavación? Esta acción no se puede deshacer."
          confirmText="Sí, eliminar"
          cancelText="Cancelar"
          type="danger"
          onConfirm={handleDelete}
          onClose={() => setDeleteId(null)}
        />
      </div>
    </AnimatedPage>
  );
}
