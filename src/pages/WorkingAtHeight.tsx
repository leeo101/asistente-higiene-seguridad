import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  HardHat, AlertTriangle, Plus, Search,
  FileText, Eye, Edit3, Trash2, CheckCircle2, Printer,
  XCircle, Clock, User, Users, Calendar,
  Shield, ArrowDown, Ruler, Anchor, CheckSquare,
  BarChart3, AlertCircle, Activity, Layers, Share2, ArrowLeft, Download, Copy, ShieldAlert } from
'lucide-react';
import ShareModal from '../components/ShareModal';
import WorkingAtHeightPdf from '../components/WorkingAtHeightPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import { usePaywall } from '../hooks/usePaywall';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  HEIGHT_PERMITS_STORAGE_KEY,
  HEIGHT_PERMITS_LEGACY_KEY,
  getHeightLocalTodayIso,
  loadMergedHeightPermits,
  permitNeedsHeightCapa,
  filterHeightPermitsByCompany,
  buildHeightCapaPayload,
} from '../utils/workingAtHeightHelpers';
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import { DataTable } from '../components/DataTable';


// Límites según Resolución S.R.T. N° 61/2023, Decreto 911/96 y Norma IRAM 3626
const HEIGHT_LIMITS = {
  general: { min: 2.0, unit: 'm', name: 'Altura General (Dec. 911/96 & Res. SRT 61/23)' },
  construction: { min: 2.0, unit: 'm', name: 'Construcción (Dec. 911/96 Art. 54)' },
  scaffolding: { min: 2.0, unit: 'm', name: 'Andamios (Dec. 911/96)' },
  anchor: { min: 22.0, unit: 'kN', name: 'Anclaje Mínimo (IRAM 3626 - 22 kN / 5000 lbs)' },
  wind: { max: 35.0, unit: 'km/h', name: 'Límite Viento Operativo (Res. SRT 61/23)' }
};

// Tipos de trabajo en altura
const WORK_TYPES = [
{ id: 'scaffolding', name: 'Andamios', icon: '🏗️' },
{ id: 'ladder', name: 'Escalera', icon: '🪜' },
{ id: 'roof', name: 'Techos', icon: '🏠' },
{ id: 'platform', name: 'Plataforma', icon: '📦' },
{ id: 'lift', name: 'Elevador/Aerial', icon: '⬆️' },
{ id: 'structure', name: 'Estructura', icon: '🔩' },
{ id: 'edge', name: 'Borde', icon: '⬇️' },
{ id: 'opening', name: 'Abertura', icon: '⭕' },
{ id: 'other', name: 'Otro', icon: '📍' }];


// Equipamiento de protección contra caídas
const FALL_PROTECTION = [
{ id: 'harness', name: 'Arnés de Cuerpo', icon: '🦺', required: true },
{ id: 'lanyard', name: 'Cabo de Vida', icon: '🔗', required: true },
{ id: 'shock_absorber', name: 'Absorbedor Impacto', icon: '〰️', required: true },
{ id: 'anchor', name: 'Punto de Anclaje', icon: '🔩', required: true },
{ id: 'lifeline', name: 'Línea de Vida', icon: '➰', required: false },
{ id: 'retrieval', name: 'Sistema Rescate', icon: '🎣', required: false },
{ id: 'guardrail', name: 'Baranda', icon: '🚧', required: false },
{ id: 'net', name: 'Red de Seguridad', icon: '🕸️', required: false },
{ id: 'helmet', name: 'Casco con Barbiquejo', icon: '⛑️', required: true },
{ id: 'gloves', name: 'Guantes', icon: '🧤', required: true }];


// Factores de riesgo
const RISK_FACTORS = [
{ id: 'wind', name: 'Viento Fuerte', icon: '💨', threshold: '≥ 35 km/h' },
{ id: 'rain', name: 'Lluvia', icon: '🌧️', threshold: 'Superficie mojada' },
{ id: 'ice', name: 'Hielo/Nieve', icon: '❄️', threshold: 'Superficie resbaladiza' },
{ id: 'heat', name: 'Calor Extremo', icon: '🔥', threshold: '≥ 35°C' },
{ id: 'night', name: 'Trabajo Nocturno', icon: '🌙', threshold: 'Visibilidad reducida' },
{ id: 'fatigue', name: 'Fatiga', icon: '😴', threshold: 'Turno extendido' },
{ id: 'height', name: 'Altura Elevada', icon: '📏', threshold: '≥ 6 metros' },
{ id: 'unstable', name: 'Superficie Inestable', icon: '⚠️', threshold: 'Base irregular' }];


// Estados del permiso
const PERMIT_STATUS = {
  draft: { label: 'BORRADOR', color: '#6b7280', bg: '#f3f4f6' },
  pending: { label: 'PENDIENTE', color: '#f59e0b', bg: '#fffbeb' },
  active: { label: 'ACTIVO', color: '#16a34a', bg: '#f0fdf4' },
  suspended: { label: 'SUSPENDIDO', color: '#dc2626', bg: '#fef2f2' },
  completed: { label: 'COMPLETADO', color: '#3b82f6', bg: '#eff6ff' },
  expired: { label: 'EXPIRADO', color: '#9ca3af', bg: '#f9fafb' }
};

