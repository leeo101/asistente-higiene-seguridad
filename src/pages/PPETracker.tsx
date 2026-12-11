import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus, Trash2, HardHat, TriangleAlert, CheckCircle, Clock, Shield,
  Download, QrCode, Footprints, Hand, Glasses, Ear, Shirt,
  Wind, Eye, Flame, Activity, HelpCircle, User, Users, ShieldCheck, Award, X,
  Zap, Snowflake, Droplets, Briefcase, Pencil, AlertTriangle, Printer,
  Sparkles, FileSignature, RefreshCw, Search, Layers, Loader2, PackageCheck,
  ShoppingCart, Check, ClipboardList
} from 'lucide-react';
import toast from 'react-hot-toast';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import SignatureCanvas from '../components/SignatureCanvas';
import PPEReceiptPdfGenerator from '../components/PPEReceiptPdfGenerator';
import QRSignatureModal from '../components/QRSignatureModal';
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { usePaywall } from '../hooks/usePaywall';
import { downloadCSV } from '../services/exportCsv';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import type { PPEItem } from '../types/ppe';
import { OFFICIAL_PPE_USEFUL_LIFE } from '../types/ppe';
import {
  PPE_KIT_PRESETS,
  getPPELocalTodayIso,
  formatPPEDateAr,
  getPPEExpiryIso,
  getPPEDaysRemaining,
  isPPECriticalType,
  isPPECertificationMissing,
  filterPPEByCompany,
  filterPPEItems,
  groupPPEByWorker,
  mergePPEWorkerSuggestions,
  buildPPERenewalDraft,
  buildPPEBatchItems,
  buildExpiredPPECapaPayload,
  type PPEStatusFilter,
  type PPEKitPreset,
  type PPEBatchLineInput,
  type PPEWorkerDossier,
} from '../utils/ppeHelpers';

type ActiveTab = 'workers' | 'inventory' | 'delivery';

const EPP_TYPES = [
  'Casco de seguridad', 'Calzado de seguridad', 'Guantes de trabajo',
  'Lentes de seguridad', 'Protector auditivo', 'Arnés de seguridad',
  'Chaleco reflectivo', 'Mascarilla / Respirador', 'Careta facial',
  'Ropa ignífuga', 'Botas de goma', 'Rodilleras', 'Faja lumbar',
  'Guantes dieléctricos', 'Traje para frío', 'Traje químico',
  'Cofia / Redecilla', 'Delantal de cuero', 'Botiquín personal', 'Otro'
];

const EPP_CATEGORIES = [
  { id: 'todos', label: 'Todos' },
  { id: 'cabeza', label: 'Cabeza y Ojos' },
  { id: 'auditivo_resp', label: 'Auditiva y Resp.' },
  { id: 'manos_pies', label: 'Manos y Pies' },
  { id: 'cuerpo', label: 'Cuerpo' },
  { id: 'altura_otros', label: 'Altura y Otros' },
];

const EPP_CATEGORY_MAP: Record<string, string> = {
  'Casco de seguridad': 'cabeza',
  'Careta facial': 'cabeza',
  'Lentes de seguridad': 'cabeza',
  'Protector auditivo': 'auditivo_resp',
  'Mascarilla / Respirador': 'auditivo_resp',
  'Guantes de trabajo': 'manos_pies',
  'Guantes dieléctricos': 'manos_pies',
  'Calzado de seguridad': 'manos_pies',
  'Botas de goma': 'manos_pies',
  'Rodilleras': 'manos_pies',
  'Chaleco reflectivo': 'cuerpo',
  'Ropa ignífuga': 'cuerpo',
  'Traje para frío': 'cuerpo',
  'Traje químico': 'cuerpo',
  'Delantal de cuero': 'cuerpo',
  'Cofia / Redecilla': 'cuerpo',
  'Faja lumbar': 'cuerpo',
  'Arnés de seguridad': 'altura_otros',
  'Botiquín personal': 'altura_otros',
  'Otro': 'altura_otros',
};

const SUGGESTED_STANDARDS: Record<string, { standard: string; certNumber: string }> = {
  'Casco de seguridad': { standard: 'IRAM', certNumber: 'IRAM 3620 (Tipo I Clase B/E)' },
  'Calzado de seguridad': { standard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)' },
  'Guantes de trabajo': { standard: 'IRAM', certNumber: 'IRAM 3601 (Riesgos Mecánicos)' },
  'Lentes de seguridad': { standard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1' },
  'Protector auditivo': { standard: 'IRAM', certNumber: 'IRAM 4060 / ANSI S3.19' },
  'Arnés de seguridad': { standard: 'IRAM', certNumber: 'IRAM 3622-1 (Anticaídas 22 kN)' },
  'Chaleco reflectivo': { standard: 'IRAM', certNumber: 'IRAM 3859 (Alta Visibilidad)' },
  'Mascarilla / Respirador': { standard: 'NIOSH', certNumber: 'NIOSH N95 / IRAM 3648' },
  'Careta facial': { standard: 'IRAM', certNumber: 'IRAM 3630 (Impacto)' },
  'Ropa ignífuga': { standard: 'NFPA', certNumber: 'NFPA 2112 / IRAM 3870' },
  'Botas de goma': { standard: 'IRAM', certNumber: 'IRAM 3610 (PVC / Nitrilo)' },
  'Guantes dieléctricos': { standard: 'IRAM', certNumber: 'IRAM 3604 (Clase 0 1000V)' },
  'Traje para frío': { standard: 'EN (Europeo)', certNumber: 'EN 342' },
  'Traje químico': { standard: 'EN (Europeo)', certNumber: 'EN 14605 / Tipo 3-4' },
  'Delantal de cuero': { standard: 'IRAM', certNumber: 'IRAM 3608 (Soldador)' },
};

const DELIVERY_REASONS = [
  'Dotación Inicial / Ingreso',
  'Reposición por Desgaste Normal',
  'Reposición por Rotura / Daño',
  'Reposición por Vencimiento',
  'Tarea Extraordinaria / Específica',
];

const CERT_STANDARDS = ['IRAM', 'ISO', 'EN (Europeo)', 'ANSI', 'NIOSH', 'NFPA', 'IEC', 'Otra'];

const COMMON_BRANDS = [
  '3M', 'Libus', 'MSA', 'Steelpro', 'Ombú', 'Voran', 'Funcional', 'Delta Plus', 'Honeywell', 'Petzl', 'Dupont'
];

const EPP_VISUAL: Record<string, { icon: any; color: string; bg: string }> = {
  'Casco de seguridad': { icon: HardHat, color: '#d97706', bg: 'rgba(245,158,11,0.14)' },
  'Calzado de seguridad': { icon: Footprints, color: '#059669', bg: 'rgba(16,185,129,0.14)' },
  'Guantes de trabajo': { icon: Hand, color: '#2563eb', bg: 'rgba(59,130,246,0.14)' },
  'Lentes de seguridad': { icon: Glasses, color: '#0891b2', bg: 'rgba(6,182,212,0.14)' },
  'Protector auditivo': { icon: Ear, color: '#0d9488', bg: 'rgba(20,184,166,0.14)' },
  'Arnés de seguridad': { icon: Shield, color: '#4f46e5', bg: 'rgba(99,102,241,0.14)' },
  'Chaleco reflectivo': { icon: Shirt, color: '#65a30d', bg: 'rgba(132,204,22,0.14)' },
  'Mascarilla / Respirador': { icon: Wind, color: '#9333ea', bg: 'rgba(168,85,247,0.14)' },
  'Careta facial': { icon: Eye, color: '#db2777', bg: 'rgba(236,72,153,0.14)' },
  'Ropa ignífuga': { icon: Flame, color: '#dc2626', bg: 'rgba(239,68,68,0.14)' },
  'Botas de goma': { icon: Footprints, color: '#0284c7', bg: 'rgba(14,165,233,0.14)' },
  'Rodilleras': { icon: Activity, color: '#475569', bg: 'rgba(100,116,139,0.14)' },
  'Faja lumbar': { icon: Activity, color: '#7c3aed', bg: 'rgba(139,92,246,0.14)' },
  'Guantes dieléctricos': { icon: Zap, color: '#ea580c', bg: 'rgba(249,115,22,0.14)' },
  'Traje para frío': { icon: Snowflake, color: '#0284c7', bg: 'rgba(56,189,248,0.14)' },
  'Traje químico': { icon: Droplets, color: '#16a34a', bg: 'rgba(34,197,94,0.14)' },
  'Cofia / Redecilla': { icon: User, color: '#e11d48', bg: 'rgba(244,63,94,0.14)' },
  'Delantal de cuero': { icon: Shirt, color: '#a16207', bg: 'rgba(161,98,7,0.14)' },
  'Botiquín personal': { icon: Briefcase, color: '#dc2626', bg: 'rgba(220,38,38,0.14)' },
  'Otro': { icon: HelpCircle, color: '#64748b', bg: 'rgba(148,163,184,0.14)' },
};

function getVisual(type: string) {
  if (EPP_VISUAL[type]) return EPP_VISUAL[type];
  const found = Object.keys(EPP_VISUAL).find((k) => type.toLowerCase().includes(k.toLowerCase()));
  return found ? EPP_VISUAL[found] : EPP_VISUAL['Otro'];
}

function StatusPill({ days }: { days: number | null }) {
  if (days === null) return null;
  if (days < 0) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
        <TriangleAlert size={11} /> VENCIDO ({Math.abs(days)}d)
      </span>
    );
  }
  if (days <= 30) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
        <Clock size={11} /> Vence en {days}d
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
      <CheckCircle size={11} /> Vigente ({days}d)
    </span>
  );
}

