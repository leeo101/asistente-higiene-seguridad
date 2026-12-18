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
import ModuleHeader from '../components/ModuleHeader';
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
  { id: 'tank', name: 'Tanque' },
  { id: 'vessel', name: 'Recipiente' },
  { id: 'silo', name: 'Silo' },
  { id: 'pit', name: 'Fosa' },
  { id: 'tunnel', name: 'Túnel' },
  { id: 'sewer', name: 'Alcantarilla' },
  { id: 'manhole', name: 'Boca de Visita' },
  { id: 'other', name: 'Otro' }
];

// Roles en espacio confinado (Res. SRT 953/10)
const ROLES = [
  { id: 'entrant', name: 'Entrante', color: '#475569' },
  { id: 'attendant', name: 'Vigía', color: '#D97706' },
  { id: 'supervisor', name: 'Supervisor', color: '#16A34A' },
  { id: 'rescue', name: 'Rescate', color: '#DC2626' }
];

// Equipamiento requerido
const EQUIPMENT_CHECKLIST = [
  { id: 'gas_detector', name: 'Detector de Gases', required: true },
  { id: 'harness', name: 'Arnés de Seguridad', required: true },
  { id: 'tripod', name: 'Trípode con Malacate', required: true },
  { id: 'ventilator', name: 'Ventilador', required: false },
  { id: 'radio', name: 'Radio Comunicación', required: true },
  { id: 'light', name: 'Iluminación', required: true },
  { id: 'scba', name: 'ERA (SCBA)', required: false },
  { id: 'first_aid', name: 'Botiquín Primeros Auxilios', required: true },
  { id: 'fire_extinguisher', name: 'Extintor', required: true },
  { id: 'barrier', name: 'Barreras/Señalización', required: true }
];

// Estados del permiso
const PERMIT_STATUS = {
  draft: { label: 'BORRADOR', color: '#64748B', bg: 'rgba(100, 116, 139, 0.12)' },
  pending: { label: 'PENDIENTE', color: '#D97706', bg: 'rgba(245, 158, 11, 0.12)' },
  active: { label: 'ACTIVO', color: '#16A34A', bg: 'rgba(22, 163, 74, 0.12)' },
  suspended: { label: 'SUSPENDIDO', color: '#DC2626', bg: 'rgba(220, 38, 38, 0.12)' },
  completed: { label: 'COMPLETADO', color: '#475569', bg: 'rgba(71, 85, 105, 0.12)' },
  expired: { label: 'EXPIRADO', color: '#64748B', bg: 'rgba(100, 116, 139, 0.12)' }
};

