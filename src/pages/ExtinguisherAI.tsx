import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Flame, Calendar, Search, Download, Trash2, Share2, QrCode, 
  Crosshair, Plus, CheckCircle2, AlertTriangle, Layers, BarChart2, 
  FileSpreadsheet, Eye, Gauge, Package, Check, RefreshCw, X, ShieldAlert,
  ArrowLeft, Clock, Printer, FileText
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import QRModal from '../components/QRModal';
import { downloadCSV } from '../services/exportCsv';
import ShareModal from '../components/ShareModal';
import ExtinguisherAIPdfGenerator from '../components/ExtinguisherAIPdfGenerator';
import SignatureCanvas from '../components/SignatureCanvas';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import AnimatedPage from '../components/AnimatedPage';
import { useAuth } from '../contexts/AuthContext';
import ExtinguisherManometerAnalyzer, { ManometerAnalysisResult } from '../components/ExtinguisherManometerAnalyzer';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { compressImage } from '../utils/imageCompressor';
import { captureFromNativeCamera, isMobileDevice } from '../utils/nativeCamera';
import {
  evaluateExtinguisherAiAptitude,
  buildExtinguisherAiCapaPayload,
  formatExtDateAr
} from '../utils/extinguisherAiHelpers';

const EXTINTOR_INFO: Record<string, { name: string; fires: string; color: string; icon: string; usage: string }> = {
  'ABC': {
    name: 'Polvo ABC / HCFC',
    fires: 'Clase A (sólidos), B (líquidos), C (eléctricos)',
    color: '#0284c7',
    icon: '🧯',
    usage: 'Tirar del pasador, apuntar a la base de las llamas y descargar en abanico'
  },
  'CO2': {
    name: 'CO2 (Anhídrido Carbónico)',
    fires: 'Clase B (líquidos), C (equipos eléctricos)',
    color: '#2563eb',
    icon: '❄️',
    usage: 'Sujetar por tobera aislada y barrer sobre equipos eléctricos energizados'
  },
  'Agua': {
    name: 'Agua Bajo Presión',
    fires: 'Clase A (sólidos ordinarios: madera, papel, tela)',
    color: '#059669',
    icon: '💧',
    usage: 'Apuntar a las brasas. NO usar en líquidos ni en instalaciones eléctricas'
  },
  'Espuma': {
    name: 'Espuma AFFF',
    fires: 'Clase A y B (solventes e hidrocarburos)',
    color: '#d97706',
    icon: '🫧',
    usage: 'Formar película flotante sobre el líquido inflamable'
  },
  'K': {
    name: 'Acetato de Potasio (Clase K)',
    fires: 'Aceites y grasas de freidoras comerciales',
    color: '#7c3aed',
    icon: '🍳',
    usage: 'Descarga suave con efecto niebla en cocinas industriales'
  }
};

const formatType = (tipo: string) => {
  if (!tipo) return 'Extintor';
  const t = String(tipo).toUpperCase();
  if (t === 'ABC') return 'Polvo ABC';
  if (t === 'BC') return 'CO2';
  return tipo;
};

