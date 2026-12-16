import React, { useState, useEffect } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Tent, AlertTriangle, Plus, Search,
  FileText, Eye, Edit3, Trash2, CheckCircle2,
  XCircle, Clock, User, Users, Calendar,
  Shield, Wind, Droplets, Thermometer, Activity,
  BarChart3, AlertCircle, CheckSquare, XSquare, Share2, ArrowLeft, Download, Printer,
  Copy, ShieldAlert } from
'lucide-react';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import ShareModal from '../components/ShareModal';
import ConfinedSpacePdf from '../components/ConfinedSpacePdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import Breadcrumbs from '../components/Breadcrumbs';
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import { DataTable } from '../components/DataTable';
import ConfirmModal from '../components/ConfirmModal';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  evaluateConfinedAtmosphereSafety,
  canAuthorizeConfinedPermit,
  cloneConfinedPermitForShift,
  buildConfinedSpaceCapaPayload
} from '../utils/confinedSpaceHelpers';

// Límites atmosféricos según Resolución S.R.T. N° 953/10 y Res. MTEySS 295/03 Anexo IV
const ATMOSPHERIC_LIMITS = {
  oxygen: { min: 19.5, max: 23.5, unit: '%', name: 'Oxígeno', norm: 'Res. SRT 953/10' },
  lel: { min: 0, max: 10, unit: '%', name: 'LEL (Inflamabilidad)', norm: 'Res. SRT 953/10' },
  h2s: { min: 0, max: 10, unit: 'ppm', name: 'H2S (Sulfhídrico)', norm: 'Res. MTEySS 295/03' },
  co: { min: 0, max: 25, unit: 'ppm', name: 'CO (Monóxido de Carbono)', norm: 'Res. MTEySS 295/03' },
  co2: { min: 0, max: 5000, unit: 'ppm', name: 'CO2 (Dióxido de Carbono)', norm: 'Res. MTEySS 295/03' }
};

// Tipos de espacios confinados
const CONFINED_SPACE_TYPES = [
{ id: 'tank', name: 'Tanque', icon: '🛢️' },
{ id: 'vessel', name: 'Recipiente', icon: '📦' },
{ id: 'silo', name: 'Silo', icon: '🏭' },
{ id: 'pit', name: 'Fosa', icon: '⬇️' },
{ id: 'tunnel', name: 'Túnel', icon: '🚇' },
{ id: 'sewer', name: 'Alcantarilla', icon: '🕳️' },
{ id: 'manhole', name: 'Boca de Visita', icon: '⭕' },
{ id: 'other', name: 'Otro', icon: '📍' }];


// Roles en espacio confinado (OSHA)
const ROLES = [
{ id: 'entrant', name: 'Entrante', icon: '👤', color: '#3b82f6' },
{ id: 'attendant', name: 'Vigía', icon: '👁️', color: '#f59e0b' },
{ id: 'supervisor', name: 'Supervisor', icon: '👔', color: '#16a34a' },
{ id: 'rescue', name: 'Rescate', icon: '🚑', color: '#dc2626' }];


// Equipamiento requerido
const EQUIPMENT_CHECKLIST = [
{ id: 'gas_detector', name: 'Detector de Gases', icon: '💨', required: true },
{ id: 'harness', name: 'Arnés de Seguridad', icon: '🦺', required: true },
{ id: 'tripod', name: 'Trípode con Malacate', icon: '🏗️', required: true },
{ id: 'ventilator', name: 'Ventilador', icon: '💨', required: false },
{ id: 'radio', name: 'Radio Comunicación', icon: '📻', required: true },
{ id: 'light', name: 'Iluminación', icon: '💡', required: true },
{ id: 'scba', name: 'ERA (SCBA)', icon: '😷', required: false },
{ id: 'first_aid', name: 'Botiquín Primeros Auxilios', icon: '🏥', required: true },
{ id: 'fire_extinguisher', name: 'Extintor', icon: '🧯', required: true },
{ id: 'barrier', name: 'Barreras/Señalización', icon: '🚧', required: true }];


// Estados del permiso
const PERMIT_STATUS = {
  draft: { label: 'BORRADOR', color: '#6b7280', bg: '#f3f4f6' },
  pending: { label: 'PENDIENTE', color: '#f59e0b', bg: '#fffbeb' },
  active: { label: 'ACTIVO', color: '#16a34a', bg: '#f0fdf4' },
  suspended: { label: 'SUSPENDIDO', color: '#dc2626', bg: '#fef2f2' },
  completed: { label: 'COMPLETADO', color: '#3b82f6', bg: '#eff6ff' },
  expired: { label: 'EXPIRADO', color: '#9ca3af', bg: '#f9fafb' }
};

// Hazards potenciales
const POTENTIAL_HAZARDS = [
{ id: 'atmospheric', name: 'Atmosférico Peligroso', icon: '💨' },
{ id: 'engulfment', name: 'Atrapamiento', icon: '🌊' },
{ id: 'configuration', name: 'Configuración', icon: '📐' },
{ id: 'electrical', name: 'Eléctrico', icon: '⚡' },
{ id: 'mechanical', name: 'Mecánico', icon: '🔧' },
{ id: 'thermal', name: 'Térmico', icon: '🔥' },
{ id: 'noise', name: 'Ruido', icon: '🔊' },
{ id: 'fall', name: 'Caída', icon: '⬇️' },
{ id: 'chemical', name: 'Químico', icon: '🧪' },
{ id: 'biological', name: 'Biológico', icon: '🦠' }];


