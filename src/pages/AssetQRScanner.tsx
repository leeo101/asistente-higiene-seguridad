import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  QrCode,
  Scan,
  Plus,
  Fire,
  HardHat,
  Lightning,
  Truck,
  CheckCircle,
  DownloadSimple,
  Printer,
  Trash,
  X,
  MagnifyingGlass,
  Wrench,
  ShieldCheck,
  Tag,
  Camera,
  PencilSimple,
  ClipboardText,
  FileCsv,
  ArrowSquareOut,
  Warning,
  XCircle,
  UploadSimple,
  MapPin,
  Barcode,
  CalendarBlank
} from '@phosphor-icons/react';
import { Html5Qrcode } from 'html5-qrcode';
import AnimatedPage from '../components/AnimatedPage';
import ModuleHeader from '../components/ModuleHeader';
import ConfirmModal from '../components/ConfirmModal';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import { toast } from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  resolveScannedQRCode,
  mergeRealEquipmentIntoAssets,
  buildAssetCapaPayload,
  buildAssetQrUrl,
  formatAssetArgDate,
  calculateNextInspectionDate,
  getAssetInspectionDueStatus,
  buildAssetPngFileName,
  buildAssetBatchPdfFileName,
} from '../utils/assetQrHelpers';

export type AssetCategory = 'Extintor' | 'Tablero Eléctrico' | 'Maquinaria' | 'EPP / Arnés' | 'Vehículo';
export type AssetStatus = 'Operativo' | 'Requiere Mantenimiento' | 'Fuera de Servicio';
export type InspectionFrequency = 'Mensual' | 'Trimestral' | 'Semestral' | 'Anual' | 'Personalizada';

export interface Asset {
  id: string;
  company?: string;
  name: string;
  category: AssetCategory;
  location: string;
  serialNumber: string;
  lastInspection: string;
  inspectionFrequency?: InspectionFrequency;
  nextInspection?: string;
  status: AssetStatus;
  notes?: string;
  inspector?: string;
}

const INSPECTION_FREQUENCIES: InspectionFrequency[] = [
  'Mensual',
  'Trimestral',
  'Semestral',
  'Anual',
  'Personalizada'
];

const DEFAULT_ASSETS: Asset[] = [
  {
    id: 'AST-1001',
    name: 'Extintor PQS 10kg - Sector A',
    category: 'Extintor',
    location: 'Planta Baja - Pasillo Principal',
    serialNumber: 'EQ-88392',
    lastInspection: new Date().toISOString().slice(0, 10),
    status: 'Operativo',
    notes: 'Presión en rango verde, precinto y marbete vigentes.',
    inspector: 'Servicio H&S'
  },
  {
    id: 'AST-1002',
    name: 'Tablero Principal de Fuerza TGBT',
    category: 'Tablero Eléctrico',
    location: 'Sala de Máquinas - Sector Norte',
    serialNumber: 'TBL-409',
    lastInspection: new Date().toISOString().slice(0, 10),
    status: 'Operativo',
    notes: 'Disyuntores diferenciales operativos, contratapa colocada y puesta a tierra verificada.',
    inspector: 'Servicio H&S'
  },
  {
    id: 'AST-1003',
    name: 'Autoelevador Eléctrico Toyota 2.5T',
    category: 'Maquinaria',
    location: 'Depósito Logístico - Nave 2',
    serialNumber: 'CLARK-204',
    lastInspection: new Date().toISOString().slice(0, 10),
    status: 'Requiere Mantenimiento',
    notes: 'Revisar alarma acústica de retroceso y desgaste de cadenas de izaje.',
    inspector: 'Servicio H&S'
  }
];

const CATEGORIES: AssetCategory[] = [
  'Extintor',
  'Tablero Eléctrico',
  'Maquinaria',
  'EPP / Arnés',
  'Vehículo'
];

