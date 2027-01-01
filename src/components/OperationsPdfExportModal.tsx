import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Download,
  CheckCircle2,
  CreditCard,
  FileText,
  Upload,
  Pencil,
  Eraser,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import CompanyLogo from './CompanyLogo';
import SignatureCanvas from './SignatureCanvas';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import {
  TankHydroCertification,
  CisternPinCertification,
  RiggingGearItem,
  HydroDriverCredential,
  CalibrationEquipmentItem,
  RIGGING_TYPE_LABELS,
  INSTRUMENT_TYPE_LABELS,
  computeExpiryStatus,
  computeCisternStatus,
  formatOpsArgDate,
  buildDriverAuthorizedEquipment,
  ExpiryStatus,
} from '../data/operationsControlData';

type SignerSource = 'profile' | 'draw' | 'upload' | 'blank';

interface SignerConfig {
  enabled: boolean;
  source: SignerSource;
  name: string;
  imageUrl: string | null;
}

export interface OperationsPdfExportModalProps {
  mode: 'carnet' | 'report' | null;
  onClose: () => void;
  companyName: string;
  companyCuit: string;
  sgcHeader: {
    sgcCode: string;
    sgcProcedure: string;
    sgcRevision: string;
    sgcValidityDate: string;
  };
  driver?: HydroDriverCredential | null;
  tanksAndHydros: TankHydroCertification[];
  cisterns: CisternPinCertification[];
  riggingGear: RiggingGearItem[];
  drivers: HydroDriverCredential[];
  instruments: CalibrationEquipmentItem[];
}

function cleanDemoText(val?: string): string {
  if (!val) return '';
  return val
    .replace(/dato ficticio[^.]*\.?/gi, '')
    .replace(/\(dato ficticio[^)]*\)/gi, '')
    .replace(/\bHyS\b/g, 'HYS')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function slugifyFilePart(val?: string, fallback = 'General'): string {
  const s = String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return s || fallback;
}

