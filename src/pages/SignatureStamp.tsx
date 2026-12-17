import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save,
  Trash2,
  Upload,
  PenTool,
  CheckCircle2,
  Wand2,
  Download,
  ArrowLeft,
  Stamp,
  FileCheck,
  Sliders
} from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { DEFAULT_PROFESSION } from '../data/professionOptions';
import toast from 'react-hot-toast';

const INK_COLORS = [
  { id: '#1e3a8a', label: 'Azul Lapicera' },
  { id: '#0f172a', label: 'Negro Oficial' },
  { id: '#1d4ed8', label: 'Azul Intenso' },
  { id: '#4c1d95', label: 'Violeta Sello' }
];

export default function SignatureStamp(): React.ReactElement | null {
  const navigate = useNavigate();
  const { syncDocument, syncPulse } = useSync();
  useDocumentTitle('Firma y Sello Digital');

  const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stampCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigFileInputRef = useRef<HTMLInputElement | null>(null);
  const stampFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDrawingSignature, setIsDrawingSignature] = useState(false);
  const [isDrawingStamp, setIsDrawingStamp] = useState(false);
  const [signatureImage, setSignatureImage] = useState<string | null>(null);
  const [stampImage, setStampImage] = useState<string | null>(null);
  const [liveSigPreview, setLiveSigPreview] = useState<string | null>(null);
  const [liveStampPreview, setLiveStampPreview] = useState<string | null>(null);
  const [signatureStrokeWidth, setSignatureStrokeWidth] = useState<number>(2.5);
  const [stampStrokeWidth, setStampStrokeWidth] = useState<number>(2.5);
  const [inkColor, setInkColor] = useState<string>('#1e3a8a');
  const [signatureHasContent, setSignatureHasContent] = useState(false);
  const [stampHasContent, setStampHasContent] = useState(false);
  const [saved, setSaved] = useState(false);

  // Automatic Stamp Generator fields (pre-populated from personalData)
  const [stampLine1, setStampLine1] = useState('Profesional de Higiene y Seguridad');
  const [stampLine2, setStampLine2] = useState(DEFAULT_PROFESSION);
  const [stampLine3, setStampLine3] = useState('Matrícula Profesional');
  const [stampBorderStyle, setStampBorderStyle] = useState<'box' | 'clean' | 'double'>('box');
  const [stampColor, setStampColor] = useState<string>('#1e3a8a');

  useEffect(() => {
    const loadSaved = () => {
      const pro = getSavedProfessionalData();
      if (pro.signature) {
        setSignatureImage(pro.signature);
        setSignatureHasContent(true);
      }

      // Load explicit stamp from signatureStampData if saved
      try {
        const savedData = localStorage.getItem('signatureStampData');
        if (savedData) {
          const parsed = JSON.parse(savedData);
          if (parsed && typeof parsed === 'object' && parsed.stamp) {
            setStampImage(parsed.stamp);
            setStampHasContent(true);
          }
        }
      } catch {
        // ignore
      }

      if (pro.name) setStampLine1(pro.name);
      if (pro.profession) setStampLine2(pro.profession);
      const licParts = [];
      if (pro.license) licParts.push(`Mat. ${pro.license}`);
      if (pro.college) licParts.push(pro.college);
      else if (pro.dni) licParts.push(`DNI ${pro.dni}`);
      if (licParts.length > 0) setStampLine3(licParts.join(' · '));
    };

    loadSaved();
    window.addEventListener('storage', loadSaved);
    window.addEventListener('signatureStampUpdated', loadSaved);
    return () => {
      window.removeEventListener('storage', loadSaved);
      window.removeEventListener('signatureStampUpdated', loadSaved);
    };
  }, [syncPulse]);

  const getPos = (e: any, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  };

  const startDrawing = (e: any, type: 'signature' | 'stamp') => {
    const canvas = type === 'signature' ? signatureCanvasRef.current : stampCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e, canvas);
    const strokeW = type === 'signature' ? signatureStrokeWidth : stampStrokeWidth;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = type === 'signature' ? inkColor : stampColor;
    ctx.lineWidth = strokeW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (type === 'signature') setIsDrawingSignature(true);
    else setIsDrawingStamp(true);
  };

  const draw = (e: any, type: 'signature' | 'stamp') => {
    if (type === 'signature' && !isDrawingSignature) return;
    if (type === 'stamp' && !isDrawingStamp) return;
    const canvas = type === 'signature' ? signatureCanvasRef.current : stampCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (type === 'signature') setSignatureHasContent(true);
    else setStampHasContent(true);
  };

  const stopDrawing = (type: 'signature' | 'stamp') => {
    if (type === 'signature') {
      if (isDrawingSignature) {
        setIsDrawingSignature(false);
        const cropped = cropCanvasDataUrl(signatureCanvasRef.current);
        if (cropped) {
          setLiveSigPreview(cropped);
          try {
            const raw = localStorage.getItem('signatureStampData');
            const prev = raw ? JSON.parse(raw) : {};
            const updated = {
              signature: cropped,
              stamp: stampImage || liveStampPreview || prev?.stamp || null
            };
            localStorage.setItem('signatureStampData', JSON.stringify(updated));
            localStorage.setItem('capturedSignature', cropped);
            window.dispatchEvent(new Event('signatureStampUpdated'));
          } catch {
            // ignore
          }
        }
      }
    } else {
      if (isDrawingStamp) {
        setIsDrawingStamp(false);
        const cropped = cropCanvasDataUrl(stampCanvasRef.current);
        if (cropped) {
          setLiveStampPreview(cropped);
          try {
            const raw = localStorage.getItem('signatureStampData');
            const prev = raw ? JSON.parse(raw) : {};
            const updated = {
              signature: signatureImage || liveSigPreview || prev?.signature || null,
              stamp: cropped
            };
            localStorage.setItem('signatureStampData', JSON.stringify(updated));
            window.dispatchEvent(new Event('signatureStampUpdated'));
          } catch {
            // ignore
          }
        }
      }
    }
  };

  const clearCanvas = (type: 'signature' | 'stamp') => {
    const canvas = type === 'signature' ? signatureCanvasRef.current : stampCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (type === 'signature') {
      setSignatureImage(null);
      setLiveSigPreview(null);
      setSignatureHasContent(false);
    } else {
      setStampImage(null);
      setLiveStampPreview(null);
      setStampHasContent(false);
    }
    toast.success(type === 'signature' ? 'Firma limpiada' : 'Sello limpiado');
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'signature' | 'stamp'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Seleccioná una imagen válida (PNG, JPG o SVG)');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const res = event.target?.result as string;
      if (type === 'signature') {
        setSignatureImage(res);
        setSignatureHasContent(true);
        toast.success('Imagen de firma cargada');
      } else {
        setStampImage(res);
        setStampHasContent(true);
        toast.success('Imagen de sello cargada');
      }
    };
    reader.readAsDataURL(file);
  };

  const cropCanvasDataUrl = (canvas: HTMLCanvasElement | null): string | null => {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas.toDataURL('image/png');
    const w = canvas.width;
    const h = canvas.height;
    const { data } = ctx.getImageData(0, 0, w, h);
    let minX = w,
      minY = h,
      maxX = 0,
      maxY = 0,
      found = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 15) {
          found = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!found) return canvas.toDataURL('image/png');
    const pad = 12;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w, maxX + pad);
    maxY = Math.min(h, maxY + pad);
    const trimW = Math.max(1, maxX - minX);
    const trimH = Math.max(1, maxY - minY);
    const out = document.createElement('canvas');
    out.width = trimW;
    out.height = trimH;
    const outCtx = out.getContext('2d');
    if (outCtx) {
      outCtx.drawImage(canvas, minX, minY, trimW, trimH, 0, 0, trimW, trimH);
      return out.toDataURL('image/png');
    }
    return canvas.toDataURL('image/png');
  };

  const buildOfficialStampDataUrl = (): string | null => {
    const canvas = document.createElement('canvas');
    canvas.width = 560;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = stampColor;
    ctx.fillStyle = stampColor;

    if (stampBorderStyle === 'box') {
      ctx.lineWidth = 3.5;
      ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
    } else if (stampBorderStyle === 'double') {
      ctx.lineWidth = 3.5;
      ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
    } else {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(40, 22);
      ctx.lineTo(canvas.width - 40, 22);
      ctx.moveTo(40, canvas.height - 22);
      ctx.lineTo(canvas.width - 40, canvas.height - 22);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '900 23px Inter, Arial, sans-serif';
    ctx.fillText((stampLine1 || 'PROFESIONAL H&S').toUpperCase(), canvas.width / 2, 56, 505);

    ctx.font = '700 16px Inter, Arial, sans-serif';
    ctx.fillText(stampLine2 || DEFAULT_PROFESSION, canvas.width / 2, 92, 505);

    ctx.font = '800 15px monospace';
    ctx.fillText(stampLine3 || 'Matrícula Profesional', canvas.width / 2, 128, 505);

    return canvas.toDataURL('image/png');
  };

  // Generate crisp transparent PNG stamp from the 3 text lines
  const generateOfficialStamp = () => {
    const pngUrl = buildOfficialStampDataUrl();
    if (!pngUrl) return;
    setStampImage(pngUrl);
    setLiveStampPreview(pngUrl);
    setStampHasContent(true);
    toast.success('Sello profesional generado con éxito');
  };

  const handleSave = async () => {
    const finalSig =
      signatureImage ||
      liveSigPreview ||
      (signatureHasContent ? cropCanvasDataUrl(signatureCanvasRef.current) : null);
    const finalStamp =
      stampImage ||
      liveStampPreview ||
      (stampHasContent ? cropCanvasDataUrl(stampCanvasRef.current) : null);

    const data = {
      signature: finalSig,
      stamp: finalStamp
    };

    try {
      localStorage.setItem('signatureStampData', JSON.stringify(data));
      localStorage.setItem('signature_stamp_data', JSON.stringify(data));
      if (finalSig) {
        localStorage.setItem('capturedSignature', finalSig);
        localStorage.setItem('digital_signature', finalSig);
      }
      window.dispatchEvent(new Event('signatureStampUpdated'));
      window.dispatchEvent(new Event('storage'));
      await syncDocument('signatureStampData', data);
      setSignatureImage(finalSig);
      setStampImage(finalStamp);
      setSaved(true);
      toast.success('Firma y Sello guardados y sincronizados en todos los módulos');
      setTimeout(() => {
        setSaved(false);
      }, 2000);
    } catch {
      localStorage.setItem('signatureStampData', JSON.stringify(data));
      if (finalSig) localStorage.setItem('capturedSignature', finalSig);
      window.dispatchEvent(new Event('signatureStampUpdated'));
      toast.success('Firma y Sello guardados en el dispositivo');
    }
  };

  const downloadImage = (dataUrl: string | null, filename: string) => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const inputStyle: React.CSSProperties = {
    marginBottom: 0,
    width: '100%',
    padding: '0.52rem 0.75rem',
    backgroundColor: 'var(--color-surface)',
    border: '1px solid var(--color-border)',
    borderRadius: '6px',
    color: 'var(--color-text)',
    fontSize: '0.82rem',
    fontWeight: 500,
    outline: 'none',
    boxSizing: 'border-box'
  };

  return (
    <div
      className="container max-w-6xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{ paddingTop: '6rem', paddingBottom: '6rem' }}
    >
      {/* Strictly hidden file inputs */}
      <input
        ref={sigFileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleFileUpload(e, 'signature')}
        style={{
          display: 'none',
          width: 0,
          height: 0,
          opacity: 0,
          position: 'absolute',
          pointerEvents: 'none'
        }}
      />
      <input
        ref={stampFileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleFileUpload(e, 'stamp')}
        style={{
          display: 'none',
          width: 0,
          height: 0,
          opacity: 0,
          position: 'absolute',
          pointerEvents: 'none'
        }}
      />

      {/* Encabezado plano y técnico */}
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Mi Perfil', to: '/profile' },
          { label: 'Firma y Sello' }
        ]}
        title="Firma y Sello Digital"
        subtitle="Trazá tu firma ológrafa, generá tu sello técnico automático o subí imágenes PNG para certificar todos tus reportes PDF."
        action={
          <button
            type="button"
            onClick={handleSave}
            style={{
              backgroundColor: saved ? '#16A34A' : '#F59E0B',
              color: saved ? '#FFFFFF' : '#0B0D10',
              border: 'none',
              padding: '0.55rem 1rem',
              borderRadius: '6px',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            {saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{saved ? 'Guardado' : 'Guardar Firma y Sello'}</span>
          </button>
        }
      />

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* LEFT COLUMN (7 cols on desktop): Signature Pad & Stamp Pad/Generator */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 1. FIRMA DIGITAL CARD */}
          <div
            className="rounded-lg p-4 sm:p-5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                    1. Firma Ológrafa Digital
                  </h2>
                  <p className="text-xs m-0" style={{ color: 'var(--color-text-muted)' }}>
                    Dibujá con el dedo o mouse sobre el lienzo blanco, o subí tu firma en PNG.
                  </p>
                </div>
              </div>

              {signatureImage && (
                <button
                  type="button"
                  onClick={() => downloadImage(signatureImage, 'firma-digital-hys.png')}
                  style={{
                    marginBottom: 0,
                    width: 'auto',
                    padding: '0.42rem 0.75rem',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    fontWeight: 600,
                    fontSize: '0.74rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar PNG
                </button>
              )}
            </div>

            {/* Ink Color & Stroke Controls */}
            {!signatureImage && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 mb-3 p-3 rounded-md"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="text-[10px] font-mono font-bold uppercase mr-1"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Tinta:
                  </span>
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setInkColor(c.id)}
                      style={{
                        marginBottom: 0,
                        width: 'auto',
                        padding: '0.25rem 0.55rem',
                        borderRadius: '5px',
                        fontSize: '0.71rem',
                        fontWeight: 600,
                        backgroundColor: inkColor === c.id ? c.id : 'var(--color-surface)',
                        color: inkColor === c.id ? '#ffffff' : 'var(--color-text)',
                        border: `1px solid ${inkColor === c.id ? c.id : 'var(--color-border)'}`,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        cursor: 'pointer',
                        boxShadow: 'none'
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block border border-white/40"
                        style={{ backgroundColor: c.id }}
                      />
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className="text-[10px] font-mono font-bold uppercase"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Trazo:
                  </span>
                  {[1.8, 2.8, 4.2].map((w, idx) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setSignatureStrokeWidth(w)}
                      style={{
                        marginBottom: 0,
                        width: 'auto',
                        padding: '0.22rem 0.55rem',
                        borderRadius: '5px',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        backgroundColor:
                          signatureStrokeWidth === w ? '#F59E0B' : 'var(--color-surface)',
                        color: signatureStrokeWidth === w ? '#0B0D10' : 'var(--color-text)',
                        border: `1px solid ${
                          signatureStrokeWidth === w ? '#F59E0B' : 'var(--color-border)'
                        }`,
                        cursor: 'pointer',
                        boxShadow: 'none'
                      }}
                    >
                      {idx === 0 ? 'Fino' : idx === 1 ? 'Medio' : 'Grueso'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Signature Canvas / Preview Box */}
            <div
              className="relative rounded-md overflow-hidden"
              style={{
                height: '175px',
                backgroundColor: '#ffffff',
                border: `1px dashed ${signatureImage ? '#F59E0B' : '#cbd5e1'}`,
                touchAction: 'none'
              }}
            >
              {signatureImage ? (
                <img
                  src={signatureImage}
                  alt="Firma Digital"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    padding: '12px',
                    boxSizing: 'border-box'
                  }}
                />
              ) : (
                <>
                  {!signatureHasContent && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                        color: '#94a3b8',
                        gap: '0.4rem'
                      }}
                    >
                      <PenTool size={24} color="#cbd5e1" />
                      <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        Firmá acá con tu dedo o mouse
                      </span>
                    </div>
                  )}
                  <canvas
                    ref={signatureCanvasRef}
                    width={600}
                    height={175}
                    onMouseDown={(e) => startDrawing(e, 'signature')}
                    onMouseMove={(e) => draw(e, 'signature')}
                    onMouseUp={() => stopDrawing('signature')}
                    onMouseLeave={() => stopDrawing('signature')}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      startDrawing(e, 'signature');
                    }}
                    onTouchMove={(e) => {
                      e.preventDefault();
                      draw(e, 'signature');
                    }}
                    onTouchEnd={() => stopDrawing('signature')}
                    style={{
                      width: '100%',
                      height: '100%',
                      cursor: 'crosshair',
                      display: 'block'
                    }}
                  />
                </>
              )}
            </div>

            {/* Action Buttons for Signature */}
            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <button
                type="button"
                onClick={() => clearCanvas('signature')}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.58rem 0.9rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: '#dc2626',
                  border: '1px solid var(--color-border)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpiar Firma
              </button>

              <button
                type="button"
                onClick={() => sigFileInputRef.current?.click()}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.58rem 0.9rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                Subir Firma (PNG/JPG)
              </button>
            </div>
          </div>

          {/* 2. SELLO PROFESIONAL CARD (WITH AUTOMATIC GENERATOR) */}
          <div
            className="rounded-lg p-4 sm:p-5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <Stamp className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                    2. Sello Profesional Oficial
                  </h2>
                  <p className="text-xs m-0" style={{ color: 'var(--color-text-muted)' }}>
                    Generá tu sello institucional en 1 clic con tus datos o subí una imagen.
                  </p>
                </div>
              </div>

              {stampImage && (
                <button
                  type="button"
                  onClick={() => downloadImage(stampImage, 'sello-profesional-hys.png')}
                  style={{
                    marginBottom: 0,
                    width: 'auto',
                    padding: '0.42rem 0.75rem',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    fontWeight: 600,
                    fontSize: '0.74rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar PNG
                </button>
              )}
            </div>

            {/* Automatic Stamp Generator Box */}
            <div
              className="rounded-md p-3.5 mb-4"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)'
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className="text-[11px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Generador Automático de Sello H&S
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3">
                <div>
                  <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                    Línea 1 (Nombre y Apellido)
                  </label>
                  <input
                    type="text"
                    value={stampLine1}
                    onChange={(e) => setStampLine1(e.target.value)}
                    placeholder="Ing. Juan Pérez"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                    Línea 2 (Título / Profesión)
                  </label>
                  <input
                    type="text"
                    value={stampLine2}
                    onChange={(e) => setStampLine2(e.target.value)}
                    placeholder="Lic. en Higiene y Seguridad"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                    Línea 3 (Matrícula / Colegio)
                  </label>
                  <input
                    type="text"
                    value={stampLine3}
                    onChange={(e) => setStampLine3(e.target.value)}
                    placeholder="Mat. MP 5567 · COPIME"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'box', label: 'Recuadro' },
                      { id: 'double', label: 'Doble Marco' },
                      { id: 'clean', label: 'Clásico' }
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStampBorderStyle(st.id)}
                      style={{
                        marginBottom: 0,
                        width: 'auto',
                        padding: '0.28rem 0.6rem',
                        borderRadius: '5px',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        backgroundColor:
                          stampBorderStyle === st.id ? '#F59E0B' : 'var(--color-surface)',
                        color: stampBorderStyle === st.id ? '#0B0D10' : 'var(--color-text)',
                        border: `1px solid ${
                          stampBorderStyle === st.id ? '#F59E0B' : 'var(--color-border)'
                        }`,
                        cursor: 'pointer',
                        boxShadow: 'none'
                      }}
                    >
                      {st.label}
                    </button>
                  ))}

                  {INK_COLORS.slice(0, 3).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setStampColor(c.id)}
                      title={c.label}
                      style={{
                        marginBottom: 0,
                        width: '24px',
                        height: '24px',
                        padding: 0,
                        borderRadius: '50%',
                        backgroundColor: c.id,
                        border:
                          stampColor === c.id
                            ? '2px solid #F59E0B'
                            : '1px solid var(--color-border)',
                        cursor: 'pointer',
                        boxShadow: 'none'
                      }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={generateOfficialStamp}
                  style={{
                    marginBottom: 0,
                    width: 'auto',
                    padding: '0.48rem 0.9rem',
                    borderRadius: '6px',
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Generar Sello Oficial
                </button>
              </div>
            </div>

            {/* Stamp Canvas / Preview Box */}
            <div
              className="relative rounded-md overflow-hidden"
              style={{
                height: '165px',
                backgroundColor: '#ffffff',
                border: `1px dashed ${stampImage ? '#F59E0B' : '#cbd5e1'}`,
                touchAction: 'none'
              }}
            >
              {stampImage ? (
                <img
                  src={stampImage}
                  alt="Sello Profesional"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    padding: '10px',
                    boxSizing: 'border-box'
                  }}
                />
              ) : (
                <>
                  {!stampHasContent && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                        color: '#94a3b8',
                        gap: '0.4rem',
                        padding: '1rem',
                        textAlign: 'center'
                      }}
                    >
                      <Stamp size={24} color="#cbd5e1" />
                      <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        Tocá &ldquo;Generar Sello Oficial&rdquo; arriba, subí una foto de tu sello o dibujalo acá
                      </span>
                    </div>
                  )}
                  <canvas
                    ref={stampCanvasRef}
                    width={600}
                    height={165}
                    onMouseDown={(e) => startDrawing(e, 'stamp')}
                    onMouseMove={(e) => draw(e, 'stamp')}
                    onMouseUp={() => stopDrawing('stamp')}
                    onMouseLeave={() => stopDrawing('stamp')}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      startDrawing(e, 'stamp');
                    }}
                    onTouchMove={(e) => {
                      e.preventDefault();
                      draw(e, 'stamp');
                    }}
                    onTouchEnd={() => stopDrawing('stamp')}
                    style={{
                      width: '100%',
                      height: '100%',
                      cursor: 'crosshair',
                      display: 'block'
                    }}
                  />
                </>
              )}
            </div>

            {/* Action Buttons for Stamp */}
            <div className="grid grid-cols-2 gap-2.5 mt-3">
              <button
                type="button"
                onClick={() => clearCanvas('stamp')}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.58rem 0.9rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: '#dc2626',
                  border: '1px solid var(--color-border)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpiar Sello
              </button>

              <button
                type="button"
                onClick={() => stampFileInputRef.current?.click()}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.58rem 0.9rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                Subir Sello (PNG/JPG)
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols on desktop): Live PDF Certification Block Preview & Save */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div
            className="rounded-lg p-4 sm:p-5 lg:sticky lg:top-24 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div
              className="flex items-center justify-between gap-2 pb-3.5 mb-4 border-b"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text)'
                  }}
                >
                  <FileCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                    Vista Previa de Certificación PDF
                  </h3>
                  <p className="text-[11px] m-0" style={{ color: 'var(--color-text-muted)' }}>
                    Así se verán tu firma y sello al pie de los informes
                  </p>
                </div>
              </div>
              <span
                className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded"
                style={{
                  backgroundColor: 'rgba(22, 163, 74, 0.12)',
                  color: '#16A34A',
                  border: '1px solid rgba(22, 163, 74, 0.25)'
                }}
              >
                A4 Oficial
              </span>
            </div>

            {/* White Paper Signature Block Simulation */}
            <div
              className="rounded-md p-4 border text-center"
              style={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                color: '#0f172a'
              }}
            >
              <p className="text-[11px] text-slate-500 mb-4 leading-relaxed text-left">
                Por la presente se certifica que el relevamiento técnico fue efectuado conforme a la normativa legal vigente de Higiene y Seguridad en el Trabajo.
              </p>

              {/* Combined Signature + Stamp Box */}
              <div className="min-h-[110px] flex flex-wrap items-center justify-center gap-4 py-2">
                {signatureImage || liveSigPreview ? (
                  <img
                    src={(signatureImage || liveSigPreview)!}
                    alt="Firma en PDF"
                    style={{ maxHeight: '75px', maxWidth: '170px', objectFit: 'contain' }}
                  />
                ) : (
                  <span className="text-xs italic text-slate-400">[Firma Ológrafa]</span>
                )}

                {stampImage || liveStampPreview ? (
                  <img
                    src={(stampImage || liveStampPreview)!}
                    alt="Sello en PDF"
                    style={{ maxHeight: '75px', maxWidth: '190px', objectFit: 'contain' }}
                  />
                ) : (
                  <span className="text-xs italic text-slate-400">[Sello Profesional]</span>
                )}
              </div>

              <div
                className="border-t border-dashed pt-2.5 mt-1 mx-auto max-w-[280px]"
                style={{ borderColor: '#64748b' }}
              >
                <div className="text-xs font-extrabold uppercase text-slate-900">
                  {stampLine1 || 'Firma y Sello del Profesional'}
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  {stampLine2 || 'Responsable de Higiene y Seguridad'}
                </div>
                <div className="text-[10px] font-mono text-slate-600">
                  {stampLine3 || 'Matrícula Habilitante'}
                </div>
              </div>
            </div>

            {/* Save & Back Buttons */}
            <div className="flex flex-col gap-2.5 mt-4">
              <button
                type="button"
                onClick={handleSave}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.72rem 1.1rem',
                  borderRadius: '6px',
                  backgroundColor: saved ? '#16A34A' : '#F59E0B',
                  color: saved ? '#FFFFFF' : '#0B0D10',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                {saved ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Firma y Sello Guardados
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Guardar Firma y Sello
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate('/profile')}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.62rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <ArrowLeft className="w-4 h-4" />
                Volver a Mi Perfil
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
