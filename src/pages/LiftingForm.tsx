import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Save, AlertTriangle, ShieldCheck, Weight, ArrowDownToLine, Users, Printer, Share2, Pencil, Search, Plus, Trash2, Calendar, CheckCircle2, FileText, Building2, Download, ClipboardList, QrCode, Eye, Copy, ShieldAlert, X } from 'lucide-react';
import { Crane } from '@phosphor-icons/react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import PremiumHeader from '../components/PremiumHeader';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ShareModal from '../components/ShareModal';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import LiftingPdfGenerator from '../components/LiftingPdfGenerator';
import ConfirmModal from '../components/ConfirmModal';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import QRModal from '../components/QRModal';
import { DataTable } from '../components/DataTable';
import { auth } from '../firebase';
import { downloadCSV } from '../services/exportCsv';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import {
  formatLiftingDateAr,
  evaluateLiftingPlanSafety,
  cloneLiftingPlanForShift,
  buildLiftingCapaPayload
} from '../utils/liftingHelpers';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormDocument,
  ModuleFormSection,
  ModuleActionBar,
} from '../components/module';

export default function LiftingForm(): React.ReactElement | null {
  const currentUser = auth.currentUser;
  const [qrTarget, setQrTarget] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const { requirePro, isPro } = usePaywall();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);

  useDocumentTitle(isEdit ? 'Editar Plan de Izaje' : 'Planes de Izaje');

  const [isFormVisible, setIsFormVisible] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [plans, setPlans] = useState<any[]>([]);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
    const load = () => {
      const saved = safeGetLocalStorage<any[]>('lifting_plans_db', []);
      setPlans(saved);
    };
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, [isFormVisible, syncPulse]);

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = plans.filter((p: any) => p.id !== confirmModal.payload);
      localStorage.setItem('lifting_plans_db', JSON.stringify(updated));
      syncCollection('lifting_plans_db', updated);
      setPlans(updated);
      toast.success('Registro eliminado');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const companyPlans = plans.filter((p: any) => {
    if (!activeCompany) return true;
    if (p.companyId) return p.companyId === activeCompany.id;
    const pName = String(p.companyName || '').trim().toLowerCase();
    const compName = String(activeCompany.name || '').trim().toLowerCase();
    return !pName || !compName || pName.includes(compName);
  });

  const filteredPlans = companyPlans.filter((p: any) =>
    p.location?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.personnel?.operator?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.equipment?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const [plan, setPlan] = useState<any>({
    location: '',
    date: new Date().toISOString().split('T')[0],
    time: '',
    equipment: 'Grua Movil',
    equipmentCapacity: '',
    loadWeight: '',
    maxRadius: '',
    windSpeed: '',
    riggingElements: {
      slings: false,
      shackles: false,
      spreaderBar: false,
      hooks: false
    },
    personnel: {
      operator: '',
      rigger: '',
      supervisor: ''
    },
    checklist: {
      groundStable: false,
      areaIsolated: false,
      weatherGood: false,
      powerLinesClear: false,
      elementsInspected: false
    },
    observations: '',
    signatures: {
      operator: '',
      supervisor: ''
    },
    operatorSignature: '',
    professionalSignature: '',
    supervisorSignature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  });

  const [professional, setProfessional] = useState<any>({
    name: '',
    license: '',
    signature: null,
    stamp: null
  });

  const setShowSignatures = (updater: any) => {
    setPlan((prev: any) => {
      const updated = typeof updater === 'function' ? updater(prev.showSignatures) : updater;
      return { ...prev, showSignatures: updated };
    });
  };

  const showSignatures = plan.showSignatures || { operator: true, professional: true, supervisor: true };

  useEffect(() => {
    const savedData = safeGetLocalStorage<any>('personalData', null);
    const savedSigData = safeGetLocalStorage<any>('signatureStampData', null);
    const legacySignature = localStorage.getItem('capturedSignature');

    let signature = legacySignature || null;
    let stamp = null;
    if (savedSigData && typeof savedSigData === 'object') {
      signature = savedSigData.signature || signature;
      stamp = savedSigData.stamp || null;
    }

    if (savedData && typeof savedData === 'object') {
      setProfessional({
        name: savedData.fullName || savedData.name || '',
        license: savedData.matricula || savedData.license || '',
        signature: signature,
        stamp: stamp
      });
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }
  }, []);

  useEffect(() => {
    if (location.state?.editData) {
      const editData = location.state.editData;
      setPlan({
        ...editData,
        operatorSignature: editData.operatorSignature || editData.signatures?.operator || '',
        professionalSignature: editData.professionalSignature || '',
        supervisorSignature: editData.supervisorSignature || editData.signatures?.supervisor || '',
        showSignatures: editData.showSignatures || { operator: true, professional: true, supervisor: true }
      });
      setIsEdit(true);
      setIsFormVisible(true);
    }
  }, [location.state]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const calculateLoadPercentage = () => {
    const load = parseFloat(plan.loadWeight);
    const capacity = parseFloat(plan.equipmentCapacity);
    if (isNaN(load) || isNaN(capacity) || capacity === 0) return 0;
    return (load / capacity * 100).toFixed(1);
  };

  const handleClone = (item: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const cloned = cloneLiftingPlanForShift(item);
    setPlan({
      ...cloned,
      showSignatures: item.showSignatures || { operator: true, professional: true, supervisor: true }
    });
    setIsEdit(false);
    setIsFormVisible(true);
    window.scrollTo(0, 0);
    toast.success('Plan de izaje clonado para nueva maniobra (firmas reiniciadas)');
  };

  const handleCreateCapa = (item: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildLiftingCapaPayload(item, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('CAPA creada por izaje crítico / desvío de seguridad');
  };

  const handleDownloadPreviewPdf = async (item: any) => {
    if (!item || isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const locSlug = (item.location || 'Izaje').replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `Plan_Izaje_${locSlug}_${item.date || new Date().toISOString().split('T')[0]}.pdf`;
        const blob = await generatePdfBlob('pdf-preview-lifting');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir A4.');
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
      } catch (err) {
        console.error(err);
        toast.error('Error al descargar el PDF');
      } finally {
        setIsDownloadingPdf(false);
      }
    });
  };

  const handleSave = () => {
    const safety = evaluateLiftingPlanSafety(plan);
    if (!safety.validToSave) {
      toast.error(safety.errors[0]);
      return;
    }
    if (safety.warnings.length > 0) {
      toast(safety.warnings[0], { icon: '⚠️', duration: 5000 });
    }

    const saved = safeGetLocalStorage<any[]>('lifting_plans_db', []);
    let updated;

    const planWithSignatures = {
      ...plan,
      location: String(plan.location || '').trim(),
      companyId: plan.companyId || activeCompany?.id,
      companyName: plan.companyName || activeCompany?.name || '',
      professionalSignature: plan.professionalSignature || professional.signature,
      professionalName: plan.professionalName || professional.name,
      professionalLicense: plan.professionalLicense || professional.license,
      professionalStamp: plan.professionalStamp || professional.stamp,
      signatures: {
        operator: plan.operatorSignature,
        supervisor: plan.supervisorSignature
      }
    };

    if (isEdit) {
      updated = saved.map((p: any) => p.id === (plan as any).id ? planWithSignatures : p);
      toast.success('Plan de Izaje actualizado');
    } else {
      const newPlan = {
        ...planWithSignatures,
        id: `LIFT-${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'active'
      };
      updated = [newPlan, ...saved];
      toast.success('Plan de Izaje guardado');
    }

    localStorage.setItem('lifting_plans_db', JSON.stringify(updated));
    syncCollection('lifting_plans_db', updated);
    setPlans(updated);

    setIsFormVisible(false);
    setIsEdit(false);
    setPlan({
      location: '', date: new Date().toISOString().split('T')[0], time: '',
      equipment: 'Hidrogrúa', equipmentCapacity: '', loadWeight: '', maxRadius: '', windSpeed: '',
      riggingElements: { slings: false, shackles: false, spreaderBar: false, hooks: false },
      personnel: { operator: '', rigger: '', supervisor: '' },
      checklist: { groundStable: false, areaIsolated: false, weatherGood: false, powerLinesClear: false, elementsInspected: false },
      observations: '', signatures: { operator: '', supervisor: '' },
      operatorSignature: '', professionalSignature: '', supervisorSignature: '',
      showSignatures: { operator: true, professional: true, supervisor: true }
    });
    window.scrollTo(0, 0);
  };

  const toggleChecklist = (key: string) => {
    setPlan((prev) => ({
      ...prev,
      checklist: { ...prev.checklist, [key]: !(prev.checklist as any)[key] }
    }));
  };

  const toggleRigging = (key: string) => {
    setPlan((prev: any) => ({
      ...prev,
      riggingElements: { ...(prev.riggingElements || {}), [key]: !prev.riggingElements?.[key] }
    }));
  };

  const loadPercentage = calculateLoadPercentage();
  const isCritical = parseFloat(loadPercentage as string) >= 75;
  const isOverload = parseFloat(loadPercentage as string) > 100;

  const handleExportCSV = () => {
    if (companyPlans.length === 0) {
      toast.error('No hay planes de izaje para exportar');
      return;
    }
    requirePro(() => {
      downloadCSV(companyPlans.map((i: any) => {
        const ev = evaluateLiftingPlanSafety(i);
        return {
          ubicacion: i.location,
          fecha: formatLiftingDateAr(i.date),
          equipo: i.equipment || '',
          capacidad: i.equipmentCapacity || '',
          carga: i.loadWeight || '',
          porcentaje: `${ev.loadPercentage}%`,
          viento: i.windSpeed ? `${i.windSpeed} km/h` : '',
          criticidad: ev.isOverload ? 'SOBRECARGA' : ev.isCritical ? 'CRÍTICO' : 'NORMAL',
          operador: i.personnel?.operator || ''
        };
      }), 'izaje_historial', {
        ubicacion: 'Ubicación/Maniobra',
        fecha: 'Fecha',
        equipo: 'Equipo',
        capacidad: 'Capacidad (kg)',
        carga: 'Carga (kg)',
        porcentaje: '% Capacidad',
        viento: 'Viento',
        criticidad: 'Criticidad',
        operador: 'Operador'
      });
    });
  };

  const columns = [
  {
    header: 'Fecha',
    accessor: 'date',
    sortable: true,
    render: (item: any) =>
    <span className="flex items-center gap-[0.4rem] text-[var(--color-text-muted)] whitespace-nowrap">
                    <Calendar size={14} /> {formatLiftingDateAr(item.date)}
                </span>
  },
  {
    header: 'Maniobra / Ubicación',
    accessor: 'location',
    sortable: true,
    render: (item: any) =>
    <div className="flex items-center gap-[0.8rem]">
                    <div className="bg-[rgba(16,185,129,0.1)] p-[0.5rem] rounded-[8px] text-[var(--color-secondary)]">
                        <Weight size={16} />
                    </div>
                    <div className="font-[700]">{item.location || 'Sin ubicación'}</div>
                </div>
  },
  {
    header: 'Equipo',
    accessor: 'equipment',
    sortable: true,
    render: (item: any) =>
    <span className="flex items-center gap-[0.4rem]">
                    <Building2 size={14} /> {item.equipment || '—'}
                </span>
  },
  {
    header: 'Criticidad',
    accessor: 'id',
    render: (item: any) => {
        const ev = evaluateLiftingPlanSafety(item);
        return (
            <span style={{ background: ev.isCritical || ev.isWindUnsafe ? '#fef2f2' : '#f0fdf4', color: ev.isCritical || ev.isWindUnsafe ? '#dc2626' : '#16a34a' }} className="p-[0.3rem_0.6rem] rounded-[6px] text-[0.75rem] font-[900] flex items-center gap-[0.25rem] max-w-max">
                {ev.isCritical || ev.isWindUnsafe ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />} {ev.isOverload ? 'SOBRECARGA' : ev.isCritical ? `CRÍTICO (${ev.loadPercentage}%)` : `NORMAL (${ev.loadPercentage}%)`}
            </span>
        );
    }
  },
  {
    header: 'Acciones',
    accessor: 'id',
    render: (item: any) => {
      const ev = evaluateLiftingPlanSafety(item);
      const needsCapa = ev.isCritical || ev.isWindUnsafe || ev.missingChecks.length > 0;
      return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
        <button
          onClick={(e) => { e.stopPropagation(); setPreviewItem(item); }}
          title="Vista Previa A4 y Descargar PDF"
          style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '5px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        >
          <Eye size={12} /> PDF A4
        </button>

        {needsCapa && (
          <button
            onClick={(e) => handleCreateCapa(item, e)}
            title="Crear CAPA por izaje crítico o controles pendientes"
            style={{ backgroundColor: '#be123c', color: '#ffffff', border: 'none', padding: '5px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <ShieldAlert size={12} /> CAPA
          </button>
        )}

        <button
          onClick={(e) => handleClone(item, e)}
          title="Clonar plan para nueva maniobra"
          style={{ backgroundColor: '#7c3aed', color: '#ffffff', border: 'none', padding: '5px 9px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        >
          <Copy size={12} />
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); setPlan({ ...item, showSignatures: item.showSignatures || { operator: true, professional: true, supervisor: true } }); setIsEdit(true); setIsFormVisible(true); }}
          title="Ver / Editar Plan de Izaje"
          style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '5px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(217, 119, 6, 0.2)' }}
        >
          <Pencil size={12} /> Editar
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); requirePro(() => { const url = `${window.location.origin}/v/${currentUser?.uid}/lifting/${item.id}?print=true`; setQrTarget({ text: url, title: `Plan Izaje — ${item.location}` } as any); }); }}
          title="Ver Código QR"
          style={{ backgroundColor: '#4f46e5', color: '#ffffff', border: 'none', padding: '5px 9px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(79, 70, 229, 0.2)' }}
        >
          <QrCode size={12} />
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); requirePro(() => setShareItem(item)); }}
          title="Compartir Informe PDF"
          style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', padding: '5px 9px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(5, 150, 105, 0.2)' }}
        >
          <Share2 size={12} />
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); handleDelete(item.id, e); }}
          title="Eliminar Registro"
          style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '5px 9px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(220, 38, 38, 0.2)' }}
        >
          <Trash2 size={12} />
        </button>
      </div>
      );
    }
  }];

  if (!isFormVisible && !isEdit) {
    return (
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        {/* Header idéntico a Aptitudes Médicas */}
        <div className="no-print">
          <PremiumHeader
            title="Planes de Izaje"
            subtitle="Gestión e historial de maniobras de izaje seguro — ASME B30.5 / OSHA 1926.1400"
            icon={<Weight size={36} color="#ffffff" />}
            logoSrc="/logos/izaje-gruas.png"
          />
        </div>
        
        <main className="w-full">
          {/* Top Summary Cards (KPIs) idénticos a Aptitudes Médicas */}
          <div className="no-print grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            <div className="p-4 rounded-2xl border bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
              <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Total Planes</span>
                <ClipboardList size={20} />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">{companyPlans.length}</div>
              <span className="text-[11px] text-slate-500">Documentados ASME</span>
            </div>

            <div className="p-4 rounded-2xl border bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
              <div className="flex items-center justify-between text-red-600 dark:text-red-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Izajes Críticos</span>
                <AlertTriangle size={20} />
              </div>
              <div className="text-2xl font-black text-red-600 dark:text-red-400">
                {companyPlans.filter(p => evaluateLiftingPlanSafety(p).isCritical).length}
              </div>
              <span className="text-[11px] text-slate-500">Carga ≥ 75% capacidad</span>
            </div>

            <div className="p-4 rounded-2xl border bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Izajes Normales</span>
                <CheckCircle2 size={20} />
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {companyPlans.filter(p => !evaluateLiftingPlanSafety(p).isCritical).length}
              </div>
              <span className="text-[11px] text-slate-500">Operaciones estándar</span>
            </div>

            <div className="p-4 rounded-2xl border bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80">
              <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Última Semana</span>
                <Calendar size={20} />
              </div>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400">
                {companyPlans.filter(h => new Date(h.createdAt || h.date).getTime() >= new Date().getTime() - 7 * 24 * 60 * 60 * 1000).length}
              </div>
              <span className="text-[11px] text-slate-500">Últimos 7 días</span>
            </div>
          </div>

          {/* Toolbar & Search Bar Section */}
          <div className="mt-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Input de Búsqueda Amplio */}
              <div className="relative flex-1 min-w-[240px] h-[38px]">
                <Search 
                  size={16} 
                  className="text-slate-400 pointer-events-none z-10" 
                  style={{ 
                    position: 'absolute', 
                    left: '0.75rem', 
                    top: 0, 
                    bottom: 0, 
                    marginTop: 'auto', 
                    marginBottom: 'auto', 
                    display: 'block' 
                  }} 
                />
                <input
                  type="text"
                  placeholder="Buscar por ubicación o equipo..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.25rem', paddingRight: '0.75rem', height: '38px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-white shadow-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                />
              </div>
              
              {/* Botones de Acción Inline Compactos */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => { setPlan({ location: '', date: new Date().toISOString().split('T')[0], time: '', equipment: 'Grua Movil', equipmentCapacity: '', loadWeight: '', maxRadius: '', windSpeed: '', riggingElements: { slings: false, shackles: false, spreaderBar: false, hooks: false }, personnel: { operator: '', rigger: '', supervisor: '' }, checklist: { groundStable: false, areaIsolated: false, weatherGood: false, powerLinesClear: false, elementsInspected: false }, observations: '', signatures: { operator: '', supervisor: '' }, operatorSignature: '', professionalSignature: '', supervisorSignature: '', showSignatures: { operator: true, professional: true, supervisor: true } }); setIsEdit(false); setIsFormVisible(true); }}
                  style={{
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    padding: '6px 14px',
                    fontSize: '12px',
                    fontWeight: '800',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                    height: '34px',
                    boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)'
                  }}
                >
                  <Plus size={14} />
                  <span>Nuevo Plan</span>
                </button>
                
                {plans.length > 0 && (
                  <button
                    onClick={handleExportCSV}
                    style={{
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      padding: '6px 14px',
                      fontSize: '12px',
                      fontWeight: '800',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                      height: '34px',
                      boxShadow: '0 2px 6px rgba(37, 99, 235, 0.3)'
                    }}
                  >
                    <Download size={14} />
                    <span>Excel</span>
                  </button>
                )}
              </div>
            </div>
          </div>

                        <DataTable
            data={filteredPlans}
            columns={columns}
            searchPlaceholder="Buscar..."
            hideHeader={true}
            emptyMessage="No se encontraron planes de izaje."
            emptyIcon={<Weight size={48} />} />
          
                        {qrTarget && <QRModal text={(qrTarget as any).text} title={(qrTarget as any).title} onClose={() => setQrTarget(null)} />}
                        
                        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar registro?"
          message="Esta acción no se puede deshacer."
          type="danger"
          iconEmoji="🗑️" />

                        {/* Modal de Vista Previa A4 */}
                        {previewItem && (
                          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md">
                            <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
                              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/80 bg-slate-800/90">
                                <div className="flex items-center gap-3">
                                  <div className="p-2 bg-sky-500/20 text-sky-400 rounded-xl">
                                    <FileText size={20} />
                                  </div>
                                  <div>
                                    <h2 className="text-sm sm:text-base font-bold text-white leading-tight m-0">
                                      Vista Previa A4 • Plan de Izaje Seguro
                                    </h2>
                                    <p className="text-xs text-slate-400 m-0">
                                      {previewItem.location || 'Maniobra'} • {previewItem.equipment || 'Hidrogrúa'} • ASME B30.5
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadPreviewPdf(previewItem)}
                                    disabled={isDownloadingPdf}
                                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                                  >
                                    <Download size={15} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => requirePro(() => printElementAsDocument('pdf-preview-lifting', `Plan_Izaje_${previewItem.location || 'Maniobra'}`))}
                                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
                                  >
                                    <Printer size={15} /> Imprimir A4
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewItem(null)}
                                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                                    title="Cerrar vista previa"
                                  >
                                    <X size={20} />
                                  </button>
                                </div>
                              </div>
                              <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-950/70 flex justify-center">
                                <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                                  <LiftingPdfGenerator
                                    customId="pdf-preview-lifting"
                                    data={{
                                      ...previewItem,
                                      professionalSignature: previewItem.professionalSignature || professional.signature,
                                      professionalName: previewItem.professionalName || professional.name,
                                      professionalLicense: previewItem.professionalLicense || professional.license,
                                      professionalStamp: previewItem.professionalStamp || professional.stamp,
                                      signatures: {
                                        operator: previewItem.operatorSignature || previewItem.signatures?.operator || '',
                                        supervisor: previewItem.supervisorSignature || previewItem.signatures?.supervisor || ''
                                      }
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        <ShareModal isOpen={!!shareItem} open={!!shareItem} onClose={() => setShareItem(null)} title={`Plan Izaje - ${(shareItem as any)?.location || ''}`} rawMessage={shareItem ? `📋 Plan de Izaje\n📍 Ubicación: ${(shareItem as any).location}\n🏗️ Equipo: ${(shareItem as any).equipment}\n📅 Fecha: ${formatLiftingDateAr((shareItem as any).date)}` : ''} text={shareItem ? `📋 Plan de Izaje\n📍 Ubicación: ${(shareItem as any).location}\n🏗️ Equipo: ${(shareItem as any).equipment}\n📅 Fecha: ${formatLiftingDateAr((shareItem as any).date)}` : ''} elementIdToPrint="pdf-share-lifting" fileName={`Izaje_${(shareItem as any)?.location?.replace(/\s+/g, '_') || 'Reporte'}.pdf`} />
                        <div className="ats-pdf-offscreen" aria-hidden="true">
                            {shareItem && <LiftingPdfGenerator customId="pdf-share-lifting" data={{
                              ...(shareItem as any),
                              professionalSignature: (shareItem as any).professionalSignature || professional.signature,
                              professionalName: (shareItem as any).professionalName || professional.name,
                              professionalLicense: (shareItem as any).professionalLicense || professional.license,
                              professionalStamp: (shareItem as any).professionalStamp || professional.stamp,
                              signatures: {
                                operator: (shareItem as any).operatorSignature || (shareItem as any).signatures?.operator || '',
                                supervisor: (shareItem as any).supervisorSignature || (shareItem as any).signatures?.supervisor || ''
                              }
                            }} />}
                        </div>
                </main>
      </div>);
  }

  return (
    <ModuleFormLayout className="pt-[100px] pb-32">
            <ModuleFormToolbar onBack={isFormVisible ? () => {setIsFormVisible(false);} : undefined}
      title={isEdit ? 'Editar Plan de Izaje' : 'Nuevo Plan de Izaje'}
      subtitle="Complete la información del plan de izaje."
      icon={<Crane size={32} color="#ffffff" />}
      />

        <ModuleFormDocument className="no-print">
            <ModuleFormSection title="Datos de la Maniobra" icon={<Crane />}>
                    <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }} className="grid gap-[1.5rem]">
                        <div style={isMobile ? {} : { gridColumn: 'span 2' }}>
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Ubicación de la Maniobra *</label>
                            <input type="text" value={plan.location} onChange={(e) => setPlan({ ...plan, location: e.target.value })} className="module-form-input" placeholder="Sector, Plataforma..." />
                        </div>
                        <div>
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Fecha</label>
                            <input type="date" value={plan.date} onChange={(e) => setPlan({ ...plan, date: e.target.value })} className="module-form-input" />
                        </div>
                        <div>
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Hora Estimada</label>
                            <input type="time" value={plan.time} onChange={(e) => setPlan({ ...plan, time: e.target.value })} className="module-form-input" />
                        </div>
                        <div>
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Equipo a Utilizar</label>
                            <select value={plan.equipment} onChange={(e) => setPlan({ ...plan, equipment: e.target.value })} className="module-form-input">
                                <option value="Grua Movil">Grúa Móvil</option>
                                <option value="Grua Torre">Grúa Torre</option>
                                <option value="Puente Grua">Puente Grúa</option>
                                <option value="Autoelevador">Autoelevador</option>
                                <option value="Hidrogrúa">Hidrogrúa</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Velocidad Viento (km/h)</label>
                            <input type="number" value={plan.windSpeed} onChange={(e) => setPlan({ ...plan, windSpeed: e.target.value })} className="module-form-input" placeholder="Máx 32 km/h" />
                            {parseFloat(plan.windSpeed) > 32 && (
                              <span className="text-[11px] font-bold text-red-600 block mt-1">
                                ⚠️ Supera límite máximo (32 km/h — suspender izaje)
                              </span>
                            )}
                        </div>
                        <div>
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Radio Máximo de Pluma (metros)</label>
                            <input type="number" step="0.5" value={plan.maxRadius || ''} onChange={(e) => setPlan({ ...plan, maxRadius: e.target.value })} className="module-form-input" placeholder="Ej: 12 m" />
                        </div>
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Cálculos de Carga y Aparejos (Rigging)" icon={<Weight />}>
                    <div className="p-[1.5rem] rounded-[12px] bg-[var(--color-surface)] border-[1px_solid_var(--color-border)] space-y-5">
                        <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr' }} className="grid gap-[1rem]">
                            <div>
                                <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Peso Total a Izar (kg) *</label>
                                <input type="number" value={plan.loadWeight} onChange={(e) => setPlan({ ...plan, loadWeight: e.target.value })} className="module-form-input" placeholder="Incluye accesorios" />
                            </div>
                            <div>
                                <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Capacidad Bruta Grúa (kg) *</label>
                                <input type="number" value={plan.equipmentCapacity} onChange={(e) => setPlan({ ...plan, equipmentCapacity: e.target.value })} className="module-form-input" placeholder="Capacidad a radio max" />
                            </div>
                            <div>
                                <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Porcentaje Capacidad</label>
                                <div style={{
                                    background: isOverload ? '#991b1b' : isCritical ? '#dc2626' : '#16a34a'
                                }} className="p-[0.75rem] rounded-[12px] text-[white] font-[900] text-[1.1rem] text-center mt-[0.2rem]">
                                    {loadPercentage}% {isOverload ? '· SOBRECARGA' : isCritical ? '· CRÍTICO' : ''}
                                </div>
                            </div>
                        </div>

                        <div className="pt-4 border-t border-[var(--color-border)]">
                            <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2.5">
                              Accesorios de Izaje Inspeccionados (Rigging)
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                              {[
                                { key: 'slings', label: 'Eslingas (Sintéticas / Acero)' },
                                { key: 'shackles', label: 'Grilletes Certificados' },
                                { key: 'spreaderBar', label: 'Percha / Balancín' },
                                { key: 'hooks', label: 'Ganchos con Traba' }
                              ].map((el) => {
                                const active = Boolean(plan.riggingElements?.[el.key]);
                                return (
                                  <button
                                    key={el.key}
                                    type="button"
                                    onClick={() => toggleRigging(el.key)}
                                    className={`p-3 rounded-xl border-2 text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                                      active
                                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                                        : 'bg-[var(--color-background)] border-[var(--color-border)] text-[var(--color-text-muted)]'
                                    }`}
                                  >
                                    <span>{active ? '✓' : '○'}</span>
                                    <span>{el.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                        </div>
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Personal y Seguridad" icon={<Users />}>
                <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }} className="grid gap-[2rem]">
                        <div>
                            <h3 className="m-[0_0_1rem_0] text-[1.1rem] font-[800] text-[var(--color-primary)]">Personal Involucrado</h3>
                            <div className="flex flex-col gap-4">
                                <div>
                                    <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Operador del Equipo</label>
                                    <input type="text" value={plan.personnel.operator} onChange={(e) => setPlan({ ...plan, personnel: { ...plan.personnel, operator: e.target.value } })} className="module-form-input" />
                                </div>
                                <div>
                                    <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Rigger / Señalero</label>
                                    <input type="text" value={plan.personnel.rigger} onChange={(e) => setPlan({ ...plan, personnel: { ...plan.personnel, rigger: e.target.value } })} className="module-form-input" />
                                </div>
                                <div>
                                    <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Supervisor a cargo</label>
                                    <input type="text" value={plan.personnel.supervisor} onChange={(e) => setPlan({ ...plan, personnel: { ...plan.personnel, supervisor: e.target.value } })} className="module-form-input" />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="m-[0_0_1rem_0] text-[1.1rem] font-[800] text-[var(--color-primary)]">Condiciones de Seguridad</h3>
                            <div className="flex flex-col gap-3">
                                {[
                { key: 'groundStable', label: 'Terreno Firme y Nivelado' },
                { key: 'areaIsolated', label: 'Área Delimitada y Señalizada' },
                { key: 'weatherGood', label: 'Condiciones Climáticas Favorables' },
                { key: 'powerLinesClear', label: 'Distancia de Líneas Eléctricas' },
                { key: 'elementsInspected', label: 'Elementos de Izaje Inspeccionados' }].
                map((item) =>
                <button
                  key={item.key}
                  onClick={() => toggleChecklist(item.key)}
                  style={{
                    background: (plan.checklist as any)[item.key] ? 'rgba(22, 163, 74, 0.1)' : 'var(--color-surface)',
                    border: `2px solid ${(plan.checklist as any)[item.key] ? '#16a34a' : 'var(--color-border)'}`
                  }} className="p-[0.75rem] rounded-[var(--radius-lg)] cursor-pointer flex items-center gap-[0.75rem] text-left">
                  
                                        <div style={{ background: (plan.checklist as any)[item.key] ? '#16a34a' : 'transparent' }} className="w-[20px] h-[20px] rounded-[6px] border-[2px_solid_#16a34a] flex items-center justify-center shrink-0">
                                            {(plan.checklist as any)[item.key] && <ShieldCheck size={14} color="#fff" />}
                                        </div>
                                        <span className="text-[0.9rem] font-[600]">{item.label}</span>
                                    </button>
                )}
                            </div>
                        </div>
                    </div>

                    <div className="mt-[2.5rem]">
                        <label className="text-[0.7rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider block mb-2">Observaciones Adicionales</label>
                        <textarea
              value={plan.observations}
              onChange={(e) => setPlan({ ...plan, observations: e.target.value })}
              className="module-form-input min-h-[100px]"
              placeholder="Interferencias, maniobras complejas..." />
            
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Firmas y Autorizaciones" icon={<Pencil />}>
                        {/* Signature Visibility Toggles (Pill style) */}
                        <div className="no-print mb-[2rem] p-[1.2rem] bg-[var(--color-surface)] border-[1px_solid_var(--color-border)] rounded-[16px] flex flex-col gap-[1rem] shadow-sm">
                            <div className="text-[var(--color-text)] text-[0.85rem] font-[800] uppercase tracking-wider">
                                INCLUIR FIRMAS EN EL DOCUMENTO:
                            </div>
                            <div className="flex gap-[1rem] flex-wrap">
                                {[
                { id: 'operator', label: 'Operador', checked: showSignatures.operator },
                { id: 'professional', label: 'Profesional', checked: showSignatures.professional },
                { id: 'supervisor', label: 'Supervisor de Izaje', checked: showSignatures.supervisor }].
                map((sig) =>
                <label key={sig.id} style={{
                  background: sig.checked ? 'rgba(56, 189, 248, 0.1)' : 'var(--color-background)',
                  border: `1px solid ${sig.checked ? '#38bdf8' : 'var(--color-border)'}`
                }} className="flex items-center gap-[0.5rem] cursor-pointer p-[0.5rem_1rem] rounded-[20px] transition-[all_0.2s_ease]">
                                        <div style={{
                    border: `2px solid ${sig.checked ? '#38bdf8' : 'var(--color-text-secondary)'}`,
                    background: sig.checked ? '#38bdf8' : 'transparent'
                  }} className="w-[18px] h-[18px] rounded-[4px] flex items-center justify-center">
                                            {sig.checked && <span className="text-[#fff] text-[12px] font-[bold]">✓</span>}
                                        </div>
                                        <input
                    type="checkbox"
                    checked={sig.checked}
                    onChange={(e) => setShowSignatures((s: any) => ({ ...s, [sig.id]: e.target.checked }))} className="hidden" />

                   
                                        <span style={{ fontWeight: sig.checked ? 700 : 500, color: sig.checked ? 'var(--color-text)' : 'var(--color-text-secondary)' }} className="text-[0.9rem]">
                                            {sig.label}
                                        </span>
                                    </label>
                )}
                            </div>
                        </div>

                        {/* On-Sheet Visual Preview of PDF signature blocks */}
                        <div className="mb-[2.5rem]">
                            <PdfSignatures
                data={{
                  ...plan,
                  professionalSignature: professional.signature,
                  professionalName: professional.name,
                  professionalLicense: professional.license,
                  professionalStamp: professional.stamp
                }}
                box1={showSignatures.operator ? {
                  title: 'OPERADOR DEL EQUIPO',
                  subtitle: (plan.personnel?.operator || 'Firma del Operador').toUpperCase(),
                  signatureUrl: plan.operatorSignature || null,
                  isProfessional: false
                } : null}
                box2={showSignatures.professional ? {
                  title: 'PROFESIONAL H&S',
                  subtitle: (professional.name || 'Profesional').toUpperCase(),
                  signatureUrl: plan.professionalSignature || professional.signature || null,
                  stampUrl: plan.professionalStamp || professional.stamp || null,
                  isProfessional: true,
                  license: professional.license
                } : null}
                box3={showSignatures.supervisor ? {
                  title: 'SUPERVISOR DE IZAJE',
                  subtitle: (plan.personnel?.supervisor || 'Firma del Supervisor').toUpperCase(),
                  signatureUrl: plan.supervisorSignature || null,
                  isProfessional: false
                } : null} />
              
            <PdfBrandingFooter />
                        </div>

                        {/* Interactive Signature Drawing Pads - Premium Glassmorphism */}
                        <div className="no-print grid grid-template-columns-[repeat(auto-fit,_minmax(300px,_1fr))] gap-[2rem] mt-[2rem]">
                            {showSignatures.operator &&
              <div className="animate-fade-in bg-[rgba(var(--color-surface-rgb),_0.3)] backdrop-filter-[blur(10px)] rounded-[16px] p-[1.5rem] border-[1px_solid_var(--glass-border)]">
                                    <div className="text-[0.85rem] font-[800] text-[var(--color-text-secondary)] mb-[1rem] uppercase tracking-wider">
                                        Firma del Operador
                                    </div>
                                    <SignatureCanvas
                  onSave={(sig) => setPlan((prev: any) => ({ ...prev, operatorSignature: sig || '' }))}
                  initialImage={plan.operatorSignature}
                  label="" />
                
                                </div>
              }
                            
                            {showSignatures.professional &&
              <div className="animate-fade-in bg-[rgba(var(--color-surface-rgb),_0.3)] backdrop-filter-[blur(10px)] rounded-[16px] p-[1.5rem] border-[1px_solid_var(--glass-border)]">
                                    <div className="text-[0.85rem] font-[800] text-[var(--color-text-secondary)] mb-[1rem] uppercase tracking-wider">
                                        Firma del Profesional
                                    </div>
                                    <SignatureCanvas
                  onSave={(sig) => setPlan((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                  initialImage={plan.professionalSignature || professional.signature}
                  label="" />
                
                                </div>
              }

                            {showSignatures.supervisor &&
              <div className="animate-fade-in bg-[rgba(var(--color-surface-rgb),_0.3)] backdrop-filter-[blur(10px)] rounded-[16px] p-[1.5rem] border-[1px_solid_var(--glass-border)]">
                                    <div className="text-[0.85rem] font-[800] text-[var(--color-text-secondary)] mb-[1rem] uppercase tracking-wider">
                                        Firma del Supervisor
                                    </div>
                                    <SignatureCanvas
                  onSave={(sig) => setPlan((prev: any) => ({ ...prev, supervisorSignature: sig || '' }))}
                  initialImage={plan.supervisorSignature}
                  label="" />
                
                                </div>
              }
                        </div>
            </ModuleFormSection>
        </ModuleFormDocument>

        <ModuleActionBar
            actions={[
                { id: 'save', label: 'GUARDAR', icon: <Save />, variant: 'primary', onClick: () => requirePro(handleSave) },
                { id: 'preview', label: 'PREVIA A4', icon: <Eye />, variant: 'secondary', onClick: () => setPreviewItem(plan) },
                { id: 'share', label: 'COMPARTIR', icon: <Share2 />, variant: 'info', onClick: () => requirePro(() => setShowShareModal(true)) },
                { id: 'print', label: 'IMPRIMIR', icon: <Printer />, variant: 'warning', onClick: () => requirePro(() => printElementAsDocument('pdf-share-lifting', `Plan_Izaje_${plan.location || 'Nuevo'}`)) }
            ]}
        />

        {previewItem && (
          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/80 bg-slate-800/90">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-sky-500/20 text-sky-400 rounded-xl">
                    <FileText size={20} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-white leading-tight m-0">
                      Vista Previa A4 • Plan de Izaje Seguro
                    </h2>
                    <p className="text-xs text-slate-400 m-0">
                      {previewItem.location || 'Maniobra'} • {previewItem.equipment || 'Hidrogrúa'} • ASME B30.5
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPreviewPdf(previewItem)}
                    disabled={isDownloadingPdf}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                  >
                    <Download size={15} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => requirePro(() => printElementAsDocument('pdf-preview-lifting', `Plan_Izaje_${previewItem.location || 'Maniobra'}`))}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
                  >
                    <Printer size={15} /> Imprimir A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-950/70 flex justify-center">
                <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                  <LiftingPdfGenerator
                    customId="pdf-preview-lifting"
                    data={{
                      ...previewItem,
                      professionalSignature: previewItem.professionalSignature || professional.signature,
                      professionalName: previewItem.professionalName || professional.name,
                      professionalLicense: previewItem.professionalLicense || professional.license,
                      professionalStamp: previewItem.professionalStamp || professional.stamp,
                      signatures: {
                        operator: previewItem.operatorSignature || previewItem.signatures?.operator || '',
                        supervisor: previewItem.supervisorSignature || previewItem.signatures?.supervisor || ''
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

            <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        elementIdToPrint="pdf-share-lifting"
        title="Plan de Izaje"
        text={`Plan de Izaje en ${plan.location}`}
        rawMessage={`Plan de Izaje en ${plan.location}`}
        fileName={`Izaje_${plan.location?.replace(/\s+/g, '_') || 'Nuevo'}.pdf`} />
      

            <div className="ats-pdf-offscreen" aria-hidden="true">
                <LiftingPdfGenerator customId="pdf-share-lifting" data={{
          ...plan,
          professionalSignature: plan.professionalSignature || professional.signature,
          professionalName: plan.professionalName || professional.name,
          professionalLicense: plan.professionalLicense || professional.license,
          professionalStamp: plan.professionalStamp || professional.stamp,
          signatures: {
            operator: plan.operatorSignature || plan.signatures?.operator || '',
            supervisor: plan.supervisorSignature || plan.signatures?.supervisor || ''
          }
        }} />
            </div>
    </ModuleFormLayout>);
}