interface CartLine extends PPEBatchLineInput {
  tempId: string;
}

const createEmptyLine = (type = ''): CartLine => {
  const norm = SUGGESTED_STANDARDS[type];
  return {
    tempId: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    custom: '',
    brand: '',
    model: '',
    size: '',
    quantity: '1',
    lifeMonths: OFFICIAL_PPE_USEFUL_LIFE[type] || 12,
    certStandard: norm?.standard || 'IRAM',
    certNumber: norm?.certNumber || '',
    hasARMark: true,
    batchNumber: '',
    manufactureDate: '',
    notes: '',
  };
};

export default function PPETracker(): React.ReactElement {
  const { requirePro } = usePaywall();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  const [items, setItems] = useState<PPEItem[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('workers');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<PPEStatusFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<PPEItem | null>(null);

  // Estado del formulario / carrito de entrega
  const [editingItemId, setEditingItemId] = useState<string | number | null>(null);
  const [selectedEppCategory, setSelectedEppCategory] = useState<string>('todos');
  const [workerForm, setWorkerForm] = useState({
    responsible: '',
    workerDni: '',
    puesto: '',
    company: activeCompany?.name || '',
    purchaseDate: getPPELocalTodayIso(),
    deliveryReason: 'Dotación Inicial / Ingreso',
    trained: true,
  });
  const [draftLine, setDraftLine] = useState<CartLine>(() => createEmptyLine('Casco de seguridad'));
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [deliverySignature, setDeliverySignature] = useState<string | null>(null);
  const [showDeliveryPad, setShowDeliveryPad] = useState(false);

  // Modal Constancia PDF Res. 299/11
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [receiptOrientation, setReceiptOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [receiptFilterWorker, setReceiptFilterWorker] = useState<string>('all');
  const [receiptMeta, setReceiptMeta] = useState({
    razonSocial: '',
    cuit: '',
    direccion: '',
    localidad: '',
    trabajadorNombre: '',
    trabajadorDni: '',
    puestoTrabajo: '',
    observaciones: '',
  });
  const [receiptSignature, setReceiptSignature] = useState<string | null>(null);
  const [showReceiptPad, setShowReceiptPad] = useState(false);
  const [showQrSignModal, setShowQrSignModal] = useState<'delivery' | 'receipt' | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Carga inicial + sincronización entre pestañas y nube
  useEffect(() => {
    const load = () => {
      const stored = safeGetLocalStorage<PPEItem[]>('ppe_items', []);
      setItems(Array.isArray(stored) ? stored : []);
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'ppe_items') load();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [syncPulse]);

  useEffect(() => {
    if (activeCompany?.name && !workerForm.company) {
      setWorkerForm((prev) => ({ ...prev, company: activeCompany.name }));
    }
  }, [activeCompany?.name]);

  const saveAll = async (updated: PPEItem[]) => {
    setItems(updated);
    localStorage.setItem('ppe_items', JSON.stringify(updated));
    await syncCollection('ppe_items', updated);
  };

  // Filtrado por empresa activa
  const companyItems = useMemo(
    () => filterPPEByCompany(items, activeCompany),
    [items, activeCompany]
  );

  // Sugerencias de trabajadores unificadas (EPP + Aptitudes Médicas + Nómina)
  const existingWorkers = useMemo(() => {
    const med = safeGetLocalStorage<any[]>('ehs_medical_db', []);
    const roster = safeGetLocalStorage<any[]>('ehs_workers_roster', []);
    return mergePPEWorkerSuggestions(items, med, roster);
  }, [items, syncPulse]);

  // Agrupación por trabajador (Vista 1)
  const workerDossiers = useMemo(() => {
    const all = groupPPEByWorker(companyItems);
    if (!searchTerm.trim()) return all;
    const q = searchTerm
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    return all.filter((w) =>
      [w.workerName, w.workerDni, w.puesto, w.company, ...w.items.map((i) => i.type)]
        .join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(q)
    );
  }, [companyItems, searchTerm]);

  // Inventario filtrado (Vista 2)
  const filteredItems = useMemo(
    () => filterPPEItems(companyItems, { search: searchTerm, status: statusFilter }),
    [companyItems, searchTerm, statusFilter]
  );

  // KPIs de cumplimiento Res. 299/11
  const stats = useMemo(() => {
    let vigentes = 0;
    let porVencer = 0;
    let vencidos = 0;
    let sinCertCritica = 0;
    const expiredOrUncertified: PPEItem[] = [];

    companyItems.forEach((item) => {
      const days = getPPEDaysRemaining(item.purchaseDate, item.lifeMonths);
      const missingCert = isPPECertificationMissing(item);
      if (missingCert) sinCertCritica++;
      if (days !== null && days < 0) {
        vencidos++;
        expiredOrUncertified.push(item);
      } else if (days !== null && days <= 30) {
        porVencer++;
        if (missingCert) expiredOrUncertified.push(item);
      } else {
        vigentes++;
        if (missingCert) expiredOrUncertified.push(item);
      }
    });

    const total = companyItems.length;
    const compliancePct = total > 0 ? Math.round(((vigentes + porVencer) / total) * 100) : 100;
    const uniqueWorkers = new Set(companyItems.map((i) => (i.responsible || '').trim().toLowerCase()).filter(Boolean)).size;

    return {
      total,
      uniqueWorkers,
      vigentes,
      porVencer,
      vencidos,
      sinCertCritica,
      compliancePct,
      expiredOrUncertified,
    };
  }, [companyItems]);

  const filteredEppTypes = useMemo(() => {
    if (selectedEppCategory === 'todos') return EPP_TYPES;
    return EPP_TYPES.filter((t) => EPP_CATEGORY_MAP[t] === selectedEppCategory);
  }, [selectedEppCategory]);

  // Autocompletado de trabajador
  const handleWorkerNameChange = (name: string) => {
    const match = existingWorkers.find((w) => w.name.toLowerCase() === name.toLowerCase().trim());
    if (match) {
      setWorkerForm((prev) => ({
        ...prev,
        responsible: name,
        workerDni: match.dni || prev.workerDni,
        puesto: match.puesto || prev.puesto,
        company: match.company || prev.company || activeCompany?.name || '',
      }));
    } else {
      setWorkerForm((prev) => ({ ...prev, responsible: name }));
    }
  };

  const handleSelectEppType = (type: string) => {
    const norm = SUGGESTED_STANDARDS[type];
    setDraftLine((prev) => ({
      ...prev,
      type,
      lifeMonths: OFFICIAL_PPE_USEFUL_LIFE[type] || 12,
      certStandard: norm?.standard || prev.certStandard || 'IRAM',
      certNumber: norm?.certNumber || '',
      hasARMark: true,
    }));
  };

  const handleAddLineToCart = () => {
    if (!draftLine.type) {
      toast.error('Seleccioná un tipo de EPP');
      return;
    }
    if (draftLine.type === 'Otro' && !draftLine.custom?.trim()) {
      toast.error('Especificá el nombre del EPP personalizado');
      return;
    }
    setCartLines((prev) => [...prev, { ...draftLine, tempId: `line-${Date.now()}-${prev.length}` }]);
    toast.success(`"${draftLine.type === 'Otro' ? draftLine.custom : draftLine.type}" agregado a la entrega`);
    setDraftLine(createEmptyLine(''));
  };

  const handleApplyKitToCart = (kit: PPEKitPreset) => {
    const newLines: CartLine[] = kit.items.map((ki, idx) => ({
      tempId: `kit-${Date.now()}-${idx}`,
      type: ki.type,
      custom: '',
      brand: '',
      model: '',
      size: '',
      quantity: '1',
      lifeMonths: ki.lifeMonths,
      certStandard: ki.certStandard,
      certNumber: ki.certNumber,
      hasARMark: ki.hasARMark ?? true,
      batchNumber: '',
      manufactureDate: '',
      notes: `Cargado con ${kit.label}`,
    }));
    setCartLines((prev) => [...prev, ...newLines]);
    toast.success(`${kit.label} (${newLines.length} EPPs) cargado en el carrito — podés editar talles y marcas antes de guardar`);
  };

  const resetDeliveryForm = () => {
    setEditingItemId(null);
    setWorkerForm({
      responsible: '',
      workerDni: '',
      puesto: '',
      company: activeCompany?.name || '',
      purchaseDate: getPPELocalTodayIso(),
      deliveryReason: 'Dotación Inicial / Ingreso',
      trained: true,
    });
    setDraftLine(createEmptyLine('Casco de seguridad'));
    setCartLines([]);
    setDeliverySignature(null);
    setShowDeliveryPad(false);
  };

  const handleSaveDelivery = async (andOpenReceipt = false) => {
    if (!workerForm.responsible.trim()) {
      toast.error('Ingresá el nombre del trabajador receptor');
      return;
    }
    if (!workerForm.purchaseDate) {
      toast.error('Ingresá la fecha de entrega');
      return;
    }

    // Modo edición de un ítem existente
    if (editingItemId !== null) {
      const targetLine = draftLine;
      if (!targetLine.type) {
        toast.error('Seleccioná un tipo de EPP');
        return;
      }
      const resolvedType = targetLine.type === 'Otro' ? (targetLine.custom || 'Otro').trim() : targetLine.type;
      const updated = items.map((it) =>
        it.id === editingItemId
          ? {
              ...it,
              type: resolvedType,
              responsible: workerForm.responsible.trim(),
              workerDni: workerForm.workerDni.trim(),
              puesto: workerForm.puesto.trim(),
              company: workerForm.company.trim() || activeCompany?.name || '',
              companyId: activeCompany?.id || it.companyId,
              purchaseDate: workerForm.purchaseDate,
              deliveryReason: workerForm.deliveryReason,
              trained: workerForm.trained,
              brand: (targetLine.brand || '').trim(),
              model: (targetLine.model || '').trim(),
              size: (targetLine.size || '').trim(),
              quantity: String(targetLine.quantity || '1'),
              lifeMonths: Number(targetLine.lifeMonths) || 12,
              certStandard: (targetLine.certStandard || '').trim(),
              certNumber: (targetLine.certNumber || '').trim(),
              hasARMark: targetLine.hasARMark ?? true,
              batchNumber: (targetLine.batchNumber || '').trim() || undefined,
              manufactureDate: (targetLine.manufactureDate || '').trim() || undefined,
              notes: (targetLine.notes || '').trim(),
              signature: deliverySignature ?? it.signature ?? null,
            }
          : it
      );
      await saveAll(updated);
      const workerName = workerForm.responsible.trim();
      toast.success('Registro de EPP actualizado');
      resetDeliveryForm();
      setActiveTab('workers');
      if (andOpenReceipt) openReceiptModal(workerName, updated);
      return;
    }

    // Modo nueva entrega (carrito + línea actual si está seleccionada)
    const linesToSave: PPEBatchLineInput[] =
      cartLines.length > 0
        ? [...cartLines, ...(draftLine.type && (draftLine.type !== 'Otro' || draftLine.custom?.trim()) ? [draftLine] : [])]
        : draftLine.type
        ? [draftLine]
        : [];

    if (linesToSave.length === 0) {
      toast.error('Agregá al menos un EPP o aplicá un Kit por Puesto');
      return;
    }

    const newRecords = buildPPEBatchItems({
      lines: linesToSave,
      responsible: workerForm.responsible,
      workerDni: workerForm.workerDni,
      puesto: workerForm.puesto,
      company: workerForm.company || activeCompany?.name || '',
      companyId: activeCompany?.id,
      purchaseDate: workerForm.purchaseDate,
      deliveryReason: workerForm.deliveryReason,
      trained: workerForm.trained,
      signature: deliverySignature,
    });

    const updated = [...newRecords, ...items];
    await saveAll(updated);
    const workerName = workerForm.responsible.trim();
    toast.success(`${newRecords.length} EPP(s) registrado(s) para ${workerName}`);
    resetDeliveryForm();
    setActiveTab('workers');
    if (andOpenReceipt) {
      openReceiptModal(workerName, updated);
    }
  };

  const handleStartEdit = (item: PPEItem) => {
    setEditingItemId(item.id);
    const isPresetType = EPP_TYPES.includes(item.type);
    setWorkerForm({
      responsible: item.responsible || '',
      workerDni: item.workerDni || '',
      puesto: item.puesto || '',
      company: item.company || activeCompany?.name || '',
      purchaseDate: item.purchaseDate || getPPELocalTodayIso(),
      deliveryReason: item.deliveryReason || 'Dotación Inicial / Ingreso',
      trained: item.trained ?? true,
    });
    setDraftLine({
      tempId: `edit-${item.id}`,
      type: isPresetType ? item.type : 'Otro',
      custom: isPresetType ? '' : item.type,
      brand: item.brand || '',
      model: item.model || '',
      size: item.size || '',
      quantity: String(item.quantity || '1'),
      lifeMonths: Number(item.lifeMonths) || 12,
      certStandard: item.certStandard || 'IRAM',
      certNumber: item.certNumber || '',
      hasARMark: item.hasARMark ?? true,
      batchNumber: item.batchNumber || '',
      manufactureDate: item.manufactureDate || '',
      notes: item.notes || '',
    });
    setCartLines([]);
    setDeliverySignature(item.signature || null);
    setActiveTab('delivery');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRenewSingle = (item: PPEItem) => {
    const draft = buildPPERenewalDraft(item);
    setEditingItemId(null);
    setWorkerForm({
      responsible: draft.responsible,
      workerDni: draft.workerDni,
      puesto: draft.puesto,
      company: draft.company || activeCompany?.name || '',
      purchaseDate: draft.purchaseDate,
      deliveryReason: 'Reposición por Vencimiento',
      trained: draft.trained,
    });
    const isPreset = EPP_TYPES.includes(draft.type);
    setDraftLine({
      tempId: `renew-${Date.now()}`,
      type: isPreset ? draft.type : 'Otro',
      custom: isPreset ? '' : draft.type,
      brand: draft.brand,
      model: draft.model,
      size: draft.size,
      quantity: draft.quantity,
      lifeMonths: Number(draft.lifeMonths) || 12,
      certStandard: draft.certStandard,
      certNumber: draft.certNumber,
      hasARMark: draft.hasARMark ?? true,
      batchNumber: '',
      manufactureDate: '',
      notes: draft.notes,
    });
    setCartLines([]);
    setDeliverySignature(null);
    setActiveTab('delivery');
    toast.success(`Reposición preparada para ${item.type} (${item.responsible})`);
  };

  const handleRenewWorkerExpired = (dossier: PPEWorkerDossier) => {
    const expiredForWorker = dossier.items.filter((it) => {
      const d = getPPEDaysRemaining(it.purchaseDate, it.lifeMonths);
      return d !== null && d <= 30;
    });
    if (expiredForWorker.length === 0) return;

    setEditingItemId(null);
    setWorkerForm({
      responsible: dossier.workerName,
      workerDni: dossier.workerDni,
      puesto: dossier.puesto,
      company: dossier.company || activeCompany?.name || '',
      purchaseDate: getPPELocalTodayIso(),
      deliveryReason: 'Reposición por Vencimiento',
      trained: true,
    });
    const lines: CartLine[] = expiredForWorker.map((it, idx) => {
      const isPreset = EPP_TYPES.includes(it.type);
      return {
        tempId: `renew-batch-${Date.now()}-${idx}`,
        type: isPreset ? it.type : 'Otro',
        custom: isPreset ? '' : it.type,
        brand: it.brand || '',
        model: it.model || '',
        size: it.size || '',
        quantity: String(it.quantity || '1'),
        lifeMonths: Number(it.lifeMonths) || OFFICIAL_PPE_USEFUL_LIFE[it.type] || 12,
        certStandard: it.certStandard || 'IRAM',
        certNumber: it.certNumber || SUGGESTED_STANDARDS[it.type]?.certNumber || '',
        hasARMark: it.hasARMark ?? true,
        batchNumber: '',
        manufactureDate: '',
        notes: `Reposición automática (${formatPPEDateAr(it.purchaseDate)})`,
      };
    });
    setCartLines(lines);
    setDraftLine(createEmptyLine(''));
    setDeliverySignature(null);
    setActiveTab('delivery');
    toast.success(`${lines.length} EPP(s) vencido(s)/por vencer cargados para renovar`);
  };

  const handleAddForWorker = (dossier: PPEWorkerDossier) => {
    resetDeliveryForm();
    setWorkerForm({
      responsible: dossier.workerName,
      workerDni: dossier.workerDni,
      puesto: dossier.puesto,
      company: dossier.company || activeCompany?.name || '',
      purchaseDate: getPPELocalTodayIso(),
      deliveryReason: 'Reposición por Desgaste Normal',
      trained: true,
    });
    setActiveTab('delivery');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const updated = items.filter((i) => i.id !== deleteTarget.id);
    await saveAll(updated);
    setDeleteTarget(null);
    toast.success('Entrega de EPP eliminada');
  };

  const handleCreateCapaFromAlerts = async () => {
    const payload = buildExpiredPPECapaPayload({
      expiredItems: stats.expiredOrUncertified,
      company: activeCompany?.name,
    });
    if (!payload) return;
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...(Array.isArray(existing) ? existing : [])];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    await syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada por ${stats.expiredOrUncertified.length} EPP(s) con desvío`);
  };

  // Constancia PDF Res. SRT 299/11
  const openReceiptModal = (workerName: string = 'all', sourceList: PPEItem[] = companyItems) => {
    const matched = workerName === 'all' ? sourceList[0] : sourceList.find((i) => i.responsible === workerName);
    const pd = safeGetLocalStorage<any>('personalData', {});
    setReceiptMeta({
      razonSocial: activeCompany?.name || matched?.company || pd?.company || '',
      cuit: activeCompany?.cuit || pd?.cuit || '',
      direccion: activeCompany?.address || pd?.address || '',
      localidad: pd?.city || pd?.province || '',
      trabajadorNombre: workerName === 'all' ? matched?.responsible || '' : workerName,
      trabajadorDni: matched?.workerDni || '',
      puestoTrabajo: matched?.puesto || '',
      observaciones: '',
    });
    const workerSig =
      workerName === 'all'
        ? null
        : sourceList.find((i) => i.responsible === workerName && i.signature)?.signature || null;
    setReceiptSignature(workerSig);
    setShowReceiptPad(false);
    setReceiptFilterWorker(workerName);
    setIsReceiptModalOpen(true);
  };

  const receiptItems = useMemo(() => {
    if (receiptFilterWorker === 'all') return companyItems;
    return companyItems.filter((i) => i.responsible === receiptFilterWorker);
  }, [companyItems, receiptFilterWorker]);

  const handlePrintReceipt = async (orientation: 'portrait' | 'landscape' = receiptOrientation) => {
    const toastId = toast.loading('Preparando Constancia Oficial Res. SRT 299/11...');
    try {
      await new Promise((r) => setTimeout(r, 180));
      await printElementAsDocument(
        'ppe-receipt-pdf',
        `Constancia_EPP_Res299_${receiptMeta.trabajadorNombre || 'Trabajador'}`,
        orientation === 'landscape'
      );
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[PPETracker] Error al imprimir constancia:', err);
      toast.error('No se pudo abrir la ventana de impresión PDF', { id: toastId });
    }
  };

  const handleQuickPrintWorker = (dossier: PPEWorkerDossier) => {
    const pd = safeGetLocalStorage<any>('personalData', {});
    setReceiptMeta({
      razonSocial: activeCompany?.name || dossier.company || pd?.company || '',
      cuit: activeCompany?.cuit || pd?.cuit || '',
      direccion: activeCompany?.address || pd?.address || '',
      localidad: pd?.city || pd?.province || '',
      trabajadorNombre: dossier.workerName,
      trabajadorDni: dossier.workerDni,
      puestoTrabajo: dossier.puesto,
      observaciones: '',
    });
    setReceiptSignature(dossier.latestSignature);
    setReceiptFilterWorker(dossier.workerName);
    setTimeout(() => {
      printElementAsDocument(
        'ppe-receipt-pdf',
        `Constancia_EPP_Res299_${dossier.workerName}`,
        receiptOrientation === 'landscape'
      ).catch(() => {
        toast.error('No se pudo abrir la ventana de impresión PDF');
      });
    }, 180);
  };

  const handleDownloadReceiptPdf = (elementId: string) => {
    requirePro(async () => {
      setDownloadingPdf(true);
      const toastId = toast.loading('Generando PDF Constancia Res. SRT 299/11...');
      try {
        const blob = await generatePdfBlob(elementId, receiptOrientation === 'landscape');
        const safeWorker = String(receiptMeta.trabajadorNombre || 'Trabajador').replace(/[^a-zA-Z0-9_-]+/g, '_');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Constancia_EPP_Res299_${safeWorker}_${getPPELocalTodayIso()}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success('Constancia PDF descargada correctamente', { id: toastId });
      } catch (err) {
        console.error('[PPETracker] Error descargando PDF:', err);
        toast.error('Error al generar el PDF. Probá con Imprimir PDF.', { id: toastId });
      } finally {
        setDownloadingPdf(false);
      }
    });
  };

  const handleExportCsv = () => {
    const source = activeTab === 'inventory' ? filteredItems : companyItems;
    if (source.length === 0) {
      toast.error('No hay entregas de EPP para exportar con el filtro actual');
      return;
    }
    const enriched = source.map((item) => {
      const days = getPPEDaysRemaining(item.purchaseDate, item.lifeMonths);
      const expiryIso = getPPEExpiryIso(item.purchaseDate, item.lifeMonths);
      return {
        trabajador: item.responsible || '',
        dni: item.workerDni || '',
        puesto: item.puesto || '',
        empresa: item.company || activeCompany?.name || '',
        tipo: item.type || '',
        talle: item.size || '',
        marca: item.brand || '',
        modelo: item.model || '',
        lote: item.batchNumber || '',
        cantidad: item.quantity || '1',
        fechaEntrega: formatPPEDateAr(item.purchaseDate),
        vidaUtilMeses: item.lifeMonths || '',
        fechaVencimiento: expiryIso ? formatPPEDateAr(expiryIso) : '-',
        diasRestantes: days !== null ? days : '-',
        estado: days === null ? 'VIGENTE' : days < 0 ? 'VENCIDO' : days <= 30 ? 'POR VENCER' : 'VIGENTE',
        norma: item.certStandard || '',
        certificado: item.certNumber || '',
        marcadoAR: item.hasARMark ? 'SÍ' : 'NO',
        eppCritico: isPPECriticalType(item.type) ? 'SÍ' : 'NO',
        motivo: item.deliveryReason || '',
        capacitadoArt3: item.trained ? 'SÍ' : 'NO',
      };
    });
    downloadCSV(enriched, `registro_epp_res299_${getPPELocalTodayIso()}`, {
      trabajador: 'Trabajador',
      dni: 'DNI/CUIL',
      puesto: 'Puesto/Sector',
      empresa: 'Empresa',
      tipo: 'Tipo de EPP',
      talle: 'Talle',
      marca: 'Marca',
      modelo: 'Modelo',
      lote: 'Lote/Serie',
      cantidad: 'Cantidad',
      fechaEntrega: 'Fecha Entrega',
      vidaUtilMeses: 'Vida Útil (meses)',
      fechaVencimiento: 'Fecha Vencimiento',
      diasRestantes: 'Días Restantes',
      estado: 'Estado',
      norma: 'Norma',
      certificado: 'N° Certificado',
      marcadoAR: 'Marcado AR (Res. 18/25)',
      eppCritico: 'EPP Crítico',
      motivo: 'Motivo Entrega',
      capacitadoArt3: 'Capacitado Art. 3',
    });
    toast.success(`${enriched.length} registro(s) de EPP exportado(s) en CSV`);
  };

  const uniqueWorkerNames = useMemo(
    () => Array.from(new Set(companyItems.map((i) => i.responsible).filter(Boolean))),
    [companyItems]
  );

  return (
    <AnimatedPage>
      <div
        className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-28 text-slate-800 dark:text-slate-100"
        style={{ paddingTop: '6.5rem' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {/* Encabezado Principal */}
          <PremiumHeader
            title="Control y Entrega de EPP"
            subtitle="Constancia Oficial Anexo I · Res. S.R.T. N° 299/11 & Res. SIyC 18/25 (Marcado AR)"
            badge={activeCompany ? activeCompany.name : 'Res. SRT 299/11'}
            icon={<HardHat size={34} color="#ffffff" />}
            gradient="linear-gradient(135deg, #047857 0%, #059669 50%, #0d9488 100%)"
          />

          {/* 4 Tarjetas KPI */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
                <ShieldCheck size={22} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-slate-400 block">Cumplimiento</span>
                <span className="text-2xl font-black text-emerald-600">{stats.compliancePct}%</span>
                <span className="text-[10px] text-slate-500 block">{stats.uniqueWorkers} operario(s)</span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600">
                <PackageCheck size={22} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-slate-400 block">EPPs Vigentes</span>
                <span className="text-2xl font-black text-slate-900 dark:text-white">{stats.vigentes}</span>
                <span className="text-[10px] text-slate-500 block">de {stats.total} entregados</span>
              </div>
            </div>

            <div
              onClick={() => { setActiveTab('inventory'); setStatusFilter('expiring'); }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 rounded-2xl p-4 shadow-xs flex items-center gap-3 cursor-pointer transition-colors"
            >
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600">
                <Clock size={22} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-slate-400 block">Por Vencer (≤30d)</span>
                <span className="text-2xl font-black text-amber-600">{stats.porVencer}</span>
                <span className="text-[10px] text-slate-500 block">Planificar recambio</span>
              </div>
            </div>

            <div
              onClick={() => { setActiveTab('inventory'); setStatusFilter(stats.vencidos > 0 ? 'expired' : 'uncertified'); }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-400 rounded-2xl p-4 shadow-xs flex items-center gap-3 cursor-pointer transition-colors"
            >
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600">
                <AlertTriangle size={22} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase text-slate-400 block">Vencidos / Sin Cert.</span>
                <span className="text-2xl font-black text-rose-600">
                  {stats.vencidos}
                  {stats.sinCertCritica > 0 ? <span className="text-sm font-bold"> (+{stats.sinCertCritica})</span> : null}
                </span>
                <span className="text-[10px] text-slate-500 block">Acción inmediata</span>
              </div>
            </div>
          </div>

          {/* Alerta de desvíos con derivación directa a CAPA */}
          {stats.expiredOrUncertified.length > 0 && (
            <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                <AlertTriangle size={18} className="text-rose-600 shrink-0" />
                <span>
                  <strong>Atención Res. SRT 299/11:</strong> Hay <strong>{stats.vencidos}</strong> EPP(s) vencido(s)
                  {stats.sinCertCritica > 0 ? ` y ${stats.sinCertCritica} EPP(s) crítico(s) sin certificación IRAM/AR` : ''}.
                </span>
              </div>
              <button
                type="button"
                onClick={handleCreateCapaFromAlerts}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
              >
                <ClipboardList size={14} /> Derivar a CAPA
              </button>
            </div>
          )}

          {/* Navegación en 3 Vistas + Acciones Globales */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
            <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex bg-slate-200/80 dark:bg-slate-900 p-1 rounded-2xl border border-slate-300 dark:border-slate-800 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('workers')}
                className={`px-2 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold border-0 cursor-pointer inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all ${
                  activeTab === 'workers'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users size={14} className="shrink-0" /> <span className="truncate">Operarios ({workerDossiers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className={`px-2 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold border-0 cursor-pointer inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all ${
                  activeTab === 'inventory'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers size={14} className="shrink-0" /> <span className="truncate">Inventario ({companyItems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeTab !== 'delivery') resetDeliveryForm();
                  setActiveTab('delivery');
                }}
                className={`px-2 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold border-0 cursor-pointer inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all ${
                  activeTab === 'delivery'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Plus size={14} className="shrink-0" /> <span className="truncate">{editingItemId !== null ? 'Editando' : 'Entregar'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => openReceiptModal('all')}
                disabled={companyItems.length === 0}
                className="flex-1 sm:flex-none justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
              >
                <FileSignature size={15} /> Constancia 299/11
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={companyItems.length === 0}
                className="px-3.5 py-2.5 sm:py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Download size={15} /> CSV
              </button>
            </div>
          </div>

          {/* Buscador común para Vistas 1 y 2 */}
          {activeTab !== 'delivery' && (
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
              <div className="relative w-full sm:flex-1 sm:max-w-md h-[40px]">
                <Search
                  size={16}
                  className="text-slate-400 pointer-events-none z-10"
                  style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar trabajador, DNI, puesto, EPP, marca o norma..."
                  style={{ paddingLeft: '2.25rem', paddingRight: searchTerm ? '2.25rem' : '0.75rem', marginBottom: 0 }}
                  className="w-full h-[40px] text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500 shadow-xs"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {activeTab === 'inventory' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'all', label: `Todos (${companyItems.length})` },
                      { id: 'active', label: `Vigentes (${stats.vigentes})` },
                      { id: 'expiring', label: `Por vencer (${stats.porVencer})` },
                      { id: 'expired', label: `Vencidos (${stats.vencidos})` },
                      { id: 'uncertified', label: `Sin Cert. (${stats.sinCertCritica})` },
                    ] as Array<{ id: PPEStatusFilter; label: string }>
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStatusFilter(chip.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        statusFilter === chip.id
                          ? 'bg-slate-900 dark:bg-emerald-600 text-white border-transparent'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── VISTA 1: LEGAJOS POR TRABAJADOR ── */}
          {activeTab === 'workers' && (
            workerDossiers.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
                <EmptyStateIllustrated
                  title="Sin entregas de EPP registradas"
                  description="Registrá la primera dotación de EPP (individual o con un Kit por Puesto) para generar constancias oficiales Res. SRT 299/11."
                  actionLabel="Registrar Nueva Entrega"
                  onAction={() => { resetDeliveryForm(); setActiveTab('delivery'); }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {workerDossiers.map((dossier) => {
                  const isOk = dossier.dictamen === 'CONFORME';
                  const isWarn = dossier.dictamen === 'OBSERVADO';
                  return (
                    <div
                      key={dossier.workerKey}
                      className={`bg-white dark:bg-slate-900 rounded-2xl border-2 p-5 shadow-xs flex flex-col justify-between gap-4 transition-all ${
                        isOk
                          ? 'border-slate-200 dark:border-slate-800'
                          : isWarn
                          ? 'border-amber-300 dark:border-amber-800/70'
                          : 'border-rose-300 dark:border-rose-900/70'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-base font-black text-slate-900 dark:text-white m-0">
                                {dossier.workerName}
                              </h3>
                              {dossier.workerDni && (
                                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  DNI {dossier.workerDni}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 m-0 mt-0.5">
                              {dossier.puesto || 'Puesto sin especificar'}
                              {dossier.company ? ` · ${dossier.company}` : ''}
                              {dossier.lastDeliveryDate ? ` · Última entrega: ${formatPPEDateAr(dossier.lastDeliveryDate)}` : ''}
                            </p>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${
                              isOk
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isWarn
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {dossier.dictamen} · {dossier.coveragePercent}%
                          </span>
                        </div>

                        {/* Barra de cobertura */}
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isOk ? 'bg-emerald-500' : isWarn ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${dossier.coveragePercent}%` }}
                          />
                        </div>

                        {/* Lista compacta de EPPs del trabajador */}
                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                          {dossier.items.map((it) => {
                            const vis = getVisual(it.type);
                            const IconComp = vis.icon;
                            const days = getPPEDaysRemaining(it.purchaseDate, it.lifeMonths);
                            const missCert = isPPECertificationMissing(it);
                            return (
                              <div
                                key={it.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                                    style={{ backgroundColor: vis.bg, color: vis.color }}
                                  >
                                    <IconComp size={13} />
                                  </span>
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate block">
                                      {it.type}
                                      {it.size ? ` (T:${it.size})` : ''}
                                      {it.brand ? ` · ${it.brand}` : ''}
                                    </span>
                                    <span className="text-[10px] text-slate-500 block">
                                      Entrega: {formatPPEDateAr(it.purchaseDate)}
                                      {it.certStandard ? ` · ${it.certStandard}` : ''}
                                      {it.hasARMark ? ' [AR]' : ''}
                                      {missCert ? ' · ⚠️ Falta cert.' : ''}
                                    </span>
                                  </div>
                                </div>
                                <StatusPill days={days} />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Acciones del Legajo del Trabajador */}
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleQuickPrintWorker(dossier)}
                            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <Printer size={13} /> Imprimir PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => openReceiptModal(dossier.workerName)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <FileSignature size={13} /> Constancia 299/11
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(dossier.vencidos > 0 || dossier.porVencer > 0) && (
                            <button
                              type="button"
                              onClick={() => handleRenewWorkerExpired(dossier)}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-extrabold border border-amber-300 cursor-pointer inline-flex items-center gap-1"
                            >
                              <RefreshCw size={12} /> Renovar ({dossier.vencidos + dossier.porVencer})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAddForWorker(dossier)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold border border-slate-200 dark:border-slate-700 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Plus size={12} /> Sumar EPP
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* ── VISTA 2: INVENTARIO / HISTORIAL COMPLETO ── */}
          {activeTab === 'inventory' && (
            filteredItems.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
                <EmptyStateIllustrated
                  title="Sin resultados para este filtro"
                  description="Probá cambiando el filtro de estado o registrá una nueva entrega de EPP."
                  actionLabel="Nueva Entrega de EPP"
                  onAction={() => { resetDeliveryForm(); setActiveTab('delivery'); }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredItems.map((item) => {
                  const vis = getVisual(item.type);
                  const IconComp = vis.icon;
                  const days = getPPEDaysRemaining(item.purchaseDate, item.lifeMonths);
                  const expiryIso = getPPEExpiryIso(item.purchaseDate, item.lifeMonths);
                  const missCert = isPPECertificationMissing(item);
                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: vis.bg, color: vis.color }}
                          >
                            <IconComp size={20} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-black text-sm text-slate-900 dark:text-white">
                                {item.type}
                              </span>
                              {item.size && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                  Talle {item.size}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                                ×{item.quantity || 1}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 m-0 mt-0.5">
                              👤 <strong>{item.responsible}</strong>
                              {item.workerDni ? ` (DNI ${item.workerDni})` : ''}
                              {item.puesto ? ` · ${item.puesto}` : ''}
                            </p>
                          </div>
                        </div>
                        <StatusPill days={days} />
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          📅 Entrega: {formatPPEDateAr(item.purchaseDate)}
                        </span>
                        {expiryIso && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                            ⏳ Vence: {formatPPEDateAr(expiryIso)}
                          </span>
                        )}
                        {(item.brand || item.model) && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                            🏷️ {[item.brand, item.model].filter(Boolean).join(' ')}
                          </span>
                        )}
                        {item.batchNumber && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                            Lote: {item.batchNumber}
                          </span>
                        )}
                        {missCert ? (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-black">
                            ⚠️ Falta certificación obligatoria
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                            ✓ {[item.certStandard, item.certNumber].filter(Boolean).join(' ') || 'Certificado'}
                            {item.hasARMark ? ' · [AR]' : ''}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRenewSingle(item)}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-300 cursor-pointer inline-flex items-center gap-1"
                          >
                            <RefreshCw size={12} /> Renovar
                          </button>
                          <button
                            type="button"
                            onClick={() => openReceiptModal(item.responsible)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold border border-emerald-300 cursor-pointer inline-flex items-center gap-1"
                          >
                            <FileSignature size={12} /> Constancia
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            title="Editar"
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 text-slate-600 dark:text-slate-300 hover:text-blue-700 border-0 cursor-pointer"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            title="Eliminar"
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 text-slate-600 dark:text-slate-300 hover:text-rose-700 border-0 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* ── VISTA 3: NUEVA ENTREGA MULTI-EPP (CARRITO + KITS + FIRMA) ── */}
          {activeTab === 'delivery' && (
            <div className="space-y-5">
              {/* Bloque 1: Datos del Trabajador y Entrega */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 m-0 flex items-center gap-2">
                    <User size={16} /> 1. Trabajador Receptor y Contexto de Entrega
                  </h2>
                  {editingItemId !== null && (
                    <button
                      type="button"
                      onClick={() => { resetDeliveryForm(); setActiveTab('inventory'); }}
                      className="text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 cursor-pointer"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Apellido y Nombre *
                    </label>
                    <input
                      list="ppe-workers-datalist"
                      value={workerForm.responsible}
                      onChange={(e) => handleWorkerNameChange(e.target.value)}
                      placeholder="Ej: Juan Carlos Pérez"
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                    <datalist id="ppe-workers-datalist">
                      {existingWorkers.map((w) => (
                        <option key={w.name} value={w.name}>
                          {w.dni ? `DNI ${w.dni}` : ''} {w.puesto ? `· ${w.puesto}` : ''}
                        </option>
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      DNI / CUIL
                    </label>
                    <input
                      value={workerForm.workerDni}
                      onChange={(e) => setWorkerForm({ ...workerForm, workerDni: e.target.value })}
                      placeholder="Ej: 32.456.789"
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Puesto / Sector
                    </label>
                    <input
                      value={workerForm.puesto}
                      onChange={(e) => setWorkerForm({ ...workerForm, puesto: e.target.value })}
                      placeholder="Ej: Operario de Soldadura"
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Empresa / Obra
                    </label>
                    <input
                      value={workerForm.company}
                      onChange={(e) => setWorkerForm({ ...workerForm, company: e.target.value })}
                      placeholder="Razón social"
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Fecha de Entrega *
                    </label>
                    <input
                      type="date"
                      value={workerForm.purchaseDate}
                      onChange={(e) => setWorkerForm({ ...workerForm, purchaseDate: e.target.value })}
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Motivo de Entrega (Res. 299/11)
                    </label>
                    <select
                      value={workerForm.deliveryReason}
                      onChange={(e) => setWorkerForm({ ...workerForm, deliveryReason: e.target.value })}
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {DELIVERY_REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={workerForm.trained}
                    onChange={(e) => setWorkerForm({ ...workerForm, trained: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>Trabajador capacitado en uso, conservación y mantenimiento del EPP (Art. 3 Res. SRT 299/11)</span>
                </label>
              </div>

              {/* Bloque 2: Kits Rápidos por Puesto (solo en nueva entrega) */}
              {editingItemId === null && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h2 className="text-sm font-black uppercase tracking-wider text-blue-700 dark:text-blue-400 m-0 flex items-center gap-2">
                      <Sparkles size={16} /> 2. Kits Rápidos por Puesto (1 clic al carrito)
                    </h2>
                    <span className="text-[11px] text-slate-500">Carga automática con normas IRAM / Marcado AR</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {PPE_KIT_PRESETS.map((kit) => (
                      <button
                        key={kit.id}
                        type="button"
                        onClick={() => handleApplyKitToCart(kit)}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left cursor-pointer transition-all"
                      >
                        <div className="text-xs font-black text-slate-800 dark:text-white leading-tight">
                          {kit.shortLabel}
                        </div>
                        <div className="text-[10px] text-blue-600 dark:text-blue-400 font-bold mt-1">
                          +{kit.items.length} EPPs
                        </div>
                        <div className="text-[9px] text-slate-500 mt-0.5 truncate">{kit.normativeHint}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Bloque 3: Selector de EPP + Especificaciones Técnicas */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 m-0 flex items-center gap-2">
                  <HardHat size={16} /> {editingItemId !== null ? '2. Datos del EPP' : '3. Agregar EPP Individual'}
                </h2>

                {/* Categorías anatómicas */}
                <div className="flex flex-wrap gap-1.5">
                  {EPP_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedEppCategory(cat.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        selectedEppCategory === cat.id
                          ? 'bg-slate-900 dark:bg-emerald-600 text-white border-transparent'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Grilla de EPPs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                  {filteredEppTypes.map((t) => {
                    const vis = getVisual(t);
                    const IconComp = vis.icon;
                    const selected = draftLine.type === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleSelectEppType(t)}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all flex items-center gap-2 ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 hover:border-slate-400'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: vis.bg, color: vis.color }}
                        >
                          <IconComp size={15} />
                        </span>
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 leading-tight">
                          {t}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {draftLine.type === 'Otro' && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Especificar EPP *
                    </label>
                    <input
                      value={draftLine.custom || ''}
                      onChange={(e) => setDraftLine({ ...draftLine, custom: e.target.value })}
                      placeholder="Ej: Polainas de cuero ignífugo"
                      style={{ marginBottom: 0 }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>
                )}

                {/* Detalles técnicos del EPP */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Marca</label>
                    <input
                      list="ppe-brands-list"
                      value={draftLine.brand || ''}
                      onChange={(e) => setDraftLine({ ...draftLine, brand: e.target.value })}
                      placeholder="3M, Libus..."
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                    <datalist id="ppe-brands-list">
                      {COMMON_BRANDS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Modelo / Tipo</label>
                    <input
                      value={draftLine.model || ''}
                      onChange={(e) => setDraftLine({ ...draftLine, model: e.target.value })}
                      placeholder="Ej: Milenium"
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Talle / Medida</label>
                    <input
                      value={draftLine.size || ''}
                      onChange={(e) => setDraftLine({ ...draftLine, size: e.target.value })}
                      placeholder="Ej: 42 / L"
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Cantidad</label>
                    <input
                      type="number"
                      min={1}
                      value={draftLine.quantity || '1'}
                      onChange={(e) => setDraftLine({ ...draftLine, quantity: e.target.value })}
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Vida Útil (meses)</label>
                    <input
                      type="number"
                      min={1}
                      value={draftLine.lifeMonths || 12}
                      onChange={(e) => setDraftLine({ ...draftLine, lifeMonths: Number(e.target.value) })}
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">N° Lote / Serie</label>
                    <input
                      value={draftLine.batchNumber || ''}
                      onChange={(e) => setDraftLine({ ...draftLine, batchNumber: e.target.value })}
                      placeholder="Opcional"
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                </div>

                {/* Certificación IRAM / Marcado AR */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Norma de Certificación
                    </label>
                    <select
                      value={draftLine.certStandard || 'IRAM'}
                      onChange={(e) => setDraftLine({ ...draftLine, certStandard: e.target.value })}
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    >
                      <option value="">Sin norma</option>
                      {CERT_STANDARDS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      N° Certificado / Norma Específica
                    </label>
                    <input
                      value={draftLine.certNumber || ''}
                      onChange={(e) => setDraftLine({ ...draftLine, certNumber: e.target.value })}
                      placeholder="Ej: IRAM 3620 / AR-2025-..."
                      style={{ marginBottom: 0 }}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftLine.hasARMark ?? true}
                        onChange={(e) => setDraftLine({ ...draftLine, hasARMark: e.target.checked })}
                        className="w-4 h-4 accent-blue-600"
                      />
                      <span>Marcado &quot;AR&quot; (Res. 18/25)</span>
                    </label>

                    {editingItemId === null && (
                      <button
                        type="button"
                        onClick={handleAddLineToCart}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-90 text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <ShoppingCart size={14} /> Agregar al Carrito
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Carrito de Dotación (cuando hay ítems acumulados) */}
              {editingItemId === null && cartLines.length > 0 && (
                <div className="bg-emerald-50/70 dark:bg-emerald-950/20 rounded-2xl border-2 border-emerald-300 dark:border-emerald-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 m-0 flex items-center gap-2">
                      <ShoppingCart size={15} /> Carrito de Entrega ({cartLines.length} EPP{cartLines.length > 1 ? 's' : ''})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCartLines([])}
                      className="text-[11px] font-bold text-rose-600 bg-transparent border-0 cursor-pointer underline"
                    >
                      Vaciar carrito
                    </button>
                  </div>

                  <div className="space-y-2">
                    {cartLines.map((line) => (
                      <div
                        key={line.tempId}
                        className="bg-white dark:bg-slate-900 rounded-xl border border-emerald-200 dark:border-slate-800 p-2.5 grid grid-cols-2 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="col-span-2 sm:col-span-4 font-bold text-xs text-slate-900 dark:text-white flex items-start justify-between gap-2">
                          <div>
                            {line.type === 'Otro' ? line.custom : line.type}
                            <div className="text-[10px] text-slate-500 font-normal">
                              {line.certStandard} {line.certNumber} {line.hasARMark ? '· [AR]' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCartLines((prev) => prev.filter((l) => l.tempId !== line.tempId))}
                            className="sm:hidden p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border-0 cursor-pointer shrink-0"
                            title="Quitar del carrito"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <input
                          value={line.brand || ''}
                          onChange={(e) =>
                            setCartLines((prev) =>
                              prev.map((l) => (l.tempId === line.tempId ? { ...l, brand: e.target.value } : l))
                            )
                          }
                          placeholder="Marca"
                          style={{ marginBottom: 0 }}
                          className="col-span-1 sm:col-span-2 px-2 py-1.5 sm:py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <input
                          value={line.size || ''}
                          onChange={(e) =>
                            setCartLines((prev) =>
                              prev.map((l) => (l.tempId === line.tempId ? { ...l, size: e.target.value } : l))
                            )
                          }
                          placeholder="Talle"
                          style={{ marginBottom: 0 }}
                          className="col-span-1 sm:col-span-2 px-2 py-1.5 sm:py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={line.quantity || '1'}
                          onChange={(e) =>
                            setCartLines((prev) =>
                              prev.map((l) => (l.tempId === line.tempId ? { ...l, quantity: e.target.value } : l))
                            )
                          }
                          style={{ marginBottom: 0 }}
                          className="col-span-1 sm:col-span-1 px-2 py-1.5 sm:py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-center"
                        />
                        <input
                          value={line.batchNumber || ''}
                          onChange={(e) =>
                            setCartLines((prev) =>
                              prev.map((l) => (l.tempId === line.tempId ? { ...l, batchNumber: e.target.value } : l))
                            )
                          }
                          placeholder="Lote"
                          style={{ marginBottom: 0 }}
                          className="col-span-1 sm:col-span-2 px-2 py-1.5 sm:py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setCartLines((prev) => prev.filter((l) => l.tempId !== line.tempId))}
                          className="hidden sm:flex sm:col-span-1 p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border-0 cursor-pointer items-center justify-center"
                          title="Quitar del carrito"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bloque 4: Firma del Trabajador (Táctil o QR) + Guardar */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 m-0 flex items-center gap-2">
                    <FileSignature size={16} /> Firma de Recepción del Trabajador (Opcional en carga)
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDeliveryPad((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      {showDeliveryPad ? 'Ocultar Pad Táctil' : 'Firmar en Pantalla'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQrSignModal('delivery')}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <QrCode size={14} /> Firmar por QR
                    </button>
                  </div>
                </div>

                {deliverySignature && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img src={deliverySignature} alt="Firma trabajador" className="h-10 bg-white rounded border border-emerald-200 px-2" />
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        <Check size={14} className="inline mr-1" /> Firma registrada — se adjuntará a la Constancia Res. 299/11
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeliverySignature(null)}
                      className="text-xs font-bold text-rose-600 bg-transparent border-0 cursor-pointer underline"
                    >
                      Borrar
                    </button>
                  </div>
                )}

                {showDeliveryPad && (
                  <div className="max-w-md">
                    <SignatureCanvas
                      initialImage={deliverySignature || ''}
                      label={`Firma de ${workerForm.responsible || 'Trabajador Receptor'}`}
                      onSave={(sig) => {
                        setDeliverySignature(sig || null);
                        if (sig) {
                          setShowDeliveryPad(false);
                          toast.success('Firma guardada');
                        }
                      }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => { resetDeliveryForm(); setActiveTab('workers'); }}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-0 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveDelivery(false)}
                    className="px-5 py-2.5 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 border-0 cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Check size={15} /> {editingItemId !== null ? 'Guardar Cambios' : 'Guardar Entrega'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveDelivery(true)}
                    className="px-5 py-2.5 rounded-xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 border-0 cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Printer size={15} /> Guardar y Constancia PDF
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── MODAL DE CONSTANCIA OFICIAL RES. SRT 299/11 ── */}
        {isReceiptModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white m-0">
                    Constancia Oficial Res. S.R.T. N° 299/11
                  </h3>
                  <p className="text-xs text-slate-500 m-0 mt-0.5">
                    Elegí el trabajador, orientación A4 y firma antes de imprimir o descargar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 border-0 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Trabajador a incluir
                  </label>
                  <select
                    value={receiptFilterWorker}
                    onChange={(e) => {
                      const sel = e.target.value;
                      setReceiptFilterWorker(sel);
                      if (sel !== 'all') {
                        const match = companyItems.find((i) => i.responsible === sel);
                        if (match) {
                          setReceiptMeta((prev) => ({
                            ...prev,
                            trabajadorNombre: match.responsible,
                            trabajadorDni: match.workerDni || '',
                            puestoTrabajo: match.puesto || '',
                          }));
                          setReceiptSignature(
                            companyItems.find((i) => i.responsible === sel && i.signature)?.signature || null
                          );
                        }
                      }
                    }}
                    style={{ marginBottom: 0 }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="all">Todos los EPPs ({companyItems.length} ítems)</option>
                    {uniqueWorkerNames.map((w) => (
                      <option key={w} value={w}>
                        {w} ({companyItems.filter((i) => i.responsible === w).length} EPPs)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Orientación de Hoja A4
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setReceiptOrientation('portrait')}
                      className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        receiptOrientation === 'portrait'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      A4 Vertical
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptOrientation('landscape')}
                      className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        receiptOrientation === 'landscape'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      A4 Horizontal
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Razón Social</label>
                  <input
                    value={receiptMeta.razonSocial}
                    onChange={(e) => setReceiptMeta({ ...receiptMeta, razonSocial: e.target.value })}
                    style={{ marginBottom: 0 }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">CUIT</label>
                  <input
                    value={receiptMeta.cuit}
                    onChange={(e) => setReceiptMeta({ ...receiptMeta, cuit: e.target.value })}
                    style={{ marginBottom: 0 }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Trabajador</label>
                  <input
                    value={receiptMeta.trabajadorNombre}
                    onChange={(e) => setReceiptMeta({ ...receiptMeta, trabajadorNombre: e.target.value })}
                    style={{ marginBottom: 0 }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">DNI / CUIL</label>
                  <input
                    value={receiptMeta.trabajadorDni}
                    onChange={(e) => setReceiptMeta({ ...receiptMeta, trabajadorDni: e.target.value })}
                    style={{ marginBottom: 0 }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Observaciones de Entrega
                </label>
                <textarea
                  rows={2}
                  value={receiptMeta.observaciones}
                  onChange={(e) => setReceiptMeta({ ...receiptMeta, observaciones: e.target.value })}
                  placeholder="Ej: Inducción práctica realizada según Art. 3 Res. SRT 299/11."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs resize-none"
                />
              </div>

              {/* Firma en el modal */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {receiptSignature ? '✓ Firma del trabajador lista para imprimir' : 'Firma del trabajador (táctil o QR)'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReceiptPad((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-100 text-[11px] font-bold border border-slate-300 dark:border-slate-600 cursor-pointer"
                  >
                    {showReceiptPad ? 'Ocultar Pad' : 'Firmar aquí'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrSignModal('receipt')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold border-0 cursor-pointer inline-flex items-center gap-1"
                  >
                    <QrCode size={13} /> QR
                  </button>
                </div>
              </div>

              {showReceiptPad && (
                <SignatureCanvas
                  initialImage={receiptSignature || ''}
                  label={`Firma de ${receiptMeta.trabajadorNombre || 'Trabajador'}`}
                  onSave={(sig) => {
                    setReceiptSignature(sig || null);
                    if (sig) {
                      setShowReceiptPad(false);
                      toast.success('Firma adjuntada a la constancia');
                    }
                  }}
                />
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold border-0 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Eye size={14} /> Vista Previa A4
                </button>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={() => handleDownloadReceiptPdf('ppe-receipt-pdf')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5"
                >
                  {downloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(receiptOrientation)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold border-0 cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Printer size={14} /> Imprimir PDF ({receiptOrientation === 'portrait' ? 'Vertical' : 'Horizontal'})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL VISTA PREVIA A4 ── */}
        {isPreviewModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
            <div className="w-full max-w-[1050px] h-[92vh] bg-slate-900 rounded-2xl border border-slate-700 flex flex-col overflow-hidden shadow-2xl">
              <div className="px-5 py-3.5 bg-slate-800 border-b border-slate-700 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <Award size={20} className="text-emerald-400" />
                  <div>
                    <h3 className="text-sm font-black text-white m-0">
                      Vista Previa Constancia Res. SRT 299/11 ({receiptOrientation === 'portrait' ? 'A4 Vertical' : 'A4 Horizontal'})
                    </h3>
                    <p className="text-[11px] text-slate-400 m-0">
                      {receiptMeta.trabajadorNombre || 'Todos los trabajadores'} · {receiptItems.length} ítem(s)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => handleDownloadReceiptPdf('ppe-receipt-pdf-preview')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold border-0 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Download size={14} /> Descargar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintReceipt(receiptOrientation)}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black border-0 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Printer size={14} /> Imprimir PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreviewModalOpen(false)}
                    className="p-1.5 rounded-xl text-slate-300 hover:bg-slate-700 bg-transparent border-0 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-3 sm:p-4 bg-slate-950/70">
                <div className="bg-white rounded-lg shadow-2xl overflow-hidden h-fit w-fit mx-auto">
                  <PPEReceiptPdfGenerator
                    items={receiptItems}
                    receiptData={{ ...receiptMeta, workerSignature: receiptSignature }}
                    customId="ppe-receipt-pdf-preview"
                    orientation={receiptOrientation}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Firma por QR */}
        {showQrSignModal && (
          <QRSignatureModal
            isOpen={true}
            onClose={() => setShowQrSignModal(null)}
            role="operator"
            roleTitle={`Constancia EPP - ${
              showQrSignModal === 'delivery'
                ? workerForm.responsible || 'Operario'
                : receiptMeta.trabajadorNombre || 'Operario'
            }`}
            permitId={`epp_${Date.now()}`}
            onSignatureReceived={(sig) => {
              if (showQrSignModal === 'delivery') {
                setDeliverySignature(sig);
              } else {
                setReceiptSignature(sig);
              }
              setShowQrSignModal(null);
              toast.success('Firma de recepción de EPP registrada');
            }}
          />
        )}

        {/* Modal Confirmar Eliminación */}
        {deleteTarget && (
          <ConfirmModal
            isOpen={true}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
            title="¿Eliminar entrega de EPP?"
            message={`Se eliminará "${deleteTarget.type}" asignado a ${deleteTarget.responsible}. Esta acción no se puede deshacer.`}
            iconEmoji="🗑️"
          />
        )}

        {/* Contenedor Offscreen para Impresión / Descarga PDF */}
        <div className="ats-pdf-offscreen" aria-hidden="true">
          <PPEReceiptPdfGenerator
            items={receiptItems}
            receiptData={{ ...receiptMeta, workerSignature: receiptSignature }}
            customId="ppe-receipt-pdf"
            orientation={receiptOrientation}
          />
        </div>
      </div>
    </AnimatedPage>
  );
}