// Peligros potenciales
const POTENTIAL_HAZARDS = [
  { id: 'atmospheric', name: 'Atmosférico Peligroso' },
  { id: 'engulfment', name: 'Atrapamiento' },
  { id: 'configuration', name: 'Configuración' },
  { id: 'electrical', name: 'Eléctrico' },
  { id: 'mechanical', name: 'Mecánico' },
  { id: 'thermal', name: 'Térmico' },
  { id: 'noise', name: 'Ruido' },
  { id: 'fall', name: 'Caída' },
  { id: 'chemical', name: 'Químico' },
  { id: 'biological', name: 'Biológico' }
];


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
    { id: 'pe1', label: 'Atmósfera verificada (O₂, LEL, CO, H₂S)', critical: true },
    { id: 'pe2', label: 'Arnés de seguridad y malacate listos', critical: true },
    { id: 'pe3', label: 'Comunicación de radio establecida', critical: true },
    { id: 'pe4', label: 'Vigía asignado y en posición', critical: true },
    { id: 'pe5', label: 'Plan de rescate definido y conocido', critical: true },
    { id: 'pe6', label: 'Iluminación adecuada instalada', critical: false },
    { id: 'pe7', label: 'Ventilación forzada activa (si aplica)', critical: false },
    { id: 'pe8', label: 'Extintor a la vista y operativo', critical: false },
    { id: 'pe9', label: 'Zona delimitada y señalizada', critical: false },
    { id: 'pe10', label: 'Permiso de trabajo vigente y firmado', critical: true }
  ];

  const [preEntryChecks, setPreEntryChecks] = useState<Record<string, boolean>>(
    Object.fromEntries(PRE_ENTRY_ITEMS.map((i) => [i.id, false]))
  );
  const preEntryDone = Object.values(preEntryChecks).filter(Boolean).length;
  const criticalItems = PRE_ENTRY_ITEMS.filter((i) => i.critical);
  const allCriticalDone = criticalItems.every((i) => preEntryChecks[i.id]);
  const preEntryPct = Math.round(preEntryDone / PRE_ENTRY_ITEMS.length * 100);
  const semaphoreColor = allCriticalDone && preEntryPct === 100 ? '#16A34A' : allCriticalDone ? '#D97706' : '#DC2626';
  const semaphoreLabel = allCriticalDone && preEntryPct === 100 ? 'AUTORIZADO PARA INGRESAR' : allCriticalDone ? 'INCOMPLETO — Verificar ítems recomendados' : 'ENTRADA PROHIBIDA — Ítems críticos pendientes';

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
            <span className="font-bold text-[13px] text-[var(--color-text)]">
              {item.spaceName || 'Sin Nombre'}
            </span>
            <span className="font-medium text-[11px] text-[var(--color-text-muted)]">
              {stType ? `${stType.name} · ` : ''}{item.location || 'Sin ubicación'}{item.team?.attendant ? ` · Vigía: ${item.team.attendant}` : ''}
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
            <span className="text-[11px] font-bold" style={{ color: safe ? '#16A34A' : '#DC2626' }}>
              {safe ? 'Atmósfera Segura' : 'Alerta de Gases'}
            </span>
            <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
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
        <span className="font-mono font-semibold text-xs text-[var(--color-text)]">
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
              padding: '3px 8px',
              borderRadius: '4px',
              fontSize: '10px',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontWeight: 700,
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
        <div className="flex items-center gap-1 flex-nowrap">
          {isPermitAlert(item) && (
            <button
              type="button"
              onClick={() => createCapaForPermit(item)}
              title="Generar CAPA por desvío crítico"
              style={{
                padding: '5px 7px',
                minHeight: 'unset',
                background: 'rgba(220, 38, 38, 0.08)',
                color: '#DC2626',
                border: '1px solid rgba(220, 38, 38, 0.3)',
                borderRadius: '5px',
                boxShadow: 'none',
                marginBottom: 0
              }}
              className="text-[10px] font-mono font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <ShieldAlert size={13} /> CAPA
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCurrentPermitForReading(item);
              setShowAtmosphericModal(true);
            }}
            title="Registrar lectura de gases"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Activity size={14} />
          </button>
          <button
            type="button"
            onClick={() => handlePreview(item)}
            title="Vista Previa A4"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Eye size={14} />
          </button>
          <button
            type="button"
            onClick={() => handleDirectPrint(item)}
            title="Imprimir / PDF"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Printer size={14} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/confined-space/new', { state: { editData: item } })}
            title="Editar permiso"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Edit3 size={14} />
          </button>
          <button
            type="button"
            onClick={() => clonePermit(item)}
            title="Clonar para nuevo turno"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            onClick={() => requirePro(() => setShareItem(item))}
            title="Compartir PDF"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Share2 size={14} />
          </button>
          <button
            type="button"
            onClick={() => deletePermit(item.id)}
            title="Eliminar"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: '#DC2626',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Trash2 size={14} />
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
      <div className="container pb-[5.5rem] min-h-[100vh] flex flex-col" style={{ paddingTop: '6.25rem' }}>
      {/* Modal de Previsualización A4 */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
          style={{ backgroundColor: 'rgba(11, 13, 16, 0.76)' }}
        >
          <div
            className="relative w-full max-w-[960px] h-[92vh] flex flex-col rounded-lg overflow-hidden"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          >
            <div
              className="flex items-center justify-between px-4 sm:px-5 py-3 select-none gap-2"
              style={{ borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="p-2 rounded-md shrink-0"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                >
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold leading-tight truncate m-0" style={{ color: 'var(--color-text)' }}>
                    Vista Previa A4 · Permiso en Espacio Confinado PTSEC
                  </h2>
                  <p className="text-xs truncate m-0" style={{ color: 'var(--color-text-muted)' }}>
                    {previewItem.spaceName || 'Recinto'} · {previewItem.location || 'Planta'} · Res. SRT 953/10
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownloadPreviewPdf(previewItem)}
                  disabled={isDownloadingPdf}
                  style={{
                    padding: '8px 12px',
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  <Download size={15} /> <span className="hidden sm:inline">{isDownloadingPdf ? 'Generando...' : 'Descargar'}</span>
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
                  style={{
                    padding: '8px 14px',
                    minHeight: 'unset',
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Printer size={15} /> <span className="hidden sm:inline">Imprimir / PDF</span>
                </button>
                <button
                  onClick={() => setPreviewItem(null)}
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
                  title="Cerrar vista previa"
                >
                  <XCircle size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-200 dark:bg-slate-950">
              <div className="w-fit min-w-[210mm] mx-auto bg-white rounded-md overflow-hidden border border-slate-300">
                <ConfinedSpacePdf
                  data={previewItem}
                  customId="confined-space-table-preview"
                />
              </div>
            </div>

            <div
              className="px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs"
              style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}
            >
              <span>Resolución SRT 953/10 &amp; Res. 295/03 · Formato A4</span>
              <button
                onClick={() => setPreviewItem(null)}
                style={{
                  padding: '6px 12px',
                  minHeight: 'unset',
                  background: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="text-xs font-semibold cursor-pointer"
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
        text={shareItem ? `Permiso Ingreso Espacio Confinado\nEspacio: ${shareItem.spaceName}\nUbicación: ${shareItem.location}\nFecha: ${new Date(shareItem.createdAt).toLocaleDateString('es-AR')}` : ''}
        rawMessage={shareItem ? `Permiso Ingreso Espacio Confinado\nEspacio: ${shareItem.spaceName}\nUbicación: ${shareItem.location}\nFecha: ${new Date(shareItem.createdAt).toLocaleDateString('es-AR')}` : ''}
        elementIdToPrint="pdf-content-confined"
        fileName={`Espacio_Confinado_${shareItem?.spaceName || 'Sin_Nombre'}.pdf`}
      />

      <div className="fixed left-[0] opacity-[0.01] top-[0] pointer-events-none" aria-hidden="true">
        {shareItem && <ConfinedSpacePdf data={shareItem} customId="pdf-content-confined" />}
      </div>

      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Espacios Confinados' }
        ]}
        title="Espacios Confinados"
        subtitle="Res. S.R.T. N° 953/10 & Res. 295/03 · Permisos PTSEC, monitoreo atmosférico y rescate"
        action={
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              navigate('/confined-space/new');
            }}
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
            <Plus size={16} /> Nuevo Permiso PTSEC
          </button>
        }
      />

      {/* 5 Tarjetas KPI Uniformes */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {(
          [
            {
              key: 'all',
              label: 'Total',
              value: stats.total,
              desc: 'Permisos cargados',
              dot: '#64748B',
              numColor: 'var(--color-text)',
              icon: <Tent size={15} style={{ color: 'var(--color-text-muted)' }} />
            },
            {
              key: 'active',
              label: 'Activos',
              value: stats.active,
              desc: 'Ingreso habilitado',
              dot: '#16A34A',
              numColor: '#16A34A',
              icon: <CheckCircle2 size={15} style={{ color: 'var(--color-text-muted)' }} />
            },
            {
              key: 'pending',
              label: 'Pendientes',
              value: stats.pending,
              desc: 'Por autorizar',
              dot: '#F59E0B',
              numColor: '#D97706',
              icon: <Clock size={15} style={{ color: 'var(--color-text-muted)' }} />
            },
            {
              key: 'completed',
              label: 'Completados',
              value: stats.completed,
              desc: 'Jornadas cerradas',
              dot: '#64748B',
              numColor: 'var(--color-text)',
              icon: <CheckSquare size={15} style={{ color: 'var(--color-text-muted)' }} />
            },
            {
              key: 'alert',
              label: 'Alertas / Susp.',
              value: stats.alert,
              desc: 'Requiere acción',
              dot: '#DC2626',
              numColor: '#DC2626',
              icon: <XCircle size={15} style={{ color: 'var(--color-text-muted)' }} />,
              spanMobile: true
            }
          ] as const
        ).map((kpi) => {
          const isActive = activeTab === 'permits' && filterStatus === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => {
                setActiveTab('permits');
                setFilterStatus(kpi.key);
              }}
              className={`text-left p-3.5 rounded-lg transition-colors cursor-pointer ${
                'spanMobile' in kpi && kpi.spanMobile ? 'col-span-2 md:col-span-1' : ''
              }`}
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

      {/* Buscador, Herramientas, Filtros y Tabla / Tarjetas */}
      <div className="mt-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Input de Búsqueda */}
          <div className="relative flex-1 max-w-md">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar recinto, ubicación o vigía..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                paddingLeft: '2.25rem',
                marginBottom: 0,
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text)',
                borderRadius: '6px'
              }}
              className="w-full py-2 pr-3 text-xs font-medium outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'preentry' ? 'permits' : 'preentry')}
              style={{
                padding: '8px 12px',
                minHeight: 'unset',
                background: activeTab === 'preentry' ? '#F59E0B' : 'var(--color-surface)',
                color: activeTab === 'preentry' ? '#0B0D10' : 'var(--color-text)',
                border: activeTab === 'preentry' ? '1px solid #D97706' : '1px solid var(--color-border)',
                borderRadius: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
              className="text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Shield size={14} /> Pre-Entrada
            </button>

            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'limits' ? 'permits' : 'limits')}
              style={{
                padding: '8px 12px',
                minHeight: 'unset',
                background: activeTab === 'limits' ? '#F59E0B' : 'var(--color-surface)',
                color: activeTab === 'limits' ? '#0B0D10' : 'var(--color-text)',
                border: activeTab === 'limits' ? '1px solid #D97706' : '1px solid var(--color-border)',
                borderRadius: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
              className="text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Activity size={14} /> Límites Gases
            </button>

            <button
              type="button"
              onClick={exportToCsv}
              style={{
                padding: '8px 12px',
                minHeight: 'unset',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                boxShadow: 'none',
                marginBottom: 0
              }}
              className="text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Download size={14} /> CSV
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        {activeTab === 'permits' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {[
              { id: 'all', label: `Todos (${stats.total})` },
              { id: 'active', label: `Activos (${stats.active})` },
              { id: 'pending', label: `Pendientes (${stats.pending})` },
              { id: 'completed', label: `Completados (${stats.completed})` },
              { id: 'alert', label: `Alertas / Susp. (${stats.alert})` },
            ].map((tab) => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  style={{
                    padding: '6px 11px',
                    minHeight: 'unset',
                    background: active ? '#F59E0B' : 'var(--color-surface)',
                    color: active ? '#0B0D10' : 'var(--color-text-muted)',
                    border: active ? '1px solid #D97706' : '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="font-bold whitespace-nowrap cursor-pointer transition-colors"
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Vista Permisos: Tarjetas Móvil vs DataTable Desktop */}
        {activeTab === 'permits' && (
          isMobile ? (
            <div className="space-y-3">
              {filteredPermits.length === 0 ? (
                <div
                  className="p-8 rounded-lg text-center space-y-3"
                  style={{ background: 'var(--color-surface)', border: '1px dashed var(--color-border)' }}
                >
                  <div className="text-xs font-semibold text-[var(--color-text-muted)]">
                    No hay permisos de espacio confinado cargados para este filtro.
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/confined-space/new')}
                    style={{
                      padding: '8px 14px',
                      minHeight: 'unset',
                      background: '#F59E0B',
                      color: '#0B0D10',
                      border: '1px solid #D97706',
                      borderRadius: '6px',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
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
                      className="p-3.5 rounded-lg space-y-3"
                      style={{
                        background: 'var(--color-surface)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="m-0 text-sm font-bold text-[var(--color-text)] truncate">
                            {item.spaceName || 'Sin Nombre'}
                          </h3>
                          <p className="m-0 text-xs font-medium text-[var(--color-text-muted)] truncate">
                            {item.location || 'Sin ubicación'}
                          </p>
                        </div>
                        <span
                          className="shrink-0"
                          style={{
                            backgroundColor: st.bg,
                            color: st.color,
                            border: `1px solid ${st.color}40`,
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '10px',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            fontWeight: 700,
                          }}
                        >
                          {st.label}
                        </span>
                      </div>

                      <div
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] p-2.5 rounded-md"
                        style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                      >
                        <span className="font-bold" style={{ color: safe ? '#16A34A' : '#DC2626' }}>
                          {safe ? 'Gases OK' : 'Alerta Gases'}
                        </span>
                        <span className="font-mono font-semibold text-[var(--color-text)]">
                          O₂:{g.o2 || '-'}% · LEL:{g.lel || '-'}%
                        </span>
                        <span className="font-mono text-[var(--color-text-muted)]">
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString('es-AR') : '—'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[var(--color-border)]">
                        {isPermitAlert(item) && (
                          <button
                            type="button"
                            onClick={() => createCapaForPermit(item)}
                            style={{
                              padding: '5px 8px',
                              minHeight: 'unset',
                              background: 'rgba(220, 38, 38, 0.08)',
                              color: '#DC2626',
                              border: '1px solid rgba(220, 38, 38, 0.3)',
                              borderRadius: '5px',
                              boxShadow: 'none',
                              marginBottom: 0
                            }}
                            className="text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldAlert size={12} /> CAPA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentPermitForReading(item);
                            setShowAtmosphericModal(true);
                          }}
                          style={{
                            padding: '5px 8px',
                            minHeight: 'unset',
                            background: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            borderRadius: '5px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          className="text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Activity size={12} /> Gases
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreview(item)}
                          style={{
                            padding: '5px 8px',
                            minHeight: 'unset',
                            background: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            borderRadius: '5px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          className="text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye size={12} /> Previa
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDirectPrint(item)}
                          style={{
                            padding: '5px 8px',
                            minHeight: 'unset',
                            background: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            borderRadius: '5px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          className="text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Printer size={12} /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/confined-space/new', { state: { editData: item } })}
                          style={{
                            padding: '5px 8px',
                            minHeight: 'unset',
                            background: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            borderRadius: '5px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          className="text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Edit3 size={12} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => requirePro(() => setShareItem(item))}
                          style={{
                            padding: '5px 7px',
                            minHeight: 'unset',
                            background: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            borderRadius: '5px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          className="cursor-pointer inline-flex items-center"
                          title="Compartir PDF"
                        >
                          <Share2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePermit(item.id)}
                          style={{
                            padding: '5px 7px',
                            minHeight: 'unset',
                            background: 'var(--color-background)',
                            color: '#DC2626',
                            border: '1px solid var(--color-border)',
                            borderRadius: '5px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          className="cursor-pointer inline-flex items-center"
                          title="Eliminar"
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
            <div
              className="p-4 rounded-lg"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                touchAction: 'pan-y'
              }}
            >
              <DataTable
                data={filteredPermits}
                columns={columns}
                hideHeader={true}
                emptyMessage="No hay permisos de espacio confinado cargados."
                emptyIcon={<Tent size={40} />}
              />
            </div>
          )
        )}
      </div>

            {activeTab === 'preentry' &&
      <div className="flex flex-col gap-4 mt-4">
                    {/* Semaphore Panel */}
                    <div
                      style={{
                        background: 'var(--color-surface)',
                        border: `1.5px solid ${semaphoreColor}`,
                        borderRadius: '8px'
                      }}
                      className="p-6 text-center"
                    >
                        <div
                          className="w-10 h-10 rounded-full mx-auto mb-3 flex items-center justify-center"
                          style={{ backgroundColor: `${semaphoreColor}18`, color: semaphoreColor }}
                        >
                            {allCriticalDone && preEntryPct === 100 ? <CheckCircle2 size={22} /> : <AlertTriangle size={22} />}
                        </div>
                        <div style={{ color: semaphoreColor }} className="text-sm font-mono font-bold uppercase tracking-wide mb-2">
                            {semaphoreLabel}
                        </div>
                        <div
                          className="h-2 rounded-full mx-auto my-3 max-w-[300px] overflow-hidden"
                          style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                        >
                            <div style={{ width: `${preEntryPct}%`, background: semaphoreColor }} className="h-full transition-[width_0.3s_ease]" />
                        </div>
                        <div className="text-xs font-mono text-[var(--color-text-muted)] font-semibold">
                            {preEntryDone} / {PRE_ENTRY_ITEMS.length} verificaciones completadas
                        </div>
                        {preEntryPct === 100 &&
          <button
            type="button"
            onClick={() => setPreEntryChecks(Object.fromEntries(PRE_ENTRY_ITEMS.map((i) => [i.id, false])))}
            style={{
              padding: '6px 14px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '6px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="mt-3 cursor-pointer text-xs font-semibold"
          >
                                Reiniciar Verificación
                            </button>
          }
                    </div>

                    {/* Checklist Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {PRE_ENTRY_ITEMS.map((item) => {
            const done = preEntryChecks[item.id];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreEntryChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                style={{
                  background: done ? 'rgba(22, 163, 74, 0.08)' : 'var(--color-surface)',
                  border: `1px solid ${done ? '#16A34A' : item.critical ? 'rgba(220, 38, 38, 0.35)' : 'var(--color-border)'}`,
                  borderRadius: '8px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="flex items-center gap-3 p-3.5 cursor-pointer text-left transition-colors"
              >
                                    <div
                                      style={{
                                        background: done ? '#16A34A' : 'var(--color-background)',
                                        border: `1.5px solid ${done ? '#16A34A' : item.critical ? '#DC2626' : 'var(--color-border)'}`,
                                        color: done ? '#FFFFFF' : 'var(--color-text-muted)'
                                      }}
                                      className="w-7 h-7 shrink-0 rounded-md flex items-center justify-center text-xs font-bold"
                                    >
                                        {done ? '✓' : ''}
                                    </div>
                                    <div>
                                        <div style={{ color: done ? '#16A34A' : 'var(--color-text)' }} className="font-semibold text-[0.84rem]">
                                            {item.label}
                                        </div>
                                        <div
                                          style={{ color: item.critical ? '#DC2626' : 'var(--color-text-muted)' }}
                                          className="text-[10px] font-mono font-bold uppercase mt-0.5"
                                        >
                                            {item.critical ? 'Obligatorio' : 'Recomendado'}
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
        message="Esta acción no se puede deshacer." />
      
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
                        {permit.spaceName}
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
                                        {permit.spaceName}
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
    <div className="flex flex-col gap-4 mt-4">
      <div
        className="rounded-lg p-5"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
      >
        <h3 className="m-0 mb-4 text-xs font-mono font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
          <Activity size={16} style={{ color: 'var(--color-text-muted)' }} />
          Límites Atmosféricos Oficiales (Res. S.R.T. N° 953/10 &amp; Res. MTEySS 295/03 Anexo IV)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.entries(limits).map(([key, limitVal]: [string, any]) => (
            <div
              key={key}
              style={{
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px'
              }}
              className="p-4"
            >
              <div className="flex justify-between items-center mb-2">
                <span className="text-[11px] font-mono font-bold text-[var(--color-text-muted)] uppercase">
                  {limitVal.name}
                </span>
                <span
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                  style={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text)'
                  }}
                >
                  {limitVal.unit}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-[var(--color-text)] tabular-nums">
                  {limitVal.min}
                </span>
                <span className="text-lg font-bold text-[var(--color-text-muted)] tabular-nums">
                  – {limitVal.max}
                </span>
              </div>
              <div className="mt-2 text-[11px] font-mono text-[var(--color-text-muted)]">
                {key === 'oxygen' ? 'Nivel normal aire: 20.9%' : limitVal.norm}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Referencia rápida */}
      <div
        className="rounded-lg p-5"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
      >
        <h3 className="m-0 mb-3 text-xs font-mono font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
          <AlertTriangle size={16} style={{ color: '#DC2626' }} />
          Condiciones de Peligro Inmediato (Prohibición de Ingreso)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <DangerItem
            condition="Oxígeno < 19.5%"
            consequence="Hipoxia, pérdida de conciencia"
            color="#DC2626"
          />
          <DangerItem
            condition="Oxígeno > 23.5%"
            consequence="Atmósfera enriquecida / riesgo de incendio"
            color="#DC2626"
          />
          <DangerItem
            condition="LEL > 10%"
            consequence="Riesgo de atmósfera explosiva"
            color="#DC2626"
          />
          <DangerItem
            condition="H₂S > 10 ppm"
            consequence="Tóxico agudo (CMP Res. 295/03)"
            color="#DC2626"
          />
          <DangerItem
            condition="CO > 25 ppm"
            consequence="Monóxido de carbono (CMP Res. 295/03)"
            color="#DC2626"
          />
        </div>
      </div>
    </div>
  );
}

function DangerItem({ condition, consequence, color }) {
  return (
    <div
      style={{
        background: 'rgba(220, 38, 38, 0.06)',
        border: '1px solid rgba(220, 38, 38, 0.28)',
        borderRadius: '6px'
      }}
      className="p-3"
    >
      <div style={{ color }} className="text-xs font-mono font-bold mb-1">
        {condition}
      </div>
      <div className="text-[11px] text-[var(--color-text-muted)] leading-snug">
        {consequence}
      </div>
    </div>
  );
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(11, 13, 16, 0.72)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] rounded-lg p-5"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          color: 'var(--color-text)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex justify-between items-center pb-3 mb-4"
          style={{ borderBottom: '1px solid var(--color-border)' }}
        >
          <h2 className="m-0 text-base font-bold flex items-center gap-2 text-[var(--color-text)]">
            <Wind size={18} />
            Lectura Atmosférica
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: 0,
              minHeight: 'unset',
              background: 'var(--color-background)',
              border: '1px solid var(--color-border)',
              color: 'var(--color-text)',
              borderRadius: '6px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            <XCircle size={18} />
          </button>
        </div>

        {/* Estado actual */}
        <div
          style={{
            background:
              currentStatus.status === 'safe'
                ? 'rgba(22, 163, 74, 0.08)'
                : currentStatus.status === 'warning'
                ? 'rgba(245, 158, 11, 0.1)'
                : 'rgba(220, 38, 38, 0.08)',
            border: `1px solid ${
              currentStatus.status === 'safe'
                ? 'rgba(22, 163, 74, 0.35)'
                : currentStatus.status === 'warning'
                ? 'rgba(245, 158, 11, 0.4)'
                : 'rgba(220, 38, 38, 0.35)'
            }`,
            borderRadius: '6px'
          }}
          className="p-3 mb-4 text-center"
        >
          <div
            style={{
              color:
                currentStatus.status === 'safe'
                  ? '#16A34A'
                  : currentStatus.status === 'warning'
                  ? '#D97706'
                  : '#DC2626'
            }}
            className="text-sm font-mono font-bold uppercase tracking-wider"
          >
            {currentStatus.text}
          </div>
        </div>

        {/* Campos de lectura */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div>
            <label className="block mb-1 text-[11px] font-mono font-bold uppercase text-[var(--color-text-muted)]">
              Oxígeno (O₂) %
            </label>
            <input
              type="number"
              step="0.1"
              value={reading.oxygen}
              onChange={(e) => setReading({ ...reading, oxygen: e.target.value })}
              style={{
                ...inputStyle,
                borderColor:
                  reading.oxygen && (Number(reading.oxygen) < limits.oxygen.min || Number(reading.oxygen) > limits.oxygen.max)
                    ? '#DC2626'
                    : 'var(--color-border)'
              }}
              placeholder="20.9"
            />
            <div className="text-[10px] font-mono text-[var(--color-text-muted)] mt-1">
              Rango: {limits.oxygen.min} – {limits.oxygen.max}%
            </div>
          </div>
          <div>
            <label className="block mb-1 text-[11px] font-mono font-bold uppercase text-[var(--color-text-muted)]">
              LEL %
            </label>
            <input
              type="number"
              step="0.1"
              value={reading.lel}
              onChange={(e) => setReading({ ...reading, lel: e.target.value })}
              style={{
                ...inputStyle,
                borderColor: reading.lel && Number(reading.lel) > limits.lel.max ? '#DC2626' : 'var(--color-border)'
              }}
              placeholder="0"
            />
            <div className="text-[10px] font-mono text-[var(--color-text-muted)] mt-1">
              Máx: {limits.lel.max}%
            </div>
          </div>
          <div>
            <label className="block mb-1 text-[11px] font-mono font-bold uppercase text-[var(--color-text-muted)]">
              H₂S (ppm)
            </label>
            <input
              type="number"
              step="0.1"
              value={reading.h2s}
              onChange={(e) => setReading({ ...reading, h2s: e.target.value })}
              style={{
                ...inputStyle,
                borderColor: reading.h2s && Number(reading.h2s) > limits.h2s.max ? '#DC2626' : 'var(--color-border)'
              }}
              placeholder="0"
            />
            <div className="text-[10px] font-mono text-[var(--color-text-muted)] mt-1">
              Máx: {limits.h2s.max} ppm
            </div>
          </div>
          <div>
            <label className="block mb-1 text-[11px] font-mono font-bold uppercase text-[var(--color-text-muted)]">
              CO (ppm)
            </label>
            <input
              type="number"
              step="0.1"
              value={reading.co}
              onChange={(e) => setReading({ ...reading, co: e.target.value })}
              style={{
                ...inputStyle,
                borderColor: reading.co && Number(reading.co) > limits.co.max ? '#DC2626' : 'var(--color-border)'
              }}
              placeholder="0"
            />
            <div className="text-[10px] font-mono text-[var(--color-text-muted)] mt-1">
              Máx: {limits.co.max} ppm
            </div>
          </div>
        </div>

        <div className="flex gap-2 justify-end pt-3" style={{ borderTop: '1px solid var(--color-border)' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '9px 14px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '6px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              handleSave();
            }}
            style={{
              padding: '9px 18px',
              minHeight: 'unset',
              background: '#F59E0B',
              color: '#0B0D10',
              border: '1px solid #D97706',
              borderRadius: '6px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="text-xs font-bold cursor-pointer"
          >
            Guardar Lectura
          </button>
        </div>
      </div>
    </div>
  );
}

const inputStyle = {
  width: '100%',
  padding: '0.6rem 0.75rem',
  borderRadius: '6px',
  border: '1px solid var(--color-border)',
  background: 'var(--color-background)',
  color: 'var(--color-text)',
  fontSize: '0.88rem',
  fontWeight: 600,
  outline: 'none',
  marginBottom: 0,
  boxSizing: 'border-box' as const
};