export default function ExtinguisherAI() {
  const { isPro, loading, requirePro } = usePaywall();
  const navigate = useNavigate();
  useDocumentTitle('Matafuegos IA — Reconocimiento y Manómetro');
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const { currentUser } = useAuth();

  const [history, setHistory] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'vigente' | 'vencido'>('all');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<{ text: string; title: string } | null>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [selectedInspection, setSelectedInspection] = useState<any>(null);

  // Modo captura / formulario
  const [isCameraVisible, setIsCameraVisible] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [inspectorName, setInspectorName] = useState('');
  const [formCompany, setFormCompany] = useState(activeCompany?.name || 'Planta Principal');
  const [formLocation, setFormLocation] = useState('Sector Operativo');
  const [formExtinguisherNumber, setFormExtinguisherNumber] = useState('EXT-001');
  const [formCapacity, setFormCapacity] = useState('5 kg');
  const [formSignageStatus, setFormSignageStatus] = useState<'conforme' | 'faltante' | 'deteriorada'>('conforme');
  const [formAccessStatus, setFormAccessStatus] = useState<'libre' | 'obstruido'>('libre');
  const [formNextCheck, setFormNextCheck] = useState(
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [formPhDate, setFormPhDate] = useState(
    new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    if (!loading && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      navigate('/');
    }
  }, [isPro, loading, navigate]);

  // Limpieza y poda de historial para proteger la cuota de localStorage (5 MB)
  const sanitizeAndPruneHistory = (items: any[]): any[] => {
    return items.slice(0, 50).map((item, idx) => {
      // Conservar imagen solo en las 6 inspecciones más recientes
      if (idx >= 6 && item.image) {
        return { ...item, image: null };
      }
      // Purgar imágenes excesivamente pesadas (> 250 KB) en registros anteriores
      if (idx >= 3 && item.image && item.image.length > 250000) {
        return { ...item, image: null };
      }
      return item;
    });
  };

  // Persistencia multi-nivel anti QuotaExceededError
  const persistHistory = (list: any[]): any[] => {
    let sanitized = sanitizeAndPruneHistory(list);

    const tryWrite = (data: any[]): boolean => {
      try {
        const serialized = JSON.stringify(data);
        localStorage.setItem('extinguisher_checks', serialized);
        localStorage.setItem('extinguisher_ai_history', serialized);
        return true;
      } catch (e) {
        console.warn('[ExtinguisherAI] Cuota de almacenamiento alcanzada, reduciendo datos...', e);
        return false;
      }
    };

    // Nivel 1: Guardado normal saneado (hasta 6 miniaturas livianas)
    if (!tryWrite(sanitized)) {
      // Nivel 2: Conservar sólo las 2 imágenes más recientes
      sanitized = sanitized.map((item, idx) => (idx >= 2 ? { ...item, image: null } : item));
      if (!tryWrite(sanitized)) {
        // Nivel 3: Eliminar imágenes del historial completo pero salvaguardar todos los metadatos técnicos
        sanitized = sanitized.map((item) => ({ ...item, image: null }));
        if (!tryWrite(sanitized)) {
          // Nivel 4: Conservar las 20 inspecciones más recientes sin imágenes
          sanitized = sanitized.slice(0, 20);
          tryWrite(sanitized);
        }
      }
    }

    // Sincronización en la nube segura
    try {
      syncCollection('extinguisher_checks', sanitized);
      syncCollection('extinguisher_ai_history', sanitized);
    } catch (e) {
      console.warn('[ExtinguisherAI] Cloud sync fallback:', e);
    }

    return sanitized;
  };

  // Carga inicial y reactiva del historial
  const loadHistory = () => {
    const raw1 = localStorage.getItem('extinguisher_checks');
    const raw2 = localStorage.getItem('extinguisher_ai_history');
    let list1: any[] = [];
    let list2: any[] = [];
    try { if (raw1) list1 = JSON.parse(raw1); } catch {}
    try { if (raw2) list2 = JSON.parse(raw2); } catch {}

    const map = new Map<string, any>();
    [...list1, ...list2].forEach((item: any) => {
      if (item && item.id) {
        map.set(String(item.id), { ...map.get(String(item.id)), ...item });
      }
    });

    const merged = Array.from(map.values()).sort((a, b) => {
      const da = new Date(a.date || a.savedAt || 0).getTime();
      const db = new Date(b.date || b.savedAt || 0).getTime();
      return db - da;
    });

    const sanitized = sanitizeAndPruneHistory(merged);
    setHistory(sanitized);

    // Si había imágenes históricas gigantescas que ocupaban cuota innecesaria, compactarlas
    const hasBloat = merged.some((item, idx) => (idx >= 6 && item.image) || (item.image && item.image.length > 250000));
    if (hasBloat) {
      try {
        const serialized = JSON.stringify(sanitized);
        localStorage.setItem('extinguisher_checks', serialized);
        localStorage.setItem('extinguisher_ai_history', serialized);
      } catch (e) {
        console.warn('[ExtinguisherAI] Error al compactar cuota en loadHistory:', e);
      }
    }
  };

  useEffect(() => {
    loadHistory();
  }, [syncPulse]);

  useEffect(() => {
    if (activeCompany?.name) {
      setFormCompany(activeCompany.name);
    }
  }, [activeCompany]);

  const activeCompanyName = (activeCompany?.name || '').trim().toLowerCase();
  const companyHistory = history.filter((item) => {
    if (!activeCompanyName) return true;
    const itemComp = String(item.company || '').trim().toLowerCase();
    return !itemComp || itemComp.includes(activeCompanyName);
  });

  const handleDownloadPreviewPdf = async (item: any) => {
    if (!item || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      const safeId = (item.extinguisherNumber || item.type || 'Extintor').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `Acta_Extintor_IA_${safeId}_${new Date().toISOString().split('T')[0]}.pdf`;
      const blob = await generatePdfBlob('pdf-preview-ext-ai');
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
    } catch (e) {
      console.error(e);
      toast.error('Error al descargar el PDF');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildExtinguisherAiCapaPayload(item, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('CAPA creada por desvío en Extintor IA');
  };

  // Borrado seguro
  const confirmDelete = () => {
    if (!deleteTarget) return;
    const updated = history.filter((item) => item.id !== deleteTarget);
    const saved = persistHistory(updated);
    setHistory(saved);
    setDeleteTarget(null);
    toast.success('Inspección eliminada');
  };

  // Exportar CSV
  const handleExportCSV = () => {
    if (companyHistory.length === 0) {
      toast.error('No hay inspecciones para exportar');
      return;
    }

    const filteredData = companyHistory.filter((item) => {
      const matchesSearch =
        (item.type || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.company || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.location || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.extinguisherNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.status || '').toLowerCase().includes(searchTerm.toLowerCase());
      const isOp = evaluateExtinguisherAiAptitude(item).isOperational;
      const matchesFilter =
        filterStatus === 'all' ||
        (filterStatus === 'vigente' && isOp) ||
        (filterStatus === 'vencido' && !isOp);
      return matchesSearch && matchesFilter;
    });

    downloadCSV(
      filteredData.map((i) => {
        const ev = evaluateExtinguisherAiAptitude(i);
        return {
          fecha: i.date ? new Date(i.date).toLocaleDateString('es-AR') : i.savedAt ? new Date(i.savedAt).toLocaleDateString('es-AR') : '',
          extintor: i.extinguisherNumber || `EXT-${String(i.id || '').slice(-5)}`,
          empresa: i.company || '',
          sector: i.location || '',
          tipo: formatType(i.type),
          estado: ev.isOperational ? 'Apto / Operativo' : `No Apto (${ev.riskLevel})`,
          cumplimiento: `${ev.compliancePct}%`,
          manometro: i.manometerStatus === 'zona_verde' ? 'Zona Verde (OK)' : i.manometerStatus === 'no_aplica' ? 'No Aplica (CO2)' : 'Fuera de Rango',
          capacidad: i.capacity || 'N/A',
          confianza: i.confidence ? `${Math.round((i.confidence <= 1 ? i.confidence * 100 : i.confidence))}%` : '95%',
          proxima_revision: formatExtDateAr(i.nextCheck),
          inspector: i.inspectorName || 'Técnico H&S'
        };
      }),
      'inspecciones_matafuegos_ia',
      {
        fecha: 'Fecha',
        extintor: 'N° Extintor',
        empresa: 'Empresa',
        sector: 'Sector',
        tipo: 'Tipo Extintor',
        estado: 'Aptitud Operativa',
        cumplimiento: 'Cumplimiento IRAM',
        manometro: 'Estado Manómetro',
        capacidad: 'Capacidad',
        confianza: 'Confianza IA',
        proxima_revision: 'Vto. Carga Anual',
        inspector: 'Inspector'
      }
    );
    toast.success('Historial exportado a CSV');
  };

  const [isOpeningCamera, setIsOpeningCamera] = useState(false);

  const handleNewInspection = async () => {
    if (isMobileDevice()) {
      setIsOpeningCamera(true);
      const toastId = toast.loading('Abriendo cámara de alta resolución...');
      try {
        const photo = await captureFromNativeCamera({ maxDimension: 1600, quality: 0.85 });
        toast.dismiss(toastId);
        setIsOpeningCamera(false);
        if (photo) {
          setCapturedImage(photo);
          setIsCameraVisible(true);
          return;
        }
      } catch (err) {
        toast.dismiss(toastId);
        setIsOpeningCamera(false);
      }
    }
    setIsCameraVisible(true);
  };

  // Guardar nueva inspección desde la cámara
  const handleSaveInspection = async () => {
    if (!analysisResult) return;

    // Generar miniatura ultraliviana para almacenamiento permanente (~20-35 KB)
    let storageThumbnail: string | null = null;
    if (capturedImage) {
      try {
        storageThumbnail = await compressImage(capturedImage, {
          maxDimension: 400,
          quality: 0.65,
          force: true
        });
      } catch {
        storageThumbnail = capturedImage.length < 250000 ? capturedImage : null;
      }
    }

    const newRecord = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      savedAt: new Date().toISOString(),
      image: storageThumbnail,
      type: analysisResult.type || 'ABC',
      status: analysisResult.status || analysisResult.expirationStatus || 'vigente',
      manometerStatus: analysisResult.manometerStatus || 'zona_verde',
      manometerMessage: analysisResult.manometerMessage || 'Manómetro en cuadrante verde operativo.',
      sealStatus: analysisResult.sealStatus || 'intacto',
      pinStatus: analysisResult.pinStatus || 'presente',
      hoseStatus: analysisResult.hoseStatus || 'bueno',
      cylinderStatus: analysisResult.cylinderStatus || 'optimo',
      confidence: analysisResult.confidence || 0.95,
      capacity: formCapacity || analysisResult.capacity || '5 kg',
      lastCheck: analysisResult.lastCheck || new Date().toISOString().split('T')[0],
      lastCharge: analysisResult.lastCheck || new Date().toISOString().split('T')[0],
      nextCheck: formNextCheck || analysisResult.nextCheck || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      phDate: formPhDate || analysisResult.phDate || new Date(Date.now() + 365 * 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      hydraulicTestExpiry: formPhDate || analysisResult.phDate || new Date(Date.now() + 365 * 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      recommendations: analysisResult.recommendations || [
        'Verificar presión mensual en manómetro (Norma IRAM 3517-2)',
        'Mantener chapa baliza y señalización IRAM 10005 visible',
        'Controlar acceso libre sin obstáculos a 1.20 m - 1.50 m de altura'
      ],
      inspectorName: inspectorName.trim() || 'Inspector Técnico H&S',
      signature: signature || null,
      company: formCompany.trim() || 'Planta Principal',
      location: formLocation.trim() || 'Sector General',
      extinguisherNumber: formExtinguisherNumber.trim() || `EXT-${String(history.length + 1).padStart(3, '0')}`,
      signageStatus: formSignageStatus,
      accessStatus: formAccessStatus,
      notes: formNotes.trim()
    };

    const updated = [newRecord, ...history];
    const saved = persistHistory(updated);
    setHistory(saved);

    toast.success('✅ Inspección guardada en el historial');
    setIsCameraVisible(false);
    setCapturedImage(null);
    setAnalysisResult(null);
    setSignature(null);
    setInspectorName('');
    setFormNotes('');
  };

  // Métricas KPI (evaluación real IRAM 3517-2 + filtro por empresa activa)
  const operationalCount = companyHistory.filter((i) => evaluateExtinguisherAiAptitude(i).isOperational).length;
  const metrics = {
    total: companyHistory.length,
    vigente: operationalCount,
    vencido: companyHistory.length - operationalCount,
    compliance: companyHistory.length > 0
      ? Math.round((operationalCount / companyHistory.length) * 100)
      : 100
  };

  // Filtrado de elementos
  const filtered = companyHistory.filter((item) => {
    const matchesSearch =
      (item.type || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.company || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.location || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.extinguisherNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.status || '').toLowerCase().includes(searchTerm.toLowerCase());
    const isOp = evaluateExtinguisherAiAptitude(item).isOperational;
    const matchesFilter =
      filterStatus === 'all' ||
      (filterStatus === 'vigente' && isOp) ||
      (filterStatus === 'vencido' && !isOp);
    return matchesSearch && matchesFilter;
  });

  if (loading) {
    return (
      <div className="container flex items-center justify-center min-h-[50vh]">
        <div className="text-slate-500 font-bold">Cargando módulo de extintores...</div>
      </div>
    );
  }

  if (!isPro) return null;

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto pb-24 md:pb-16 px-4 sm:px-6 lg:px-8">
        {/* Modales de Confirmación y Compartir */}
        <ConfirmModal
          isOpen={!!deleteTarget}
          title="Eliminar Inspección de Extintor"
          message="¿Estás seguro de que deseas eliminar este registro de inspección? Esta acción no se puede deshacer."
          confirmText="Eliminar"
          cancelText="Cancelar"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />

        {qrTarget && (
          <QRModal
            text={qrTarget.text}
            title={qrTarget.title}
            onClose={() => setQrTarget(null)}
          />
        )}

        {/* Modal de Vista Previa A4 — Acta Oficial Extintor IA */}
        {previewItem && (
          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-black/75">
            <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#11151B]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[#1A2029] border border-[#232830] text-[#F59E0B] rounded-md shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#F3F4F6] leading-tight m-0 truncate">
                      Vista Previa A4 · Acta de Inspección de Extintor
                    </h2>
                    <p className="font-mono text-[11px] text-[#9CA3AF] m-0 truncate">
                      {formatType(previewItem.type)} {previewItem.extinguisherNumber ? `· ${previewItem.extinguisherNumber}` : ''} · IRAM 3517-2 · NFPA 10
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPreviewPdf(previewItem)}
                    disabled={isDownloadingPdf}
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F3F4F6] bg-[#1A2029] hover:bg-[#232830] border border-[#2D3440] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => printElementAsDocument('pdf-preview-ext-ai', `Acta_Extintor_IA_${previewItem.extinguisherNumber || 'Extintor'}`)}
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                  >
                    <Printer size={14} /> Imprimir A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="p-2 text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1A2029] rounded-md transition-colors cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center">
                <div className="w-full max-w-[210mm] bg-white rounded shadow-2xl overflow-hidden border border-[#232830]">
                  <ExtinguisherAIPdfGenerator item={previewItem} id="pdf-preview-ext-ai" />
                </div>
              </div>
            </div>
          </div>
        )}

        <ShareModal
          isOpen={!!shareItem && !document.body.classList.contains('printing-isolated')}
          open={!!shareItem && !document.body.classList.contains('printing-isolated')}
          onClose={() => setShareItem(null)}
          title={`Inspección IA — Extintor ${formatType(shareItem?.type) || ''}`}
          text={
            shareItem
              ? `🧯 INFORME DE EXTINTOR IA

📌 Tipo: ${formatType(shareItem.type)}
⚙️ Manómetro: ${shareItem.manometerStatus === 'zona_verde' ? '🟢 Zona Verde (OK)' : '⚠️ Revisión'}
🛡️ Estado: ${shareItem.status === 'vigente' || shareItem.expirationStatus === 'vigente' ? '✅ Vigente / Operativo' : '⚠️ Vencido / Requiere Recarga'}
📅 Fecha: ${new Date(shareItem.date || shareItem.savedAt).toLocaleDateString('es-AR')}

Generado con Asistente HYS`
              : ''
          }
          rawMessage={
            shareItem
              ? `🧯 INFORME DE EXTINTOR IA

📌 Tipo: ${formatType(shareItem.type)}
⚙️ Manómetro: ${shareItem.manometerStatus === 'zona_verde' ? '🟢 Zona Verde (OK)' : '⚠️ Revisión'}
🛡️ Estado: ${shareItem.status === 'vigente' || shareItem.expirationStatus === 'vigente' ? '✅ Vigente / Operativo' : '⚠️ Vencido / Requiere Recarga'}
📅 Fecha: ${new Date(shareItem.date || shareItem.savedAt).toLocaleDateString('es-AR')}

Generado con Asistente HYS`
              : ''
          }
          elementIdToPrint="pdf-content-ext-ai"
          fileName={`Inspeccion_Extintor_IA_${(shareItem?.type || 'General').replace(/\s+/g, '_')}.pdf`}
        />

        {/* Portal fuera de pantalla para impresión limpia y exportación */}
        {typeof document !== 'undefined' &&
          createPortal(
            <div className="ats-pdf-offscreen">
              {shareItem && <ExtinguisherAIPdfGenerator item={shareItem} />}
            </div>,
            document.body
          )}

        {/* Modal de Detalle Completo de la Inspección */}
        {selectedInspection && (() => {
          const detailEval = evaluateExtinguisherAiAptitude(selectedInspection);
          const confPct = selectedInspection.confidence
            ? Math.round(selectedInspection.confidence <= 1 ? selectedInspection.confidence * 100 : selectedInspection.confidence)
            : 95;
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5">
                <div className="flex items-center justify-between pb-3.5 border-b border-[var(--color-border)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[#F59E0B] shrink-0">
                      <Flame size={20} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[var(--color-text)] m-0 truncate">
                        Extintor {formatType(selectedInspection.type)} {selectedInspection.extinguisherNumber ? `· ${selectedInspection.extinguisherNumber}` : ''}
                      </h3>
                      <p className="font-mono text-[11px] text-[var(--color-text-muted)] m-0">
                        Fecha: {new Date(selectedInspection.date || selectedInspection.savedAt).toLocaleDateString('es-AR')} · {selectedInspection.location || 'Sector Operativo'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedInspection(null)}
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="p-2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-background)] transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Contenido del Detalle */}
                <div className="space-y-4">
                  {selectedInspection.image && (
                    <div className="relative rounded-md overflow-hidden bg-[#0B0D10] border border-[var(--color-border)] max-h-[260px] flex items-center justify-center">
                      <img
                        src={selectedInspection.image}
                        alt="Extintor"
                        className="max-h-[260px] w-auto object-contain mx-auto"
                      />
                      <div className="absolute top-3 right-3">
                        <span
                          className="font-mono px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wider text-white"
                          style={{ backgroundColor: detailEval.isOperational ? '#16A34A' : '#DC2626' }}
                        >
                          {detailEval.isOperational ? `APTO · ${detailEval.compliancePct}%` : `NO APTO · ${detailEval.riskLevel}`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Manómetro y Capacidad */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]">
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)] font-bold uppercase mb-1 flex items-center gap-1.5">
                        <Gauge size={13} className="text-[#F59E0B]" /> Manómetro (Presión)
                      </div>
                      <div
                        className="text-sm font-bold"
                        style={{
                          color: selectedInspection.manometerStatus === 'zona_verde'
                            ? '#16A34A'
                            : selectedInspection.manometerStatus === 'no_aplica'
                              ? 'var(--color-text)'
                              : '#DC2626'
                        }}
                      >
                        {selectedInspection.manometerStatus === 'zona_verde'
                          ? 'Zona Verde (Presión Correcta)'
                          : selectedInspection.manometerStatus === 'no_aplica'
                            ? 'Sin Manómetro (CO2 Alta Presión)'
                            : 'Despresurizado / Requiere Carga'}
                      </div>
                      {selectedInspection.manometerMessage && (
                        <p className="text-xs text-[var(--color-text-muted)] mt-1 mb-0">{selectedInspection.manometerMessage}</p>
                      )}
                    </div>

                    <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]">
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)] font-bold uppercase mb-1 flex items-center gap-1.5">
                        <Package size={13} className="text-[#F59E0B]" /> Capacidad &amp; Clases
                      </div>
                      <div className="text-sm font-bold text-[var(--color-text)]">
                        {selectedInspection.capacity || '5 kg'} — {EXTINTOR_INFO[selectedInspection.type]?.fires || 'Clase A, B, C'}
                      </div>
                      <p className="font-mono text-[11px] text-[var(--color-text-muted)] mt-1 mb-0">
                        Confianza IA: {confPct}% · Vto: {formatExtDateAr(selectedInspection.nextCheck)}
                      </p>
                    </div>
                  </div>

                  {/* Checklist rápido IRAM 3517-2 */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {[
                      { label: 'Precinto', ok: !selectedInspection.sealStatus || selectedInspection.sealStatus === 'intacto', val: selectedInspection.sealStatus || 'intacto' },
                      { label: 'Pasador', ok: !selectedInspection.pinStatus || selectedInspection.pinStatus === 'presente', val: selectedInspection.pinStatus || 'presente' },
                      { label: 'Manguera', ok: !selectedInspection.hoseStatus || selectedInspection.hoseStatus === 'bueno', val: selectedInspection.hoseStatus || 'bueno' },
                      { label: 'Chapa Baliza', ok: !selectedInspection.signageStatus || selectedInspection.signageStatus === 'conforme', val: selectedInspection.signageStatus || 'conforme' },
                      { label: 'Acceso / Altura', ok: !selectedInspection.accessStatus || selectedInspection.accessStatus === 'libre', val: selectedInspection.accessStatus || 'libre' },
                      { label: 'Vto. PH', ok: true, val: formatExtDateAr(selectedInspection.hydraulicTestExpiry || selectedInspection.phDate) }
                    ].map((row) => (
                      <div key={row.label} className="p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-between gap-2">
                        <span className="text-[var(--color-text-muted)] font-medium">{row.label}</span>
                        <span className="font-mono text-[11px] font-bold uppercase" style={{ color: row.ok ? '#16A34A' : '#DC2626' }}>
                          {row.val}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Recomendaciones */}
                  {selectedInspection.recommendations?.length > 0 && (
                    <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B]">
                      <div className="font-mono text-[11px] text-[#F59E0B] font-bold uppercase mb-1.5">
                        Recomendaciones Preventivas (IRAM 3517-2)
                      </div>
                      <ul className="text-xs text-[var(--color-text)] space-y-1 pl-4 m-0">
                        {selectedInspection.recommendations.map((rec: string, i: number) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Firma */}
                  {selectedInspection.signature && (
                    <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-center">
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)] font-bold uppercase mb-2">Firma del Responsable</div>
                      <img
                        src={selectedInspection.signature}
                        alt="Firma"
                        className="h-16 mx-auto object-contain border-b border-[var(--color-border)] pb-1"
                      />
                      <div className="text-xs font-bold text-[var(--color-text)] mt-1">
                        {selectedInspection.inspectorName || 'Inspector Técnico'}
                      </div>
                    </div>
                  )}
                </div>

                {/* Botones del Modal */}
                <div className="flex flex-wrap justify-end gap-2 pt-3.5 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedInspection;
                      setSelectedInspection(null);
                      setPreviewItem(item);
                    }}
                    style={{ margin: 0, boxShadow: 'none' }}
                    className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileText size={14} /> Vista Previa A4 / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedInspection;
                      setSelectedInspection(null);
                      setShareItem(item);
                    }}
                    style={{ margin: 0, boxShadow: 'none' }}
                    className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--color-background)] hover:bg-[var(--color-border)] text-[var(--color-text)] border border-[var(--color-border)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Share2 size={14} /> Compartir
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedInspection(null)}
                    style={{ margin: 0, boxShadow: 'none' }}
                    className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] border border-[var(--color-border)] transition-colors cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Encabezado Premium Sobrio y Profesional */}
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Extintores IA' }
          ]}
          title="Extintores IA — Reconocimiento y Manómetro"
          subtitle="IRAM 3517-2 · NFPA 10 · Inspección asistida de presión, vigencia, precinto y estado general"
          action={!isCameraVisible ? (
            <button
              type="button"
              onClick={handleNewInspection}
              disabled={isOpeningCamera}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} strokeWidth={2.5} /> Nueva Inspección
            </button>
          ) : undefined}
        />

        {/* MODO CÁMARA / NUEVA INSPECCIÓN */}
        {isCameraVisible ? (
          <div className="mt-4 space-y-5 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsCameraVisible(false);
                  setCapturedImage(null);
                  setAnalysisResult(null);
                }}
                style={{ margin: 0, padding: '0 14px', height: '38px', fontSize: '0.78rem', boxShadow: 'none' }}
                className="inline-flex items-center justify-center gap-2 font-semibold text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <ArrowLeft size={15} className="shrink-0" />
                <span>Volver al Historial</span>
              </button>
              <span className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                Nueva Inspección Asistida por IA · IRAM 3517-2
              </span>
            </div>

            {/* Escáner de Visión Inteligente */}
            {!analysisResult ? (
              <ExtinguisherManometerAnalyzer
                initialImage={capturedImage || undefined}
                onCancel={() => {
                  setIsCameraVisible(false);
                  setCapturedImage(null);
                }}
                onAnalysisComplete={(res, img) => {
                  setCapturedImage(img);
                  setFormNextCheck(
                    res.expirationDate ||
                      new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
                  );
                  setFormExtinguisherNumber(`EXT-${String(history.length + 1).padStart(3, '0')}`);
                  setAnalysisResult({
                    extinguisherDetected: true,
                    type: res.type,
                    status: res.expirationStatus,
                    expirationStatus: res.expirationStatus,
                    manometerStatus: res.manometerStatus,
                    manometerMessage: res.manometerMessage,
                    sealStatus: res.sealStatus,
                    pinStatus: res.pinStatus,
                    hoseStatus: res.hoseStatus,
                    cylinderStatus: 'optimo',
                    confidence: (res.confidenceScore || 95) / 100,
                    recommendations: res.recommendations
                  });
                }}
              />
            ) : (
              /* Panel de Revisión Técnica y Firma antes de Guardar */
              <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-[var(--color-background)] border border-[var(--color-border)] text-[#16A34A] rounded-md shrink-0">
                      <CheckCircle2 size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[var(--color-text)] m-0">
                        Diagnóstico IA Completado — Ficha Técnica IRAM 3517-2
                      </h3>
                      <p className="text-xs text-[var(--color-text-muted)] m-0">
                        Revisá o ajustá los parámetros técnicos del extintor antes de emitir el acta oficial.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisResult(null);
                      setCapturedImage(null);
                    }}
                    style={{ margin: 0, padding: '0 14px', height: '36px', fontSize: '0.76rem', boxShadow: 'none' }}
                    className="inline-flex items-center justify-center gap-1.5 font-semibold text-[var(--color-text)] bg-[var(--color-background)] border border-[var(--color-border)] rounded-md hover:border-[#F59E0B] transition-colors cursor-pointer"
                  >
                    <RefreshCw size={13} className="shrink-0" />
                    <span>Reintentar Foto</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Columna Izquierda: Foto + Datos de Identificación */}
                  <div className="space-y-4">
                    {capturedImage && (
                      <div className="relative rounded-md overflow-hidden bg-[#0B0D10] border border-[var(--color-border)] flex items-center justify-center min-h-[220px]">
                        <img
                          src={capturedImage}
                          alt="Captura"
                          className="max-h-[220px] w-auto object-contain mx-auto"
                        />
                        <div className="absolute top-3 right-3">
                          <span
                            className="font-mono px-2.5 py-1 rounded text-[11px] font-bold uppercase text-white"
                            style={{ backgroundColor: analysisResult.status === 'vigente' ? '#16A34A' : '#DC2626' }}
                          >
                            {analysisResult.status === 'vigente' ? 'VIGENTE' : 'REVISIÓN'}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Empresa / Establecimiento
                        </label>
                        <input
                          type="text"
                          value={formCompany}
                          onChange={(e) => setFormCompany(e.target.value)}
                          placeholder="Ej: Planta Principal"
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        />
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Sector / Ubicación Física
                        </label>
                        <input
                          type="text"
                          value={formLocation}
                          onChange={(e) => setFormLocation(e.target.value)}
                          placeholder="Ej: Nave 1 / Tablero General"
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        />
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          N° Extintor / Marbete
                        </label>
                        <input
                          type="text"
                          value={formExtinguisherNumber}
                          onChange={(e) => setFormExtinguisherNumber(e.target.value)}
                          placeholder="Ej: EXT-001"
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md font-mono bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-bold outline-none focus:border-[#F59E0B]"
                        />
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Capacidad Nominal
                        </label>
                        <select
                          value={formCapacity}
                          onChange={(e) => setFormCapacity(e.target.value)}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="1 kg">1 kg</option>
                          <option value="2.5 kg">2.5 kg</option>
                          <option value="3.5 kg">3.5 kg (CO2)</option>
                          <option value="5 kg">5 kg</option>
                          <option value="10 kg">10 kg</option>
                          <option value="25 kg">25 kg (Carro)</option>
                          <option value="50 kg">50 kg (Carro)</option>
                          <option value="6 Lts">6 Litros (Clase K)</option>
                          <option value="10 Lts">10 Litros (Agua/Espuma)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Vto. Recarga Anual
                        </label>
                        <input
                          type="date"
                          value={formNextCheck}
                          onChange={(e) => setFormNextCheck(e.target.value)}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md font-mono bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        />
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Vto. Prueba Hidráulica (PH)
                        </label>
                        <input
                          type="date"
                          value={formPhDate}
                          onChange={(e) => setFormPhDate(e.target.value)}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md font-mono bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Columna Derecha: Parámetros Técnicos IRAM 3517-2 + Firma */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Tipo de Agente Extintor
                        </label>
                        <select
                          value={analysisResult.type || 'ABC'}
                          onChange={(e) => setAnalysisResult({ ...analysisResult, type: e.target.value })}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="ABC">Polvo Químico ABC</option>
                          <option value="CO2">Dióxido de Carbono (CO2)</option>
                          <option value="Agua">Agua Bajo Presión</option>
                          <option value="Espuma">Espuma Mecánica AFFF</option>
                          <option value="K">Acetato de Potasio (Clase K)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Estado Vigencia Marbete
                        </label>
                        <select
                          value={analysisResult.status || 'vigente'}
                          onChange={(e) =>
                            setAnalysisResult({
                              ...analysisResult,
                              status: e.target.value,
                              expirationStatus: e.target.value
                            })
                          }
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="vigente">✓ Carga Vigente</option>
                          <option value="por_vencer">⚠ Próximo a Vencer</option>
                          <option value="vencido">✕ Vencido (Recargar)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Lectura Manómetro
                        </label>
                        <select
                          value={analysisResult.manometerStatus || 'zona_verde'}
                          onChange={(e) =>
                            setAnalysisResult({
                              ...analysisResult,
                              manometerStatus: e.target.value,
                              manometerMessage:
                                e.target.value === 'zona_verde'
                                  ? 'Manómetro en Rango Operativo (Zona Verde: 1.2-1.4 MPa).'
                                  : e.target.value === 'descargado'
                                    ? 'Manómetro en Zona Roja (Descargado / Baja Presión).'
                                    : e.target.value === 'sobrepresionado'
                                      ? 'Manómetro Sobrepresionado (Verificar válvula).'
                                      : 'Sin manómetro (CO2 Alta Presión — Control por peso).'
                            })
                          }
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="zona_verde">Zona Verde (1.2–1.4 MPa)</option>
                          <option value="descargado">Descargado / Baja Presión</option>
                          <option value="sobrepresionado">Sobrepresionado</option>
                          <option value="no_aplica">No Aplica (CO2)</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Precinto de Seguridad
                        </label>
                        <select
                          value={analysisResult.sealStatus || 'intacto'}
                          onChange={(e) => setAnalysisResult({ ...analysisResult, sealStatus: e.target.value })}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="intacto">✓ Precinto Intacto</option>
                          <option value="dañado">⚠ Precinto Dañado</option>
                          <option value="ausente">✕ Precinto Ausente</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Pasador Metálico
                        </label>
                        <select
                          value={analysisResult.pinStatus || 'presente'}
                          onChange={(e) => setAnalysisResult({ ...analysisResult, pinStatus: e.target.value })}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="presente">✓ Pasador Colocado</option>
                          <option value="ausente">✕ Pasador Ausente</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Manguera / Tobera
                        </label>
                        <select
                          value={analysisResult.hoseStatus || 'bueno'}
                          onChange={(e) => setAnalysisResult({ ...analysisResult, hoseStatus: e.target.value })}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="bueno">✓ Íntegra y Despejada</option>
                          <option value="grietas">⚠ Con Fisuras / Resequedad</option>
                          <option value="obstruido">✕ Tobera Obstruida</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Cilindro y Pintura
                        </label>
                        <select
                          value={analysisResult.cylinderStatus || 'optimo'}
                          onChange={(e) => setAnalysisResult({ ...analysisResult, cylinderStatus: e.target.value })}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="optimo">✓ Cilindro Óptimo</option>
                          <option value="abollado_oxido">✕ Con Corrosión / Abolladura</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Chapa Baliza IRAM 10005
                        </label>
                        <select
                          value={formSignageStatus}
                          onChange={(e) => setFormSignageStatus(e.target.value as any)}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="conforme">✓ Chapa Baliza Conforme</option>
                          <option value="faltante">✕ Sin Chapa Baliza</option>
                          <option value="deteriorada">⚠ Señalización Deteriorada</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                          Acceso y Altura Reglamentaria (1.20–1.50 m)
                        </label>
                        <select
                          value={formAccessStatus}
                          onChange={(e) => setFormAccessStatus(e.target.value as any)}
                          style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                          className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                        >
                          <option value="libre">✓ Acceso Libre y Altura Reglamentaria OK</option>
                          <option value="obstruido">✕ Acceso Obstruido / Fuera de Altura</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style={{ margin: '0 0 4px 0' }} className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase block">
                        Observaciones Técnicas del Profesional
                      </label>
                      <input
                        type="text"
                        value={formNotes}
                        onChange={(e) => setFormNotes(e.target.value)}
                        placeholder="Observaciones adicionales (estado soporte, manguera, precinto...)"
                        style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.82rem' }}
                        className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-medium outline-none focus:border-[#F59E0B]"
                      />
                    </div>

                    {/* Firma Digital del Responsable de Sector */}
                    <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)] font-bold uppercase">
                        Firma Conformidad Responsable del Sector (Opcional)
                      </div>
                      <input
                        type="text"
                        placeholder="Nombre y Apellido del Responsable del Sector"
                        value={inspectorName}
                        onChange={(e) => setInspectorName(e.target.value)}
                        style={{ margin: 0, padding: '0.45rem 0.75rem', height: '36px', fontSize: '0.8rem' }}
                        className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
                      />
                      <SignatureCanvas onSave={(sig) => setSignature(sig)} />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 pt-4 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCameraVisible(false);
                      setAnalysisResult(null);
                      setCapturedImage(null);
                    }}
                    style={{ margin: 0, padding: '0 16px', height: '40px', fontSize: '0.8rem', boxShadow: 'none' }}
                    className="rounded-md font-semibold text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border)] hover:text-[var(--color-text)] transition-colors cursor-pointer inline-flex items-center justify-center"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveInspection}
                    style={{ margin: 0, padding: '0 20px', height: '40px', fontSize: '0.8rem', boxShadow: 'none' }}
                    className="rounded-md font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 size={15} className="shrink-0" />
                    <span>Guardar Acta</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* MODO HISTORIAL / TABLERO INDUSTRIAL TÉCNICO */
          <>
            {/* 4 Tarjetas KPI uniformes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
              {[
                { id: 'all' as const, label: 'Total Inspecciones', value: metrics.total, sub: 'Matafuegos escaneados', dot: '#64748b', color: undefined },
                { id: 'vigente' as const, label: 'Operativos / Vigentes', value: metrics.vigente, sub: 'Presión y marbete OK', dot: '#16a34a', color: metrics.vigente > 0 ? '#16a34a' : undefined },
                { id: 'vencido' as const, label: 'Con Desvíos', value: metrics.vencido, sub: 'Requieren recarga o prueba', dot: '#dc2626', color: metrics.vencido > 0 ? '#dc2626' : undefined },
                { id: 'compliance' as const, label: 'Cumplimiento Global', value: `${metrics.compliance}%`, sub: 'Aptitud según IRAM 3517', dot: '#f59e0b', color: undefined }
              ].map((kpi) => {
                const isClickable = kpi.id !== 'compliance';
                const active = isClickable && filterStatus === kpi.id;
                return (
                  <button
                    key={kpi.id}
                    type="button"
                    onClick={() => isClickable && setFilterStatus(kpi.id)}
                    style={{
                      boxShadow: 'none',
                      borderColor: active ? '#F59E0B' : 'var(--color-border)'
                    }}
                    className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#F59E0B] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                        {kpi.label}
                      </span>
                    </div>
                    <div className="text-2xl font-bold text-[var(--color-text)]" style={kpi.color ? { color: kpi.color } : undefined}>
                      {kpi.value}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
                  </button>
                );
              })}
            </div>

            {/* Toolbar de Búsqueda, Filtros y CSV */}
            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                  />
                  <input
                    type="text"
                    placeholder="Buscar por tipo, estado o sector..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0, height: '40px' }}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { id: 'all' as const, label: `Todos (${metrics.total})` },
                    { id: 'vigente' as const, label: `Vigentes (${metrics.vigente})` },
                    { id: 'vencido' as const, label: `Desvíos (${metrics.vencido})` }
                  ].map((pill) => {
                    const active = filterStatus === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setFilterStatus(pill.id)}
                        style={{
                          boxShadow: 'none',
                          height: '38px',
                          padding: '0 0.75rem',
                          backgroundColor: active ? '#F59E0B' : 'var(--color-surface)',
                          color: active ? '#0B0D10' : 'var(--color-text-muted)',
                          borderColor: active ? '#F59E0B' : 'var(--color-border)'
                        }}
                        className="rounded-md border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {pill.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    style={{ boxShadow: 'none', height: '38px', padding: '0 0.85rem' }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet size={14} /> CSV
                  </button>
                </div>
              </div>
            </div>

            {/* Listado de Tarjetas */}
            {filtered.length === 0 ? (
              <div className="mt-5 bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)]">
                <EmptyStateIllustrated
                  title="No hay inspecciones de extintores"
                  description="Apunta la cámara al extintor para analizar automáticamente su manómetro de presión, etiqueta, vigencia y precinto de seguridad."
                  actionLabel="Nueva Inspección IA"
                  onAction={handleNewInspection}
                />
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filtered.map((item: any) => {
                  const evalRes = evaluateExtinguisherAiAptitude(item);
                  const isVig = evalRes.isOperational;
                  const actions: TableActionItem[] = [
                    { id: 'pdf', label: 'Vista Previa A4 / PDF', icon: <FileText size={15} />, onClick: () => setPreviewItem(item) },
                    ...((!evalRes.isOperational || evalRes.deficiencies.length > 0)
                      ? [{ id: 'capa', label: 'Crear CAPA por desvío', icon: <ShieldAlert size={15} />, onClick: () => handleCreateCapa(item), highlight: true }]
                      : []),
                    { id: 'view', label: 'Ver diagnóstico completo', icon: <Eye size={15} />, onClick: () => setSelectedInspection(item) },
                    { id: 'share', label: 'Compartir acta', icon: <Share2 size={15} />, onClick: () => setShareItem(item) },
                    {
                      id: 'qr',
                      label: 'Código QR',
                      icon: <QrCode size={15} />,
                      onClick: () => {
                        const url = `${window.location.origin}/v/${currentUser?.uid}/extinguisher/${item.id}?print=true`;
                        setQrTarget({ text: url, title: `Inspección Extintor ${formatType(item.type)}` });
                      }
                    },
                    { id: 'delete', label: 'Eliminar registro', icon: <Trash2 size={15} />, onClick: () => setDeleteTarget(item.id), danger: true }
                  ];

                  return (
                    <div
                      key={item.id}
                      className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 flex flex-col justify-between gap-3"
                      style={{ borderLeft: `3px solid ${isVig ? '#16a34a' : '#dc2626'}` }}
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] shrink-0">
                              <Flame size={17} />
                            </span>
                            <div className="min-w-0">
                              <h3 className="m-0 font-bold text-[var(--color-text)] text-sm truncate">
                                {formatType(item.type)} {item.extinguisherNumber ? `· ${item.extinguisherNumber}` : ''}
                              </h3>
                              <p className="m-0 text-xs text-[var(--color-text-muted)] truncate">
                                {item.company ? `${item.company} — ` : ''}{item.location || 'Planta Operativa'}
                              </p>
                            </div>
                          </div>
                          <span
                            className="font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase shrink-0"
                            style={{
                              color: isVig ? '#16a34a' : '#dc2626',
                              backgroundColor: isVig ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)',
                              border: `1px solid ${isVig ? 'rgba(22,163,74,0.3)' : 'rgba(220,38,38,0.3)'}`
                            }}
                          >
                            {isVig ? `APTO · ${evalRes.compliancePct}%` : `NO APTO · ${evalRes.riskLevel}`}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs text-[var(--color-text-muted)]">
                          <div className="flex items-center gap-2">
                            <Calendar size={13} className="shrink-0" />
                            <span>Fecha: {new Date(item.date || item.savedAt).toLocaleDateString('es-AR')}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Gauge size={13} className="shrink-0" />
                            <span className="truncate">
                              Manómetro:{' '}
                              <strong style={{ color: item.manometerStatus === 'zona_verde' ? '#16a34a' : '#d97706' }}>
                                {item.manometerStatus === 'zona_verde'
                                  ? 'Zona Verde (OK)'
                                  : item.manometerStatus === 'no_aplica'
                                  ? 'No aplica (CO2)'
                                  : 'Fuera de rango'}
                              </strong>
                            </span>
                          </div>
                          {item.capacity && (
                            <div className="flex items-center gap-2">
                              <Package size={13} className="shrink-0" />
                              <span>Capacidad: <strong className="text-[var(--color-text)]">{item.capacity}</strong></span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-[var(--color-border)] flex justify-end">
                        <TableActions actions={actions} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </AnimatedPage>
  );
}
