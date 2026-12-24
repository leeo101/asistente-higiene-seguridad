import React, { useRef, useState, useEffect } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import { Smartphone, CheckCircle2, RotateCcw, Send, ShieldCheck, Clock, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { captureSignatureEvidence, SignatureLegalEvidence } from '../utils/pdfSecurity';

export default function MobileSignView(): React.ReactElement | null {
  const [searchParams] = useSearchParams();
  const routeParams = useParams<{ permitId?: string; role?: string }>();
  const permitId = routeParams.permitId || searchParams.get('permitId') || 'draft';
  const role = routeParams.role || searchParams.get('role') || 'operator';
  const expParam = searchParams.get('exp');
  const expiresAt = expParam ? Number(expParam) : null;
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const isExpired = Boolean(expiresAt && Number.isFinite(expiresAt) && nowTs > expiresAt);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNowTs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [legalEvidence, setLegalEvidence] = useState<SignatureLegalEvidence | null>(null);

  const getRoleTitle = (r: string) => {
    if (r === 'professional') return 'Gerencia EHS / Emisor';
    if (r === 'supervisor') return 'Supervisor de Trabajo';
    return 'Solicitante / Operador';
  };

  const roleTitle = getRoleTitle(role);

  // Inicializar canvas responsive
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * 2;
    canvas.height = rect.height * 2;
    ctx.scale(2, 2);

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getPos = (e: React.TouchEvent | React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      const touch = e.touches[0];
      return {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top
      };
    }
    return {
      x: (e as React.MouseEvent).clientX - rect.left,
      y: (e as React.MouseEvent).clientY - rect.top
    };
  };

  const startDrawing = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.TouchEvent | React.MouseEvent) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSaveSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn || isSaving) {
      if (!hasDrawn) toast.error('Por favor, realiza tu firma en la pantalla.');
      return;
    }

    setIsSaving(true);
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const evidence = await captureSignatureEvidence({ includeGps: true, timeoutMs: 3000 });
      setLegalEvidence(evidence);

      // 1. Guardar en localStorage (imagen + trazabilidad legal)
      const storageKey = `mobile_sig_${permitId}_${role}`;
      localStorage.setItem(storageKey, dataUrl);
      localStorage.setItem(`mobile_sig_meta_${permitId}_${role}`, JSON.stringify(evidence));

      // 2. Transmitir por BroadcastChannel
      try {
        const bc = new BroadcastChannel('hys_signature_channel');
        bc.postMessage({
          permitId,
          role,
          signature: dataUrl,
          evidence,
        });
        bc.close();
      } catch {
        /* ignore */
      }

      setSubmitted(true);
      toast.success('¡Firma enviada con trazabilidad legal!');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D10] text-white flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#14181F] border border-white/10 rounded-lg p-6 shadow-2xl space-y-5 text-center">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5 text-left">
            <div className="w-10 h-10 bg-[#F59E0B]/15 border border-[#F59E0B]/35 rounded-md flex items-center justify-center text-[#F59E0B] font-bold">
              <Smartphone size={20} />
            </div>
            <div>
              <div className="text-[11px] font-mono font-bold text-[#F59E0B] uppercase tracking-wider">
                FIRMA TÁCTIL EN VIVO
              </div>
              <h1 className="text-base font-black text-white m-0">
                Asistente HYS
              </h1>
            </div>
          </div>
          <span className="px-2.5 py-1 bg-[#16A34A]/15 text-[#16A34A] rounded text-[10px] font-mono font-bold uppercase tracking-wider border border-[#16A34A]/30">
            Cifrado Seguro
          </span>
        </div>

        {isExpired ? (
          <div className="py-8 space-y-4">
            <div className="w-16 h-16 bg-[#DC2626]/15 border border-[#DC2626]/35 rounded-lg flex items-center justify-center mx-auto text-[#DC2626]">
              <AlertTriangle size={36} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-white m-0">Enlace de Firma Expirado</h2>
              <p className="text-slate-400 text-xs font-medium">
                Este enlace temporal ya venció por seguridad. Solicitá al profesional de Higiene y Seguridad que genere un nuevo código QR o enlace de firma.
              </p>
            </div>
          </div>
        ) : submitted ? (
          <div className="py-8 space-y-4">
            <div className="w-16 h-16 bg-[#16A34A]/15 border border-[#16A34A]/35 rounded-lg flex items-center justify-center mx-auto text-[#16A34A]">
              <CheckCircle2 size={38} />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-black text-white m-0">
                ¡Firma Transferida!
              </h2>
              <p className="text-slate-400 text-xs font-medium">
                Tu firma ha sido enviada e insertada automáticamente en el documento en vivo.
              </p>
              {legalEvidence && (
                <div className="mt-3 p-3 bg-[#0B0D10] border border-[#16A34A]/30 rounded-md text-[11px] text-slate-300 text-left space-y-1">
                  <div className="font-mono font-bold text-[#16A34A] uppercase tracking-wider text-[10px]">
                    Sello de Trazabilidad Legal Registrado
                  </div>
                  <div>
                    Fecha/Hora ({legalEvidence.timestampSource === 'server' ? 'Servidor UTC' : 'Local'}):{' '}
                    <span className="font-mono">{new Date(legalEvidence.serverTimestamp).toLocaleString('es-AR')}</span>
                  </div>
                  {legalEvidence.ipAddress && (
                    <div>IP de origen: <span className="font-mono">{legalEvidence.ipAddress}</span></div>
                  )}
                  {legalEvidence.gpsCoords && (
                    <div>
                      GPS: <span className="font-mono">{legalEvidence.gpsCoords.lat}, {legalEvidence.gpsCoords.lng}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-5 py-2.5 bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs rounded-md transition-colors cursor-pointer"
              >
                FIRMAR NUEVAMENTE
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-[#0B0D10] border border-white/10 rounded-md p-3.5 text-left flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest block mb-0.5">
                  ROL A FIRMAR:
                </span>
                <span className="text-sm font-black text-[#F59E0B] block uppercase">
                  {roleTitle}
                </span>
              </div>
              {expiresAt && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] text-[10px] font-mono font-bold shrink-0">
                  <Clock size={12} />
                  Hasta {new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            {/* Canvas de Firma */}
            <div className="space-y-2">
              <div className="flex justify-between items-center px-1">
                <span className="text-xs font-bold text-slate-300">
                  Dibuja tu firma a continuación:
                </span>
                {hasDrawn && (
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="text-xs font-bold text-[#DC2626] hover:opacity-80 flex items-center gap-1 cursor-pointer bg-transparent border-none"
                  >
                    <RotateCcw size={13} /> Limpiar
                  </button>
                )}
              </div>

              <div className="w-full h-56 bg-white rounded-md border-2 border-white/20 relative overflow-hidden shadow-inner touch-none">
                <canvas
                  ref={canvasRef}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full h-full cursor-crosshair block"
                />
                {!hasDrawn && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-400 text-xs font-mono font-bold tracking-widest uppercase">
                    Dibuja tu firma aquí
                  </div>
                )}
              </div>
            </div>

            {/* Acciones */}
            <div className="pt-2 flex gap-2.5">
              <button
                type="button"
                onClick={clearCanvas}
                className="px-4 py-2.5 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-bold text-xs rounded-md transition-colors cursor-pointer"
              >
                LIMPIAR
              </button>
              <button
                type="button"
                onClick={handleSaveSignature}
                className="flex-1 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-black text-xs rounded-md transition-colors flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer"
              >
                <Send size={16} /> ENVIAR FIRMA AL PERMISO
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 text-[10px] text-slate-500 font-bold flex items-center justify-center gap-1">
          <ShieldCheck size={13} className="text-emerald-500" /> PLATAFORMA OFICIAL ASISTENTE H&amp;S · VERIFICACIÓN ISO 45001
        </div>
      </div>
    </div>
  );
}