export default function ConfinedSpace(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  const navigate = useNavigate();
  const [permits, setPermits] = useState([]);
  const [activePermits, setActivePermits] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [activeTab, setActiveTab] = useState('permits');
  const [showAtmosphericModal, setShowAtmosphericModal] = useState(false);
  const [currentPermitForReading, setCurrentPermitForReading] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [selectedPermit, setSelectedPermit] = useState(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [directPrintItem, setDirectPrintItem] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const handleDirectPrint = (item: any) => {
    requirePro(() => {
      setDirectPrintItem(item);
      const docTitle = `PTSEC_Confinado_${String(item?.spaceName || 'Recinto').replace(/\s+/g, '_')}`;
      setTimeout(() => {
        printElementAsDocument('confined-space-direct-print', docTitle, false);
      }, 150);
    });
  };

  const handlePreview = (item: any) => {
    setPreviewItem(item);
  };

  const handleDownloadPreviewPdf = async (item: any) => {
    if (!item || isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const safeName = (item.spaceName || 'Recinto').replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `PTSEC_${safeName}_${new Date().toISOString().split('T')[0]}.pdf`;
        const blob = await generatePdfBlob('confined-space-table-preview');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir / PDF.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.success('PDF descargado correctamente');
      } catch (e) {
        console.error(e);
        toast.error('Error al descargar el PDF');
      } finally {
        setIsDownloadingPdf(false);
      }
    });
  };

  // --- Pre-Entry Checklist State ---
  const PRE_ENTRY_ITEMS = [
  { id: 'pe1', emoji: '💨', label: 'Atmósfera verificada (O₂, LEL, CO, H₂S)', critical: true },
  { id: 'pe2', emoji: '🦺', label: 'Arnés de seguridad y malacate listos', critical: true },
  { id: 'pe3', emoji: '📻', label: 'Comunicación de radio establecida', critical: true },
  { id: 'pe4', emoji: '👁️', label: 'Vigía asignado y en posición', critical: true },
  { id: 'pe5', emoji: '🚨', label: 'Plan de rescate definido y conocido', critical: true },
  { id: 'pe6', emoji: '💡', label: 'Iluminación adecuada instalada', critical: false },
  { id: 'pe7', emoji: '💨', label: 'Ventilación forzada activa (si aplica)', critical: false },
  { id: 'pe8', emoji: '🧯', label: 'Extintor a la vista y operativo', critical: false },
  { id: 'pe9', emoji: '🚧', label: 'Zona delimitada y señalizada', critical: false },
  { id: 'pe10', emoji: '📋', label: 'Permiso de trabajo vigente y firmado', critical: true }];

  const [preEntryChecks, setPreEntryChecks] = useState<Record<string, boolean>>(
    Object.fromEntries(PRE_ENTRY_ITEMS.map((i) => [i.id, false]))
  );
  const preEntryDone = Object.values(preEntryChecks).filter(Boolean).length;
  const criticalItems = PRE_ENTRY_ITEMS.filter((i) => i.critical);
  const allCriticalDone = criticalItems.every((i) => preEntryChecks[i.id]);
  const preEntryPct = Math.round(preEntryDone / PRE_ENTRY_ITEMS.length * 100);
  const semaphoreColor = allCriticalDone && preEntryPct === 100 ? '#10b981' : allCriticalDone ? '#f59e0b' : '#ef4444';
  const semaphoreLabel = allCriticalDone && preEntryPct === 100 ? '✅ AUTORIZADO PARA INGRESAR' : allCriticalDone ? '⚠️ INCOMPLETO — Verificar items opcionales' : '🚫 ENTRADA PROHIBIDA — Items críticos pendientes';

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadData = () => {

      setPermits(safeGetLocalStorage<any[]>('confined_space_permits_db', []));
      setActivePermits(safeGetLocalStorage<any[]>('confined_space_active_db', []));
    };

    loadData();

    const handleStorageChange = (e) => {
      if (e.key === 'confined_space_permits_db' || e.key === 'confined_space_active_db') {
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

  const savePermits = (data) => {
    localStorage.setItem('confined_space_permits_db', JSON.stringify(data));
    setPermits(data);
    syncCollection('confined_space_permits_db', data);
  };

  const saveActivePermits = (data) => {
    localStorage.setItem('confined_space_active_db', JSON.stringify(data));
    setActivePermits(data);
    syncCollection('confined_space_active_db', data);
  };


  const authorizePermit = (permitId) => {
    const permit = permits.find((p) => p.id === permitId);
    if (!permit) return;

    const authCheck = canAuthorizeConfinedPermit(permit);
    if (!authCheck.allowed) {
      toast.error(authCheck.reason || 'Atmósfera peligrosa: no se puede autorizar el ingreso.');
      return;
    }

    const now = new Date().toISOString();
    const validUntil = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(); // 8 horas

    const authorizedPermit = {
      ...permit,
      status: 'active',
      authorizedAt: now,
      validFrom: now,
      validUntil
    };

    const updatedPermits = permits.map((p) =>
    p.id === permitId ? authorizedPermit : p
    );
    savePermits(updatedPermits);

    const updatedActive = [authorizedPermit, ...activePermits.filter((p) => p.id !== permitId)];
    saveActivePermits(updatedActive);
    toast.success('Permiso autorizado por 8 horas');
  };

  const suspendPermit = (permitId) => {
    const updatedPermits = permits.map((p) =>
    p.id === permitId ? { ...p, status: 'suspended' } : p
    );
    savePermits(updatedPermits);
    saveActivePermits(activePermits.filter((p) => p.id !== permitId));
    toast('Permiso suspendido', { icon: '⚠️' });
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
    toast.success('Permiso completado y cerrado');
  };

  const clonePermit = (permit: any) => {
    const cloned = cloneConfinedPermitForShift(permit);
    navigate('/confined-space/new', { state: { cloneData: cloned } });
    toast.success('Permiso clonado para nuevo turno (requiere re-medición de gases)');
  };

  const createCapaForPermit = (permit: any, reading?: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const capaPayload = buildConfinedSpaceCapaPayload(permit, reading, activeCompany?.name);
    const updated = [capaPayload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('CAPA creada por desvío crítico en Espacio Confinado');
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

  const addAtmosphericReading = (reading) => {
    if (!currentPermitForReading) return;
    const prevReadings = Array.isArray(currentPermitForReading.atmosphericReadings)
      ? currentPermitForReading.atmosphericReadings
      : [];
    const evalRes = evaluateConfinedAtmosphereSafety(reading);
    const isDanger = evalRes.status === 'danger';
    const nextStatus =
      isDanger && currentPermitForReading.status === 'active'
        ? 'suspended'
        : currentPermitForReading.status;

    const updatedPermit = {
      ...currentPermitForReading,
      status: nextStatus,
      atmosphericStatus: evalRes.status,
      isSafeToEnter: evalRes.isSafeToEnter,
      atmosphericReadings: [
        ...prevReadings,
        {
          ...reading,
          timestamp: new Date().toISOString(),
          status: evalRes.status
        }
      ]
    };

    // Update in permits
    const updatedPermits = permits.map((p) =>
      p.id === updatedPermit.id ? updatedPermit : p
    );
    savePermits(updatedPermits);

    // Si es peligroso, remover de permisos activos inmediatamente
    if (isDanger) {
      saveActivePermits(activePermits.filter((p) => p.id !== updatedPermit.id));
      toast.error(
        `¡PELIGRO ATMOSFÉRICO! Permiso suspendido automáticamente: ${evalRes.reasons.join(' | ')}`,
        { duration: 6000 }
      );
    } else {
      const updatedActive = activePermits.map((p) =>
        p.id === updatedPermit.id ? updatedPermit : p
      );
      saveActivePermits(updatedActive);
      toast.success('Lectura atmosférica registrada');
    }

    setCurrentPermitForReading(updatedPermit);
  };

  const activeCompanyName = activeCompany?.name?.trim().toLowerCase() || '';
  const activeCompanyCuit = activeCompany?.cuit?.trim() || '';

  const companyPermits = permits.filter((p: any) => {
    if (!activeCompany) return true;
    return (
      (!p.companyName && !p.cuit) ||
      (activeCompanyCuit && p.cuit === activeCompanyCuit) ||
      (activeCompanyName && (p.companyName || '').toLowerCase().includes(activeCompanyName))
    );
  });

  const isPermitAlert = (p: any) =>
    p.status === 'suspended' || p.isSafeToEnter === false || p.atmosphericStatus === 'danger';

  const filteredPermits = companyPermits.filter((p: any) => {
    const matchesSearch =
      (p.spaceName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.location || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.companyName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.team?.attendant || '').toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (filterStatus === 'all') return true;
    if (filterStatus === 'alert') return isPermitAlert(p);
    return p.status === filterStatus;
  });

  // Estadísticas (filtradas por empresa activa)
  const stats = {
    total: companyPermits.length,
    active: companyPermits.filter((p: any) => p.status === 'active').length,
    pending: companyPermits.filter((p: any) => p.status === 'pending' || p.status === 'draft').length,
    completed: companyPermits.filter((p: any) => p.status === 'completed').length,
    alert: companyPermits.filter((p: any) => isPermitAlert(p)).length,
    spaceTypes: companyPermits.reduce((acc: any, p: any) => {
      if (p.spaceType) acc[p.spaceType] = (acc[p.spaceType] || 0) + 1;
      return acc;
    }, {}),
  };

  const columns = [
    {
      header: 'Recinto / Ubicación',
      accessor: 'spaceName',
      render: (item: any) => {
        const stType = CONFINED_SPACE_TYPES.find((t) => t.id === item.spaceType);
        return (
          <div className="flex flex-col">
            <span className="font-black text-[13px] text-slate-900 dark:text-white">
              {stType ? `${stType.icon} ` : '🕳️ '}
              {item.spaceName || 'Sin Nombre'}
            </span>
            <span className="font-semibold text-[11px] text-slate-500 dark:text-slate-400">
              📍 {item.location || 'Sin ubicación'} {item.team?.attendant ? `· Vigía: ${item.team.attendant}` : ''}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Atmósfera',
      accessor: 'atmosphericStatus',
      render: (item: any) => {
        const g = item.gasMonitoring || {};
        const safe = item.isSafeToEnter !== false && item.atmosphericStatus !== 'danger';
        return (
          <div className="flex flex-col gap-0.5">
            <span className={`text-[11px] font-black ${safe ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              {safe ? '✓ Atmósfera Segura' : '✗ Alerta de Gases'}
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-500">
              O₂:{g.o2 || '-'}% · LEL:{g.lel || '-'}% · CO:{g.co || '-'}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Fecha',
      accessor: 'createdAt',
      render: (item: any) => (
        <span className="font-extrabold text-xs text-slate-800 dark:text-slate-200">
          {item.createdAt ? new Date(item.createdAt).toLocaleDateString('es-AR') : '—'}
        </span>
      ),
    },
    {
      header: 'Estado',
      accessor: 'status',
      render: (item: any) => {
        const st = (PERMIT_STATUS as any)[item.status] || PERMIT_STATUS.draft;
        return (
          <span
            style={{
              backgroundColor: st.bg,
              color: st.color,
              border: `1px solid ${st.color}40`,
              padding: '4px 10px',
              borderRadius: '9999px',
              fontSize: '11px',
              fontWeight: '900',
              display: 'inline-block',
            }}
          >
            {st.label}
          </span>
        );
      },
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          {isPermitAlert(item) && (
            <button
              onClick={() => createCapaForPermit(item)}
              title="Generar CAPA por desvío crítico"
              style={{ padding: '4px 8px', minHeight: 'unset' }}
              className="rounded-md bg-rose-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <ShieldAlert size={12} /> CAPA
            </button>
          )}
          <button
            onClick={() => {
              setCurrentPermitForReading(item);
              setShowAtmosphericModal(true);
            }}
            title="Registrar lectura de gases"
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-indigo-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Activity size={12} /> Gases
          </button>
          <button
            onClick={() => handlePreview(item)}
            title="Vista Previa A4"
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-sky-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Eye size={12} /> Previa
          </button>
          <button
            onClick={() => handleDirectPrint(item)}
            title="Imprimir PDF Directo"
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-teal-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Printer size={12} /> PDF
          </button>
          <button
            onClick={() => navigate('/confined-space/new', { state: { editData: item } })}
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-amber-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Edit3 size={12} /> Editar
          </button>
          <button
            onClick={() => clonePermit(item)}
            title="Clonar para nuevo turno"
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-blue-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Copy size={12} />
          </button>
          <button
            onClick={() => requirePro(() => setShareItem(item))}
            title="Compartir PDF"
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-emerald-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Share2 size={12} />
          </button>
          <button
            onClick={() => deletePermit(item.id)}
            title="Eliminar"
            style={{ padding: '4px 8px', minHeight: 'unset' }}
            className="rounded-md bg-red-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
          >
            <Trash2 size={12} />
          </button>
        </div>
      ),
    },
  ];

  const exportToCsv = () => {
    if (permits.length === 0) {
      toast.error('No hay permisos registrados para exportar');
      return;
    }

    const headers = [
      'ID_PERMISO',
      'CUIT',
      'EMPRESA',
      'ESPACIO_CONFINADO',
      'TIPO_RECINTO',
      'UBICACION',
      'FECHA',
      'O2_PCT',
      'LEL_PCT',
      'CO_PPM',
      'H2S_PPM',
      'ESTADO_ATMOSFERICO',
      'VIGIA_STANDBY',
      'SUPERVISOR',
      'ESTADO_PERMISO'
    ];

    const rows = permits.map((p: any) => [
      `"${p.id || ''}"`,
      `"${p.cuit || ''}"`,
      `"${(p.companyName || '').replace(/"/g, '""')}"`,
      `"${(p.spaceName || '').replace(/"/g, '""')}"`,
      `"${p.spaceType || ''}"`,
      `"${(p.location || '').replace(/"/g, '""')}"`,
      `"${p.createdAt ? new Date(p.createdAt).toLocaleDateString('es-AR') : ''}"`,
      `"${p.gasMonitoring?.o2 || ''}"`,
      `"${p.gasMonitoring?.lel || ''}"`,
      `"${p.gasMonitoring?.co || ''}"`,
      `"${p.gasMonitoring?.h2s || ''}"`,
      `"${p.atmosphericStatus || (p.isSafeToEnter ? 'SEGURO' : 'ALERTA')}"`,
      `"${(p.team?.attendant || '').replace(/"/g, '""')}"`,
      `"${(p.team?.supervisor || '').replace(/"/g, '""')}"`,
      `"${p.status || ''}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `permisos_espacios_confinados_srt953_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
                  <FileText size={20} />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                    Vista Previa A4 • Permiso en Espacio Confinado PTSEC
                  </h2>
                  <p className="text-xs text-slate-400">
                    {previewItem.spaceName || 'Recinto'} • {previewItem.location || 'Planta'} • Res. SRT 953/10
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownloadPreviewPdf(previewItem)}
                  disabled={isDownloadingPdf}
                  style={{ padding: '8px 12px', minHeight: 'unset' }}
                  className="flex items-center gap-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-60 rounded-xl shadow-lg transition-all cursor-pointer"
                >
                  <Download size={16} /> <span className="hidden sm:inline">{isDownloadingPdf ? 'Generando...' : 'Descargar'}</span>
                </button>
                <button
                  onClick={() =>
                    requirePro(() =>
                      printElementAsDocument(
                        'confined-space-table-preview',
                        `PTSEC_Confinado_${String(previewItem?.spaceName || 'Recinto').replace(/\s+/g, '_')}`,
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
                  <XCircle size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-950/70">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                <ConfinedSpacePdf
                  data={previewItem}
                  customId="confined-space-table-preview"
                />
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span>Resolución SRT 953/10 & Res. 295/03 • Renglones y párrafos preservados</span>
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
      <div className="ats-pdf-offscreen" aria-hidden="true">
        {directPrintItem && (
          <ConfinedSpacePdf
            data={directPrintItem}
            customId="confined-space-direct-print"
          />
        )}
      </div>
      <ShareModal
        isOpen={!!shareItem}
        open={!!shareItem}
        onClose={() => setShareItem(null)}
        title={`Espacio Confinado - ${shareItem?.spaceName || ''}`}
        text={shareItem ? `🕳️ Permiso Ingreso Espacio Confinado\n🆔 Espacio: ${shareItem.spaceName}\n📍 Ubicación: ${shareItem.location}\n📅 Fecha: ${new Date(shareItem.createdAt).toLocaleDateString('es-AR')}` : ''}
        rawMessage={shareItem ? `🕳️ Permiso Ingreso Espacio Confinado\n🆔 Espacio: ${shareItem.spaceName}\n📍 Ubicación: ${shareItem.location}\n📅 Fecha: ${new Date(shareItem.createdAt).toLocaleDateString('es-AR')}` : ''}
        elementIdToPrint="pdf-content-confined"
        fileName={`Espacio_Confinado_${shareItem?.spaceName || 'Sin_Nombre'}.pdf`}
      />

      <div className="fixed left-[0] opacity-[0.01] top-[0] pointer-events-none" aria-hidden="true">
        {shareItem && <ConfinedSpacePdf data={shareItem} customId="pdf-content-confined" />}
      </div>

      <PremiumHeader
        title="Espacios Confinados"
        subtitle="Res. S.R.T. N° 953/10 & Res. 295/03 • Permisos PTSEC, monitoreo atmosférico y rescate"
        icon={<Tent size={36} color="#ffffff" />}
        logoSrc="/logos/espacios-confinados.png"
      />

      {/* Top Summary Cards (KPIs) — Estilo Aptitudes Médicas */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
        <div
          onClick={() => {
            setActiveTab('permits');
            setFilterStatus('all');
          }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'permits' && filterStatus === 'all'
              ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 shadow-md'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-blue-400'
          }`}
        >
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total</span>
            <Tent size={18} />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{stats.total}</div>
          <span className="text-[11px] text-slate-500">Permisos cargados</span>
        </div>

        <div
          onClick={() => {
            setActiveTab('permits');
            setFilterStatus('active');
          }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'permits' && filterStatus === 'active'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-md'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Activos</span>
            <CheckCircle2 size={18} />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.active}</div>
          <span className="text-[11px] text-slate-500">Ingreso habilitado</span>
        </div>

        <div
          onClick={() => {
            setActiveTab('permits');
            setFilterStatus('pending');
          }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'permits' && filterStatus === 'pending'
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
          onClick={() => {
            setActiveTab('permits');
            setFilterStatus('completed');
          }}
          className={`p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'permits' && filterStatus === 'completed'
              ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500 shadow-md'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-purple-400'
          }`}
        >
          <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Completados</span>
            <CheckSquare size={18} />
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400">{stats.completed}</div>
          <span className="text-[11px] text-slate-500">Jornadas cerradas</span>
        </div>

        <div
          onClick={() => {
            setActiveTab('permits');
            setFilterStatus('alert');
          }}
          className={`col-span-2 md:col-span-1 p-4 rounded-2xl border transition-all cursor-pointer ${
            activeTab === 'permits' && filterStatus === 'alert'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-md'
              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-rose-400'
          }`}
        >
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Alertas / Susp.</span>
            <XCircle size={18} />
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{stats.alert}</div>
          <span className="text-[11px] text-slate-500">Requiere acción</span>
        </div>
      </div>

      {/* Buscador, Herramientas, Filtros y Tabla / Tarjetas — Estilo Aptitudes Médicas */}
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
              placeholder="Buscar recinto, ubicación o vigía..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ paddingLeft: '2.25rem', marginBottom: 0 }}
              className="w-full py-2 pr-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white shadow-xs focus:border-blue-500 outline-none transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'preentry' ? 'permits' : 'preentry')}
              style={{ padding: '8px 12px', minHeight: 'unset' }}
              className={`rounded-xl border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'preentry'
                  ? 'bg-slate-900 text-amber-300 border-amber-400'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              <Shield size={14} /> Pre-Entrada
            </button>

            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'limits' ? 'permits' : 'limits')}
              style={{ padding: '8px 12px', minHeight: 'unset' }}
              className={`rounded-xl border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'limits'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              <Activity size={14} /> Límites Gases
            </button>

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
              onClick={(e) => {
                e.preventDefault();
                navigate('/confined-space/new');
              }}
              style={{ padding: '8px 14px', minHeight: 'unset' }}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={14} /> Nuevo Permiso PTSEC
            </button>
          </div>
        </div>

        {/* Filter Tabs (Dark Mode Safe) */}
        {activeTab === 'permits' && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            {[
              { id: 'all', label: `Todos (${stats.total})`, activeCls: 'bg-blue-600 text-white border-blue-600' },
              { id: 'active', label: `Activos (${stats.active})`, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
              { id: 'pending', label: `Pendientes (${stats.pending})`, activeCls: 'bg-amber-500 text-white border-amber-500' },
              { id: 'completed', label: `Completados (${stats.completed})`, activeCls: 'bg-purple-600 text-white border-purple-600' },
              { id: 'alert', label: `Alertas / Susp. (${stats.alert})`, activeCls: 'bg-rose-600 text-white border-rose-600' },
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
        )}

        {/* Vista Permisos: Tarjetas Móvil vs DataTable Desktop */}
        {activeTab === 'permits' && (
          isMobile ? (
            <div className="space-y-3">
              {filteredPermits.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                  <div className="text-xs font-bold text-slate-500">
                    No hay permisos de espacio confinado cargados para este filtro.
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/confined-space/new')}
                    style={{ padding: '8px 16px', minHeight: 'unset' }}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} /> Nuevo Permiso PTSEC
                  </button>
                </div>
              ) : (
                filteredPermits.map((item: any) => {
                  const st = (PERMIT_STATUS as any)[item.status] || PERMIT_STATUS.draft;
                  const g = item.gasMonitoring || {};
                  const safe = item.isSafeToEnter !== false && item.atmosphericStatus !== 'danger';
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="m-0 text-sm font-black text-slate-900 dark:text-white truncate">
                            {item.spaceName || 'Sin Nombre'}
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
                        <span className={safe ? 'text-emerald-600 dark:text-emerald-400 font-black' : 'text-rose-600 dark:text-rose-400 font-black'}>
                          {safe ? '✓ Gases OK' : '✗ Alerta'}
                        </span>
                        <span className="font-mono font-bold">
                          O₂:{g.o2 || '-'}% · LEL:{g.lel || '-'}%
                        </span>
                        <span>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('es-AR') : '—'}</span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isPermitAlert(item) && (
                          <button
                            onClick={() => createCapaForPermit(item)}
                            style={{ padding: '5px 8px', minHeight: 'unset' }}
                            className="rounded-md bg-rose-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldAlert size={12} /> CAPA
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setCurrentPermitForReading(item);
                            setShowAtmosphericModal(true);
                          }}
                          style={{ padding: '5px 8px', minHeight: 'unset' }}
                          className="rounded-md bg-indigo-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
                        >
                          <Activity size={12} /> Gases
                        </button>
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
                          onClick={() => navigate('/confined-space/new', { state: { editData: item } })}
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
                emptyMessage="No hay permisos de espacio confinado cargados."
                emptyIcon={<Tent size={48} />}
              />
            </div>
          )
        )}
      </div>

            {activeTab === 'preentry' &&
      <div className="flex flex-col gap-[1.5rem]">
                    {/* Semaphore Panel */}
                    <div style={{

          background: `${semaphoreColor}12`,
          border: `2px solid ${semaphoreColor}`


        }} className="p-[2rem] rounded-[20px] text-center">
                        <div className="text-[3rem] mb-[0.5rem]">
                            {allCriticalDone && preEntryPct === 100 ? '🟢' : allCriticalDone ? '🟡' : '🔴'}
                        </div>
                        <div style={{ color: semaphoreColor }} className="text-[1.1rem] font-[900] mb-[0.5rem]">
                            {semaphoreLabel}
                        </div>
                        <div className="h-[8px] bg-[rgba(0,0,0,0.1)] rounded-[999px] m-[1rem_auto] max-w-[300px] overflow-[hidden]">
                            <div style={{ width: `${preEntryPct}%`, background: semaphoreColor }} className="h-[100%] rounded-[999px] transition-[width_0.5s_ease]" />
                        </div>
                        <div className="text-[0.85rem] text-[var(--color-text-muted)] font-[700]">
                            {preEntryDone} / {PRE_ENTRY_ITEMS.length} verificaciones completadas
                        </div>
                        {preEntryPct === 100 &&
          <button
            onClick={() => setPreEntryChecks(Object.fromEntries(PRE_ENTRY_ITEMS.map((i) => [i.id, false])))} className="mt-[1rem] p-[0.5rem_1.2rem] bg-[var(--color-surface)] border-[1px_solid_var(--color-border)] rounded-[12px] cursor-pointer text-[0.75rem] font-[700] text-[var(--color-text-muted)]">

            
                                Reiniciar Verificación
                            </button>
          }
                    </div>

                    {/* Checklist Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {PRE_ENTRY_ITEMS.map((item) => {
            const done = preEntryChecks[item.id];
            return (
              <button
                key={item.id}
                onClick={() => setPreEntryChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                style={{


                  background: done ? 'rgba(16,185,129,0.08)' : 'var(--color-surface)',
                  border: `2px solid ${done ? '#10b981' : item.critical ? 'rgba(239,68,68,0.4)' : 'var(--color-border)'}`




                }} className="flex items-center gap-[1rem] p-[1rem_1.2rem] rounded-[14px] cursor-pointer text-left transition-[all_0.2s]">
                
                                    <div style={{


                  background: done ? '#10b981' : 'var(--color-background)',
                  border: `2px solid ${done ? '#10b981' : item.critical ? '#ef4444' : 'var(--color-border)'}`,

                  fontSize: done ? '1rem' : '0.9rem',

                  color: done ? '#fff' : 'inherit'
                }} className="w-[36px] h-[36px] shrink-0 rounded-[50%] flex items-center justify-center transition-[all_0.25s]">
                                        {done ? '✓' : item.emoji}
                                    </div>
                                    <div>
                                        <div style={{ color: done ? '#10b981' : 'var(--color-text)' }} className="font-[700] text-[0.88rem]">
                                            {item.label}
                                        </div>
                                        <div style={{ color: item.critical ? '#ef4444' : 'var(--color-text-muted)' }} className="text-[0.65rem] font-[700] mt-[0.2rem]">
                                            {item.critical ? '🔴 OBLIGATORIO' : '🟟 Recomendado'}
                                        </div>
                                    </div>
                                </button>);

          })}
                    </div>
                </div>
      }

            {activeTab === 'active' &&
      <ActivePermitsList
        activePermits={activePermits}
        onComplete={completePermit}
        onSuspend={suspendPermit}
        onView={setSelectedPermit}
        onShare={(permit) => setShareItem(permit)}
        onAddReading={(permit) => {
          setCurrentPermitForReading(permit);
          setShowAtmosphericModal(true);
        }} />

      }

            {activeTab === 'limits' &&
      <AtmosphericLimitsPanel limits={ATMOSPHERIC_LIMITS} />
      }


            {/* Modal de Detalle */}
            {selectedPermit &&
      <PermitDetailModal
        permit={selectedPermit}
        statusConfig={PERMIT_STATUS[selectedPermit.status] || PERMIT_STATUS.draft}
        onClose={() => setSelectedPermit(null)}
        onPreview={(p: any) => {
          setSelectedPermit(null);
          handlePreview(p);
        }}
        onDirectPrint={(p: any) => handleDirectPrint(p)}
        CONFINED_SPACE_TYPES={CONFINED_SPACE_TYPES}
        POTENTIAL_HAZARDS={POTENTIAL_HAZARDS}
        EQUIPMENT_CHECKLIST={EQUIPMENT_CHECKLIST}
        ROLES={ROLES} />

      }

            {/* Modal de Lectura Atmosférica */}
            {showAtmosphericModal && currentPermitForReading &&
      <AtmosphericReadingModal
        permit={currentPermitForReading}
        onSave={addAtmosphericReading}
        onClose={() => {
          setShowAtmosphericModal(false);
          setCurrentPermitForReading(null);
        }}
        limits={ATMOSPHERIC_LIMITS} />

      }

            <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, payload: null })}
        onConfirm={executeDelete}
        title="¿Eliminar permiso?"
        message="Esta acción no se puede deshacer."
        iconEmoji="🗑️" />
      
        </div>
    </AnimatedPage>);

}


function StatCard({ icon, label, value, color, gradient }) {
  return (
    <div className="card p-[1.25rem] bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border-subtle)] relative overflow-[hidden]">





      
            <div style={{





        background: gradient


      }} className="absolute top-[-20px] right-[-20px] w-[80px] h-[80px] rounded-[50%] opacity-[0.1]" />
            <div className="flex items-center gap-[0.75rem] mb-[0.5rem]">
                <div style={{


          background: gradient,




          boxShadow: `0 4px 15px ${color}40`
        }} className="w-[40px] h-[40px] rounded-[var(--radius-lg)] flex items-center justify-center">
                    {React.cloneElement(icon, { color: '#ffffff', size: 20 })}
                </div>
            </div>
            <div className="text-[1.5rem] font-[900] text-[var(--color-text)] leading-tight">
                {value}
            </div>
            <div className="text-[0.75rem] font-[600] text-[var(--color-text-muted)] leading-tight mt-[0.2rem]">
                {label}
            </div>
        </div>);

}

function TabButton({ active, onClick, icon, label, count, badge }) {
  return (
    <button
      onClick={onClick}
      style={{




        background: active ? 'var(--color-primary)' : 'transparent',
        color: active ? '#fff' : 'var(--color-text-muted)'







      }} className="flex items-center gap-[0.5rem] p-[0.75rem_1.25rem] border-none rounded-[var(--radius-lg)_var(--radius-lg)_0_0] cursor-pointer font-[700] text-[0.9rem] transition-[all_var(--transition-fast)] relative">
      
            {icon}
            {label}
            {count !== undefined &&
      <span style={{

        background: active ? 'rgba(255,255,255,0.2)' : 'var(--color-background)'



      }} className="p-[0.2rem_0.5rem] rounded-[var(--radius-full)] text-[0.75rem] font-[800]">
                    {count}
                </span>
      }
            {badge > 0 &&
      <span className="absolute top-[-4px] right-[-4px] w-[20px] h-[20px] bg-[#ef4444] text-[#fff] rounded-[50%] flex items-center justify-center text-[0.7rem] font-[900]">













        
                    {badge}
                </span>
      }
        </button>);

}

function PermitCard({ permit, statusConfig, onAuthorize, onSuspend, onComplete, onView, onEdit, onClone, onCreateCapa, onShare, onDelete, onPreview, onDirectPrint }: any) {
  const spaceType = CONFINED_SPACE_TYPES.find((t) => t.id === permit.spaceType);
  const isExpired = permit.validUntil && new Date(permit.validUntil) < new Date();
  const hasAtmosphereAlert = permit.status === 'suspended' || permit.isSafeToEnter === false || permit.atmosphericStatus === 'danger';

  return (
    <div className="card p-[1.25rem] flex flex-wrap items-center gap-[1rem] transition-[all_var(--transition-fast)]" style={{






      borderLeft: `4px solid ${isExpired ? '#9ca3af' : statusConfig.color}`
    }}>
            {/* Icono */}
            <div style={{
        background: `${isExpired ? '#9ca3af' : statusConfig.color}15`
      }} className="w-[56px] h-[56px] rounded-[var(--radius-xl)] flex items-center justify-center shrink-0">
                <Tent size={28} color={isExpired ? '#9ca3af' : statusConfig.color} strokeWidth={2.5} />
            </div>

            <div className="flex-[1_1_200px] min-w-0">
                <div className="flex items-center gap-[0.75rem] mb-[0.5rem] flex-wrap">
                    <h3 className="m-[0] text-[1.1rem] font-[800] text-[var(--color-text)] truncate max-w-[calc(100vw_-_200px)]">
                        {spaceType?.icon} {permit.spaceName}
                    </h3>
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase shrink-0" style={{ backgroundColor: statusConfig.bg, color: statusConfig.color }}>
                        {isExpired ? 'EXPIRADO' : statusConfig.label}
                    </span>
                </div>
                <div className="flex flex-wrap gap-[1rem] text-[0.85rem] text-[var(--color-text-muted)] font-[500]">
                    <span className="flex items-center gap-[0.35rem]">
                        <Tent size={14} />
                        {permit.location || 'Sin ubicación'}
                    </span>
                    <span className="flex items-center gap-[0.35rem]">
                        <Users size={14} />
                        {permit.team?.entrants?.length || 0} entrantes
                    </span>
                    <span className="flex items-center gap-[0.35rem]">
                        <Calendar size={14} />
                        {permit.validUntil ? new Date(permit.validUntil).toLocaleDateString('es-AR') : '-'}
                    </span>
                </div>
            </div>

            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-[1rem] mt-[1rem] pt-[1rem] border-t border-[var(--color-border)]">
                <span className="text-[0.75rem] text-[var(--color-text-muted)] font-[600] flex items-center gap-[0.4rem]">
                    <Clock size={14} /> Creado: {new Date(permit.createdAt).toLocaleDateString()}
                </span>
                <div className="flex gap-[0.5rem] flex-wrap">
                    {permit.status === 'pending' &&
                        <button
                            onClick={onAuthorize}
                            title="Autorizar Permiso" className="p-[0.6rem] border-none rounded-[8px] cursor-pointer shadow-sm hover:-translate-y-0.5 transition-[all_var(--transition-fast)]" style={{ backgroundColor: '#16a34a', color: '#fff' }}>
                            <CheckCircle2 size={18} />
                        </button>
                    }
                    {permit.status === 'active' &&
                        <>
                            <button
                                onClick={onSuspend}
                                title="Suspender Permiso" className="p-[0.6rem] border-none rounded-[8px] cursor-pointer shadow-sm hover:-translate-y-0.5 transition-[all_var(--transition-fast)]" style={{ backgroundColor: '#f59e0b', color: '#fff' }}>
                                <AlertTriangle size={18} />
                            </button>
                            <button
                                onClick={onComplete}
                                title="Completar Permiso" className="p-[0.6rem] border-none rounded-[8px] cursor-pointer shadow-sm hover:-translate-y-0.5 transition-[all_var(--transition-fast)]" style={{ backgroundColor: '#0ea5e9', color: '#fff' }}>
                                <CheckSquare size={18} />
                            </button>
                        </>
                    }
                    {hasAtmosphereAlert && onCreateCapa &&
                        <button
                            onClick={onCreateCapa}
                            title="Crear CAPA por atmósfera peligrosa o suspensión"
                            style={{ backgroundColor: '#b91c1c', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <ShieldAlert size={12} /> CAPA
                        </button>
                    }
                    {onPreview &&
                        <button
                            onClick={onPreview}
                            title="Vista Previa A4 y Descargar PDF"
                            style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <FileText size={12} /> PDF A4
                        </button>
                    }
                    {onClone &&
                        <button
                            onClick={onClone}
                            title="Clonar permiso para nuevo turno"
                            style={{ backgroundColor: '#7c3aed', color: '#ffffff', border: 'none', padding: '4px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Copy size={12} /> Clonar
                        </button>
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
        </div>);

}

function EmptyState({ onAdd }) {
  return (
    <div className="p-[4rem_2rem] text-center bg-[var(--gradient-card)] rounded-[var(--radius-2xl)] border-[2px_dashed_var(--color-border)]">





      
            <div className="w-[80px] h-[80px] m-[0_auto_1.5rem] bg-[var(--color-background)] rounded-[50%] flex items-center justify-center">








        
                <Tent size={40} color="var(--color-text-muted)" />
            </div>
            <h3 className="m-[0_0_0.5rem_0] text-[1.25rem] font-[800] text-[var(--color-text)]">




        
                Sin Permisos de Espacio Confinado
            </h3>
            <p className="m-[0_0_1.5rem_0] text-[var(--color-text-muted)] text-[0.95rem]">



        
                Creá permisos de entrada según OSHA 1910.146
            </p>
            <button
        onClick={onAdd}
        className="btn-primary w-[auto] m-[0]">

        
                <Plus size={20} className="mr-[0.5rem]" />
                Primer Permiso
            </button>
        </div>);

}

function ActivePermitsList({ activePermits, onComplete, onSuspend, onView, onShare, onAddReading }) {
  if (activePermits.length === 0) {
    return (
      <div className="p-[3rem_2rem] text-center bg-[var(--gradient-card)] rounded-[var(--radius-2xl)] border-[2px_dashed_var(--color-border)]">





        
                <CheckCircle2 size={48} color="#16a34a" className="mb-[1rem]" />
                <h3 className="m-[0_0_0.5rem_0] text-[1.1rem] font-[800]">
                    ¡No hay permisos activos!
                </h3>
                <p className="text-[var(--color-text-muted)] text-[0.95rem]">
                    No hay entradas a espacios confinados en curso.
                </p>
            </div>);

  }

  return (
    <div className="flex flex-col gap-4">
            {activePermits.map((permit) => {
        const spaceType = CONFINED_SPACE_TYPES.find((t) => t.id === permit.spaceType);
        const isExpired = permit.validUntil && new Date(permit.validUntil) < new Date();
        const timeRemaining = permit.validUntil ?
        Math.max(0, Math.floor((new Date(permit.validUntil).getTime() - new Date().getTime()) / (1000 * 60 * 60))) :
        0;

        return (
          <div key={permit.id} className="card p-[1.5rem] flex flex-wrap items-center gap-[1rem]" style={{





            border: isExpired ? '2px solid #9ca3af' : '2px solid #16a34a',
            background: isExpired ? '#f9fafb' : '#f0fdf4'
          }}>
                        <div className="flex items-center gap-[1rem] flex-wrap w-[100%]">
                            <div style={{


                background: isExpired ?
                'linear-gradient(135deg, #9ca3af, #6b7280)' :
                'linear-gradient(135deg, #16a34a, #059669)',







                animation: isExpired ? 'none' : 'pulse 2s infinite'
              }} className="w-[72px] h-[72px] rounded-[var(--radius-xl)] flex flex-col items-center justify-center text-[#fff] shrink-0">
                                <Tent size={32} strokeWidth={2.5} />
                                <span className="text-[0.65rem] font-[700] mt-[2px]">
                                    {timeRemaining}h
                                </span>
                            </div>
                            <div className="flex-[1_1_200px]">
                                <div className="flex items-center gap-[0.75rem] mb-[0.5rem] flex-wrap">
                                    <h3 className="m-0 text-xl font-black">
                                        {spaceType?.icon} {permit.spaceName}
                                    </h3>
                                    {isExpired &&
                  <span className="p-[0.35rem_0.75rem] bg-[#9ca3af] text-[#fff] rounded-[var(--radius-full)] text-[0.7rem] font-[800] uppercase">







                    
                                            EXPIRADO
                                        </span>
                  }
                                </div>
                                <p className="m-[0.25rem_0_0_0] text-[var(--color-text-muted)] text-[0.9rem]">
                                    {permit.location} • Vigía: {permit.team?.attendant || 'Sin asignar'}
                                </p>
                                <div className="flex gap-[0.5rem] mt-[0.75rem] flex-wrap">
                                    <span className="p-[0.35rem_0.65rem] bg-[#3b82f6] text-[#fff] rounded-[var(--radius-full)] text-[0.75rem] font-[700]">






                    
                                        <User size={12} className="inline mr-[4px]" />
                                        {permit.team?.entrants?.length || 0} Entrante(s)
                                    </span>
                                    <span className="p-[0.35rem_0.65rem] bg-[#f59e0b] text-[#fff] rounded-[var(--radius-full)] text-[0.75rem] font-[700]">






                    
                                        <Eye size={12} className="inline mr-[4px]" />
                                        {permit.atmosphericReadings?.length || 0} Mediciones
                                    </span>
                                    {!isExpired &&
                  <span className="p-[0.35rem_0.65rem] bg-[#16a34a] text-[#fff] rounded-[var(--radius-full)] text-[0.75rem] font-[700]">






                    
                                            <Clock size={12} className="inline mr-[4px]" />
                                            Vence en {timeRemaining}h
                                        </span>
                  }
                                </div>
                            </div>
                            <div className="flex gap-[0.5rem] flex-wrap">
                                <button
                  onClick={() => onAddReading(permit)}
                  className="btn-outline p-[0.6rem_0.75rem]"

                  disabled={isExpired}>
                  
                                    <Wind size={18} />
                                    Medir
                                </button>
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

function AtmosphericLimitsPanel({ limits }) {
  return (
    <div className="flex flex-col gap-[1.5rem]">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
                <h3 className="m-[0_0_1.5rem_0] text-[1rem] font-[800]">
                    <Activity size={20} className="inline mr-[0.5rem]" />
                    Límites Atmosféricos Oficiales (Res. S.R.T. N° 953/10 & Res. MTEySS 295/03 Anexo IV)
                </h3>
                <div className="grid grid-template-columns-[repeat(auto-fit,_minmax(250px,_1fr))] gap-[1rem]">
                    {Object.entries(limits).map(([key, limitVal]: [string, any]) =>
          <div key={key} style={{

            background: key === 'oxygen' ? '#eff6ff' : '#f0fdf4',
            border: `1px solid ${key === 'oxygen' ? '#3b82f6' : '#16a34a'}`

          }} className="p-[1.25rem] rounded-[var(--radius-xl)]">
                            <div className="flex justify-between items-center mb-[0.75rem]">
                                <span className="text-[0.75rem] font-[700] text-[var(--color-text-muted)] uppercase">
                                    {limitVal.name}
                                </span>
                                <span style={{ color: key === 'oxygen' ? '#3b82f6' : '#16a34a' }} className="text-[0.7rem] font-[700]">
                                    {limitVal.unit}
                                </span>
                            </div>
                            <div className="flex items-baseline gap-[0.5rem]">
                                <span className="text-[2.5rem] font-[900] text-[var(--color-text)]">
                                    {limitVal.min}
                                </span>
                                <span className="text-[1.5rem] font-[700] text-[var(--color-text-muted)]">
                                    - {limitVal.max}
                                </span>
                            </div>
                            {key === 'oxygen' &&
            <div className="mt-[0.75rem] text-[0.8rem] text-[var(--color-text-muted)]">
                                    <AlertCircle size={14} className="inline mr-[4px]" />
                                    Nivel normal: 20.9%
                                </div>
            }
                        </div>
          )}
                </div>
            </div>

            {/* Referencia rápida */}
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
                <h3 className="m-[0_0_1rem_0] text-[1rem] font-[800]">
                    <AlertTriangle size={20} className="inline mr-[0.5rem]" />
                    Condiciones de Peligro Inmediato
                </h3>
                <div className="grid grid-template-columns-[repeat(auto-fit,_minmax(200px,_1fr))] gap-[0.75rem]">
                    <DangerItem
            condition="Oxígeno < 19.5%"
            consequence="Hipoxia, pérdida de conciencia"
            color="#dc2626" />
          
                    <DangerItem
            condition="Oxígeno > 23.5%"
            consequence="Riesgo de incendio aumentado"
            color="#dc2626" />
          
                    <DangerItem
            condition="LEL > 10%"
            consequence="Atmósfera explosiva"
            color="#dc2626" />
          
                    <DangerItem
            condition="H2S > 10 ppm"
            consequence="Tóxico, olor a huevo podrido"
            color="#dc2626" />
          
                    <DangerItem
            condition="CO > 35 ppm"
            consequence="Veneno silencioso, sin olor"
            color="#dc2626" />
          
                </div>
            </div>
        </div>);

}

function DangerItem({ condition, consequence, color }) {
  return (
    <div style={{

      background: `${color}10`,
      border: `1px solid ${color}30`

    }} className="p-[0.75rem] rounded-[var(--radius-lg)]">
            <div style={{ color }} className="text-[0.85rem] font-[800] mb-[0.25rem]">
                {condition}
            </div>
            <div className="text-[0.75rem] text-[var(--color-text-muted)]">
                {consequence}
            </div>
        </div>);

}



// Modal de Detalle
function PermitDetailModal({ permit, statusConfig, onClose, onPreview, onDirectPrint, CONFINED_SPACE_TYPES, POTENTIAL_HAZARDS, EQUIPMENT_CHECKLIST, ROLES }: any) {
  const spaceType = CONFINED_SPACE_TYPES.find((t) => t.id === permit.spaceType);
  const isExpired = permit.validUntil && new Date(permit.validUntil) < new Date();

  return (
    <div className="modal-fullscreen-overlay" onClick={onClose} style={{ zIndex: 1000, display: 'flex', padding: '2rem' }}>
            <div
        className="bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto m-auto relative"
        onClick={(e) => e.stopPropagation()}>
        
                {/* Header */}
                <div style={{

          background: `${statusConfig.bg}`,
          borderBottom: `2px solid ${statusConfig.color}`
        }} className="p-[1.5rem] flex justify-between items-center mb-[1.5rem]">
                    <div className="flex items-center gap-4">
                        <div style={{
              background: `linear-gradient(135deg, ${isExpired ? '#9ca3af' : statusConfig.color}, ${isExpired ? '#6b7280' : statusConfig.color}cc)`
            }} className="w-[64px] h-[64px] rounded-[var(--radius-xl)] flex items-center justify-center text-[#fff]">
                            <Tent size={32} strokeWidth={2.5} />
                        </div>
                        <div>
                            <h2 className="m-0 text-2xl font-black">
                                {spaceType?.icon} {permit.spaceName}
                            </h2>
                            <p className="m-[0.25rem_0_0_0] text-[var(--color-text-muted)] text-[0.9rem]">
                                {permit.location || 'Sin ubicación'} • {isExpired ? 'EXPIRADO' : statusConfig.label}
                            </p>
                        </div>
                    </div>
                    <button
            onClick={onClose}
            className="p-2 bg-[rgba(0,0,0,0.05)] hover:bg-[rgba(0,0,0,0.1)] rounded-lg transition-colors">
                        <XCircle size={24} />
                    </button>
                </div>
                
                <div className="px-[1.5rem] pb-[1.5rem]">

                {/* Información del espacio */}
                <div className="mb-6">
                    <h3 className="text-sm font-extrabold mb-3 uppercase text-[var(--color-text)]">
                        Información del Espacio
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-[1rem]">
                        <InfoDetail label="Tipo" value={spaceType?.name || '-'} />
                        <InfoDetail label="Departamento" value={permit.department || '-'} />
                        <InfoDetail label="Válido Desde" value={permit.validFrom ? new Date(permit.validFrom).toLocaleString() : '-'} />
                        <InfoDetail label="Válido Hasta" value={permit.validUntil ? new Date(permit.validUntil).toLocaleString() : '-'} />
                    </div>
                </div>

                {/* Peligros */}
                {permit.hazards?.length > 0 &&
        <div className="mb-6">
                        <h3 className="text-sm font-extrabold mb-3 uppercase">
                            Peligros Identificados
                        </h3>
                        <div className="flex flex-wrap gap-[0.5rem]">
                            {permit.hazards.map((hazardId) => {
              const hazard = POTENTIAL_HAZARDS.find((h) => h.id === hazardId);
              return (
                <span key={hazardId} className="p-[0.5rem_0.85rem] bg-[#fef2f2] border-[1px_solid_#fecaca] rounded-[var(--radius-full)] text-[0.8rem] font-[700] text-[#dc2626] flex items-center gap-[0.35rem]">










                  
                                        <span>{hazard?.icon}</span>
                                        {hazard?.name}
                                    </span>);

            })}
                        </div>
                    </div>
        }

                {/* Equipo */}
                <div className="mb-6">
                    <h3 className="text-sm font-extrabold mb-3 uppercase">
                        Equipamiento
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {permit.equipment?.filter((e) => e.checked).map((equip) =>
            <span key={equip.id} className="p-[0.5rem] bg-[#f0fdf4] border-[1px_solid_#16a34a] rounded-[var(--radius-lg)] text-[0.8rem] font-[600] flex items-center gap-[0.35rem]">









              
                                <span>{equip.icon}</span>
                                {equip.name}
                            </span>
            )}
                    </div>
                </div>

                {/* Equipo de Trabajo */}
                <div className="mb-6">
                    <h3 className="text-sm font-extrabold mb-3 uppercase">
                        Equipo de Trabajo
                    </h3>
                    <div className="grid grid-template-columns-[1fr_1fr] gap-[1rem]">
                        <div>
                            <div className="text-[0.7rem] font-[700] text-[var(--color-text-muted)] mb-[0.5rem]">
                                Entrantes ({permit.team?.entrants?.length || 0})
                            </div>
                            {permit.team?.entrants?.map((entrant, idx) =>
              <div key={idx} className="p-[0.5rem_0.75rem] bg-[#eff6ff] rounded-[var(--radius-md)] mb-[0.5rem] text-[0.9rem] font-[600]">






                
                                    <User size={14} className="inline mr-[6px]" />
                                    {entrant}
                                </div>
              )}
                        </div>
                        <div>
                            <RoleItem role={ROLES.find((r) => r.id === 'attendant')} name={permit.team?.attendant} />
                            <RoleItem role={ROLES.find((r) => r.id === 'supervisor')} name={permit.team?.supervisor} />
                            <RoleItem role={ROLES.find((r) => r.id === 'rescue')} name={permit.team?.rescue} />
                        </div>
                    </div>
                </div>

                {/* Lecturas atmosféricas */}
                {permit.atmosphericReadings?.length > 0 &&
        <div className="mb-6">
                        <h3 className="text-sm font-extrabold mb-3 uppercase">
                            Lecturas Atmosféricas ({permit.atmosphericReadings.length})
                        </h3>
                        <div className="flex flex-col gap-[0.5rem]">
                            {permit.atmosphericReadings.slice(-5).map((reading, idx) =>
            <div key={idx} style={{

              background: reading.status === 'safe' ? '#f0fdf4' : reading.status === 'warning' ? '#fffbeb' : '#fef2f2',
              border: `1px solid ${reading.status === 'safe' ? '#16a34a' : reading.status === 'warning' ? '#f59e0b' : '#dc2626'}`

            }} className="p-[0.75rem] rounded-[var(--radius-lg)]">
                                    <div className="flex justify-between mb-[0.5rem]">
                                        <span className="text-[0.75rem] font-[700]">
                                            {new Date(reading.timestamp).toLocaleString()}
                                        </span>
                                        <span style={{




                  background: reading.status === 'safe' ? '#16a34a' : reading.status === 'warning' ? '#f59e0b' : '#dc2626'

                }} className="text-[0.7rem] font-[800] p-[0.25rem_0.5rem] rounded-[var(--radius-full)] text-[#fff]">
                                            {reading.status === 'safe' ? 'SEGURO' : reading.status === 'warning' ? 'PRECAUCIÓN' : 'PELIGRO'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[0.85rem]">
                                        <div>O₂: <strong>{reading.oxygen}%</strong></div>
                                        <div>LEL: <strong>{reading.lel}%</strong></div>
                                        <div>H₂S: <strong>{reading.h2s} ppm</strong></div>
                                        <div>CO: <strong>{reading.co} ppm</strong></div>
                                    </div>
                                </div>
            )}
                        </div>
                    </div>
        }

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
                            OSHA 1910.146
                        </h4>
                        <p className="m-[0] text-[0.8rem] text-[#92400e] leading-tight">
                            Permiso requerido para espacios confinados. Verificar atmósfera antes y durante la entrada.
                        </p>
                    </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => onPreview(permit)}
                    className="flex-1 py-3 px-4 rounded-xl font-extrabold text-xs uppercase bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Eye size={16} /> Previa A4
                  </button>
                  <button
                    onClick={() => onDirectPrint(permit)}
                    className="flex-1 py-3 px-4 rounded-xl font-extrabold text-xs uppercase bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer size={16} /> PDF
                  </button>
                  <button
                    onClick={onClose}
                    className="btn-primary flex-1"
                  >
                    Cerrar
                  </button>
                </div>
                </div>
            </div>
        </div>);

}

function RoleItem({ role, name }) {
  if (!name) return null;
  return (
    <div style={{

      background: `${role?.color}15`,




      color: role?.color



    }} className="p-[0.5rem_0.75rem] rounded-[var(--radius-md)] mb-[0.5rem] text-[0.9rem] font-[600] flex items-center gap-[0.5rem]">
            <span>{role?.icon}</span>
            <div>
                <div className="text-[0.7rem] font-[700] opacity-[0.8]">{role?.name}</div>
                <div>{name}</div>
            </div>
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

// Modal de Lectura Atmosférica
function AtmosphericReadingModal({ permit, onSave, onClose, limits }) {
  const [reading, setReading] = useState({
    oxygen: '',
    lel: '',
    h2s: '',
    co: ''
  });

  const handleSave = () => {
    onSave({
      oxygen: parseFloat(reading.oxygen) || 0,
      lel: parseFloat(reading.lel) || 0,
      h2s: parseFloat(reading.h2s) || 0,
      co: parseFloat(reading.co) || 0
    });
    onClose();
  };

  const getStatus = () => {
    const o2 = parseFloat(reading.oxygen);
    const l = parseFloat(reading.lel);
    const h = parseFloat(reading.h2s);
    const c = parseFloat(reading.co);

    if (!isNaN(o2) && (o2 < limits.oxygen.min || o2 > limits.oxygen.max)) return { status: 'danger', text: 'PELIGRO - OXÍGENO' };
    if (!isNaN(l) && l > limits.lel.max) return { status: 'danger', text: 'PELIGRO - LEL' };
    if (!isNaN(h) && h > limits.h2s.max) return { status: 'danger', text: 'PELIGRO - H2S' };
    if (!isNaN(c) && c > limits.co.max) return { status: 'danger', text: 'PELIGRO - CO' };

    if (!isNaN(o2) && o2 < 20.9) return { status: 'warning', text: 'PRECAUCIÓN' };
    if (!isNaN(l) && l > 0) return { status: 'warning', text: 'PRECAUCIÓN' };

    return { status: 'safe', text: 'SEGURO' };
  };

  const currentStatus = getStatus();

  return (
    <div className="modal-fullscreen-overlay" onClick={onClose}>
            <div
        className="card w-[100%] max-w-[500px] m-[auto]"





        onClick={(e) => e.stopPropagation()}>
        
                <div className="flex justify-between items-center mb-[1.5rem]">




          
                    <h2 className="m-[0] text-[1.25rem] font-[900]">
                        <Wind size={20} className="inline mr-[0.5rem]" />
                        Lectura Atmosférica
                    </h2>
                    <button
            onClick={onClose}
            className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300 transition-colors">
            
                        <XCircle size={24} />
                    </button>
                </div>

                {/* Estado actual */}
                <div style={{

          background: currentStatus.status === 'safe' ? '#f0fdf4' : currentStatus.status === 'warning' ? '#fffbeb' : '#fef2f2',
          border: `2px solid ${currentStatus.status === 'safe' ? '#16a34a' : currentStatus.status === 'warning' ? '#f59e0b' : '#dc2626'}`



        }} className="p-[1rem] rounded-[var(--radius-xl)] mb-[1.5rem] text-center">
                    <div style={{


            color: currentStatus.status === 'safe' ? '#16a34a' : currentStatus.status === 'warning' ? '#f59e0b' : '#dc2626'
          }} className="text-[1.5rem] font-[900]">
                        {currentStatus.text}
                    </div>
                </div>

                {/* Campos de lectura */}
                <div className="grid grid-template-columns-[1fr_1fr] gap-[1rem] mb-[1.5rem]">
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">Oxígeno (O₂) %</label>
                        <input
              type="number"
              step="0.1"
              value={reading.oxygen}
              onChange={(e) => setReading({ ...reading, oxygen: e.target.value })}
              style={{
                ...inputStyle,
                background: reading.oxygen && (reading.oxygen < limits.oxygen.min || reading.oxygen > limits.oxygen.max) ? '#fef2f2' : 'var(--color-surface)',
                borderColor: reading.oxygen && (reading.oxygen < limits.oxygen.min || reading.oxygen > limits.oxygen.max) ? '#dc2626' : 'var(--color-input-border)'
              }}
              placeholder="20.9" />
            
                        <div className="text-[0.7rem] text-[var(--color-text-muted)] mt-[0.25rem]">
                            Rango: {limits.oxygen.min} - {limits.oxygen.max}%
                        </div>
                    </div>
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">LEL %</label>
                        <input
              type="number"
              step="0.1"
              value={reading.lel}
              onChange={(e) => setReading({ ...reading, lel: e.target.value })}
              style={{
                ...inputStyle,
                background: reading.lel && reading.lel > limits.lel.max ? '#fef2f2' : 'var(--color-surface)',
                borderColor: reading.lel && reading.lel > limits.lel.max ? '#dc2626' : 'var(--color-input-border)'
              }}
              placeholder="0" />
            
                        <div className="text-[0.7rem] text-[var(--color-text-muted)] mt-[0.25rem]">
                            Máx: {limits.lel.max}%
                        </div>
                    </div>
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">H₂S (ppm)</label>
                        <input
              type="number"
              step="0.1"
              value={reading.h2s}
              onChange={(e) => setReading({ ...reading, h2s: e.target.value })}
              style={{
                ...inputStyle,
                background: reading.h2s && reading.h2s > limits.h2s.max ? '#fef2f2' : 'var(--color-surface)',
                borderColor: reading.h2s && reading.h2s > limits.h2s.max ? '#dc2626' : 'var(--color-input-border)'
              }}
              placeholder="0" />
            
                        <div className="text-[0.7rem] text-[var(--color-text-muted)] mt-[0.25rem]">
                            Máx: {limits.h2s.max} ppm
                        </div>
                    </div>
                    <div>
                        <label className="block mb-2 text-sm font-semibold text-slate-400">CO (ppm)</label>
                        <input
              type="number"
              step="0.1"
              value={reading.co}
              onChange={(e) => setReading({ ...reading, co: e.target.value })}
              style={{
                ...inputStyle,
                background: reading.co && reading.co > limits.co.max ? '#fef2f2' : 'var(--color-surface)',
                borderColor: reading.co && reading.co > limits.co.max ? '#dc2626' : 'var(--color-input-border)'
              }}
              placeholder="0" />
            
                        <div className="text-[0.7rem] text-[var(--color-text-muted)] mt-[0.25rem]">
                            Máx: {limits.co.max} ppm
                        </div>
                    </div>
                </div>

                <div className="flex gap-[1rem]">


          
                    <button
            onClick={onClose}
            className="flex-1 p-3 bg-slate-800 border border-slate-700 rounded-xl font-bold text-slate-300 hover:bg-slate-700 transition-colors">
            
                        Cancelar
                    </button>
                    <button
            onClick={(e) => {e.preventDefault();handleSave();}}
            className="btn-primary flex-[1]">

            
                        Guardar Lectura
                    </button>
                </div>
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
  boxSizing: 'border-box' as const
};