function statusBadgeStyle(status: ExpiryStatus): { label: string; bg: string; color: string; border: string } {
  if (status === 'baja') {
    return { label: 'BAJA / F. SERV.', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  }
  if (status === 'pendiente') {
    return { label: 'PENDIENTE', bg: '#fef3c7', color: '#92400e', border: '#fcd34d' };
  }
  if (status === 'vencido') {
    return { label: 'VENCIDO', bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' };
  }
  if (status === 'por_vencer') {
    return { label: 'POR VENCER', bg: '#ffedd5', color: '#c2410c', border: '#fdba74' };
  }
  return { label: 'VIGENTE', bg: '#dcfce7', color: '#15803d', border: '#86efac' };
}

function splitBrandAndModel(t: TankHydroCertification): { brand: string; model: string } {
  const brand = String(t.brand || '').trim();
  const model = String(t.model || '').trim();
  if (brand || model) return { brand: brand || '—', model: model || '—' };
  const combined = String(t.brandModel || '').trim();
  if (!combined) return { brand: '—', model: '—' };
  const parts = combined.split(/\s+/);
  if (parts.length >= 2) {
    return { brand: parts[0], model: parts.slice(1).join(' ') };
  }
  return { brand: combined, model: '—' };
}

const PROD_BASE_URL = (import.meta as any).env?.VITE_PUBLIC_APP_URL || 'https://asistentehs.com';

export default function OperationsPdfExportModal({
  mode,
  onClose,
  companyName,
  companyCuit,
  sgcHeader,
  driver,
  tanksAndHydros,
  cisterns,
  riggingGear,
  drivers,
  instruments,
}: OperationsPdfExportModalProps): React.ReactElement | null {
  const [proInfo, setProInfo] = useState(() => getSavedProfessionalData());
  const [isDownloading, setIsDownloading] = useState(false);
  const [activeSignerEditor, setActiveSignerEditor] = useState<'pro' | 'second' | 'third' | null>(null);

  const [proSigner, setProSigner] = useState<SignerConfig>({
    enabled: true,
    source: 'profile',
    name: '',
    imageUrl: null,
  });

  const [secondSigner, setSecondSigner] = useState<SignerConfig>({
    enabled: true,
    source: 'blank',
    name: '',
    imageUrl: null,
  });

  const [thirdSigner, setThirdSigner] = useState<SignerConfig>({
    enabled: false,
    source: 'blank',
    name: '',
    imageUrl: null,
  });

  useEffect(() => {
    if (!mode) return;
    const savedPro = getSavedProfessionalData();
    setProInfo(savedPro);
    setProSigner({
      enabled: true,
      source: savedPro.signature ? 'profile' : 'blank',
      name: savedPro.name || '',
      imageUrl: savedPro.signature || null,
    });
    setSecondSigner({
      enabled: true,
      source: 'blank',
      name: mode === 'carnet' ? driver?.fullName || '' : '',
      imageUrl: null,
    });
    setThirdSigner({
      enabled: false,
      source: 'blank',
      name: '',
      imageUrl: null,
    });
    setActiveSignerEditor(null);
  }, [mode, driver]);

  if (!mode) return null;
  if (mode === 'carnet' && !driver) return null;

  const isCarnet = mode === 'carnet';
  const printElementId = isCarnet ? 'ops-carnet-print-root' : 'ops-report-print-root';

  const handleUploadImage = (
    file: File | undefined,
    setter: React.Dispatch<React.SetStateAction<SignerConfig>>
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setter((prev) => ({
        ...prev,
        source: 'upload',
        imageUrl: typeof reader.result === 'string' ? reader.result : null,
      }));
    };
    reader.readAsDataURL(file);
  };

  const todayArg = formatOpsArgDate(new Date());
  const todayFile = todayArg.replace(/\//g, '-');

  const fileBaseName = isCarnet
    ? `Carnet_Operador_${String(driver?.dni || 'SN').replace(/[^0-9]/g, '') || 'SN'}_${slugifyFilePart(
        driver?.fullName?.split(/\s+/)[0] || driver?.fullName,
        'Operador'
      )}`
    : `Tablero_Control_Flota_Izaje_${slugifyFilePart(companyName, 'Empresa')}_${todayFile}`;

  const handlePrint = async () => {
    try {
      await printElementAsDocument(printElementId, fileBaseName, false);
    } catch (e) {
      console.error(e);
      toast.error('No se pudo abrir la impresión. Probá con Descargar PDF.');
    }
  };

  const handleDownloadPdf = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const blob = await generatePdfBlob(printElementId);
      if (!blob) {
        toast.error('No se pudo generar el PDF. Probá con Imprimir / Guardar PDF.');
        return;
      }
      await deliverPdfBlob(blob, `${fileBaseName}.pdf`);
      toast.success('PDF descargado correctamente.');
    } catch (e) {
      console.error(e);
      toast.error('Error al generar el PDF.');
    } finally {
      setIsDownloading(false);
    }
  };

  // Solo hidrogrúas reales para Tabla 1 (nunca cisternas)
  const hydroOnlyList = tanksAndHydros.filter((t) => t.assetCategory === 'hidrogrua');

  // Resumen semáforo del reporte integral
  const allStatuses: ExpiryStatus[] = [
    ...hydroOnlyList.map(
      (t) => computeExpiryStatus([t.expiryDate], 30, t.operationalState === 'fuera_de_servicio').status
    ),
    ...cisterns.map((c) => computeCisternStatus(c).status),
    ...drivers.map((d) => computeExpiryStatus([d.hydroExpiryDate], 30, !!d.suspended).status),
    ...instruments.map((ins) => computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService).status),
    ...riggingGear.map(
      (r) => computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte').status
    ),
  ];
  const countValid = allStatuses.filter((s) => s === 'vigente').length;
  const countWarn = allStatuses.filter((s) => s === 'por_vencer').length;
  const countPending = allStatuses.filter((s) => s === 'pendiente').length;
  const countExp = allStatuses.filter((s) => s === 'vencido').length;

  // Etiquetas de los 3 firmantes según el modo
  const signerLabels = isCarnet
    ? {
        pro: 'Profesional HYS Habilitante',
        second: 'Firma del Chofer / Operador',
        third: 'Responsable de Operaciones / Empleador',
      }
    : {
        pro: 'Profesional HYS',
        second: 'Jefe de Operaciones / Base',
        third: 'Responsable de Empresa / Cliente',
      };

  const renderSignerEditorPanel = (
    key: 'pro' | 'second' | 'third',
    label: string,
    cfg: SignerConfig,
    setter: React.Dispatch<React.SetStateAction<SignerConfig>>,
    isProSigner: boolean
  ) => (
    <div
      key={key}
      className="p-3 rounded-lg border border-slate-700 bg-[#11151B] space-y-2.5 text-xs text-slate-200"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-bold text-amber-400 uppercase text-[11px]">{label}</span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {isProSigner && proInfo.signature && (
            <button
              type="button"
              onClick={() =>
                setter((prev) => ({
                  ...prev,
                  source: 'profile',
                  imageUrl: proInfo.signature || null,
                }))
              }
              className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                cfg.source === 'profile'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              Perfil Guardado
            </button>
          )}
          <button
            type="button"
            onClick={() => setter((prev) => ({ ...prev, source: 'draw' }))}
            className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
              cfg.source === 'draw'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <Pencil size={11} /> Dibujar
          </button>
          <label
            className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
              cfg.source === 'upload'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <Upload size={11} /> Subir PNG/JPG
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => handleUploadImage(e.target.files?.[0], setter)}
            />
          </label>
          <button
            type="button"
            onClick={() => setter((prev) => ({ ...prev, source: 'blank', imageUrl: null }))}
            className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
              cfg.source === 'blank'
                ? 'bg-slate-600 text-white border-slate-500'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <Eraser size={11} /> En blanco
          </button>
        </div>
      </div>

      {!isProSigner && (
        <div>
          <input
            type="text"
            value={cfg.name}
            onChange={(e) => setter((prev) => ({ ...prev, name: e.target.value }))}
            placeholder={`Nombre / Aclaración (${label})`}
            className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-amber-500"
          />
        </div>
      )}

      {cfg.source === 'draw' && (
        <div className="bg-white rounded-md p-2 text-slate-900">
          <SignatureCanvas
            label=""
            initialImage={cfg.imageUrl || undefined}
            onSave={(sig) => setter((prev) => ({ ...prev, imageUrl: sig || null }))}
          />
        </div>
      )}

      {cfg.source === 'upload' && cfg.imageUrl && (
        <div className="flex items-center gap-3 p-2 rounded bg-white">
          <img src={cfg.imageUrl} alt="Firma cargada" className="h-10 object-contain" />
          <span className="text-[11px] font-semibold text-slate-700">Imagen de firma cargada</span>
        </div>
      )}
    </div>
  );

  // Datos específicos del Carnet
  const driverExpiry = driver
    ? computeExpiryStatus(
        [driver.hydroExpiryDate, driver.lintiExpiryDate, driver.defensiveDrivingExpiry, driver.medicalFitExpiry].filter(
          Boolean
        ),
        30,
        !!driver.suspended
      )
    : null;
  const driverScopeList = driver ? buildDriverAuthorizedEquipment(driver) : [];
  const driverQrUrl = driver
    ? `${PROD_BASE_URL}/v/op/${encodeURIComponent(driver.credentialNumber || driver.id)}`
    : `${PROD_BASE_URL}/verify`;
  const reportQrUrl = `${PROD_BASE_URL}/verify?id=${encodeURIComponent(sgcHeader.sgcCode || 'HHPG-02-01')}`;

  // Firmantes activos para el Carnet
  const activeCarnetSigners: Array<{
    key: string;
    role: string;
    name: string;
    sub?: string;
    imageUrl: string | null;
    isPro?: boolean;
  }> = [];
  if (secondSigner.enabled) {
    activeCarnetSigners.push({
      key: 'driver',
      role: 'CHOFER / OPERADOR',
      name: (secondSigner.name || driver?.fullName || 'Firma y Aclaración').toUpperCase(),
      imageUrl: secondSigner.source === 'blank' ? null : secondSigner.imageUrl,
    });
  }
  if (proSigner.enabled) {
    activeCarnetSigners.push({
      key: 'pro',
      role: (proInfo.profession || 'PROFESIONAL HYS').toUpperCase(),
      name: (proInfo.name || 'Profesional Habilitante').toUpperCase(),
      sub: proInfo.license
        ? `MAT. N° ${proInfo.license.replace(/mat(ricula)?[:.°nN\s]*/i, '').trim()}`
        : undefined,
      imageUrl: proSigner.source === 'blank' ? null : proSigner.imageUrl,
      isPro: true,
    });
  }
  if (thirdSigner.enabled) {
    activeCarnetSigners.push({
      key: 'ops',
      role: 'OPERACIONES / EMPLEADOR',
      name: (thirdSigner.name || 'Firma y Aclaración').toUpperCase(),
      imageUrl: thirdSigner.source === 'blank' ? null : thirdSigner.imageUrl,
    });
  }

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-xs">
      <div className="relative w-full max-w-[1160px] h-[94dvh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-xl shadow-2xl overflow-hidden">
        {/* Cabecera del Modal */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#232830] bg-[#11151B] gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] shrink-0">
              {isCarnet ? <CreditCard size={18} /> : <FileText size={18} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white m-0 truncate">
                {isCarnet
                  ? `Carnet / Credencial de Operador · ${driver?.fullName}`
                  : 'Reporte PDF Integral · Hidrogrúas, Cisternas, Izaje y Calibraciones'}
              </h2>
              <p className="text-[11px] font-mono text-slate-400 m-0 truncate">
                Configurá las firmas antes de exportar · Vista previa en vivo
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1E242C] hover:border-[#F59E0B] border border-[#2E3642] disabled:opacity-60 rounded-md cursor-pointer"
            >
              <Download size={14} /> {isDownloading ? 'Generando...' : 'Descargar PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md cursor-pointer"
            >
              <Printer size={14} /> Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="p-1.5 text-slate-400 hover:text-white bg-transparent border border-transparent hover:border-[#2E3642] rounded-md cursor-pointer"
              title="Cerrar"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Barra Compacta de Configuración de Firmas */}
        <div className="px-4 py-3 border-b border-[#232830] bg-[#141921] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <UserCheck size={14} className="text-amber-400" />
              Firmas incluidas en el PDF (tocá para activar/configurar):
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { id: 'pro', label: signerLabels.pro, cfg: proSigner, setter: setProSigner },
                  { id: 'second', label: signerLabels.second, cfg: secondSigner, setter: setSecondSigner },
                  { id: 'third', label: signerLabels.third, cfg: thirdSigner, setter: setThirdSigner },
                ] as const
              ).map((item) => (
                <div key={item.id} className="inline-flex items-center rounded-md overflow-hidden border border-slate-700">
                  <button
                    type="button"
                    onClick={() =>
                      item.setter((prev) => ({ ...prev, enabled: !prev.enabled }))
                    }
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold cursor-pointer border-none ${
                      item.cfg.enabled
                        ? 'bg-[#F59E0B] text-[#0B0D10]'
                        : 'bg-[#1E242C] text-slate-400'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>{item.label}</span>
                  </button>
                  {item.cfg.enabled && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveSignerEditor((cur) => (cur === item.id ? null : item.id))
                      }
                      style={{ boxShadow: 'none', marginBottom: 0 }}
                      className={`px-2 py-1 text-[10px] font-mono font-bold cursor-pointer border-l border-slate-700 ${
                        activeSignerEditor === item.id
                          ? 'bg-slate-200 text-slate-900'
                          : 'bg-[#11151B] text-amber-400 hover:bg-slate-800'
                      }`}
                      title="Configurar origen de firma"
                    >
                      {activeSignerEditor === item.id ? 'Ocultar' : 'Firmar ▾'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {activeSignerEditor === 'pro' &&
            proSigner.enabled &&
            renderSignerEditorPanel('pro', signerLabels.pro, proSigner, setProSigner, true)}
          {activeSignerEditor === 'second' &&
            secondSigner.enabled &&
            renderSignerEditorPanel('second', signerLabels.second, secondSigner, setSecondSigner, false)}
          {activeSignerEditor === 'third' &&
            thirdSigner.enabled &&
            renderSignerEditorPanel('third', signerLabels.third, thirdSigner, setThirdSigner, false)}
        </div>

        {/* Vista Previa en Vivo */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-800/70">
          {isCarnet && driver ? (
            /* ─── PDF 1: CARNET / CREDENCIAL DE OPERADOR (FRENTE Y DORSO CR80) ─── */
            <div className="mx-auto w-fit bg-white rounded-lg shadow-2xl border border-slate-300">
              <div
                id={printElementId}
                className="pdf-container print-area ops-carnet-root bg-white text-slate-900 font-sans"
                style={{ width: '210mm', padding: '12mm 14mm', boxSizing: 'border-box' }}
              >
                <style>{`
                  @media print {
                    @page { size: A4 portrait; margin: 0; }
                    html, body {
                      margin: 0 !important;
                      padding: 0 !important;
                      background: #ffffff !important;
                      -webkit-print-color-adjust: exact !important;
                      print-color-adjust: exact !important;
                    }
                    #${printElementId}.ops-carnet-root {
                      width: 210mm !important;
                      padding: 12mm 14mm !important;
                      margin: 0 !important;
                      box-sizing: border-box !important;
                      -webkit-print-color-adjust: exact !important;
                      print-color-adjust: exact !important;
                    }
                  }
                `}</style>

                <div className="text-center mb-4 pb-2 border-b border-slate-200">
                  <div className="text-[9pt] font-black uppercase tracking-wider text-slate-800">
                    CREDENCIAL HABILITANTE DE OPERADOR — LISTA PARA RECORTAR Y PLASTIFICAR (FORMATO CR80)
                  </div>
                  <div className="text-[7pt] text-slate-500">
                    {companyName || 'Empresa Cliente'}
                    {companyCuit ? ` · CUIT: ${companyCuit}` : ''} · Emitido: {todayArg}
                  </div>
                </div>

                <div className="flex flex-col items-center gap-6">
                  {/* FRENTE CR80 */}
                  <div className="p-2 border border-dashed border-slate-400 rounded">
                    <div className="text-[6pt] font-mono font-bold uppercase text-slate-400 mb-1 text-center">
                      FRENTE · 85,6 mm × 54 mm
                    </div>
                    <div
                      style={{
                        width: '85.6mm',
                        minHeight: '54mm',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '3mm',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      {/* Header Frente */}
                      <div
                        style={{
                          backgroundColor: '#0f172a',
                          borderBottom: '2px solid #f59e0b',
                          padding: '2.2mm 3mm',
                          textAlign: 'center',
                          color: '#ffffff',
                        }}
                      >
                        <div style={{ fontSize: '6.8pt', fontWeight: 900, letterSpacing: '0.03em', lineHeight: 1.15 }}>
                          CREDENCIAL DE OPERADOR DE HIDROGRÚA Y CARGAS
                        </div>
                        <div style={{ fontSize: '5pt', color: '#cbd5e1', marginTop: '0.5mm' }}>
                          ASME B30.22 · LEY 19.587 · LEY 24.449 / RES. ST 195/97
                        </div>
                      </div>

                      {/* Cuerpo Frente */}
                      <div style={{ padding: '2mm 3mm', display: 'flex', gap: '2.5mm', alignItems: 'flex-start' }}>
                        <div
                          style={{
                            width: '16mm',
                            height: '20mm',
                            backgroundColor: '#e2e8f0',
                            border: '1px solid #cbd5e1',
                            borderRadius: '1.5mm',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            textAlign: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <ShieldCheck size={14} color="#64748b" />
                          <span style={{ fontSize: '4.5pt', fontWeight: 800, color: '#475569', marginTop: '1mm' }}>
                            OPERADOR
                            <br />
                            HABILITADO
                          </span>
                        </div>

                        <div style={{ flex: 1, minWidth: 0, fontSize: '5.2pt', lineHeight: 1.28, color: '#0f172a' }}>
                          <div style={{ fontSize: '7pt', fontWeight: 900, textTransform: 'uppercase', marginBottom: '0.6mm' }}>
                            {driver.fullName}
                          </div>
                          <div>
                            <strong>DNI:</strong> {driver.dni || '—'} · <strong>CUIL:</strong> {driver.cuil || '—'} ·{' '}
                            <strong>Grupo:</strong> {driver.bloodType || '—'}
                          </div>
                          <div>
                            <strong>Credencial N°:</strong> {driver.credentialNumber || '—'} ·{' '}
                            <strong>Unidad:</strong> {driver.assignedVehiclePlate || '—'}
                          </div>
                          <div style={{ wordBreak: 'break-word' }}>
                            <strong>Empresa:</strong> {companyName || '—'}
                            {companyCuit ? ` (CUIT ${companyCuit})` : ''}
                          </div>
                          <div style={{ wordBreak: 'break-word' }}>
                            <strong>Cert. Hidrogrúa:</strong> {driver.hydroCertEntity || '—'}
                            {driver.hydroCertNumber ? ` (${driver.hydroCertNumber})` : ''}
                          </div>
                        </div>
                      </div>

                      {/* Barra de Estado + Vencimientos */}
                      <div style={{ padding: '0 3mm 2mm 3mm' }}>
                        {driverExpiry && (
                          <div
                            style={{
                              backgroundColor: statusBadgeStyle(driverExpiry.status).bg,
                              border: `1px solid ${statusBadgeStyle(driverExpiry.status).border}`,
                              color: statusBadgeStyle(driverExpiry.status).color,
                              borderRadius: '1.2mm',
                              padding: '1mm 2mm',
                              textAlign: 'center',
                              fontSize: '5.2pt',
                              fontWeight: 900,
                              marginBottom: '1.5mm',
                            }}
                          >
                            ESTADO: {statusBadgeStyle(driverExpiry.status).label} · PRÓX. VTO:{' '}
                            {formatOpsArgDate(driverExpiry.earliestDate, 'Sin fecha')}
                          </div>
                        )}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                            gap: '1mm',
                            fontSize: '4.5pt',
                            textAlign: 'center',
                            backgroundColor: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '1mm',
                            padding: '1mm 0.5mm',
                          }}
                        >
                          <div>
                            <div style={{ color: '#64748b', fontWeight: 700 }}>Hidrogrúa</div>
                            <div style={{ fontWeight: 900, fontFamily: 'monospace' }}>
                              {formatOpsArgDate(driver.hydroExpiryDate)}
                            </div>
                          </div>
                          <div>
                            <div style={{ color: '#64748b', fontWeight: 700 }}>LINTI</div>
                            <div style={{ fontWeight: 900, fontFamily: 'monospace' }}>
                              {formatOpsArgDate(driver.lintiExpiryDate)}
                            </div>
                          </div>
                          <div>
                            <div style={{ color: '#64748b', fontWeight: 700 }}>Man. Def.</div>
                            <div style={{ fontWeight: 900, fontFamily: 'monospace' }}>
                              {formatOpsArgDate(driver.defensiveDrivingExpiry)}
                            </div>
                          </div>
                          <div>
                            <div style={{ color: '#64748b', fontWeight: 700 }}>Apto Méd.</div>
                            <div style={{ fontWeight: 900, fontFamily: 'monospace' }}>
                              {formatOpsArgDate(driver.medicalFitExpiry)}
                            </div>
                          </div>
                        </div>
                        <div
                          style={{
                            fontSize: '4.2pt',
                            color: '#64748b',
                            textAlign: 'center',
                            marginTop: '1mm',
                            fontStyle: 'italic',
                          }}
                        >
                          Emergencias: {driver.emergencyContact || '—'} · Portación obligatoria en camión e ingreso a yacimiento.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* DORSO CR80 */}
                  <div className="p-2 border border-dashed border-slate-400 rounded">
                    <div className="text-[6pt] font-mono font-bold uppercase text-slate-400 mb-1 text-center">
                      DORSO · 85,6 mm × 54 mm
                    </div>
                    <div
                      style={{
                        width: '85.6mm',
                        minHeight: '54mm',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '3mm',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div
                        style={{
                          backgroundColor: '#0f172a',
                          padding: '1.8mm 3mm',
                          textAlign: 'center',
                          color: '#ffffff',
                          fontSize: '5.8pt',
                          fontWeight: 900,
                          letterSpacing: '0.03em',
                        }}
                      >
                        ALCANCE DE HABILITACIÓN Y REGLAS CRÍTICAS DE OPERACIÓN
                      </div>

                      <div style={{ padding: '2mm 3mm', display: 'flex', gap: '2.5mm', alignItems: 'flex-start' }}>
                        <div style={{ flex: 1, minWidth: 0, fontSize: '4.8pt', lineHeight: 1.3 }}>
                          <div style={{ fontWeight: 900, color: '#0f172a', marginBottom: '0.5mm' }}>
                            Equipos y Cargas Autorizadas:
                          </div>
                          {driverScopeList.length > 0 ? (
                            <ul style={{ margin: '0 0 1.5mm 0', paddingLeft: '3mm' }}>
                              {driverScopeList.map((eq, idx) => (
                                <li key={idx} style={{ fontWeight: 600, color: '#1e293b' }}>
                                  {eq}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <div style={{ color: '#b45309', fontWeight: 700, marginBottom: '1.5mm' }}>
                              Sin alcances específicos asignados en ficha.
                            </div>
                          )}

                          <div style={{ fontWeight: 900, color: '#0f172a', marginBottom: '0.4mm' }}>
                            Reglas de Oro:
                          </div>
                          <div style={{ fontSize: '4.4pt', color: '#334155' }}>
                            1. Prohibido izar con viento &gt; 35 km/h o sin extender al 100% los estabilizadores sobre tacos.
                            <br />
                            2. Verificar eslingas/grilletes certificados, arrestallamas, PAT y trincado de carga.
                          </div>
                        </div>

                        {/* QR Liviano de Validación */}
                        <div
                          style={{
                            flexShrink: 0,
                            backgroundColor: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '1.5mm',
                            padding: '1.2mm',
                            textAlign: 'center',
                          }}
                        >
                          <QRCodeSVG value={driverQrUrl} size={46} level="M" includeMargin={false} />
                          <div style={{ fontSize: '3.8pt', fontWeight: 800, color: '#475569', marginTop: '0.6mm' }}>
                            VALIDAR VIGENCIA
                          </div>
                        </div>
                      </div>

                      {/* Bloque de Firmas Seleccionadas */}
                      <div style={{ padding: '0 3mm 1.5mm 3mm' }}>
                        {activeCarnetSigners.length > 0 && (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: `repeat(${activeCarnetSigners.length}, minmax(0, 1fr))`,
                              gap: '2mm',
                              alignItems: 'end',
                              marginBottom: '1.2mm',
                            }}
                          >
                            {activeCarnetSigners.map((sig) => (
                              <div key={sig.key} style={{ textAlign: 'center' }}>
                                <div
                                  style={{
                                    height: '8mm',
                                    display: 'flex',
                                    alignItems: 'flex-end',
                                    justifyContent: 'center',
                                    borderBottom: '0.6px solid #94a3b8',
                                    marginBottom: '0.7mm',
                                  }}
                                >
                                  {sig.imageUrl && (
                                    <img
                                      src={sig.imageUrl}
                                      alt={sig.role}
                                      style={{ maxHeight: '7.5mm', maxWidth: '100%', objectFit: 'contain' }}
                                    />
                                  )}
                                </div>
                                <div
                                  style={{
                                    fontSize: '4.1pt',
                                    fontWeight: 900,
                                    color: sig.isPro ? '#065f46' : '#0f172a',
                                    lineHeight: 1.15,
                                  }}
                                >
                                  {sig.name}
                                </div>
                                <div style={{ fontSize: '3.7pt', fontWeight: 700, color: '#475569', lineHeight: 1.15 }}>
                                  {sig.role}
                                </div>
                                {sig.sub && (
                                  <div style={{ fontSize: '3.8pt', fontWeight: 900, color: '#15803d', fontFamily: 'monospace' }}>
                                    {sig.sub}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        <div
                          style={{
                            borderTop: '0.5px solid #cbd5e1',
                            paddingTop: '0.8mm',
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '3.9pt',
                            color: '#64748b',
                          }}
                        >
                          <span>
                            <strong>{companyName || 'Empresa Cliente'}</strong>
                            {companyCuit ? ` · CUIT: ${companyCuit}` : ''}
                          </span>
                          <span>Plataforma Asistente HYS</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ─── PDF 2: REPORTE INTEGRAL DEL TABLERO (A4 LANDSCAPE) ─── */
            <div className="mx-auto w-fit bg-white rounded-lg shadow-2xl border border-slate-300">
              <div
                id={printElementId}
                className="pdf-container print-area ops-report-root bg-white text-slate-900 font-sans"
                style={{ width: '297mm', padding: '8mm 10mm', boxSizing: 'border-box', fontSize: '7.5pt' }}
              >
                <style>{`
                  @media print {
                    @page { size: A4 landscape; margin: 0; }
                    html, body {
                      margin: 0 !important;
                      padding: 0 !important;
                      background: #ffffff !important;
                      -webkit-print-color-adjust: exact !important;
                      print-color-adjust: exact !important;
                    }
                    #${printElementId}.ops-report-root {
                      width: 297mm !important;
                      padding: 8mm 10mm !important;
                      margin: 0 !important;
                      box-sizing: border-box !important;
                      -webkit-print-color-adjust: exact !important;
                      print-color-adjust: exact !important;
                    }
                    .ops-table tr { break-inside: avoid !important; page-break-inside: avoid !important; }
                  }
                `}</style>

                {/* Encabezado Institucional Unificado */}
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    marginBottom: '6px',
                    border: '1.5px solid #0f172a',
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        rowSpan={2}
                        style={{ width: '14%', border: '1px solid #94a3b8', padding: '5px', textAlign: 'center' }}
                      >
                        <CompanyLogo
                          style={{ maxHeight: '32px', maxWidth: '95px', objectFit: 'contain', margin: '0 auto' }}
                        />
                        <div style={{ fontSize: '5.5pt', fontWeight: 900, color: '#475569', marginTop: '2px' }}>
                          ASISTENTE HYS
                        </div>
                      </td>
                      <td
                        rowSpan={2}
                        style={{
                          width: '56%',
                          border: '1px solid #94a3b8',
                          padding: '5px 10px',
                          backgroundColor: '#f8fafc',
                        }}
                      >
                        <div style={{ fontSize: '6pt', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
                          {companyName || 'Empresa Cliente'}
                          {companyCuit ? ` · CUIT: ${companyCuit}` : ''} · {sgcHeader.sgcProcedure}
                        </div>
                        <div style={{ fontSize: '11pt', fontWeight: 900, color: '#0f172a', marginTop: '1px' }}>
                          TABLERO DE CONTROL TÉCNICO: HIDROGRÚAS, CISTERNAS, IZAJE Y CALIBRACIONES
                        </div>
                        <div style={{ fontSize: '6.3pt', color: '#475569', marginTop: '1px' }}>
                          Ley N° 19.587 · Ley N° 24.449 · Decreto 779/95 (Anexo S) · Normas ASME B30
                        </div>
                      </td>
                      <td style={{ width: '15%', border: '1px solid #94a3b8', padding: '3px 6px' }}>
                        <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                          CÓDIGO SGC
                        </span>
                        <strong style={{ fontFamily: 'monospace', fontSize: '8pt' }}>{sgcHeader.sgcCode}</strong>
                      </td>
                      <td style={{ width: '15%', border: '1px solid #94a3b8', padding: '3px 6px' }}>
                        <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                          REVISIÓN
                        </span>
                        <strong style={{ fontFamily: 'monospace', fontSize: '8pt' }}>Rev. {sgcHeader.sgcRevision}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ border: '1px solid #94a3b8', padding: '3px 6px' }}>
                        <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                          VIGENCIA SGC
                        </span>
                        <strong style={{ fontFamily: 'monospace', fontSize: '7.5pt' }}>
                          {formatOpsArgDate(sgcHeader.sgcValidityDate, todayArg)}
                        </strong>
                      </td>
                      <td style={{ border: '1px solid #94a3b8', padding: '3px 6px' }}>
                        <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                          EMISIÓN
                        </span>
                        <strong style={{ fontFamily: 'monospace', fontSize: '7.5pt' }}>{todayArg}</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Resumen de Semáforo */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '4px 10px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    marginBottom: '8px',
                    fontSize: '7pt',
                    fontWeight: 800,
                  }}
                >
                  <span>TOTAL REGISTROS: {allStatuses.length}</span>
                  <span style={{ color: '#15803d' }}>VIGENTES (&gt;30d): {countValid}</span>
                  <span style={{ color: '#c2410c' }}>POR VENCER (≤30d): {countWarn}</span>
                  <span style={{ color: '#92400e' }}>PENDIENTES / SIN CERT.: {countPending}</span>
                  <span style={{ color: '#b91c1c' }}>VENCIDOS / BLOQUEO: {countExp}</span>
                </div>

                {/* Tabla 1: HIDROGRÚAS (solo hidrogrúas, sin cisternas) */}
                <div style={{ marginBottom: '7px' }}>
                  <div style={{ fontSize: '8pt', fontWeight: 900, color: '#0f172a', marginBottom: '2px' }}>
                    1. HIDROGRÚAS — CONTROL DE CERTIFICACIONES ({hydroOnlyList.length})
                  </div>
                  <table className="ops-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '6.8pt' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '5%', textAlign: 'center' }}>Ítem</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '16%', textAlign: 'left' }}>Montada sobre Unidad</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '11%', textAlign: 'left' }}>Serie N°</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '13%', textAlign: 'left' }}>Certificado N°</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '10%', textAlign: 'center' }}>Vto. Cert.</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '11%', textAlign: 'left' }}>Marca</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '11%', textAlign: 'left' }}>Modelo</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '13%', textAlign: 'left' }}>Capacidad</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '10%', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hydroOnlyList.length === 0 ? (
                        <tr>
                          <td colSpan={9} style={{ padding: '5px', textAlign: 'center', color: '#64748b', border: '1px solid #cbd5e1' }}>
                            Sin hidrogrúas registradas para esta empresa.
                          </td>
                        </tr>
                      ) : (
                        hydroOnlyList.map((t, idx) => {
                          const st = computeExpiryStatus([t.expiryDate], 30, t.operationalState === 'fuera_de_servicio');
                          const badge = statusBadgeStyle(st.status);
                          const { brand, model } = splitBrandAndModel(t);
                          return (
                            <tr key={t.id} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{idx + 1}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{t.mountedUnit || `${t.internalCode} (${t.plateOrSerial})`}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>{t.serialNumber || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>{t.certificateNumber || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(t.expiryDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{brand}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{model}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{t.capacitySpec || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: badge.bg, color: badge.color, fontWeight: 900, whiteSpace: 'nowrap' }}>
                                {badge.label}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Tabla 2: CISTERNAS */}
                <div style={{ marginBottom: '7px' }}>
                  <div style={{ fontSize: '8pt', fontWeight: 900, color: '#0f172a', marginBottom: '2px' }}>
                    2. CERTIFICACIÓN DE CISTERNAS — CONTROL DE PERNOS — EQUIPOS DE CARGAS PELIGROSAS ({cisterns.length})
                  </div>
                  <table className="ops-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '6.6pt' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Tractor</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>TK</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Visual Int. (2a)</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Visual Ext. (1a)</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Estanqueidad (5a)</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Espesores (4a)</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Perno/Plato 1ª</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Perno/Plato 2ª</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Observaciones</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cisterns.length === 0 ? (
                        <tr>
                          <td colSpan={10} style={{ padding: '5px', textAlign: 'center', color: '#64748b', border: '1px solid #cbd5e1' }}>
                            Sin cisternas registradas para esta empresa.
                          </td>
                        </tr>
                      ) : (
                        cisterns.map((c, idx) => {
                          const st = computeCisternStatus(c);
                          const badge = statusBadgeStyle(st.status);
                          const prog = c.operationalState === 'a_programar';
                          const obs = cleanDemoText(c.observations);
                          return (
                            <tr key={c.id} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{c.tractorUnit || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{c.tankCode || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{prog ? 'A programar' : formatOpsArgDate(c.internalVisualExpiry)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{prog ? 'A programar' : formatOpsArgDate(c.externalVisualExpiry)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{prog ? 'A programar' : formatOpsArgDate(c.tightnessTestExpiry)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{prog ? 'A programar' : formatOpsArgDate(c.thicknessControlExpiry)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{c.pinPlateNotApplicable ? 'N/A' : prog ? 'A programar' : formatOpsArgDate(c.pinPlateFirstDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{c.pinPlateNotApplicable ? 'N/A' : formatOpsArgDate(c.pinPlateSecondDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{obs || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: badge.bg, color: badge.color, fontWeight: 900, whiteSpace: 'nowrap' }}>
                                {badge.label}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Tabla 3: OPERADORES DE HIDROGRÚAS */}
                <div style={{ marginBottom: '7px' }}>
                  <div style={{ fontSize: '8pt', fontWeight: 900, color: '#0f172a', marginBottom: '2px' }}>
                    3. OPERADORES DE HIDROGRÚAS Y CARGAS ({drivers.length})
                  </div>
                  <table className="ops-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '6.8pt' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', width: '5%', textAlign: 'center' }}>Ítem</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Nombre y Apellido</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Fecha Evaluación</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Vto. Certificación</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Sector de Ocupación</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Empresa que Capacita</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>N° Certificado</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drivers.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ padding: '5px', textAlign: 'center', color: '#64748b', border: '1px solid #cbd5e1' }}>
                            Sin operadores registrados para esta empresa.
                          </td>
                        </tr>
                      ) : (
                        drivers.map((d, idx) => {
                          const st = computeExpiryStatus([d.hydroExpiryDate], 30, !!d.suspended);
                          const badge = statusBadgeStyle(st.status);
                          return (
                            <tr key={d.id} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{idx + 1}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{d.fullName}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(d.evaluationDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(d.hydroExpiryDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{d.occupationSector || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{d.hydroCertEntity || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>{d.hydroCertNumber || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: badge.bg, color: badge.color, fontWeight: 900, whiteSpace: 'nowrap' }}>
                                {badge.label}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Tabla 4: EQUIPOS CALIBRADOS */}
                <div style={{ marginBottom: '7px' }}>
                  <div style={{ fontSize: '8pt', fontWeight: 900, color: '#0f172a', marginBottom: '2px' }}>
                    4. CONTROL DE EQUIPOS CALIBRADOS ({instruments.length})
                  </div>
                  <table className="ops-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '6.8pt' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Fecha Calib.</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Vencimiento</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Ubicación / Unidad</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Tipo de Instrumento</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>ID / Serie</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Marca / Modelo</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Últ. Chequeo</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {instruments.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ padding: '5px', textAlign: 'center', color: '#64748b', border: '1px solid #cbd5e1' }}>
                            Sin instrumentos calibrados registrados para esta empresa.
                          </td>
                        </tr>
                      ) : (
                        instruments.map((ins, idx) => {
                          const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
                          const badge = statusBadgeStyle(st.status);
                          const typeLabel = (INSTRUMENT_TYPE_LABELS[ins.instrumentType] || ins.name || '—')
                            .replace(/\(02,/g, '(O₂,')
                            .replace(/O2/g, 'O₂')
                            .replace(/H2S/g, 'H₂S');
                          return (
                            <tr key={ins.id} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(ins.calibrationDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(ins.expiryDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{ins.assignedSectorOrUnit || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{typeLabel}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>{ins.internalCode || ins.serialNumber || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{ins.brandModel || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(ins.bumpTestOrCheckDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: badge.bg, color: badge.color, fontWeight: 900, whiteSpace: 'nowrap' }}>
                                {badge.label}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Tabla 5: ELEMENTOS DE IZAJE */}
                <div style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '8pt', fontWeight: 900, color: '#0f172a', marginBottom: '2px' }}>
                    5. ELEMENTOS DE IZAJE — ESLINGAS, GRILLETES, FAJAS Y SOGAS · HYS ({riggingGear.length})
                  </div>
                  <table className="ops-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '6.6pt' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Tag</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Elemento</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Norma / Marca</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Serie</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>WLL</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Medida</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Color Trim.</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Certificado</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Vencimiento</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'left' }}>Unidad</th>
                        <th style={{ padding: '3px 5px', border: '1px solid #334155', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {riggingGear.length === 0 ? (
                        <tr>
                          <td colSpan={11} style={{ padding: '5px', textAlign: 'center', color: '#64748b', border: '1px solid #cbd5e1' }}>
                            Sin elementos de izaje registrados para esta empresa.
                          </td>
                        </tr>
                      ) : (
                        riggingGear.map((r, idx) => {
                          const st = computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte');
                          const badge = statusBadgeStyle(st.status);
                          return (
                            <tr key={r.id} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontFamily: 'monospace', fontWeight: 700 }}>{r.tagCode || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{RIGGING_TYPE_LABELS[r.elementType] || r.elementType}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{cleanDemoText(r.brandOrNorm) || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>{r.serialNumber || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{r.wllTons ? `${r.wllTons} Tn` : '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{r.lengthOrDiameter || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 800, textTransform: 'uppercase' }}>{r.quarterColorCode}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{[r.certifyingEntity, r.certificateNumber].filter(Boolean).join(' · ') || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace' }}>{formatOpsArgDate(r.expiryDate)}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1' }}>{r.assignedUnit || '—'}</td>
                              <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center', backgroundColor: badge.bg, color: badge.color, fontWeight: 900, whiteSpace: 'nowrap' }}>
                                {badge.label}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Firmas Seleccionadas + Aviso Legal Único con QR (sin cortes ni truncado) */}
                <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  <PdfSignatures
                    compact={true}
                    hideFooter={true}
                    hideQr={true}
                    data={{ companyName, sgcCode: sgcHeader.sgcCode }}
                    box1={
                      secondSigner.enabled
                        ? {
                            title: 'JEFE DE OPERACIONES / BASE',
                            subtitle: (secondSigner.name || 'Firma y Aclaración').toUpperCase(),
                            signatureUrl: secondSigner.source === 'blank' ? null : secondSigner.imageUrl,
                            isProfessional: false,
                          }
                        : null
                    }
                    box2={
                      proSigner.enabled
                        ? {
                            title: (proInfo.profession || 'TÉCNICO UNIVERSITARIO EN HIGIENE Y SEGURIDAD LABORAL').toUpperCase(),
                            subtitle: (proInfo.name || 'Profesional HYS').toUpperCase(),
                            signatureUrl: proSigner.source === 'blank' ? null : proSigner.imageUrl,
                            stampUrl: proInfo.stamp || null,
                            isProfessional: true,
                            license: proInfo.license || null,
                          }
                        : null
                    }
                    box3={
                      thirdSigner.enabled
                        ? {
                            title: 'RESPONSABLE DE EMPRESA / CLIENTE',
                            subtitle: (thirdSigner.name || 'Firma y Aclaración').toUpperCase(),
                            signatureUrl: thirdSigner.source === 'blank' ? null : thirdSigner.imageUrl,
                            isProfessional: false,
                          }
                        : null
                    }
                  />

                  <PdfBrandingFooter
                    legalVariant="operations-control"
                    compact={true}
                    documentId={`${sgcHeader.sgcCode}-R${sgcHeader.sgcRevision}`}
                    verificationUrl={reportQrUrl}
                    signedBy={proInfo.name || undefined}
                    timestamp={todayArg}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