export default function WorkingAtHeight(): React.ReactElement | null {
  const { requirePro, isPro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const navigate = useNavigate();
  const [permits, setPermits] = useState<any[]>([]);
  const [activePermits, setActivePermits] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPermit, setSelectedPermit] = useState(null);
  const [activeTab, setActiveTab] = useState('permits');
  const [shareItem, setShareItem] = useState(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [directPrintItem, setDirectPrintItem] = useState<any>(null);

  const handleDirectPrint = (item: any) => {
    requirePro(() => {
      setDirectPrintItem(item);
      const docTitle = `PTSA_Altura_${String(item?.workerName || 'Operario').replace(/\s+/g, '_')}`;
      setTimeout(() => {
        printElementAsDocument('working-at-height-direct-print', docTitle, false);
      }, 150);
    });
  };

  const handlePreview = (item: any) => {
    setPreviewItem(item);
  };
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  const [newPermit, setNewPermit] = useState({
    id: '',
    workerName: '',
    workType: '',
    location: '',
    workDescription: '',
    height: '',
    duration: '',
    riskFactors: [],
    fallProtection: [],
    anchorPoints: [],
    rescuePlan: '',
    weatherCheck: false,
    equipmentCheck: false,
    training: false,
    supervisor: '',
    status: 'draft',
    validFrom: '',
    validUntil: '',
    createdAt: '',
    authorizedAt: '',
    completedAt: '',
    observations: ''
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadData = () => {
      try {
        const merged = loadMergedHeightPermits();
        setPermits(merged);
        // Si existían registros en la clave legacy, consolidarlos automáticamente
        if (localStorage.getItem(HEIGHT_PERMITS_LEGACY_KEY)) {
          localStorage.setItem(HEIGHT_PERMITS_STORAGE_KEY, JSON.stringify(merged));
          localStorage.removeItem(HEIGHT_PERMITS_LEGACY_KEY);
        }
        const savedActive = safeGetLocalStorage<any[]>('working_height_active_db', []);
        setActivePermits(Array.isArray(savedActive) ? savedActive : []);
      } catch {}
    };

    loadData();

    const handleStorageChange = (e: any) => {
      if (
        !e.key ||
        e.key === HEIGHT_PERMITS_STORAGE_KEY ||
        e.key === HEIGHT_PERMITS_LEGACY_KEY ||
        e.key === 'working_height_active_db'
      ) {
        loadData();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);

    const params = new URLSearchParams(window.location.search);
    if (params.get('created')) {
      loadData();
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('resize', handleResize);
    };
  }, [syncPulse]);

  const savePermits = (data: any[]) => {
    localStorage.setItem(HEIGHT_PERMITS_STORAGE_KEY, JSON.stringify(data));
    syncCollection(HEIGHT_PERMITS_STORAGE_KEY, data);
    setPermits(data);
  };

  const saveActivePermits = (data: any[]) => {
    localStorage.setItem('working_height_active_db', JSON.stringify(data));
    syncCollection('working_height_active_db', data);
    setActivePermits(data);
  };

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildHeightCapaPayload(item, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada por Trabajo en Altura (${item.location || 'PTSA'})`);
  };

  const handleCreatePermit = () => {
    navigate('/working-at-height/new');
  };

  const authorizePermit = (permitId) => {
    const p = permits.find((p) => p.id === permitId);
    if (!p) return;

    if (p.safetyAudit?.isAuthorized === false || p.liveSafety?.isAuthorized === false) {
      toast.error('Permiso bloqueado: existen condiciones inseguras o DLC insuficiente (Res. SRT 61/23).');
      return;
    }
    if (p.weather?.windSpeedKmh && Number(p.weather.windSpeedKmh) > 35) {
      toast.error('Permiso bloqueado: velocidad de viento superior a 35 km/h (Res. SRT 61/23).');
      return;
    }

    const now = new Date().toISOString();
    const validUntil = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();

    const authorizedPermit = {
      ...p,
      status: 'active',
      authorizedAt: now,
      validFrom: now,
      validUntil
    };

    const updatedPermits = permits.map((p) =>
    p.id === permitId ? authorizedPermit : p
    );
    savePermits(updatedPermits);

    const updatedActive = [authorizedPermit, ...activePermits];
    saveActivePermits(updatedActive);
  };

  const suspendPermit = (permitId) => {
    const updatedPermits = permits.map((p) =>
    p.id === permitId ? { ...p, status: 'suspended' } : p
    );
    savePermits(updatedPermits);
    saveActivePermits(activePermits.filter((p) => p.id !== permitId));
  };

  const completePermit = (permitId) => {
    const updatedPermits = permits.map((p) =>
    p.id === permitId ? {
      ...p,
      status: 'completed',
      completedAt: new Date().toISOString()
    } : p
    );
    savePermits(updatedPermits);
    saveActivePermits(activePermits.filter((p) => p.id !== permitId));
  };

  const deletePermit = (id) => {
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      savePermits(permits.filter((p) => p.id !== confirmModal.payload));
      saveActivePermits(activePermits.filter((p) => p.id !== confirmModal.payload));
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const companyPermits = filterHeightPermitsByCompany(permits, activeCompany);
  const companyActivePermits = filterHeightPermitsByCompany(activePermits, activeCompany);

  const filteredPermits = companyPermits.filter((p) => {
    const matchesSearch =
      String(p.workerName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(p.location || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(p.workerDni || '').toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (filterStatus === 'all') return true;
    if (filterStatus === 'blocked') return permitNeedsHeightCapa(p);
    return p.status === filterStatus;
  });

  const stats = {
    total: companyPermits.length,
    active: companyPermits.filter((p) => p.status === 'active').length,
    pending: companyPermits.filter((p) => p.status === 'pending' || p.status === 'draft').length,
    completed: companyPermits.filter((p) => p.status === 'completed').length,
    blocked: companyPermits.filter((p) => permitNeedsHeightCapa(p)).length,
    avgHeight:
      companyPermits.length > 0
        ? (companyPermits.reduce((sum, p) => sum + (parseFloat(p.height) || 0), 0) / companyPermits.length).toFixed(1)
        : 0,
  };

  const columns = [
    {
      header: 'Trabajador',
      accessor: 'workerName',
      render: (item: any) => (
        <div className="flex flex-col">
          <span style={{ color: '#000000', fontWeight: '900', fontSize: '13px' }}>
            {item.workerName || 'Sin Nombre'}
          </span>
          <span style={{ color: '#64748b', fontWeight: '700', fontSize: '11px' }}>
            📍 {item.location || 'Sin ubicación'}
          </span>
        </div>
      )
    },
    {
      header: 'Tipo / Altura',
      accessor: 'height',
      render: (item: any) => (
        <div className="flex flex-col">
          <span style={{ color: '#000000', fontWeight: '800', fontSize: '12px' }}>
            📏 {item.height ? `${item.height}m` : '1.8m'}
          </span>
          <span style={{ color: '#475569', fontWeight: '700', fontSize: '11px' }}>
            {item.workType ? (WORK_TYPES.find((w: any) => w.id === item.workType)?.name || item.workType) : 'General'}
          </span>
        </div>
      )
    },
    {
      header: 'Fecha',
      accessor: 'createdAt',
      render: (item: any) => (
        <span style={{ color: '#000000', fontWeight: '900', fontSize: '12px' }}>
          {item.createdAt ? new Date(item.createdAt).toLocaleDateString('es-AR') : '—'}
        </span>
      )
    },
    {
      header: 'Estado',
      accessor: 'status',
      render: (item: any) => {
        const st = (PERMIT_STATUS as any)[item.status] || PERMIT_STATUS.draft;
        return (
          <span style={{ backgroundColor: st.bg, color: st.color, border: `1px solid ${st.color}40`, padding: '4px 10px', borderRadius: '9999px', fontSize: '11px', fontWeight: '900', display: 'inline-block' }}>
            {st.label}
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {permitNeedsHeightCapa(item) && (
            <button
              onClick={() => handleCreateCapa(item)}
              title="Generar Acción Correctiva (CAPA) por bloqueo o desvío Res. SRT 61/23"
              style={{ backgroundColor: '#e11d48', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <ShieldAlert size={12} /> CAPA
            </button>
          )}
          <button
            onClick={() => handlePreview(item)}
            title="Vista Previa A4"
            style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Eye size={12} /> Previa A4
          </button>

          <button
            onClick={() => handleDirectPrint(item)}
            title="Imprimir PDF Directo"
            style={{ backgroundColor: '#475569', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Printer size={12} /> PDF
          </button>

          <button
            onClick={() => navigate('/working-at-height/new', { state: { editData: item } })}
            style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <FileText size={12} /> Editar
          </button>

          <button
            onClick={() => navigate('/working-at-height/new', { state: { duplicateData: item } })}
            title="Duplicar Permiso con fecha de hoy (sin firmas)"
            style={{ backgroundColor: '#6366f1', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Copy size={12} /> Duplicar
          </button>

          <button
            onClick={() => setSelectedPermit(item)}
            style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Eye size={12} /> Ver
          </button>

          <button
            onClick={() => requirePro(() => setShareItem(item))}
            style={{ backgroundColor: '#10b981', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Share2 size={12} /> Compartir
          </button>

          <button
            onClick={() => deletePermit(item.id)}
            style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Trash2 size={12} /> Eliminar
          </button>
        </div>
      )
    }
  ];

  const exportToCsv = () => {
    if (companyPermits.length === 0) {
      toast.error('No hay permisos registrados para exportar');
      return;
    }

    const headers = [
      'ID_PERMISO',
      'CUIT',
      'EMPRESA',
      'OPERARIO',
      'DNI',
      'APTO_MEDICO',
      'TIPO_TRABAJO',
      'UBICACION',
      'ALTURA_M',
      'DLC_REQUERIDA_M',
      'ESPACIO_SEGURO',
      'TIPO_ANCLAJE',
      'VIENTO_KMH',
      'FECHA',
      'SUPERVISOR',
      'ESTADO'
    ];

    const rows = companyPermits.map((p: any) => [
      `"${p.id || ''}"`,
      `"${p.cuit || ''}"`,
      `"${(p.companyName || '').replace(/"/g, '""')}"`,
      `"${(p.workerName || '').replace(/"/g, '""')}"`,
      `"${p.workerDni || ''}"`,
      `"${p.medicalFitness ? 'APTO' : 'NO APTO'}"`,
      `"${p.workType || ''}"`,
      `"${(p.location || '').replace(/"/g, '""')}"`,
      `"${p.height || ''}"`,
      `"${p.dlcRequired || ''}"`,
      `"${p.isClearanceSafe !== false ? 'SEGURO' : 'INSUFICIENTE'}"`,
      `"${p.anchorType || ''}"`,
      `"${p.weather?.windSpeedKmh || ''}"`,
      `"${p.createdAt ? new Date(p.createdAt).toLocaleDateString('es-AR') : ''}"`,
      `"${(p.supervisor || '').replace(/"/g, '""')}"`,
      `"${p.status || ''}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `permisos_trabajo_altura_srt61_${getHeightLocalTodayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Permisos de trabajo en altura exportados en CSV');
  };

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
      {/* Modal de Previsualización A4 Realista */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/80 bg-slate-800/90 select-none">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
                  <FileText size={20} />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                    Vista Previa A4 • Permiso en Altura PTSA
                  </h2>
                  <p className="text-xs text-slate-400">
                    {previewItem.workerName || 'Operario'} • {previewItem.location || 'Obra'} • Res. SRT 61/23
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    requirePro(() =>
                      printElementAsDocument(
                        'working-at-height-table-preview',
                        `PTSA_Altura_${String(previewItem?.workerName || 'Operario').replace(/\s+/g, '_')}`,
                        false
                      )
                    )
                  }
                  style={{ padding: '8px 14px', minHeight: 'unset' }}
                  className="flex items-center gap-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                >
                  <Printer size={16} /> <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  onClick={() => setPreviewItem(null)}
                  style={{ padding: 0, minHeight: 'unset' }}
                  className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <XCircle size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-950/70">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                <WorkingAtHeightPdf
                  data={previewItem}
                  customId="working-at-height-table-preview"
                />
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span>Resolución SRT 61/23 & Dec. 911/96 • Renglones y párrafos preservados</span>
              <button
                onClick={() => setPreviewItem(null)}
                className="px-3 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contenedor Offscreen para Impresión Directa */}
      {directPrintItem && (
        <div className="ats-pdf-offscreen" id="working-at-height-direct-print" aria-hidden="true">
          <WorkingAtHeightPdf data={directPrintItem} customId="working-at-height-direct-print" />
        </div>
      )}

      <ShareModal
        isOpen={!!shareItem}
        open={!!shareItem}
        onClose={() => setShareItem(null)}
        title={`Permiso Altura - ${shareItem?.location || ''}`}
        text={shareItem ? `🧗 Permiso de Trabajo en Altura\n📍 Ubicación: ${shareItem.location}\n👷 Trabajador: ${shareItem.workerName}\n📅 Fecha: ${new Date(shareItem.createdAt || Date.now()).toLocaleDateString('es-AR')}` : ''}
        rawMessage={shareItem ? `🧗 Permiso de Trabajo en Altura\n📍 Ubicación: ${shareItem.location}\n👷 Trabajador: ${shareItem.workerName}\n📅 Fecha: ${new Date(shareItem.createdAt || Date.now()).toLocaleDateString('es-AR')}\n\nGenerado con Asistente HYS` : ''}
        elementIdToPrint="working-at-height-share-print"
        fileName={`Altura_${shareItem?.location || 'Sin_Nombre'}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="working-at-height-share-print" aria-hidden="true">
        {shareItem && <WorkingAtHeightPdf data={shareItem} customId="working-at-height-share-print" />}
      </div>
      
      <PremiumHeader
        title="Trabajo en Altura"
        subtitle="Res. S.R.T. N° 61/23 & Dec. 911/96 • Permisos PTSA, cálculo DLC y anclajes 22 kN"
        icon={<HardHat size={36} color="#ffffff" />}
        logoSrc="/logos/trabajo-en-altura.png"
      />

      {/* Top Summary Cards (KPIs) — Estilo Aptitudes Médicas */}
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
            <HardHat size={18} />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{stats.total}</div>
          <span className="text-[11px] text-slate-500">Permisos cargados</span>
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
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.active}</div>
          <span className="text-[11px] text-slate-500">Personal habilitado</span>
        </div>

        <div
          onClick={() => setFilterStatus('pending')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            filterStatus === 'pending'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 shadow-md'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Pendientes</span>
            <Clock size={18} />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{stats.pending}</div>
          <span className="text-[11px] text-slate-500">Por autorizar</span>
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
            <span className="text-[11px] font-bold uppercase tracking-wider">Completados</span>
            <CheckSquare size={18} />
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400">{stats.completed}</div>
          <span className="text-[11px] text-slate-500">Altura prom: {stats.avgHeight}m</span>
        </div>

        <div
          onClick={() => setFilterStatus('blocked')}
          className={`col-span-2 md:col-span-1 p-4 rounded-2xl border transition-all cursor-pointer ${
            filterStatus === 'blocked'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-md'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-rose-400'
          }`}
        >
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Con Alerta / Bloqueo</span>
            <XCircle size={18} />
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{stats.blocked}</div>
          <span className="text-[11px] text-slate-500">Requiere acción</span>
        </div>
      </div>

      {/* Buscador, Acciones, Filtros y Tabla / Tarjetas — Estilo Aptitudes Médicas */}
      <div className="mt-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Input de Búsqueda */}
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="text-slate-400 pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar trabajador, DNI o ubicación..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ paddingLeft: '2.25rem', marginBottom: 0 }}
              className="w-full py-2 pr-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white shadow-xs focus:border-amber-500 outline-none transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportToCsv}
              style={{ padding: '8px 12px', minHeight: 'unset' }}
              className="rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
            >
              <Download size={14} /> CSV
            </button>

            <button
              type="button"
              onClick={handleCreatePermit}
              style={{ padding: '8px 14px', minHeight: 'unset' }}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={14} /> Nuevo Permiso PTSA
            </button>
          </div>
        </div>

        {/* Filter Tabs (Dark Mode Safe) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: `Todos (${stats.total})`, activeCls: 'bg-blue-600 text-white border-blue-600' },
            { id: 'active', label: `Activos (${stats.active})`, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
            { id: 'pending', label: `Pendientes (${stats.pending})`, activeCls: 'bg-amber-500 text-white border-amber-500' },
            { id: 'completed', label: `Completados (${stats.completed})`, activeCls: 'bg-purple-600 text-white border-purple-600' },
            { id: 'blocked', label: `Con Alertas (${stats.blocked})`, activeCls: 'bg-rose-600 text-white border-rose-600' },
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
                  No hay permisos de trabajo en altura cargados para este filtro.
                </div>
                <button
                  type="button"
                  onClick={handleCreatePermit}
                  style={{ padding: '8px 16px', minHeight: 'unset' }}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus size={14} /> Nuevo Permiso PTSA
                </button>
              </div>
            ) : (
              filteredPermits.map((item: any) => {
                const st = (PERMIT_STATUS as any)[item.status] || PERMIT_STATUS.draft;
                const wt = WORK_TYPES.find((w: any) => w.id === item.workType);
                const dlcOk = item.isClearanceSafe !== false;
                const needsCapa = permitNeedsHeightCapa(item);
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="m-0 text-sm font-black text-slate-900 dark:text-white truncate">
                          {item.workerName || 'Sin Nombre'}
                        </h3>
                        <p className="m-0 text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                          📍 {item.location || 'Sin ubicación'}
                        </p>
                      </div>
                      <span
                        className="shrink-0"
                        style={{
                          backgroundColor: st.bg,
                          color: st.color,
                          border: `1px solid ${st.color}40`,
                          padding: '3px 9px',
                          borderRadius: '9999px',
                          fontSize: '10px',
                          fontWeight: '900',
                        }}
                      >
                        {st.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                      <span>{wt ? `${wt.icon} ${wt.name}` : '🏗️ Altura'}</span>
                      <span>
                        Altura: <strong>{item.height ? `${item.height}m` : '—'}</strong>
                      </span>
                      <span className={dlcOk ? 'text-emerald-600 dark:text-emerald-400 font-black' : 'text-rose-600 dark:text-rose-400 font-black'}>
                        {dlcOk ? '✓ DLC OK' : '✗ DLC Insuf.'}
                      </span>
                      <span>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('es-AR') : '—'}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {needsCapa && (
                        <button
                          onClick={() => handleCreateCapa(item)}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-rose-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <ShieldAlert size={12} /> CAPA
                        </button>
                      )}
                      <button
                        onClick={() => handlePreview(item)}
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
                        onClick={() => navigate('/working-at-height/new', { state: { editData: item } })}
                        style={{ padding: '5px 8px', minHeight: 'unset' }}
                        className="rounded-md bg-amber-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                      >
                        <Edit3 size={12} /> Editar
                      </button>
                      <button
                        onClick={() => navigate('/working-at-height/new', { state: { duplicateData: item } })}
                        style={{ padding: '5px 8px', minHeight: 'unset' }}
                        className="rounded-md bg-indigo-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                      >
                        <Copy size={12} /> Duplicar
                      </button>
                      <button
                        onClick={() => requirePro(() => setShareItem(item))}
                        style={{ padding: '5px 8px', minHeight: 'unset' }}
                        className="rounded-md bg-emerald-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                      >
                        <Share2 size={12} />
                      </button>
                      <button
                        onClick={() => deletePermit(item.id)}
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
              emptyMessage="No hay permisos de trabajo en altura cargados."
              emptyIcon={<HardHat size={48} />}
            />
          </div>
        )}
      </div>

      {/* Modal de Detalle */}
      {selectedPermit && (
        <PermitDetailModal
          permit={selectedPermit}
          statusConfig={PERMIT_STATUS[selectedPermit.status as keyof typeof PERMIT_STATUS] || PERMIT_STATUS.draft}
          onClose={() => setSelectedPermit(null)}
          WORK_TYPES={WORK_TYPES}
          FALL_PROTECTION={FALL_PROTECTION}
          RISK_FACTORS={RISK_FACTORS}
          HEIGHT_LIMITS={HEIGHT_LIMITS}
        />
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, payload: null })}
        onConfirm={executeDelete}
        title="¿Eliminar permiso?"
        message="Esta acción no se puede deshacer."
        iconEmoji="🗑️"
      />
      </div>
    </AnimatedPage>
  );
}

// Componentes Auxiliares
function StatCard({ icon, label, value, color, gradient }) {
  return (
    <div className="card p-[1.25rem] bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border-subtle)] relative overflow-[hidden]">





      
            <div style={{





        background: gradient


      }} className="absolute top-[-20px] right-[-20px] w-[80px] h-[80px] rounded-[50%] opacity-[0.1]" />
            <div className="flex items-center gap-[0.75rem] mb-[0.75rem]">
                <div style={{


          background: gradient,




          boxShadow: `0 4px 15px ${color}40`
        }} className="w-[48px] h-[48px] rounded-[var(--radius-lg)] flex items-center justify-center">
                    {React.cloneElement(icon, { color: '#ffffff', size: 24 })}
                </div>
            </div>
            <div className="text-[2rem] font-[900] text-[var(--color-text)] leading-tight">
                {value}
            </div>
            <div className="text-[0.85rem] font-[600] text-[var(--color-text-muted)]">
                {label}
            </div>
        </div>);

}

function PermitCard({ permit, statusConfig, onAuthorize, onSuspend, onComplete, onView, onEdit, onShare, onDelete }) {
  const workType = WORK_TYPES.find((t) => t.id === permit.workType);
  const isExpired = permit.validUntil && new Date(permit.validUntil) < new Date();
  const heightRisk = parseFloat(permit.height) >= 6 ? 'high' : parseFloat(permit.height) >= 3 ? 'medium' : 'low';
  const riskColor = heightRisk === 'high' ? '#dc2626' : heightRisk === 'medium' ? '#f59e0b' : '#16a34a';

  return (
    <div className="card p-[1.25rem] flex items-center gap-[1rem] transition-[all_var(--transition-fast)]" style={{





      borderLeft: `4px solid ${isExpired ? '#9ca3af' : statusConfig.color}`
    }}>
            {/* Icono con altura */}
            <div style={{


        background: `${riskColor}15`,






        border: `2px solid ${riskColor}`
      }} className="w-[64px] h-[64px] rounded-[var(--radius-xl)] flex flex-col items-center justify-center shrink-0">
                <ArrowDown size={20} color={riskColor} strokeWidth={2.5} />
                <span className="text-[1.1rem] font-[900] text-[var(--color-text)] leading-tight">
                    {permit.height}m
                </span>
            </div>

            {/* Información */}
            <div className="flex-[1] min-w-0">
                <div className="flex items-center gap-[0.75rem] mb-[0.5rem]">
                    <h3 className="m-[0] text-[1.1rem] font-[800] text-[var(--color-text)] truncate">







            
                        {workType?.icon} {permit.workerName}
                    </h3>
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase shrink-0" style={{ backgroundColor: statusConfig.bg, color: statusConfig.color }}>
                        {isExpired ? 'EXPIRADO' : statusConfig.label}
                    </span>
                </div>
                <div className="flex flex-wrap gap-[1rem] text-[0.85rem] text-[var(--color-text-muted)] font-[500]">






          
                    <span className="flex items-center gap-[0.35rem]">
                        <HardHat size={14} />
                        {permit.location || 'Sin ubicación'}
                    </span>
                    <span className="flex items-center gap-[0.35rem]">
                        <Shield size={14} />
                        {permit.fallProtection?.filter((p) => p.checked).length || 0} EPPs
                    </span>
                    <span className="flex items-center gap-[0.35rem]">
                        <Calendar size={14} />
                        {permit.validUntil ? new Date(permit.validUntil).toLocaleDateString('es-AR') : '-'}
                    </span>
                </div>
            </div>

            {/* Acciones */}
            <div className="flex gap-[0.5rem]">
                {permit.status === 'pending' &&
        <button
          onClick={onAuthorize}











          title="Autorizar Permiso" className="p-[0.6rem_0.75rem] bg-[#16a34a] border-none rounded-[var(--radius-md)] cursor-pointer text-[#fff] font-[700] text-[0.8rem] transition-[all_var(--transition-fast)]">
          
                        <CheckCircle2 size={18} />
                        </button>
        }
                {permit.status === 'active' &&
        <>
                        <button
            onClick={onSuspend}











            title="Suspender Permiso" className="p-[0.6rem_0.75rem] bg-[#dc2626] border-none rounded-[var(--radius-md)] cursor-pointer text-[#fff] font-[700] text-[0.8rem] transition-[all_var(--transition-fast)]">
            
                            <AlertTriangle size={18} />
                        </button>
                        <button
            onClick={onComplete}











            title="Completar Permiso" className="p-[0.6rem_0.75rem] bg-[#3b82f6] border-none rounded-[var(--radius-md)] cursor-pointer text-[#fff] font-[700] text-[0.8rem] transition-[all_var(--transition-fast)]">
            
                            <CheckSquare size={18} />
                        </button>
                    </>
        }
        <button
          onClick={onEdit}
          title="Ver / Editar Permiso"
          style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Edit3 size={12} /> Editar
        </button>

        <button
          onClick={onView}
          title="Ver Detalles"
          style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Eye size={12} /> Ver
        </button>

        <button
          onClick={onShare}
          title="Compartir PDF"
          style={{ backgroundColor: '#10b981', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Share2 size={12} /> Compartir
        </button>

        <button
          onClick={onDelete}
          title="Eliminar Permiso"
          style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Trash2 size={12} /> Eliminar
        </button>
      </div>
    </div>
  );

}

function ActivePermitsList({ activePermits, onComplete, onSuspend, onView, onShare }) {
  if (activePermits.length === 0) {
    return (
      <EmptyStateIllustrated
        title="Sin Trabajos Activos"
        description="No hay permisos en curso actualmente. Los permisos autorizados aparecerán aquí."
        icon={<CheckCircle2 />}
        color="#16a34a" />);


  }

  return (
    <div className="flex flex-col gap-4">
            {activePermits.map((permit) => {
        const workType = WORK_TYPES.find((t) => t.id === permit.workType);
        const isExpired = permit.validUntil && new Date(permit.validUntil) as any < (new Date() as any);
        const timeRemaining = permit.validUntil ?
        Math.max(0, Math.floor(((new Date(permit.validUntil) as any) - (new Date() as any)) / (1000 * 60 * 60))) :
        0;
        const heightRisk = parseFloat(permit.height) >= 6 ? 'high' : parseFloat(permit.height) >= 3 ? 'medium' : 'low';
        const riskColor = heightRisk === 'high' ? '#dc2626' : heightRisk === 'medium' ? '#f59e0b' : '#16a34a';

        return (
          <div key={permit.id} className={`bg-slate-900 border-2 rounded-2xl p-6 ${isExpired ? "border-slate-500 bg-slate-800" : riskColor === "#dc2626" ? "border-red-500/50 bg-red-500/5" : riskColor === "#f59e0b" ? "border-amber-500/50 bg-amber-500/5" : "border-emerald-500/50 bg-emerald-500/5"}`}>
                        <div className="flex items-center gap-4">
                            <div style={{


                background: isExpired ?
                'linear-gradient(135deg, #9ca3af, #6b7280)' :
                `linear-gradient(135deg, ${riskColor}, ${riskColor}cc)`







              }} className="w-[72px] h-[72px] rounded-[var(--radius-xl)] flex flex-col items-center justify-center text-[#fff] shrink-0">
                                <ArrowDown size={28} strokeWidth={2.5} />
                                <span className="text-[1.25rem] font-[900] leading-tight">
                                    {permit.height}m
                                </span>
                            </div>
                            <div className="flex-[1]">
                                <div className="flex items-center gap-[0.75rem] mb-[0.5rem]">
                                    <h3 className="m-0 text-xl font-black">
                                        {workType?.icon} {permit.workerName}
                                    </h3>
                                    {isExpired &&
                  <span className="p-[0.35rem_0.75rem] bg-[#9ca3af] text-[#fff] rounded-[var(--radius-full)] text-[0.7rem] font-[800] uppercase">







                    
                                            EXPIRADO
                                        </span>
                  }
                                </div>
                                <p className="m-[0.25rem_0_0_0] text-[var(--color-text-muted)] text-[0.9rem]">
                                    {permit.location} • Supervisor: {permit.supervisor || 'Sin asignar'}
                                </p>
                                <div className="flex gap-[0.5rem] mt-[0.75rem] flex-wrap">
                                    <span className="p-[0.35rem_0.65rem] bg-[#3b82f6] text-[#fff] rounded-[var(--radius-full)] text-[0.75rem] font-[700]">






                    
                                        <HardHat size={12} className="inline mr-[4px]" />
                                        {permit.workType ? WORK_TYPES.find((t) => t.id === permit.workType)?.name : 'Sin tipo'}
                                    </span>
                                    {!isExpired &&
                  <span className="p-[0.35rem_0.65rem] bg-[#16a34a] text-[#fff] rounded-[var(--radius-full)] text-[0.75rem] font-[700]">






                    
                                            <Clock size={12} className="inline mr-[4px]" />
                                            Vence en {timeRemaining}h
                                        </span>
                  }
                                    {permit.fallClearance &&
                  <span style={{

                    background: permit.fallClearance.safe ? '#16a34a' : '#dc2626'




                  }} className="p-[0.35rem_0.65rem] text-[#fff] rounded-[var(--radius-full)] text-[0.75rem] font-[700]">
                                            <Anchor size={12} className="inline mr-[4px]" />
                                            Clearance: {permit.fallClearance.safe ? 'SEGURO' : 'INSUFICIENTE'}
                                        </span>
                  }
                                </div>
                            </div>
                            <div className="flex gap-[0.5rem] flex-col">
                                <button
                  onClick={() => onView(permit)}
                  className="btn-outline p-[0.6rem_0.75rem]">

                  
                                    <Eye size={18} />
                                </button>
                                <button
                  onClick={() => onShare(permit)}
                  className="btn-outline p-[0.6rem_0.75rem] bg-[#dcfce7] border-color-[#86efac] text-[#16a34a]">






                  
                                    <Share2 size={18} />
                                </button>
                                <button
                  onClick={() => onComplete(permit.id)}
                  className="btn-primary w-[auto] m-[0] p-[0.6rem_1rem] bg-[linear-gradient(135deg,_#3b82f6,_#2563eb)]"






                  disabled={isExpired}>
                  
                                    <CheckSquare size={18} className="mr-[0.35rem]" />
                                    Completar
                                </button>
                            </div>
                        </div>
                    </div>);

      })}
        </div>);

}

function HeightLimitsPanel({ limits, fallProtection }) {
  return (
    <div className="flex flex-col gap-[1.5rem]">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
                <h3 className="m-[0_0_1.5rem_0] text-[1rem] font-[800]">
                    <Activity size={20} className="inline mr-[0.5rem]" />
                    Límites de Altura (OSHA 1926.501)
                </h3>
                <div className="grid grid-template-columns-[repeat(auto-fit,_minmax(250px,_1fr))] gap-[1rem]">
                    {Object.entries(limits).map(([key, limit]: [string, any]) =>
          <div key={key} className="p-[1.25rem] bg-[#eff6ff] border-[1px_solid_#3b82f6] rounded-[var(--radius-xl)]">




            
                            <div className="text-[0.75rem] font-[700] text-[var(--color-text-muted)] uppercase mb-[0.5rem]">
                                {limit.name}
                            </div>
                            <div className="flex items-baseline gap-[0.5rem]">
                                <span className="text-[2.5rem] font-[900] text-[var(--color-text)]">
                                    ≥ {limit.min}{limit.unit}
                                </span>
                            </div>
                            <div className="mt-[0.75rem] text-[0.8rem] text-[var(--color-text-muted)]">
                                <AlertCircle size={14} className="inline mr-[4px]" />
                                Protección contra caídas requerida
                            </div>
                        </div>
          )}
                </div>
            </div>

            {/* Equipamiento requerido */}
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
                <h3 className="m-[0_0_1rem_0] text-[1rem] font-[800]">
                    <Shield size={20} className="inline mr-[0.5rem]" />
                    Equipamiento de Protección Contra Caídas
                </h3>
                <div className="grid grid-template-columns-[repeat(auto-fit,_minmax(200px,_1fr))] gap-[0.75rem]">
                    {fallProtection.filter((fp) => fp.required).map((fp) =>
          <div key={fp.id} className="p-[0.75rem] bg-[#f0fdf4] border-[1px_solid_#16a34a] rounded-[var(--radius-lg)] flex items-center gap-[0.75rem]">







            
                            <span className="text-[2rem]">{fp.icon}</span>
                            <div>
                                <div className="text-[0.85rem] font-[700] text-[var(--color-text)]">
                                    {fp.name}
                                </div>
                                <span className="text-[0.7rem] font-[700] text-[#16a34a] uppercase">
                                    Obligatorio
                                </span>
                            </div>
                        </div>
          )}
                </div>
            </div>

            {/* Factores de riesgo */}
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
                <h3 className="m-[0_0_1rem_0] text-[1rem] font-[800]">
                    <AlertTriangle size={20} className="inline mr-[0.5rem]" />
                    Factores de Riesgo
                </h3>
                <div className="grid grid-template-columns-[repeat(auto-fit,_minmax(180px,_1fr))] gap-[0.75rem]">
                    {RISK_FACTORS.map((factor) =>
          <div key={factor.id} className="p-[0.75rem] bg-[#fef2f2] border-[1px_solid_#fecaca] rounded-[var(--radius-lg)]">




            
                            <div className="flex items-center gap-[0.5rem] mb-[0.35rem]">
                                <span className="text-[1.5rem]">{factor.icon}</span>
                                <span className="text-[0.85rem] font-[700] text-[#dc2626]">
                                    {factor.name}
                                </span>
                            </div>
                            <div className="text-[0.75rem] text-[var(--color-text-muted)]">
                                {factor.threshold}
                            </div>
                        </div>
          )}
                </div>
            </div>

            {/* Cálculo de fall clearance */}
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
                <h3 className="m-[0_0_1rem_0] text-[1rem] font-[800]">
                    <Ruler size={20} className="inline mr-[0.5rem]" />
                    Cálculo de Distancia de Detención
                </h3>
                <div className="p-[1rem] bg-[#f8fafc] border-[1px_solid_#e2e8f0] rounded-[var(--radius-lg)]">




          
                    <div className="flex flex-col gap-[0.5rem] text-[0.9rem]">
                        <div className="flex justify-between">
                            <span>Longitud del Cabo (Lanyard):</span>
                            <strong>1.8 m</strong>
                        </div>
                        <div className="flex justify-between">
                            <span>Despliegue del Absorbedor:</span>
                            <strong>1.0 m</strong>
                        </div>
                        <div className="flex justify-between">
                            <span>Factor de Seguridad:</span>
                            <strong>0.6 m</strong>
                        </div>
                        <div className="flex justify-between">
                            <span>Altura del Trabajador:</span>
                            <strong>1.8 m</strong>
                        </div>
                        <div className="border-t-2 border-[var(--color-border)] pt-[0.5rem] mt-[0.5rem] flex justify-between text-[1.1rem]">






              
                            <span className="font-[800]">Distancia Total Requerida:</span>
                            <strong className="text-[#16a34a] text-[1.25rem]">5.2 m</strong>
                        </div>
                    </div>
                </div>
            </div>
        </div>);

}

// Modal de Crear Permiso
function CreatePermitModal({ permit, setPermit, onSave, onClose, WORK_TYPES, FALL_PROTECTION, RISK_FACTORS }) {
  const toggleRiskFactor = (factorId) => {
    const current = permit.riskFactors || [];
    const updated = current.includes(factorId) ?
    current.filter((f) => f !== factorId) :
    [...current, factorId];
    setPermit({ ...permit, riskFactors: updated });
  };

  const toggleFallProtection = (equipId) => {
    const current = permit.fallProtection || [];
    const updated = current.includes(equipId) ?
    current.filter((e) => e !== equipId) :
    [...current, equipId];
    setPermit({ ...permit, fallProtection: updated });
  };

  return (
    <div className="modal-fullscreen-overlay" onClick={onClose}>
            <div
        className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto m-auto"
        onClick={(e) => e.stopPropagation()}>
        
                <div className="flex justify-between items-center mb-[1.5rem] pb-[1rem] border-b border-[var(--color-border)]">






          
                    <h2 className="m-0 text-2xl font-black">
                        Nuevo Permiso de Trabajo en Altura
                    </h2>
                    <button
            onClick={onClose}
            className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition-colors">
            
                        <XCircle size={24} />
                    </button>
                </div>

                <div className="grid grid-template-columns-[1fr_1fr] gap-[1rem]">
                    {/* Trabajador */}
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Nombre del Trabajador *</label>
                        <input
              type="text"
              value={permit.workerName}
              onChange={(e) => setPermit({ ...permit, workerName: e.target.value })}
              className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
              placeholder="Nombre completo" />
            
                    </div>

                    {/* Tipo de Trabajo */}
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Tipo de Trabajo</label>
                        <select
              value={permit.workType}
              onChange={(e) => setPermit({ ...permit, workType: e.target.value })}
              style={{ ...inputStyle, boxSizing: 'border-box' } as any}>
              
                            <option value="">Seleccionar tipo</option>
                            {WORK_TYPES.map((type) =>
              <option key={type.id} value={type.id}>{type.icon} {type.name}</option>
              )}
                        </select>
                    </div>

                    {/* Ubicación */}
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Ubicación</label>
                        <input
              type="text"
              value={permit.location}
              onChange={(e) => setPermit({ ...permit, location: e.target.value })}
              style={{ ...inputStyle, boxSizing: 'border-box' } as any}
              placeholder="Ej: Edificio A, Nivel 3" />
            
                    </div>

                    {/* Altura */}
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Altura de Trabajo (metros) *</label>
                        <input
              type="number"
              step="0.1"
              value={permit.height}
              onChange={(e) => setPermit({ ...permit, height: e.target.value })}
              style={{ ...inputStyle, boxSizing: 'border-box' } as any}
              placeholder="Ej: 3.5" />
            
                    </div>

                    {/* Duración */}
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Duración Estimada (horas)</label>
                        <input
              type="number"
              step="0.5"
              value={permit.duration}
              onChange={(e) => setPermit({ ...permit, duration: e.target.value })}
              style={{ ...inputStyle, boxSizing: 'border-box' } as any}
              placeholder="Ej: 4" />
            
                    </div>

                    {/* Supervisor */}
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Supervisor Responsable</label>
                        <input
              type="text"
              value={permit.supervisor}
              onChange={(e) => setPermit({ ...permit, supervisor: e.target.value })}
              style={{ ...inputStyle, boxSizing: 'border-box' } as any}
              placeholder="Nombre del supervisor" />
            
                    </div>
                </div>

                {/* Descripción */}
                <div className="mt-[1rem]">
                    <label className="block mb-2 text-sm font-semibold text-slate-400">Descripción del Trabajo</label>
                    <textarea
            value={permit.workDescription}
            onChange={(e) => setPermit({ ...permit, workDescription: e.target.value })}
            className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors min-h-[60px] resize-y"
            placeholder="Describí el trabajo a realizar en altura..." />
          
                </div>

                {/* Factores de Riesgo */}
                <div className="mt-6">
                    <label className="block mb-2 text-sm font-semibold text-slate-400">Factores de Riesgo Presentes</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {RISK_FACTORS.map((factor) =>
            <button
              key={factor.id}
              onClick={() => toggleRiskFactor(factor.id)}
              style={{

                background: permit.riskFactors?.includes(factor.id) ?
                '#fef2f2' :
                'var(--color-background)',
                border: `2px solid ${permit.riskFactors?.includes(factor.id) ? '#dc2626' : 'var(--color-border)'}`







              }} className="p-[0.6rem] rounded-[var(--radius-lg)] cursor-pointer flex flex-col items-center gap-[0.25rem] transition-[all_var(--transition-fast)]">
              
                                <span className="text-[1.25rem]">{factor.icon}</span>
                                <span style={{


                color: permit.riskFactors?.includes(factor.id) ? '#dc2626' : 'var(--color-text-muted)'
              }} className="text-[0.65rem] font-[700]">
                                    {factor.name}
                                </span>
                            </button>
            )}
                    </div>
                </div>

                {/* Equipamiento de Protección */}
                <div className="mt-6">
                    <label className="block mb-2 text-sm font-semibold text-slate-400">Equipamiento de Protección Contra Caídas</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {FALL_PROTECTION.map((fp) =>
            <label
              key={fp.id}
              style={{

                background: permit.fallProtection?.includes(fp.id) ? '#f0fdf4' : 'var(--color-background)',
                border: `2px solid ${permit.fallProtection?.includes(fp.id) ? '#16a34a' : 'var(--color-border)'}`






              }} className="p-[0.6rem] rounded-[var(--radius-lg)] cursor-pointer flex items-center gap-[0.5rem] transition-[all_var(--transition-fast)]">
              
                                <input
                type="checkbox"
                checked={permit.fallProtection?.includes(fp.id)}
                onChange={() => toggleFallProtection(fp.id)} className="w-[18px] h-[18px]" />

              
                                <span className="text-[1.25rem]">{fp.icon}</span>
                                <span style={{


                color: permit.fallProtection?.includes(fp.id) ? '#16a34a' : 'var(--color-text)'
              }} className="text-[0.75rem] font-[600]">
                                    {fp.name}
                                    {fp.required && <span className="text-[#dc2626] ml-[2px]">*</span>}
                                </span>
                            </label>
            )}
                    </div>
                </div>

                {/* Verificaciones */}
                <div className="mt-6">
                    <label className="block mb-2 text-sm font-semibold text-slate-400">Verificaciones Previas</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label style={{

              background: permit.weatherCheck ? '#f0fdf4' : 'var(--color-background)',
              border: `2px solid ${permit.weatherCheck ? '#16a34a' : 'var(--color-border)'}`





            }} className="p-[0.75rem] rounded-[var(--radius-lg)] cursor-pointer flex items-center gap-[0.5rem]">
                            <input
                type="checkbox"
                checked={permit.weatherCheck}
                onChange={(e) => setPermit({ ...permit, weatherCheck: e.target.checked })} className="w-[20px] h-[20px]" />

              
                            <div>
                                <span className="text-[1.25rem]">🌤️</span>
                                <span className="text-[0.8rem] font-[600] ml-[0.5rem]">
                                    Clima Verificado
                                </span>
                            </div>
                        </label>
                        <label style={{

              background: permit.equipmentCheck ? '#f0fdf4' : 'var(--color-background)',
              border: `2px solid ${permit.equipmentCheck ? '#16a34a' : 'var(--color-border)'}`





            }} className="p-[0.75rem] rounded-[var(--radius-lg)] cursor-pointer flex items-center gap-[0.5rem]">
                            <input
                type="checkbox"
                checked={permit.equipmentCheck}
                onChange={(e) => setPermit({ ...permit, equipmentCheck: e.target.checked })} className="w-[20px] h-[20px]" />

              
                            <div>
                                <span className="text-[1.25rem]">✓</span>
                                <span className="text-[0.8rem] font-[600] ml-[0.5rem]">
                                    Equipo Inspeccionado
                                </span>
                            </div>
                        </label>
                        <label style={{

              background: permit.training ? '#f0fdf4' : 'var(--color-background)',
              border: `2px solid ${permit.training ? '#16a34a' : 'var(--color-border)'}`





            }} className="p-[0.75rem] rounded-[var(--radius-lg)] cursor-pointer flex items-center gap-[0.5rem]">
                            <input
                type="checkbox"
                checked={permit.training}
                onChange={(e) => setPermit({ ...permit, training: e.target.checked })} className="w-[20px] h-[20px]" />

              
                            <div>
                                <span className="text-[1.25rem]">📋</span>
                                <span className="text-[0.8rem] font-[600] ml-[0.5rem]">
                                    Trabajador Capacitado
                                </span>
                            </div>
                        </label>
                    </div>
                </div>

                <div className="flex gap-[1rem] mt-[2rem] pt-[1.5rem] border-t border-[var(--color-border)]">





          
                    <button
            onClick={onClose}
            className="flex-1 p-3 bg-slate-800 border border-slate-700 rounded-xl font-bold text-slate-300 hover:bg-slate-700 transition-colors">
            
                        Cancelar
                    </button>
                    <button
            onClick={onSave}
            className="btn-primary flex-[1]">

            
                        Crear Permiso
                    </button>
                </div>
            </div>
        </div>);

}

// Modal de Detalle
function PermitDetailModal({ permit, statusConfig, onClose, WORK_TYPES, FALL_PROTECTION, RISK_FACTORS, HEIGHT_LIMITS }) {
  const workType = WORK_TYPES.find((t) => t.id === permit.workType);
  const isExpired = permit.validUntil && new Date(permit.validUntil) < new Date();

  return (
    <div
      className="modal-fullscreen-overlay"
      onClick={onClose}>
      
            <div
        className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto m-auto"
        onClick={(e) => e.stopPropagation()}>
        
                {/* Header */}
                <div style={{

          background: `${statusConfig.bg}`,
          borderBottom: `2px solid ${statusConfig.color}`




        }} className="p-[1.5rem] flex justify-between items-center mb-[1.5rem]">
                    <div className="flex items-center gap-4">
                        <div style={{


              background: `linear-gradient(135deg, ${isExpired ? '#9ca3af' : statusConfig.color}, ${isExpired ? '#6b7280' : statusConfig.color}cc)`






            }} className="w-[64px] h-[64px] rounded-[var(--radius-xl)] flex flex-col items-center justify-center text-[#fff]">
                            <ArrowDown size={24} strokeWidth={2.5} />
                            <span className="text-[1.25rem] font-[900] leading-tight">
                                {permit.height}m
                            </span>
                        </div>
                        <div>
                            <h2 className="m-0 text-2xl font-black">
                                {workType?.icon} {permit.workerName}
                            </h2>
                            <p className="m-[0.25rem_0_0_0] text-[var(--color-text-muted)] text-[0.9rem]">
                                {permit.location || 'Sin ubicación'} • {isExpired ? 'EXPIRADO' : statusConfig.label}
                            </p>
                        </div>
                    </div>
                    <button
            onClick={onClose}
            className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition-colors">
            
                        <XCircle size={24} />
                    </button>
                </div>

                {/* Información del trabajo */}
                <div className="mb-6">
                    <h3 className="text-sm font-extrabold mb-3 uppercase">
                        Información del Trabajo
                    </h3>
                    <div className="grid grid-template-columns-[1fr_1fr] gap-[1rem]">
                        <InfoDetail label="Tipo" value={workType?.name || '-'} />
                        <InfoDetail label="Supervisor" value={permit.supervisor || '-'} />
                        <InfoDetail label="Duración" value={permit.duration ? `${permit.duration} horas` : '-'} />
                        <InfoDetail label="Válido Hasta" value={permit.validUntil ? new Date(permit.validUntil).toLocaleString() : '-'} />
                    </div>
                </div>

                {/* Factores de riesgo */}
                {permit.riskFactors?.length > 0 &&
        <div className="mb-6">
                        <h3 className="text-sm font-extrabold mb-3 uppercase">
                            Factores de Riesgo
                        </h3>
                        <div className="flex flex-wrap gap-[0.5rem]">
                            {permit.riskFactors.map((factorId) => {
              const factor = RISK_FACTORS.find((f) => f.id === factorId);
              return (
                <span key={factorId} className="p-[0.5rem_0.85rem] bg-[#fef2f2] border-[1px_solid_#fecaca] rounded-[var(--radius-full)] text-[0.8rem] font-[700] text-[#dc2626] flex items-center gap-[0.35rem]">










                  
                                        <span>{factor?.icon}</span>
                                        {factor?.name} ({factor?.threshold})
                                    </span>);

            })}
                        </div>
                    </div>
        }

                {/* Equipamiento */}
                <div className="mb-6">
                    <h3 className="text-sm font-extrabold mb-3 uppercase">
                        Equipamiento de Protección
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {permit.fallProtection?.map((fpId) => {
              const fp = FALL_PROTECTION.find((f) => f.id === fpId);
              return (
                <span key={fpId} className="p-[0.5rem] bg-[#f0fdf4] border-[1px_solid_#16a34a] rounded-[var(--radius-lg)] text-[0.8rem] font-[600] flex items-center gap-[0.35rem]">









                  
                                    <span>{fp?.icon}</span>
                                    {fp?.name}
                                </span>);

            })}
                    </div>
                </div>

                {/* Fall clearance */}
                {permit.fallClearance &&
        <div style={{

          background: permit.fallClearance.safe ? '#f0fdf4' : '#fef2f2',
          border: `2px solid ${permit.fallClearance.safe ? '#16a34a' : '#dc2626'}`


        }} className="p-[1rem] rounded-[var(--radius-xl)] mb-[1.5rem]">
                        <h3 style={{



            color: permit.fallClearance.safe ? '#16a34a' : '#dc2626'



          }} className="text-[0.9rem] font-[800] mb-[0.75rem] flex items-center gap-[0.5rem]">
                            <Anchor size={18} />
                            ANÁLISIS DE FALL CLEARANCE
                        </h3>
                        <div className="grid grid-template-columns-[1fr_1fr] gap-[1rem]">
                            <div>
                                <div className="text-[0.75rem] text-[var(--color-text-muted)] mb-[0.25rem]">
                                    Distancia Requerida
                                </div>
                                <div className="text-[1.5rem] font-[900] text-[var(--color-text)]">
                                    {permit.fallClearance.required}m
                                </div>
                            </div>
                            <div>
                                <div className="text-[0.75rem] text-[var(--color-text-muted)] mb-[0.25rem]">
                                    Distancia Disponible
                                </div>
                                <div style={{ color: permit.fallClearance.safe ? '#16a34a' : '#dc2626' }} className="text-[1.5rem] font-[900]">
                                    {permit.fallClearance.available}m
                                </div>
                            </div>
                        </div>
                        <div style={{


            background: permit.fallClearance.safe ? '#16a34a' : '#dc2626'





          }} className="mt-[0.75rem] p-[0.5rem] text-[#fff] rounded-[var(--radius-lg)] text-center font-[800] text-[0.9rem]">
                            {permit.fallClearance.safe ? '✓ DISTANCIA DE DETENCIÓN SUFICIENTE' : '⚠️ DISTANCIA DE DETENCIÓN INSUFICIENTE - PELIGRO DE CAÍDA'}
                        </div>
                    </div>
        }

                {/* Verificaciones */}
                <div className="grid grid-template-columns-[1fr_1fr_1fr] gap-[0.75rem] mb-[1.5rem]">




          
                    <CheckItem label="Clima Verificado" checked={permit.weatherCheck} />
                    <CheckItem label="Equipo Inspeccionado" checked={permit.equipmentCheck} />
                    <CheckItem label="Trabajador Capacitado" checked={permit.training} />
                </div>

                {/* Observaciones */}
                {permit.observations &&
        <div className="p-[1rem] bg-[var(--color-background)] rounded-[var(--radius-lg)] mb-[1.5rem]">




          
                        <h4 className="m-[0_0_0.5rem_0] text-[0.85rem] font-[700]">
                            Observaciones
                        </h4>
                        <p className="m-[0] text-[0.9rem] text-[var(--color-text)] leading-tight">
                            {permit.observations}
                        </p>
                    </div>
        }

                {/* Alerta OSHA */}
                <div className="p-[1rem] bg-[#fef3c7] border-[1px_solid_#f59e0b] rounded-[var(--radius-lg)] mb-[1.5rem] flex gap-[0.75rem]">







          
                    <AlertTriangle size={20} color="#d97706" className="shrink-0" />
                    <div>
                        <h4 className="m-[0_0_0.25rem_0] text-[0.85rem] font-[700] text-[#d97706]">
                            OSHA 1926.501
                        </h4>
                        <p className="m-[0] text-[0.8rem] text-[#92400e] leading-tight">
                            Protección contra caídas requerida para trabajos ≥ 1.8m (6 pies). Verificar anclajes y equipo antes de comenzar.
                        </p>
                    </div>
                </div>

                <button
          onClick={onClose}
          className="btn-primary w-[100%]">

          
                    Cerrar
                </button>
            </div>
        </div>);

}

function CheckItem({ label, checked }) {
  return (
    <div style={{

      background: checked ? '#f0fdf4' : '#fef2f2',
      border: `1px solid ${checked ? '#16a34a' : '#fecaca'}`




    }} className="p-[0.75rem] rounded-[var(--radius-lg)] flex items-center gap-[0.5rem]">
            {checked ?
      <CheckCircle2 size={18} color="#16a34a" /> :

      <XCircle size={18} color="#dc2626" />
      }
            <span style={{


        color: checked ? '#16a34a' : '#dc2626'
      }} className="text-[0.8rem] font-[600]">
                {label}
            </span>
        </div>);

}

function InfoDetail({ label, value }) {
  return (
    <div>
            <div className="text-[0.7rem] font-[700] text-[var(--color-text-muted)] uppercase mb-[0.25rem]">
                {label}
            </div>
            <div className="text-[0.95rem] font-[600] text-[var(--color-text)]">
                {value}
            </div>
        </div>);

}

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
  boxSizing: 'border-box' as any
};