export default function AssetQRScanner() {
  const navigate = useNavigate();
  const { isPro, loading } = usePaywall();
  const { syncCollection, syncPulse } = useSync();
  const { companies, activeCompany, isAllCompanies } = useCompany();

  const defaultInspector = useMemo(() => {
    try {
      const pd = safeGetLocalStorage<any>('personalData', null);
      return pd?.fullName || pd?.name || 'Servicio H&S';
    } catch {
      return 'Servicio H&S';
    }
  }, []);

  // Bloqueo PRO — solo usuarios con suscripción activa pueden usar el Escáner QR
  useEffect(() => {
    if (!loading && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'module' } }));
      navigate('/');
    }
  }, [isPro, loading, navigate]);

  const [assets, setAssets] = useState<Asset[]>(() => {
    try {
      const saved = localStorage.getItem('ehs_assets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_ASSETS;
    } catch (e) {
      return DEFAULT_ASSETS;
    }
  });

  useEffect(() => {
    const saved = safeGetLocalStorage<Asset[]>('ehs_assets', []);
    if (Array.isArray(saved) && saved.length > 0) {
      setAssets(saved);
    }
  }, [syncPulse]);

  const persistAssets = (updated: Asset[]) => {
    setAssets(updated);
    localStorage.setItem('ehs_assets', JSON.stringify(updated));
    syncCollection('ehs_assets', updated);
  };

  const [selectedAssetId, setSelectedAssetId] = useState<string>(assets[0]?.id || '');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [createCapaOnInspect, setCreateCapaOnInspect] = useState(true);
  const [includeTempStatusOnTag, setIncludeTempStatusOnTag] = useState(false);

  // Filtrado por empresa activa seleccionada en la barra superior
  const companyAssets = useMemo(() => {
    if (!activeCompany || isAllCompanies) return assets;
    const key = activeCompany.name.trim().toLowerCase();
    return assets.filter((a) => !a.company || a.company.trim().toLowerCase() === key);
  }, [assets, activeCompany, isAllCompanies]);

  const selectedAsset = useMemo(
    () => companyAssets.find((a) => a.id === selectedAssetId) || companyAssets[0] || null,
    [companyAssets, selectedAssetId]
  );

  // Filtros de búsqueda, estado y categoría
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | AssetStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');

  // Modal Crear / Editar Activo
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<Asset>>({
    company: '',
    name: '',
    category: 'Extintor',
    location: '',
    serialNumber: '',
    lastInspection: new Date().toISOString().slice(0, 10),
    inspectionFrequency: 'Trimestral',
    nextInspection: calculateNextInspectionDate(new Date().toISOString().slice(0, 10), 'Trimestral'),
    status: 'Operativo',
    notes: '',
    inspector: ''
  });

  // Modal Inspección Rápida en Terreno
  const [inspectingAsset, setInspectingAsset] = useState<Asset | null>(null);
  const [inspectionStatus, setInspectionStatus] = useState<AssetStatus>('Operativo');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [inspectionInspector, setInspectionInspector] = useState('');

  // Modal Escáner QR en Vivo (Cámara / Imagen)
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCameraRunning, setIsCameraRunning] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const qrScannerRef = useRef<Html5Qrcode | null>(null);
  const qrPreviewCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    localStorage.setItem('ehs_assets', JSON.stringify(assets));
  }, [assets]);

  // Limpiar cámara al cerrar el modal de escaneo
  useEffect(() => {
    if (!isScannerOpen && qrScannerRef.current) {
      qrScannerRef.current
        .stop()
        .catch(() => {})
        .finally(() => {
          qrScannerRef.current?.clear();
          qrScannerRef.current = null;
          setIsCameraRunning(false);
        });
    }
  }, [isScannerOpen]);

  // Métricas KPI (incluyendo inspecciones vencidas / próximas a vencer)
  const metrics = useMemo(() => {
    const total = companyAssets.length;
    const operativos = companyAssets.filter((a) => a.status === 'Operativo').length;
    const mantenimiento = companyAssets.filter((a) => a.status === 'Requiere Mantenimiento').length;
    const fueraServicio = companyAssets.filter((a) => a.status === 'Fuera de Servicio').length;
    const dueOrOverdue = companyAssets.filter((a) => {
      const info = getAssetInspectionDueStatus(a.nextInspection);
      return info.status === 'vencida' || info.status === 'proxima';
    }).length;
    return { total, operativos, mantenimiento, fueraServicio, dueOrOverdue };
  }, [companyAssets]);

  // URL corta de producción para el código QR (liviana y escaneable en terreno, nunca localhost)
  const buildAssetPublicUrl = (asset: Asset) => buildAssetQrUrl(asset.id);

  // Ruta interna para previsualizar la ficha pública dentro de la app
  const buildAssetPreviewRoute = (asset: Asset) => {
    const params = new URLSearchParams({
      name: asset.name,
      category: asset.category,
      location: asset.location,
      serial: asset.serialNumber,
      status: asset.status,
      lastInspection: asset.lastInspection,
      ...(asset.company ? { company: asset.company } : {}),
      ...(asset.nextInspection ? { nextInspection: asset.nextInspection } : {}),
      ...(asset.notes ? { notes: asset.notes } : {})
    });
    return `/v/guest/asset/${encodeURIComponent(asset.id)}?${params.toString()}`;
  };

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingId(null);
    setFormData({
      company: activeCompany && !isAllCompanies ? activeCompany.name : '',
      name: '',
      category: 'Extintor',
      location: '',
      serialNumber: '',
      lastInspection: today,
      inspectionFrequency: 'Trimestral',
      nextInspection: calculateNextInspectionDate(today, 'Trimestral'),
      status: 'Operativo',
      notes: '',
      inspector: defaultInspector
    });
    setIsModalOpen(true);
  };

  const openEditModal = (asset: Asset) => {
    const freq: InspectionFrequency = asset.inspectionFrequency || 'Trimestral';
    setEditingId(asset.id);
    setFormData({
      company: asset.company || (activeCompany && !isAllCompanies ? activeCompany.name : ''),
      name: asset.name,
      category: asset.category,
      location: asset.location,
      serialNumber: asset.serialNumber,
      lastInspection: asset.lastInspection,
      inspectionFrequency: freq,
      nextInspection: asset.nextInspection || calculateNextInspectionDate(asset.lastInspection, freq),
      status: asset.status,
      notes: asset.notes || '',
      inspector: asset.inspector || defaultInspector
    });
    setIsModalOpen(true);
  };

  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim() || !formData.location?.trim()) {
      toast.error('Complete el nombre y la ubicación física del activo');
      return;
    }

    const lastInsp = formData.lastInspection || new Date().toISOString().slice(0, 10);
    const freq: InspectionFrequency = formData.inspectionFrequency || 'Trimestral';
    const nextInsp =
      formData.nextInspection?.trim() ||
      (freq !== 'Personalizada' ? calculateNextInspectionDate(lastInsp, freq) : '');

    if (editingId) {
      const updated = assets.map((a) =>
        a.id === editingId
          ? {
              ...a,
              company: formData.company?.trim() || '',
              name: formData.name!.trim(),
              category: (formData.category as AssetCategory) || 'Extintor',
              location: formData.location!.trim(),
              serialNumber: formData.serialNumber?.trim() || a.serialNumber,
              lastInspection: lastInsp,
              inspectionFrequency: freq,
              nextInspection: nextInsp,
              status: (formData.status as AssetStatus) || 'Operativo',
              notes: formData.notes?.trim() || '',
              inspector: formData.inspector?.trim() || a.inspector || defaultInspector
            }
          : a
      );
      persistAssets(updated);
      setSelectedAssetId(editingId);
      toast.success('¡Datos del activo actualizados correctamente!');
    } else {
      const created: Asset = {
        id: `AST-${Math.floor(1000 + Math.random() * 9000)}`,
        company: formData.company?.trim() || (activeCompany && !isAllCompanies ? activeCompany.name : ''),
        name: formData.name.trim(),
        category: (formData.category as AssetCategory) || 'Extintor',
        location: formData.location.trim(),
        serialNumber:
          formData.serialNumber?.trim() ||
          `SN-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
        lastInspection: lastInsp,
        inspectionFrequency: freq,
        nextInspection: nextInsp,
        status: (formData.status as AssetStatus) || 'Operativo',
        notes: formData.notes?.trim() || '',
        inspector: formData.inspector?.trim() || defaultInspector
      };
      persistAssets([created, ...assets]);
      setSelectedAssetId(created.id);
      toast.success('¡Activo registrado con etiqueta QR oficial generada!');
    }

    setIsModalOpen(false);
    setEditingId(null);
  };

  const handleDeleteAsset = (id: string, name: string) => {
    setDeleteTarget({ id, name });
  };

  const confirmDeleteAsset = () => {
    if (!deleteTarget) return;
    const updated = assets.filter((a) => a.id !== deleteTarget.id);
    persistAssets(updated);
    if (selectedAsset?.id === deleteTarget.id) {
      setSelectedAssetId(updated[0]?.id || '');
    }
    setDeleteTarget(null);
    toast.success('Activo eliminado del inventario');
  };

  const handleImportRealEquipment = () => {
    const extinguishers = safeGetLocalStorage<any[]>('extinguishers_inventory', []);
    const forklifts = safeGetLocalStorage<any[]>('forklift_vehicles_db', []);
    const { merged, addedCount } = mergeRealEquipmentIntoAssets({
      currentAssets: assets,
      extinguishers,
      forklifts,
      defaultInspector,
      defaultCompany: activeCompany && !isAllCompanies ? activeCompany.name : '',
    });
    if (addedCount === 0) {
      toast('Todos los extintores y autoelevadores ya estaban importados (o no hay equipos cargados).');
      return;
    }
    persistAssets(merged);
    if (merged[0]) setSelectedAssetId(merged[0].id);
    toast.success(`${addedCount} equipo(s) reales importados con su código QR`);
  };

  const handleCreateAssetCapa = (asset: Asset) => {
    const payload = buildAssetCapaPayload(asset, activeCompany?.name);
    if (!payload) {
      toast('Este activo está Operativo y no requiere acción correctiva.');
      return;
    }
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción CAPA creada para ${asset.name}`);
  };

  const openInspectionModal = (asset: Asset) => {
    setInspectingAsset(asset);
    setInspectionStatus(asset.status);
    setInspectionNotes(asset.notes || '');
    setInspectionInspector(asset.inspector || defaultInspector);
    setCreateCapaOnInspect(true);
  };

  const handleConfirmInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingAsset) return;
    const today = new Date().toISOString().slice(0, 10);
    const freq: InspectionFrequency = inspectingAsset.inspectionFrequency || 'Trimestral';
    const updatedAsset: Asset = {
      ...inspectingAsset,
      status: inspectionStatus,
      lastInspection: today,
      nextInspection:
        freq !== 'Personalizada'
          ? calculateNextInspectionDate(today, freq)
          : inspectingAsset.nextInspection,
      notes: inspectionNotes.trim(),
      inspector: inspectionInspector.trim() || defaultInspector
    };
    const updated = assets.map((a) => (a.id === inspectingAsset.id ? updatedAsset : a));
    persistAssets(updated);
    setSelectedAssetId(inspectingAsset.id);

    if (inspectionStatus !== 'Operativo' && createCapaOnInspect) {
      handleCreateAssetCapa(updatedAsset);
    }

    setInspectingAsset(null);
    toast.success(`Inspección registrada para ${inspectingAsset.name}`);
  };

  // Procesar resultado de escaneo QR (desde cámara, imagen o código manual)
  const handleDecodedQR = (decodedText: string) => {
    const extinguishers = safeGetLocalStorage<any[]>('extinguishers_inventory', []);
    const res = resolveScannedQRCode(decodedText, assets, extinguishers, window.location.origin);

    if (res.type === 'asset' && res.asset) {
      setSelectedAssetId(res.asset.id);
      setIsScannerOpen(false);
      toast.success(`¡Activo detectado: ${res.asset.name} (${res.asset.id})!`);
      openInspectionModal(res.asset);
      return;
    }

    if (res.type === 'extinguisher' && res.extinguisherId) {
      setIsScannerOpen(false);
      toast.success(`Extintor detectado (${res.extinguisherId}). Abriendo módulo Extintores...`);
      navigate('/extintores?edit=' + encodeURIComponent(res.extinguisherId));
      return;
    }

    if (res.type === 'internal_route' && res.routePath) {
      setIsScannerOpen(false);
      navigate(res.routePath);
      return;
    }

    toast.error(`Código escaneado no encontrado en inventario local: ${res.raw}`);
  };

  const handlePrintBatchQR = async (targetAssets: Asset[]) => {
    if (!targetAssets.length) {
      toast.error('No hay activos filtrados para imprimir en plancha A4.');
      return;
    }
    const toastId = toast.loading(`Preparando plancha A4 con ${targetAssets.length} etiquetas QR...`);
    try {
      const esc = (v: unknown) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const cardsHtml = await Promise.all(
        targetAssets.map(async (asset) => {
          const qrUrl = await QRCode.toDataURL(buildAssetPublicUrl(asset), {
            width: 180,
            margin: 2,
            errorCorrectionLevel: 'M'
          });
          const statusBg =
            asset.status === 'Operativo'
              ? '#16A34A'
              : asset.status === 'Requiere Mantenimiento'
              ? '#D97706'
              : '#DC2626';
          const tempStatusHtml = includeTempStatusOnTag
            ? `<div class="tag-insp">Últ. Insp.: ${esc(formatAssetArgDate(asset.lastInspection))}</div>
               <div class="tag-status" style="background:${statusBg}">${esc(asset.status)}</div>`
            : `<div class="tag-foot">Escaneá para ver estado vigente e historial</div>`;
          const companyHtml = asset.company
            ? `<div class="tag-company">${esc(asset.company)}</div>`
            : '';
          return `
            <div class="tag">
              <div class="tag-header">ASISTENTE HYS &middot; ETIQUETA DE ACTIVO</div>
              <div class="tag-body">
                <img src="${qrUrl}" alt="QR ${esc(asset.id)}" />
                ${companyHtml}
                <div class="tag-name">${esc(asset.name)}</div>
                <div class="tag-meta">${esc(asset.id)} &middot; Serie: ${esc(asset.serialNumber)}</div>
                <div class="tag-loc">${esc(asset.location)}</div>
                ${tempStatusHtml}
              </div>
            </div>
          `;
        })
      );

      const printWindow = window.open('', '_blank', 'width=920,height=1050');
      if (!printWindow) {
        toast.error('El navegador bloqueó la ventana emergente de impresión.', { id: toastId });
        return;
      }

      const batchTitle = buildAssetBatchPdfFileName(
        activeCompany && !isAllCompanies ? activeCompany.name : 'General'
      ).replace(/\.pdf$/i, '');

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>${esc(batchTitle)}</title>
            <style>
              @page { size: A4 portrait; margin: 0; }
              * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
              html, body { font-family: 'Segoe UI', system-ui, sans-serif; margin: 0; padding: 0; background: #fff; color: #0F172A; }
              .sheet { padding: 8mm 10mm; width: 100%; }
              .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
              .tag { border: 1px dashed #94A3B8; border-radius: 5px; overflow: hidden; text-align: center; page-break-inside: avoid; break-inside: avoid; background: #fff; }
              .tag-header { background: #0F172A; color: #FFFFFF; border-bottom: 2.5px solid #F59E0B; font-size: 7.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; padding: 4px 5px; }
              .tag-body { padding: 5px 6px 6px; }
              .tag img { width: 88px; height: 88px; display: block; margin: 2px auto 3px; }
              .tag-company { font-size: 7.5px; font-weight: 800; color: #475569; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
              .tag-name { font-size: 9.5px; font-weight: 800; margin-top: 2px; line-height: 1.15; color: #0F172A; }
              .tag-meta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8px; font-weight: 700; color: #334155; margin-top: 2px; }
              .tag-loc { font-size: 8px; font-weight: 600; color: #475569; margin-top: 1px; }
              .tag-insp { font-size: 7.5px; color: #64748B; margin-top: 2px; }
              .tag-status { display: inline-block; margin-top: 3px; padding: 1.5px 7px; border-radius: 3px; color: #FFFFFF; font-size: 7.5px; font-weight: 800; text-transform: uppercase; }
              .tag-foot { font-size: 7px; font-weight: 600; color: #64748B; margin-top: 4px; padding-top: 3px; border-top: 1px solid #E2E8F0; }
            </style>
          </head>
          <body>
            <div class="sheet"><div class="grid">${cardsHtml.join('')}</div></div>
            <script>setTimeout(() => { window.print(); }, 350);</script>
          </body>
        </html>
      `);
      printWindow.document.close();
      toast.success(`Plancha A4 lista (${targetAssets.length} etiquetas)`, { id: toastId });
    } catch (err) {
      console.error('[AssetQRScanner] Error generando plancha A4:', err);
      toast.error('Error al generar plancha A4', { id: toastId });
    }
  };

  const startLiveScanner = async () => {
    try {
      setIsCameraRunning(true);
      setTimeout(async () => {
        try {
          const html5QrCode = new Html5Qrcode('asset-live-qr-reader');
          qrScannerRef.current = html5QrCode;
          await html5QrCode.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 230, height: 230 } },
            (decodedText) => {
              html5QrCode
                .stop()
                .catch(() => {})
                .finally(() => {
                  html5QrCode.clear();
                  qrScannerRef.current = null;
                  setIsCameraRunning(false);
                  handleDecodedQR(decodedText);
                });
            },
            () => {}
          );
        } catch (err) {
          console.error('Error iniciando cámara QR:', err);
          setIsCameraRunning(false);
          toast.error('No se pudo acceder a la cámara. Podés subir una foto del QR o ingresar el código.');
        }
      }, 150);
    } catch (e) {
      setIsCameraRunning(false);
    }
  };

  const stopLiveScanner = async () => {
    if (qrScannerRef.current) {
      try {
        await qrScannerRef.current.stop();
        qrScannerRef.current.clear();
      } catch (e) {}
      qrScannerRef.current = null;
    }
    setIsCameraRunning(false);
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const toastId = toast.loading('Leyendo código QR de la imagen...');
    try {
      const html5QrCode = new Html5Qrcode('asset-file-qr-reader');
      const decodedText = await html5QrCode.scanFile(file, true);
      toast.dismiss(toastId);
      html5QrCode.clear();
      handleDecodedQR(decodedText);
    } catch (err) {
      toast.dismiss(toastId);
      toast.error('No se detectó un código QR válido en la imagen seleccionada.');
    }
    e.target.value = '';
  };

  // Exportar inventario a CSV
  const handleExportCSV = () => {
    if (!assets.length) {
      toast.error('No hay activos registrados para exportar.');
      return;
    }
    const headers = [
      'ID Activo',
      'Empresa / Cliente',
      'Nombre / Descripción',
      'Categoría',
      'Ubicación Física / Sector',
      'Nº de Serie',
      'Estado Actual',
      'Última Inspección',
      'Frecuencia',
      'Próxima Inspección',
      'Inspector',
      'Observaciones',
      'Enlace QR Verificación'
    ];
    const rows = companyAssets.map((a) =>
      [
        `"${a.id}"`,
        `"${(a.company || '').replace(/"/g, '""')}"`,
        `"${(a.name || '').replace(/"/g, '""')}"`,
        `"${a.category}"`,
        `"${(a.location || '').replace(/"/g, '""')}"`,
        `"${(a.serialNumber || '').replace(/"/g, '""')}"`,
        `"${a.status}"`,
        `"${formatAssetArgDate(a.lastInspection)}"`,
        `"${a.inspectionFrequency || 'Trimestral'}"`,
        `"${formatAssetArgDate(a.nextInspection)}"`,
        `"${(a.inspector || 'Servicio H&S').replace(/"/g, '""')}"`,
        `"${(a.notes || '').replace(/"/g, '""')}"`,
        `"${buildAssetPublicUrl(a)}"`
      ].join(';')
    );
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Inventario_QR_Activos_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Inventario de activos QR exportado en CSV');
  };

  // Función real de Impresión del Tag QR en Ventana o Hoja A6 de Inspección
  const handlePrintQR = () => {
    if (!selectedAsset) return;
    const svg = document.getElementById('asset-qr-svg');
    let qrDataUrl = '';

    if (svg) {
      const svgData = new XMLSerializer().serializeToString(svg);
      qrDataUrl = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
    }

    const printWindow = window.open('', '_blank', 'width=620,height=760');
    if (!printWindow) {
      window.print();
      return;
    }

    const statusBg =
      selectedAsset.status === 'Operativo'
        ? '#16A34A'
        : selectedAsset.status === 'Requiere Mantenimiento'
        ? '#D97706'
        : '#DC2626';

    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const safeQrSrc = qrDataUrl.startsWith('data:image/') ? qrDataUrl : '';

    const tempBlockHtml = includeTempStatusOnTag
      ? `<div class="insp">Últ. Inspección: ${esc(formatAssetArgDate(selectedAsset.lastInspection))}</div>
         <div class="status">ESTADO: ${esc(selectedAsset.status)}</div>`
      : '';
    const companyLineHtml = selectedAsset.company
      ? `<div class="company">${esc(selectedAsset.company)}</div>`
      : '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Etiqueta_QR_${esc(selectedAsset.id)}</title>
          <style>
            @page { size: A6 portrait; margin: 0; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            html, body {
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              margin: 0;
              padding: 8mm 10mm;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              background: #ffffff;
              color: #0F172A;
            }
            .card {
              border: 2px solid #0F172A;
              border-radius: 8px;
              overflow: hidden;
              max-width: 330px;
              width: 100%;
            }
            .card-header {
              background: #0F172A;
              color: #FFFFFF;
              border-bottom: 3px solid #F59E0B;
              padding: 10px 14px;
              font-size: 11px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.8px;
            }
            .card-body { padding: 14px 16px 16px; }
            .qr-box {
              background: #ffffff;
              padding: 10px;
              border-radius: 6px;
              border: 1px solid #CBD5E1;
              display: inline-block;
              margin: 4px 0 8px;
            }
            .qr-box img { width: 180px; height: 180px; display: block; }
            .company { font-size: 10px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.4px; margin-top: 2px; }
            .title { font-size: 15px; font-weight: 800; color: #0F172A; margin: 5px 0 4px 0; line-height: 1.25; }
            .meta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; color: #334155; margin-bottom: 4px; }
            .location { font-size: 12px; font-weight: 700; color: #0F172A; margin-top: 4px; }
            .insp { font-size: 11px; font-weight: 600; color: #64748B; margin-top: 6px; }
            .status {
              display: inline-block;
              margin-top: 8px;
              padding: 5px 14px;
              border-radius: 4px;
              font-size: 11px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              background: ${statusBg};
              color: #ffffff;
            }
            .footer {
              font-size: 10px;
              font-weight: 600;
              color: #64748B;
              margin-top: 12px;
              border-top: 1px solid #E2E8F0;
              padding-top: 8px;
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="card-header">ASISTENTE HYS &middot; ETIQUETA DE ACTIVO</div>
            <div class="card-body">
              <div class="qr-box">
                <img src="${safeQrSrc}" alt="QR Code" />
              </div>
              ${companyLineHtml}
              <div class="title">${esc(selectedAsset.name)}</div>
              <div class="meta">ID: ${esc(selectedAsset.id)} &middot; Serie: ${esc(selectedAsset.serialNumber)}</div>
              <div class="location">${esc(selectedAsset.location)}</div>
              ${tempBlockHtml}
              <div class="footer">Escaneá para ver estado vigente e historial</div>
            </div>
          </div>
          <script>
            setTimeout(() => {
              window.print();
              window.close();
            }, 350);
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    toast.success(`Iniciando impresión de etiqueta para ${selectedAsset.name}`);
  };

  // Función para Descargar la Imagen PNG del QR con etiqueta integrada
  const handleDownloadQR = () => {
    if (!selectedAsset) return;
    const svg = document.getElementById('asset-qr-svg');
    if (!svg) {
      toast.error('No se pudo generar la imagen del código QR');
      return;
    }

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    img.onload = () => {
      canvas.width = 420;
      canvas.height = 520;
      if (ctx) {
        // Fondo blanco
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Borde industrial
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 4;
        ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

        // Encabezado grafito mate + acento amarillo seguridad
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(10, 10, canvas.width - 20, 44);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(10, 54, canvas.width - 20, 4);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ASISTENTE HYS · ETIQUETA DE ACTIVO', canvas.width / 2, 37);

        // Dibujar QR centrado
        const qrSize = 232;
        ctx.drawImage(img, (canvas.width - qrSize) / 2, 70, qrSize, qrSize);

        // Textos del activo
        let textY = 326;
        if (selectedAsset.company) {
          ctx.fillStyle = '#475569';
          ctx.font = 'bold 11px Segoe UI, sans-serif';
          ctx.fillText(selectedAsset.company.toUpperCase().slice(0, 40), canvas.width / 2, textY);
          textY += 20;
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 16px Segoe UI, sans-serif';
        ctx.fillText(selectedAsset.name.slice(0, 34), canvas.width / 2, textY);
        textY += 24;

        ctx.fillStyle = '#475569';
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.fillText(
          `ID: ${selectedAsset.id}  ·  Serie: ${selectedAsset.serialNumber}`,
          canvas.width / 2,
          textY
        );
        textY += 24;

        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 13px Segoe UI, sans-serif';
        ctx.fillText(`Ubicación: ${selectedAsset.location.slice(0, 38)}`, canvas.width / 2, textY);
        textY += 24;

        if (includeTempStatusOnTag) {
          ctx.fillStyle = '#64748B';
          ctx.font = 'bold 11px Segoe UI, sans-serif';
          ctx.fillText(`Últ. Inspección: ${formatAssetArgDate(selectedAsset.lastInspection)}`, canvas.width / 2, textY);
          ctx.fillStyle =
            selectedAsset.status === 'Operativo'
              ? '#16A34A'
              : selectedAsset.status === 'Requiere Mantenimiento'
              ? '#D97706'
              : '#DC2626';
          ctx.fillRect(72, textY + 12, canvas.width - 144, 30);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 11px Segoe UI, sans-serif';
          ctx.fillText(`ESTADO: ${selectedAsset.status.toUpperCase()}`, canvas.width / 2, textY + 31);
        } else {
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(36, 466);
          ctx.lineTo(canvas.width - 36, 466);
          ctx.stroke();
          ctx.fillStyle = '#64748B';
          ctx.font = 'bold 11px Segoe UI, sans-serif';
          ctx.fillText('Escaneá para ver estado vigente e historial', canvas.width / 2, 488);
        }

        const pngUrl = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.href = pngUrl;
        downloadLink.download = buildAssetPngFileName(selectedAsset.id);
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        toast.success('¡Etiqueta QR descargada en formato PNG!');
      }
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  // Filtrar activos por empresa, búsqueda, estado/vencimiento y categoría
  const filteredAssets = useMemo(() => {
    return companyAssets.filter((a) => {
      if (statusFilter === 'due') {
        const info = getAssetInspectionDueStatus(a.nextInspection);
        if (info.status !== 'vencida' && info.status !== 'proxima') return false;
      } else if (statusFilter !== 'all' && a.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;

      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.company || '').toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q) ||
        (a.notes || '').toLowerCase().includes(q)
      );
    });
  }, [companyAssets, statusFilter, categoryFilter, searchQuery]);

  const getCategoryMeta = (category: string) => {
    const iconColor = 'var(--color-text-muted)';
    switch (category) {
      case 'Extintor':
        return {
          icon: <Fire size={19} weight="regular" style={{ color: iconColor }} />
        };
      case 'Tablero Eléctrico':
        return {
          icon: <Lightning size={19} weight="regular" style={{ color: iconColor }} />
        };
      case 'Maquinaria':
        return {
          icon: <Wrench size={19} weight="regular" style={{ color: iconColor }} />
        };
      case 'EPP / Arnés':
        return {
          icon: <HardHat size={19} weight="regular" style={{ color: iconColor }} />
        };
      case 'Vehículo':
        return {
          icon: <Truck size={19} weight="regular" style={{ color: iconColor }} />
        };
      default:
        return {
          icon: <Tag size={19} weight="regular" style={{ color: iconColor }} />
        };
    }
  };

  const getStatusBadgeStyle = (status: AssetStatus) => {
    if (status === 'Operativo') {
      return {
        backgroundColor: 'rgba(22, 163, 74, 0.1)',
        color: '#16A34A',
        border: '1px solid rgba(22, 163, 74, 0.3)',
        dot: '#16A34A',
        label: 'Operativo'
      };
    }
    if (status === 'Requiere Mantenimiento') {
      return {
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        color: '#D97706',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        dot: '#F59E0B',
        label: 'En Mantenimiento'
      };
    }
    return {
      backgroundColor: 'rgba(220, 38, 38, 0.1)',
      color: '#DC2626',
      border: '1px solid rgba(220, 38, 38, 0.3)',
      dot: '#DC2626',
      label: 'Fuera de Servicio'
    };
  };

  return (
    <AnimatedPage>
      <div
        className="container min-h-[100vh] flex flex-col px-3 sm:px-4"
        style={{ paddingTop: '6.25rem', paddingBottom: '5.5rem' }}
      >
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Escáner QR de Activos' }
          ]}
          title="Escáner e Inventario QR"
          subtitle="Etiquetado QR, auditoría en terreno y trazabilidad de inspecciones · ISO 55001 / Ley 19.587"
          action={
            <button
              type="button"
              onClick={openCreateModal}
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
              <Plus size={16} weight="bold" />
              <span>Nuevo Activo</span>
            </button>
          }
        />

        {/* Tarjetas de Resumen KPI (Filtros Interactivos por Estado) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          {(
            [
              {
                key: 'all' as const,
                label: 'Total Activos',
                value: metrics.total,
                desc: 'Etiquetas QR generadas',
                dot: '#64748B',
                numColor: 'var(--color-text)',
                icon: <QrCode size={16} weight="regular" style={{ color: 'var(--color-text-muted)' }} />
              },
              {
                key: 'Operativo' as const,
                label: 'Operativos',
                value: metrics.operativos,
                desc: 'Habilitados para uso',
                dot: '#16A34A',
                numColor: '#16A34A',
                icon: <CheckCircle size={16} weight="regular" style={{ color: 'var(--color-text-muted)' }} />
              },
              {
                key: 'Requiere Mantenimiento' as const,
                label: 'Mantenimiento',
                value: metrics.mantenimiento,
                desc: 'Requieren revisión técnica',
                dot: '#F59E0B',
                numColor: '#D97706',
                icon: <Warning size={16} weight="regular" style={{ color: 'var(--color-text-muted)' }} />
              },
              {
                key: 'due' as const,
                label: 'Insp. Vencidas / Próx.',
                value: metrics.dueOrOverdue,
                desc: 'Vencidas o ≤ 30 días',
                dot: '#DC2626',
                numColor: metrics.dueOrOverdue > 0 ? '#DC2626' : 'var(--color-text)',
                icon: <XCircle size={16} weight="regular" style={{ color: 'var(--color-text-muted)' }} />
              }
            ] as const
          ).map((kpi) => {
            const isActive = statusFilter === kpi.key;
            return (
              <button
                key={kpi.key}
                type="button"
                onClick={() => setStatusFilter(kpi.key)}
                style={{
                  textAlign: 'left',
                  padding: '0.9rem 1rem',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  background: 'var(--color-surface)',
                  border: isActive ? '1.5px solid #F59E0B' : '1px solid var(--color-border)',
                  boxShadow: 'none',
                  marginBottom: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  transition: 'border-color 0.15s ease'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%'
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'var(--color-text-muted)'
                    }}
                  >
                    <span
                      style={{
                        width: '7px',
                        height: '7px',
                        borderRadius: '50%',
                        backgroundColor: kpi.dot,
                        flexShrink: 0
                      }}
                    />
                    {kpi.label}
                  </span>
                  {kpi.icon}
                </div>
                <div
                  style={{
                    fontSize: '1.55rem',
                    fontWeight: 800,
                    color: kpi.numColor,
                    lineHeight: 1.15,
                    fontVariantNumeric: 'tabular-nums'
                  }}
                >
                  {kpi.value}
                </div>
                <span style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>
                  {kpi.desc}
                </span>
              </button>
            );
          })}
        </div>

        {/* Barra de Herramientas Sobria */}
        <div
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '8px',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            boxShadow: 'none'
          }}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--color-text)',
                flexShrink: 0
              }}
            >
              <Scan size={18} weight="regular" />
            </div>
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  color: 'var(--color-text)',
                  lineHeight: 1.25
                }}
              >
                Centro de Identificación y Escaneo en Terreno
              </div>
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 500,
                  color: 'var(--color-text-muted)',
                  marginTop: '1px'
                }}
              >
                Escaneá una etiqueta con cámara o seleccioná un equipo para imprimir su tag QR oficial
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              style={{
                background: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.78rem',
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
              <Camera size={16} weight="regular" style={{ color: '#F59E0B' }} />
              <span>Escanear QR</span>
            </button>

            <button
              type="button"
              onClick={handleImportRealEquipment}
              style={{
                background: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0,
                whiteSpace: 'nowrap'
              }}
              title="Importar extintores y autoelevadores reales al inventario QR"
            >
              <UploadSimple size={16} weight="regular" />
              <span>Importar Equipos</span>
            </button>

            <button
              type="button"
              onClick={() => handlePrintBatchQR(filteredAssets)}
              style={{
                background: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0,
                whiteSpace: 'nowrap'
              }}
              title="Imprimir plancha A4 con todas las etiquetas QR filtradas"
            >
              <Printer size={16} weight="regular" />
              <span>Plancha A4 ({filteredAssets.length})</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              style={{
                background: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0,
                whiteSpace: 'nowrap'
              }}
              title="Exportar inventario QR completo a Excel / CSV"
            >
              <FileCsv size={16} weight="regular" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Layout Principal Responsivo: Inventario (7 cols) + Previsualizador Etiqueta QR (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
          {/* COLUMNA IZQUIERDA: Inventario de Activos */}
          <div className="lg:col-span-7 space-y-3">
            {/* Buscador + Filtros de Categoría */}
            <div
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px',
                padding: '0.9rem 1rem',
                boxShadow: 'none'
              }}
              className="space-y-3"
            >
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Tag size={16} weight="regular" style={{ color: 'var(--color-text-muted)' }} />
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '0.8rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'var(--color-text)'
                    }}
                  >
                    Padrón de Activos ({filteredAssets.length})
                  </h3>
                </div>

                {/* Buscador */}
                <div style={{ position: 'relative', flex: 1, maxWidth: '340px' }}>
                  <MagnifyingGlass
                    size={15}
                    weight="regular"
                    style={{
                      position: 'absolute',
                      left: '11px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--color-text-muted)',
                      pointerEvents: 'none'
                    }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nombre, ID, serie o sector..."
                    style={{
                      width: '100%',
                      paddingLeft: '34px',
                      paddingRight: searchQuery ? '32px' : '12px',
                      paddingTop: '7px',
                      paddingBottom: '7px',
                      marginBottom: 0,
                      height: '36px',
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.8rem',
                      fontWeight: 500,
                      boxSizing: 'border-box',
                      outline: 'none'
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        padding: '4px',
                        minHeight: 'unset',
                        color: 'var(--color-text-muted)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: 'none',
                        marginBottom: 0
                      }}
                      title="Limpiar búsqueda"
                    >
                      <X size={14} weight="bold" />
                    </button>
                  )}
                </div>
              </div>

              {/* Píldoras de Filtro por Categoría */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  overflowX: 'auto',
                  paddingBottom: '2px'
                }}
              >
                {(['all', ...CATEGORIES] as const).map((cat) => {
                  const isActive = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      style={{
                        background: isActive ? '#F59E0B' : 'var(--color-background)',
                        color: isActive ? '#0B0D10' : 'var(--color-text-muted)',
                        border: isActive ? '1px solid #D97706' : '1px solid var(--color-border)',
                        padding: '5px 11px',
                        borderRadius: '6px',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        minHeight: 'unset',
                        boxShadow: 'none',
                        marginBottom: 0,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {cat === 'all' ? 'Todos los Equipos' : cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lista de Tarjetas de Activos */}
            <div className="space-y-2.5">
              {filteredAssets.length === 0 ? (
                <div
                  style={{
                    padding: '2.5rem 1.5rem',
                    textAlign: 'center',
                    background: 'var(--color-surface)',
                    borderRadius: '8px',
                    border: '1px dashed var(--color-border)'
                  }}
                >
                  <QrCode size={36} weight="regular" style={{ color: 'var(--color-text-muted)', margin: '0 auto 10px' }} />
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--color-text)' }}>
                    No se encontraron activos con los filtros aplicados
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '4px', marginBottom: '14px' }}>
                    Probá cambiar la categoría seleccionada o registrá un nuevo activo en el padrón.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                      setCategoryFilter('all');
                    }}
                    style={{
                      background: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      padding: '8px 14px',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    Restablecer Filtros
                  </button>
                </div>
              ) : (
                filteredAssets.map((asset) => {
                  const isSelected = selectedAsset?.id === asset.id;
                  const catMeta = getCategoryMeta(asset.category);
                  const statusStyle = getStatusBadgeStyle(asset.status);

                  return (
                    <div
                      key={asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      style={{
                        padding: '0.95rem 1.1rem',
                        borderRadius: '8px',
                        background: 'var(--color-surface)',
                        border: isSelected
                          ? '1.5px solid #F59E0B'
                          : '1px solid var(--color-border)',
                        boxShadow: 'none',
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease'
                      }}
                    >
                      {/* Fila Superior: Icono + Datos Principales + Badge Estado */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '11px', minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '6px',
                              background: 'var(--color-background)',
                              border: '1px solid var(--color-border)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}
                          >
                            {catMeta.icon}
                          </div>

                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.92rem',
                                  color: 'var(--color-text)',
                                  lineHeight: 1.25
                                }}
                              >
                                {asset.name}
                              </span>
                              <span
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                  fontSize: '0.7rem',
                                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                  fontWeight: 700,
                                  backgroundColor: 'var(--color-background)',
                                  color: 'var(--color-text)',
                                  border: '1px solid var(--color-border)'
                                }}
                              >
                                {asset.id}
                              </span>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: '8px',
                                marginTop: '5px',
                                fontSize: '0.75rem',
                                fontWeight: 500,
                                color: 'var(--color-text-muted)'
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Tag size={13} weight="regular" />
                                {asset.category}
                              </span>
                              <span>·</span>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                  fontSize: '0.72rem'
                                }}
                              >
                                <Barcode size={13} weight="regular" />
                                {asset.serialNumber}
                              </span>
                              <span>·</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--color-text)' }}>
                                <MapPin size={13} weight="regular" />
                                {asset.location}
                              </span>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: '8px',
                                marginTop: '4px',
                                fontSize: '0.72rem',
                                fontWeight: 500,
                                color: 'var(--color-text-muted)'
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <CalendarBlank size={13} weight="regular" />
                                Últ. Insp.: <strong style={{ color: 'var(--color-text)' }}>{formatAssetArgDate(asset.lastInspection)}</strong>
                              </span>
                              {asset.nextInspection && (() => {
                                const due = getAssetInspectionDueStatus(asset.nextInspection);
                                const dueColor =
                                  due.status === 'vencida'
                                    ? '#DC2626'
                                    : due.status === 'proxima'
                                    ? '#D97706'
                                    : '#16A34A';
                                return (
                                  <span
                                    style={{
                                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                      fontSize: '0.66rem',
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: '4px',
                                      color: dueColor,
                                      backgroundColor:
                                        due.status === 'vencida'
                                          ? 'rgba(220,38,38,0.1)'
                                          : due.status === 'proxima'
                                          ? 'rgba(217,119,6,0.12)'
                                          : 'rgba(22,163,74,0.1)'
                                    }}
                                  >
                                    Próx.: {formatAssetArgDate(asset.nextInspection)} ({due.label})
                                  </span>
                                );
                              })()}
                              {asset.company && (
                                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-text)' }}>
                                  · {asset.company}
                                </span>
                              )}
                              {asset.notes && (
                                <span
                                  style={{
                                    maxWidth: '280px',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    fontStyle: 'italic'
                                  }}
                                  title={asset.notes}
                                >
                                  — {asset.notes}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Píldora de Estado */}
                        <span
                          style={{
                            backgroundColor: statusStyle.backgroundColor,
                            color: statusStyle.color,
                            border: statusStyle.border,
                            padding: '4px 10px',
                            borderRadius: '4px',
                            fontSize: '0.68rem',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.03em',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            flexShrink: 0
                          }}
                        >
                          <span
                            style={{
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              backgroundColor: statusStyle.dot
                            }}
                          />
                          {statusStyle.label}
                        </span>
                      </div>

                      {/* Fila Inferior: Acciones Monocromáticas Sobrias */}
                      <div
                        style={{
                          marginTop: '10px',
                          paddingTop: '9px',
                          borderTop: '1px solid var(--color-border)'
                        }}
                        className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAssetId(asset.id);
                            qrPreviewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }}
                          style={{
                            backgroundColor: isSelected ? 'rgba(245, 158, 11, 0.12)' : 'var(--color-background)',
                            color: isSelected ? '#D97706' : 'var(--color-text)',
                            border: isSelected ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid var(--color-border)',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                            cursor: 'pointer',
                            minHeight: '32px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          title="Previsualizar etiqueta QR oficial"
                        >
                          <QrCode size={14} weight="regular" />
                          <span>{isSelected ? 'QR Activo' : 'Ver QR'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspectionModal(asset);
                          }}
                          style={{
                            backgroundColor: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                            cursor: 'pointer',
                            minHeight: '32px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          title="Registrar inspección o cambiar estado operativo"
                        >
                          <ClipboardText size={14} weight="regular" />
                          <span>Inspeccionar</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(asset);
                          }}
                          style={{
                            backgroundColor: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                            cursor: 'pointer',
                            minHeight: '32px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          title="Editar datos del activo"
                        >
                          <PencilSimple size={14} weight="regular" />
                          <span>Editar</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAsset(asset.id, asset.name);
                          }}
                          style={{
                            backgroundColor: 'var(--color-background)',
                            color: '#DC2626',
                            border: '1px solid var(--color-border)',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                            cursor: 'pointer',
                            minHeight: '32px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                          title="Eliminar activo del padrón"
                        >
                          <Trash size={14} weight="regular" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* COLUMNA DERECHA: Previsualización e Impresión Real de Etiqueta QR */}
          <div className="lg:col-span-5" ref={qrPreviewCardRef}>
            <div
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px',
                padding: '1.25rem',
                boxShadow: 'none',
                position: 'sticky',
                top: '6rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center'
              }}
            >
              {selectedAsset ? (
                <>
                  {/* Cabecera de la Etiqueta */}
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: '4px',
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text-muted)',
                      border: '1px solid var(--color-border)',
                      fontSize: '0.68rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      marginBottom: '12px'
                    }}
                  >
                    <ShieldCheck size={14} weight="regular" />
                    <span>Etiqueta QR Oficial de Inspección</span>
                  </div>

                  {/* Tarjeta Física Industrial Simulada (Siempre fondo blanco para lectura óptica) */}
                  <div
                    style={{
                      background: '#FFFFFF',
                      color: '#0F172A',
                      borderRadius: '8px',
                      border: '2px solid #0F172A',
                      overflow: 'hidden',
                      width: '100%',
                      maxWidth: '320px',
                      boxShadow: 'none',
                      marginBottom: '1rem'
                    }}
                  >
                    <div
                      style={{
                        background: '#0F172A',
                        color: '#FFFFFF',
                        borderBottom: '3px solid #F59E0B',
                        padding: '7px 12px',
                        fontSize: '0.66rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em'
                      }}
                    >
                      ASISTENTE HYS · ETIQUETA DE ACTIVO
                    </div>

                    <div style={{ padding: '1rem 1rem 1.1rem' }}>
                      <div
                        style={{
                          padding: '10px',
                          background: '#FFFFFF',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          display: 'inline-block'
                        }}
                      >
                        <QRCodeSVG
                          id="asset-qr-svg"
                          value={buildAssetPublicUrl(selectedAsset)}
                          size={172}
                          level="M"
                          includeMargin={true}
                        />
                      </div>

                      <div style={{ marginTop: '10px' }}>
                        {selectedAsset.company && (
                          <div
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              color: '#475569',
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                              marginBottom: '2px'
                            }}
                          >
                            {selectedAsset.company}
                          </div>
                        )}
                        <div
                          style={{
                            fontWeight: 800,
                            fontSize: '0.96rem',
                            color: '#0F172A',
                            lineHeight: 1.25
                          }}
                        >
                          {selectedAsset.name}
                        </div>
                        <div
                          style={{
                            fontSize: '0.73rem',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            fontWeight: 700,
                            color: '#475569',
                            marginTop: '4px'
                          }}
                        >
                          ID: {selectedAsset.id} · Serie: {selectedAsset.serialNumber}
                        </div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: '#0F172A',
                            marginTop: '3px'
                          }}
                        >
                          {selectedAsset.location}
                        </div>

                        {includeTempStatusOnTag ? (
                          <>
                            <div
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 500,
                                color: '#64748B',
                                marginTop: '4px'
                              }}
                            >
                              Últ. Inspección: {formatAssetArgDate(selectedAsset.lastInspection)}
                            </div>
                            <div
                              style={{
                                display: 'inline-block',
                                marginTop: '8px',
                                padding: '4px 12px',
                                borderRadius: '4px',
                                fontSize: '0.67rem',
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: '0.04em',
                                backgroundColor:
                                  selectedAsset.status === 'Operativo'
                                    ? '#16A34A'
                                    : selectedAsset.status === 'Requiere Mantenimiento'
                                    ? '#D97706'
                                    : '#DC2626',
                                color: '#FFFFFF'
                              }}
                            >
                              ESTADO: {selectedAsset.status}
                            </div>
                          </>
                        ) : (
                          <div
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              color: '#64748B',
                              marginTop: '10px',
                              paddingTop: '7px',
                              borderTop: '1px solid #E2E8F0'
                            }}
                          >
                            Escaneá para ver estado vigente e historial
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Toggle opcional de marbete temporal */}
                  <label
                    style={{
                      width: '100%',
                      maxWidth: '320px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      textAlign: 'left',
                      fontSize: '0.71rem',
                      color: 'var(--color-text-muted)',
                      marginBottom: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={includeTempStatusOnTag}
                      onChange={(e) => setIncludeTempStatusOnTag(e.target.checked)}
                      style={{ accentColor: '#F59E0B', width: '15px', height: '15px', flexShrink: 0 }}
                    />
                    <span>Incluir estado y última inspección en la etiqueta (marbete temporal)</span>
                  </label>

                  {/* Botones de Acción del QR */}
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedAsset.status !== 'Operativo' && (
                      <button
                        type="button"
                        onClick={() => handleCreateAssetCapa(selectedAsset)}
                        style={{
                          width: '100%',
                          background: 'rgba(220, 38, 38, 0.08)',
                          color: '#DC2626',
                          border: '1px solid rgba(220, 38, 38, 0.35)',
                          padding: '9px 12px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                      >
                        <Warning size={15} weight="bold" />
                        <span>Crear CAPA por desvío ({selectedAsset.status})</span>
                      </button>
                    )}

                    <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                      <button
                        type="button"
                        onClick={handlePrintQR}
                        style={{
                          flex: 1,
                          background: '#F59E0B',
                          color: '#0B0D10',
                          border: '1px solid #D97706',
                          padding: '10px 14px',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                      >
                        <Printer size={16} weight="bold" />
                        <span>Imprimir Tag QR (A6)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadQR}
                        style={{
                          background: 'var(--color-background)',
                          color: 'var(--color-text)',
                          border: '1px solid var(--color-border)',
                          padding: '10px 14px',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          boxShadow: 'none',
                          marginBottom: 0,
                          flexShrink: 0
                        }}
                        title="Descargar imagen PNG lista para imprimir"
                      >
                        <DownloadSimple size={16} weight="regular" />
                        <span>PNG</span>
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                      <button
                        type="button"
                        onClick={() => openInspectionModal(selectedAsset)}
                        style={{
                          flex: 1,
                          backgroundColor: 'var(--color-background)',
                          color: 'var(--color-text)',
                          border: '1px solid var(--color-border)',
                          padding: '9px 12px',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                      >
                        <ClipboardText size={15} weight="regular" />
                        <span>Auditar / Inspeccionar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          navigate(buildAssetPreviewRoute(selectedAsset));
                        }}
                        style={{
                          flex: 1,
                          backgroundColor: 'var(--color-background)',
                          color: 'var(--color-text)',
                          border: '1px solid var(--color-border)',
                          padding: '9px 12px',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                        title="Ver ficha pública como la ve quien escanea el QR"
                      >
                        <ArrowSquareOut size={15} weight="regular" />
                        <span>Vista Escaneo</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ padding: '3rem 1rem', color: 'var(--color-text-muted)' }}>
                  <QrCode size={42} weight="regular" style={{ margin: '0 auto 12px', opacity: 0.6 }} />
                  <p style={{ fontWeight: 600, fontSize: '0.84rem', margin: 0 }}>
                    Seleccioná un activo de la lista para visualizar, descargar o imprimir su etiqueta QR oficial.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ─── MODAL 1: CREAR / EDITAR ACTIVO ─── */}
        {isModalOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(11, 13, 16, 0.72)',
              zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
          >
            <form
              onSubmit={handleSaveAsset}
              style={{
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                width: '100%',
                maxWidth: '500px',
                padding: '1.25rem',
                boxShadow: 'none',
                maxHeight: '92vh',
                overflowY: 'auto'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '12px',
                  marginBottom: '14px',
                  borderBottom: '1px solid var(--color-border)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-text)'
                    }}
                  >
                    <QrCode size={18} weight="regular" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--color-text)' }}>
                      {editingId ? `Editar Activo (${editingId})` : 'Registrar Nuevo Activo QR'}
                    </h3>
                    <span style={{ fontSize: '0.73rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>
                      Generación automática de etiqueta QR verificable
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    width: '34px',
                    height: '34px',
                    padding: 0,
                    minHeight: 'unset',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '5px'
                    }}
                  >
                    Empresa / Cliente
                  </label>
                  <select
                    value={formData.company || ''}
                    onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.84rem',
                      fontWeight: 600
                    }}
                  >
                    <option value="">— Sin empresa asignada —</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '5px'
                    }}
                  >
                    Nombre o Descripción del Activo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Extintor CO2 5kg - Laboratorio 2"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.85rem',
                      fontWeight: 500
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.7rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'var(--color-text-muted)',
                        marginBottom: '5px'
                      }}
                    >
                      Categoría *
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value as AssetCategory })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        marginBottom: 0,
                        borderRadius: '6px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.84rem',
                        fontWeight: 600
                      }}
                    >
                      <option value="Extintor">Extintor / Matafuego</option>
                      <option value="Tablero Eléctrico">Tablero Eléctrico</option>
                      <option value="Maquinaria">Maquinaria / Autoelevador</option>
                      <option value="EPP / Arnés">EPP / Arnés de Altura</option>
                      <option value="Vehículo">Vehículo / Flota</option>
                    </select>
                  </div>

                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.7rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'var(--color-text-muted)',
                        marginBottom: '5px'
                      }}
                    >
                      Estado Operativo *
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as AssetStatus })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        marginBottom: 0,
                        borderRadius: '6px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.84rem',
                        fontWeight: 600
                      }}
                    >
                      <option value="Operativo">Operativo</option>
                      <option value="Requiere Mantenimiento">Requiere Mantenimiento</option>
                      <option value="Fuera de Servicio">Fuera de Servicio</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '5px'
                    }}
                  >
                    Ubicación Física / Sector *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Nave 3 - Columna D4"
                    value={formData.location || ''}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.85rem',
                      fontWeight: 500
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.7rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'var(--color-text-muted)',
                        marginBottom: '5px'
                      }}
                    >
                      Nº de Serie / Código Interno
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. EQ-9921"
                      value={formData.serialNumber || ''}
                      onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        marginBottom: 0,
                        borderRadius: '6px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.84rem',
                        fontWeight: 500
                      }}
                    />
                  </div>

                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.7rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'var(--color-text-muted)',
                        marginBottom: '5px'
                      }}
                    >
                      Última Inspección
                    </label>
                    <input
                      type="date"
                      value={formData.lastInspection || ''}
                      onChange={(e) => {
                        const nextLast = e.target.value;
                        const freq = formData.inspectionFrequency || 'Trimestral';
                        setFormData({
                          ...formData,
                          lastInspection: nextLast,
                          nextInspection:
                            freq !== 'Personalizada'
                              ? calculateNextInspectionDate(nextLast, freq)
                              : formData.nextInspection
                        });
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        marginBottom: 0,
                        borderRadius: '6px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.84rem',
                        fontWeight: 500
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.7rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'var(--color-text-muted)',
                        marginBottom: '5px'
                      }}
                    >
                      Frecuencia de Inspección
                    </label>
                    <select
                      value={formData.inspectionFrequency || 'Trimestral'}
                      onChange={(e) => {
                        const freq = e.target.value as InspectionFrequency;
                        setFormData({
                          ...formData,
                          inspectionFrequency: freq,
                          nextInspection:
                            freq !== 'Personalizada' && formData.lastInspection
                              ? calculateNextInspectionDate(formData.lastInspection, freq)
                              : formData.nextInspection
                        });
                      }}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        marginBottom: 0,
                        borderRadius: '6px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.84rem',
                        fontWeight: 600
                      }}
                    >
                      {INSPECTION_FREQUENCIES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.7rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'var(--color-text-muted)',
                        marginBottom: '5px'
                      }}
                    >
                      Próxima Inspección
                    </label>
                    <input
                      type="date"
                      value={formData.nextInspection || ''}
                      onChange={(e) => setFormData({ ...formData, nextInspection: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        marginBottom: 0,
                        borderRadius: '6px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.84rem',
                        fontWeight: 500
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '5px'
                    }}
                  >
                    Observaciones Técnicas / Notas de Inspección
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ej. Presión normal, precinto intacto, próximo control mensual..."
                    value={formData.notes || ''}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.84rem',
                      fontWeight: 500
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '8px',
                  marginTop: '18px',
                  paddingTop: '12px',
                  borderTop: '1px solid var(--color-border)'
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    padding: '9px 16px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    padding: '9px 18px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  {editingId ? 'Guardar Cambios' : 'Guardar y Generar QR'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ─── MODAL 2: AUDITORÍA / INSPECCIÓN RÁPIDA EN TERRENO ─── */}
        {inspectingAsset && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(11, 13, 16, 0.72)',
              zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
          >
            <form
              onSubmit={handleConfirmInspection}
              style={{
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                width: '100%',
                maxWidth: '460px',
                padding: '1.25rem',
                boxShadow: 'none'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '12px',
                  marginBottom: '14px',
                  borderBottom: '1px solid var(--color-border)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-text)'
                    }}
                  >
                    <ClipboardText size={18} weight="regular" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--color-text)' }}>
                      Inspección en Terreno — {inspectingAsset.id}
                    </h3>
                    <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      {inspectingAsset.name}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingAsset(null)}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    width: '34px',
                    height: '34px',
                    padding: 0,
                    minHeight: 'unset',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '6px'
                    }}
                  >
                    Resultado de la Inspección Visual *
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          value: 'Operativo',
                          label: 'Operativo — Apto para uso inmediato',
                          dot: '#16A34A',
                          bg: 'rgba(22, 163, 74, 0.1)',
                          border: '#16A34A'
                        },
                        {
                          value: 'Requiere Mantenimiento',
                          label: 'Requiere Mantenimiento — Con observación',
                          dot: '#F59E0B',
                          bg: 'rgba(245, 158, 11, 0.12)',
                          border: '#D97706'
                        },
                        {
                          value: 'Fuera de Servicio',
                          label: 'Fuera de Servicio — Bloqueado / No usar',
                          dot: '#DC2626',
                          bg: 'rgba(220, 38, 38, 0.1)',
                          border: '#DC2626'
                        }
                      ] as const
                    ).map((opt) => {
                      const active = inspectionStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setInspectionStatus(opt.value)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '9px 12px',
                            borderRadius: '6px',
                            background: active ? opt.bg : 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: active ? `1.5px solid ${opt.border}` : '1px solid var(--color-border)',
                            fontWeight: active ? 700 : 500,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            boxShadow: 'none',
                            marginBottom: 0
                          }}
                        >
                          <span
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              backgroundColor: opt.dot,
                              flexShrink: 0
                            }}
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '5px'
                    }}
                  >
                    Inspector / Responsable H&amp;S
                  </label>
                  <input
                    type="text"
                    value={inspectionInspector}
                    onChange={(e) => setInspectionInspector(e.target.value)}
                    placeholder="Ej. Lic. Higiene y Seguridad"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.84rem',
                      fontWeight: 500
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.7rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: 'var(--color-text-muted)',
                      marginBottom: '5px'
                    }}
                  >
                    Observaciones de Auditoría
                  </label>
                  <textarea
                    rows={3}
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="Detalle el estado físico, hallazgos o acciones correctivas..."
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.84rem',
                      fontWeight: 500
                    }}
                  />
                </div>

                {inspectionStatus !== 'Operativo' && (
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '9px 12px',
                      borderRadius: '6px',
                      background: 'rgba(220, 38, 38, 0.08)',
                      border: '1px solid rgba(220, 38, 38, 0.3)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      color: '#DC2626',
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={createCapaOnInspect}
                      onChange={(e) => setCreateCapaOnInspect(e.target.checked)}
                    />
                    <span>Crear acción correctiva CAPA automáticamente al guardar</span>
                  </label>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '8px',
                  marginTop: '16px',
                  paddingTop: '12px',
                  borderTop: '1px solid var(--color-border)'
                }}
              >
                <button
                  type="button"
                  onClick={() => setInspectingAsset(null)}
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    padding: '9px 14px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    padding: '9px 18px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  Confirmar Inspección Hoy
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ─── MODAL 3: ESCÁNER DE CÓDIGO QR EN VIVO (CÁMARA + FOTO + MANUAL) ─── */}
        {isScannerOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(11, 13, 16, 0.76)',
              zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
          >
            <div
              style={{
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                width: '100%',
                maxWidth: '480px',
                padding: '1.25rem',
                boxShadow: 'none',
                maxHeight: '92vh',
                overflowY: 'auto'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '12px',
                  marginBottom: '14px',
                  borderBottom: '1px solid var(--color-border)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-text)'
                    }}
                  >
                    <Scan size={18} weight="regular" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--color-text)' }}>
                      Escáner Óptico QR de Activos
                    </h3>
                    <span style={{ fontSize: '0.73rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>
                      Apuntá al código QR del equipo o subí una captura
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopLiveScanner();
                    setIsScannerOpen(false);
                  }}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    width: '34px',
                    height: '34px',
                    padding: 0,
                    minHeight: 'unset',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              {/* Contenedor oculto para escaneo por archivo */}
              <div id="asset-file-qr-reader" style={{ display: 'none' }} />

              {/* Visor de Cámara en Vivo */}
              {isCameraRunning ? (
                <div style={{ marginBottom: '16px', textAlign: 'center' }}>
                  <div
                    id="asset-live-qr-reader"
                    style={{
                      width: '100%',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      border: '1.5px solid #F59E0B',
                      background: '#000000',
                      minHeight: '260px'
                    }}
                  />
                  <button
                    type="button"
                    onClick={stopLiveScanner}
                    style={{
                      marginTop: '10px',
                      backgroundColor: 'rgba(220, 38, 38, 0.1)',
                      color: '#DC2626',
                      border: '1px solid rgba(220, 38, 38, 0.35)',
                      padding: '8px 16px',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    Detener Cámara
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <button
                    type="button"
                    onClick={startLiveScanner}
                    style={{
                      background: '#F59E0B',
                      color: '#0B0D10',
                      border: '1px solid #D97706',
                      padding: '14px 16px',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    <Camera size={22} weight="bold" />
                    <span>Abrir Cámara QR</span>
                  </button>

                  <label
                    style={{
                      background: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      padding: '14px 16px',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                      boxShadow: 'none',
                      margin: 0,
                      textAlign: 'center'
                    }}
                  >
                    <UploadSimple size={22} weight="regular" />
                    <span>Subir Foto de QR</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleScanImageFile}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              )}

              {/* Búsqueda rápida por Código de Activo o Serie */}
              <div
                style={{
                  paddingTop: '12px',
                  borderTop: '1px solid var(--color-border)'
                }}
              >
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.7rem',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                    color: 'var(--color-text-muted)',
                    marginBottom: '6px'
                  }}
                >
                  O ingresá el Código ID / Nº de Serie manualmente:
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    value={manualCodeInput}
                    onChange={(e) => setManualCodeInput(e.target.value)}
                    placeholder="Ej. AST-1001 o EQ-88392"
                    style={{
                      flex: 1,
                      padding: '9px 12px',
                      marginBottom: 0,
                      borderRadius: '6px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.84rem',
                      fontWeight: 600
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleDecodedQR(manualCodeInput)}
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      padding: '9px 14px',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0,
                      flexShrink: 0
                    }}
                  >
                    Buscar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {deleteTarget && (
          <ConfirmModal
            isOpen={true}
            onClose={() => setDeleteTarget(null)}
            onConfirm={confirmDeleteAsset}
            title="¿Eliminar activo del inventario QR?"
            message={`Se eliminará "${deleteTarget.name}" (${deleteTarget.id}). Esta acción no se puede deshacer.`}
          />
        )}
      </div>
    </AnimatedPage>
  );
}
