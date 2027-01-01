import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

import { ArrowLeft, Camera, RefreshCw, CheckCircle, TriangleAlert, ShieldCheck, Zap, ZapOff, FlipHorizontal, Upload } from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { auth } from '../firebase';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { uploadImageToStorage } from '../services/storageService';
import { safeSetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import { getErrorMessage } from '../utils/errorUtils';
import { captureFromNativeCamera, isMobileDevice } from '../utils/nativeCamera';
import { compressImage } from '../utils/imageCompressor';
import { analyzePpeLocally } from '../utils/localVisionAnalyzer';

export default function AICamera(): React.ReactElement | null {
  const { isPro, loading } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const initialImage = (location.state as any)?.initialImage;
  const { syncCollection } = useSync();
  const { activeCompany } = useCompany();
  useDocumentTitle('Cámara Inteligente EPP');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [stream, _setStream] = useState(null);
  const streamRef = useRef(null);
  const [capturedImage, setCapturedImage] = useState(initialImage || null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' or 'user'

  const setStream = (newStream) => {
    streamRef.current = newStream;
    _setStream(newStream);
  };

  useEffect(() => {
    if (!loading && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      navigate('/');
    }
  }, [isPro, loading, navigate]);

  useEffect(() => {
    if (loading || !isPro) return;
    window.scrollTo(0, 0);

    if (initialImage) {
      analyzeImage(initialImage);
      return;
    }

    startCamera();
    return () => {
      stopStream();
    };
  }, [initialImage, facingMode, isPro, loading]);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }
    _setStream(null);
  };

  const startCamera = async () => {
    stopStream();
    try {
      const constraints = {
        video: {
          facingMode: facingMode,
          width: { ideal: 800 },
          height: { ideal: 600 }
        }
      };
      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(newStream);
      if (videoRef.current) videoRef.current.srcObject = newStream;
      setTorchOn(false);
    } catch (err) {
      console.error("Error accessing camera:", err);
      toast.error("No se pudo acceder a la cámara. Por favor, asegúrese de dar los permisos necesarios.");
    }
  };

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    try {
      const capabilities = track.getCapabilities();
      if (!capabilities.torch) {
        toast.error("Este dispositivo no soporta linterna o no está disponible en esta cámara.");
        return;
      }
      const newTorchState = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: newTorchState }]
      });
      setTorchOn(newTorchState);
    } catch (err) {
      console.error("Torch error:", err);
      toast.error("Error al controlar la linterna.");
    }
  };

  const switchCamera = () => {
    setFacingMode((prev) => prev === 'environment' ? 'user' : 'environment');
  };

  const handleCapture = () => {
    if (!isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall'));
      return;
    }
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    const maxWidth = 600;
    let width = video.videoWidth;
    let height = video.videoHeight;

    if (width === 0 || height === 0) {
      // Draw a beautiful simulated operator context for EPP scanning
      width = 600;
      height = 450;
      canvas.width = width;
      canvas.height = height;

      // Draw dark gradient background representing a workspace
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let i = 0; i < width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, height);
        ctx.stroke();
      }
      for (let j = 0; j < height; j += 40) {
        ctx.beginPath();
        ctx.moveTo(0, j);
        ctx.lineTo(width, j);
        ctx.stroke();
      }

      // Draw simulated operator / worker silhouette box
      ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 3;
      ctx.strokeRect(180, 80, 240, 350);
      ctx.fillRect(180, 80, 240, 350);

      // Draw simulated helmet at top
      ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.strokeStyle = '#10b981';
      ctx.strokeRect(250, 90, 100, 50);
      ctx.fillRect(250, 90, 100, 50);
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText("CASCO O.K.", 265, 120);

      // Draw simulated safety boots at bottom
      ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
      ctx.strokeStyle = '#ef4444';
      ctx.strokeRect(200, 380, 200, 40);
      ctx.fillRect(200, 380, 200, 40);
      ctx.fillStyle = '#ef4444';
      ctx.fillText("FALTA CALZADO DE SEGURIDAD", 210, 405);

      // Title at top
      ctx.fillStyle = '#3b82f6';
      ctx.font = 'bold 18px Outfit, Inter, sans-serif';
      ctx.fillText("SIMULACIÓN DE ESCANEO DE EPP", 30, 40);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.font = '12px Inter, sans-serif';
      ctx.fillText("Cámara física inactiva — Simulación de Control Inteligente de EPP", 30, 60);
    } else {
      const scale = width > maxWidth ? maxWidth / width : 1;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    const imageData = canvas.toDataURL('image/jpeg', 0.4);
    setCapturedImage(imageData);

    stopStream();
    analyzeImage(imageData);
  };

  const analyzeImage = async (imageSrc) => {
    setIsAnalyzing(true);
    let data: any = null;

    try {
      const response = await apiFetch('/api/analyze-image', {
        method: 'POST',
        body: { image: imageSrc }
      });

      const contentType = response.headers.get("content-type");
      if (response.ok && contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        console.warn("[AICamera] Respuesta no OK del servidor cloud, activando motor de visión local:", response.status);
      }
    } catch (error) {
      console.warn("[AICamera] Fallback a motor de visión local:", getErrorMessage(error));
    }

    try {
      if (!data) {
        data = await analyzePpeLocally(imageSrc);
      }

      if (!data.personDetected && data.personDetected !== undefined) {
        toast.error("La IA no detectó a ninguna persona clara.");
      }

      if (data.detections && data.detections.length > 0) {
        const markedImage = await drawDetections(imageSrc, data.detections);
        setCapturedImage(markedImage);
      }

      setAnalysisResult(data);
      toast.success('Análisis de EPP completado');
    } catch (fallbackErr) {
      console.error("Error procesando imagen de EPP:", fallbackErr);
      toast.error("No se pudo procesar la imagen. Intente nuevamente.");
      handleRetry();
    } finally {
      setIsAnalyzing(false);
    }
  };

  const drawDetections = (imageSrc, detections) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        detections.forEach((det, index) => {
          if (!det.box_2d) return;
          const [ymin, xmin, ymax, xmax] = det.box_2d;
          const centerX = (xmin + xmax) / 2 / 1000 * canvas.width;
          const centerY = (ymin + ymax) / 2 / 1000 * canvas.height;
          const radius = Math.max((xmax - xmin) / 2000 * canvas.width, 20);
          const isRisk = det.label.toLowerCase().includes('riesgo');
          const color = isRisk ? '#ef4444' : '#3b82f6';

          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
          ctx.stroke();

          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(centerX + radius, centerY - radius, 15, 0, 2 * Math.PI);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 20px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(index + 1, centerX + radius, centerY - radius);
        });

        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = imageSrc;
    });
  };

  const handleSaveReport = async () => {
    if (isSaving) return;
    setIsSaving(true);
    const toastId = toast.loading('Guardando informe y evidencia...');

    try {
      const currentReport = JSON.parse(localStorage.getItem('current_report') || '{}');
      const rawCompany = currentReport.company || currentReport.empresa || activeCompany?.name || '';
      const company =
        rawCompany.trim().toLowerCase() === 'empresa local' ? (activeCompany?.name || '') : rawCompany.trim();
      const rawLocation = currentReport.location || currentReport.ubicacion || activeCompany?.establishment || '';
      const location =
        rawLocation.trim().toLowerCase() === 'planta principal' ? (activeCompany?.establishment || '') : rawLocation.trim();

      const report = {
        id: Date.now(),
        image: capturedImage,
        localImage: capturedImage,
        analysis: analysisResult,
        date: new Date().toISOString(),
        company,
        location,
        type: 'ppe_check' // Always set type so history shows correct badge
      };

      // Save FULL report to a unique key immediately (with base64 image)
      safeSetLocalStorage(`ai_report_full_${report.id}`, JSON.stringify(report));
      // Still set current_ai_inspection for immediate navigation
      safeSetLocalStorage('current_ai_inspection', JSON.stringify(report));

      // Subir a Firebase Storage en SEGUNDO PLANO
      const userId = auth.currentUser?.uid || 'anonymous';
      const path = `camera_inspections/${userId}/epp_${report.id}.jpg`;
      uploadImageToStorage(capturedImage, path).then((uploadedUrl) => {
        // Actualizar reporte local silenciosamente cuando termine
        const savedReport = safeJsonParse<any>(localStorage.getItem(`ai_report_full_${report.id}`), {});
        if (savedReport.id) {
          savedReport.image = uploadedUrl;
          savedReport.localImage = savedReport.localImage || capturedImage;
          localStorage.setItem(`ai_report_full_${report.id}`, JSON.stringify(savedReport));
        }
        const currentSession = safeJsonParse<any>(localStorage.getItem('current_ai_inspection'), {});
        if (currentSession.id === report.id) {
          currentSession.image = uploadedUrl;
          currentSession.localImage = currentSession.localImage || capturedImage;
          localStorage.setItem('current_ai_inspection', JSON.stringify(currentSession));
        }

        // Novedad: Actualizamos permanentemente el historial con la URL de la imagen en la nube para que no se borre nunca.
        const history = safeJsonParse<any[]>(localStorage.getItem('ai_camera_history'), []);
        const updatedHistory = history.map((h: any) => {
          if (h.id === report.id) {
            return { ...h, image: uploadedUrl };
          }
          return h;
        });
        localStorage.setItem('ai_camera_history', JSON.stringify(updatedHistory));
        syncCollection('ai_camera_history', updatedHistory);

      }).catch((err) => {
        console.warn("Subida en background falló, se conserva la imagen local", err);
      });

      const history = safeJsonParse<any[]>(localStorage.getItem('ai_camera_history'), []);
      // Only add if not a duplicate (same id)
      if (!history.find((h: any) => h.id === report.id)) {
        history.unshift({
          id: report.id,
          date: report.date,
          company: report.company,
          location: report.location,
          type: report.type,
          ppeComplete: report.analysis?.ppeComplete,
          analysis: report.analysis
        });
        localStorage.setItem('ai_camera_history', JSON.stringify(history));
        syncCollection('ai_camera_history', history);
      }

      toast.success('Informe guardado correctamente', { id: toastId });
      navigate('/ai-report');

    } catch (err) {
      console.error("Error al guardar el informe:", err);
      toast.error('Ocurrió un error al guardar el informe', { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };


  const handleRetry = () => {
    setCapturedImage(null);
    setAnalysisResult(null);
    startCamera();
  };

  const handleNativeCapture = async () => {
    try {
      const photo = await captureFromNativeCamera({ maxDimension: 1400 });
      if (photo) {
        setCapturedImage(photo);
        stopStream();
        analyzeImage(photo);
      }
    } catch (err) {
      console.warn('Native camera capture error:', err);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, { maxDimension: 1200, quality: 0.78 });
      setCapturedImage(compressed);
      stopStream();
      analyzeImage(compressed);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        const res = reader.result as string;
        setCapturedImage(res);
        stopStream();
        analyzeImage(res);
      };
      reader.readAsDataURL(file);
    }
    if (e.target) e.target.value = '';
  };

  if (loading) {
    return (
      <div className="container flex items-center justify-center min-h-[50vh]">
        <div className="text-slate-500 font-bold">Cargando permisos...</div>
      </div>
    );
  }

  if (!isPro) return null;

  return (
    <div className="container max-w-[1100px] pb-24 md:pb-8 pt-4 md:pt-6 relative min-h-[100vh] flex flex-col gap-3 sm:gap-4">
      {/* Barra superior técnica */}
      <div
        style={{ zIndex: 100 }}
        className="grid grid-cols-[auto_1fr_auto] items-center p-2.5 sm:p-3 px-3 sm:px-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] gap-2"
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          style={{ margin: 0, padding: '0 12px', height: '36px', fontSize: '0.75rem', boxShadow: 'none' }}
          className="flex items-center justify-center gap-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] font-semibold transition-colors cursor-pointer shrink-0"
          title="Volver al Historial"
        >
          <ArrowLeft size={14} className="shrink-0" />
          <span>Volver</span>
        </button>
        <div className="flex flex-col items-center text-center min-w-0">
          <h1 className="m-0 text-sm sm:text-base font-bold text-[var(--color-text)] flex items-center gap-1.5 truncate">
            <Camera size={16} className="text-[#F59E0B] shrink-0" /> Escaneo EPP
          </h1>
          <span className="font-mono text-[10px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
            Visión Artificial · Dec. 351/79
          </span>
        </div>
        <div className="w-[74px] shrink-0" />
      </div>

      {/* Visor de Cámara */}
      <div className="flex-1 relative min-h-[65vh] sm:min-h-[70vh] rounded-lg overflow-hidden bg-[#0B0D10] border border-[var(--color-border)]">
        {!capturedImage ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="absolute inset-0 w-full h-full object-cover"
            />

            {/* HUD Status Pill */}
            <div className="absolute top-3.5 left-3 sm:left-1/2 sm:-translate-x-1/2 z-20 px-3 py-1.5 rounded-md bg-[#13161B]/95 border border-[#232830] text-[#F8FAFC] font-mono text-[11px] font-semibold flex items-center gap-2 max-w-[calc(100%-4.75rem)] truncate">
              <span className="w-2 h-2 rounded-full bg-[#16A34A] shrink-0" />
              <span className="truncate">LISTO · DETECCIÓN DE EPP</span>
            </div>

            {/* Cuadro de Enfoque Técnico */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[82%] sm:w-[75%] h-[54%] sm:h-[60%] rounded-md border border-white/15 pointer-events-none">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-[#F59E0B]" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-[#F59E0B]" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-[#F59E0B]" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-[#F59E0B]" />
            </div>

            {/* Controles de cámara */}
            <div className="absolute top-3.5 right-3.5 flex flex-col gap-2 z-20">
              <button
                type="button"
                onClick={toggleTorch}
                style={{ margin: 0, padding: 0, width: '40px', height: '40px', boxShadow: 'none' }}
                className={`rounded-md flex items-center justify-center cursor-pointer transition-colors border ${
                  torchOn
                    ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B0D10]'
                    : 'bg-[#13161B]/90 border-[#232830] text-[#F8FAFC] hover:border-[#F59E0B]'
                }`}
                title="Linterna / Flash"
              >
                {torchOn ? <Zap size={18} fill="currentColor" /> : <ZapOff size={18} />}
              </button>

              <button
                type="button"
                onClick={switchCamera}
                style={{ margin: 0, padding: 0, width: '40px', height: '40px', boxShadow: 'none' }}
                className="rounded-md bg-[#13161B]/90 border border-[#232830] text-[#F8FAFC] flex items-center justify-center cursor-pointer transition-colors hover:border-[#F59E0B]"
                title="Cambiar Cámara"
              >
                <FlipHorizontal size={18} />
              </button>
            </div>

            {/* Controles inferiores */}
            <div className="absolute bottom-4 sm:bottom-6 left-0 w-full grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-4 z-20 px-3 sm:px-6">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleNativeCapture}
                  style={{ margin: 0, padding: '0 12px', height: '40px', fontSize: '0.76rem', boxShadow: 'none' }}
                  className="rounded-md bg-[#13161B] hover:border-[#F59E0B] text-[#F8FAFC] font-semibold flex items-center justify-center gap-1.5 border border-[#232830] transition-colors cursor-pointer whitespace-nowrap w-full max-w-[130px]"
                  title="Abrir cámara del teléfono en alta resolución"
                >
                  <Camera size={15} className="text-[#F59E0B] shrink-0" />
                  <span>Cámara HD</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCapture}
                style={{ margin: 0, padding: 0, width: '58px', height: '58px', borderRadius: '9999px', boxShadow: 'none' }}
                className="rounded-full bg-[#13161B] cursor-pointer flex items-center justify-center border-2 border-[#F59E0B] transition-transform active:scale-95 shrink-0"
                title="Capturar desde visor web"
              >
                <div className="w-[44px] h-[44px] rounded-full bg-[#F59E0B] hover:bg-[#D97706] transition-colors flex items-center justify-center">
                  <Camera className="text-[#0B0D10]" size={20} />
                </div>
              </button>

              <div className="flex justify-start">
                <label
                  style={{
                    margin: 0,
                    marginBottom: 0,
                    padding: '0 12px',
                    height: '40px',
                    fontSize: '0.76rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  className="rounded-md bg-[#13161B] hover:border-[#F59E0B] text-[#F8FAFC] font-semibold gap-1.5 border border-[#232830] transition-colors cursor-pointer whitespace-nowrap w-full max-w-[130px]"
                  title="Subir imagen desde galería o archivo"
                >
                  <Upload size={15} className="text-[#16A34A] shrink-0" />
                  <span>Subir Foto</span>
                  <input type="file" accept="image/*" onChange={handleGalleryUpload} className="hidden" />
                </label>
              </div>
            </div>
          </>
        ) : (
          <div className="relative w-full h-full min-h-[65vh] flex flex-col justify-end">
            <img src={capturedImage} alt="Captured" className="absolute inset-0 w-full h-full object-cover" />

            {isAnalyzing && (
              <div className="absolute inset-0 bg-[#0B0D10]/85 flex flex-col items-center justify-center text-[#F8FAFC] z-[50] p-4 text-center">
                <div className="w-12 h-12 rounded-full border-2 border-[#232830] border-t-[#F59E0B] animate-spin mb-4" />
                <p className="font-bold text-base m-0">Analizando Operario...</p>
                <p className="font-mono text-xs text-[#94A3B8] mt-1">
                  Detectando Elementos de Protección Personal (EPP)
                </p>
              </div>
            )}

            {analysisResult && (
              <div className="relative z-20 w-full p-4 sm:p-5 box-border bg-[#0B0D10]/95 border-t border-[#232830] text-[#F8FAFC]">
                <div className="flex flex-col gap-2.5 mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {analysisResult.helmetUsed ? (
                      <div className="bg-emerald-500/15 border border-[#16A34A] px-2.5 py-1 rounded font-mono text-xs font-bold text-[#16A34A] flex items-center gap-1.5">
                        <ShieldCheck size={14} className="shrink-0" /> CASCO DETECTADO
                      </div>
                    ) : (
                      <div className="bg-red-500/15 border border-red-500 px-2.5 py-1 rounded font-mono text-xs font-bold text-red-400 flex items-center gap-1.5">
                        <TriangleAlert size={14} className="shrink-0" /> FALTA CASCO
                      </div>
                    )}
                    {analysisResult.riskLevel && (
                      <div className="px-2.5 py-1 rounded font-mono text-xs font-bold bg-[#13161B] border border-[#232830] text-[#F8FAFC]">
                        RIESGO: {analysisResult.riskLevel.toUpperCase()}
                      </div>
                    )}
                  </div>

                  {analysisResult.immediateAction && (
                    <div className="bg-[#13161B] border border-red-500/40 p-2.5 rounded-md">
                      <p className="m-0 text-xs text-red-300 leading-snug">
                        <strong className="font-mono uppercase">Acción Inmediata:</strong> {analysisResult.immediateAction}
                      </p>
                    </div>
                  )}
                  {analysisResult.applicableLegislation && analysisResult.applicableLegislation.length > 0 && (
                    <div className="bg-[#13161B] border border-[#232830] p-2.5 rounded-md">
                      <p className="m-0 text-xs text-[#94A3B8] leading-snug">
                        <strong className="font-mono uppercase text-[#F8FAFC]">Normativa:</strong>{' '}
                        {analysisResult.applicableLegislation.join(', ')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:flex gap-2 w-full mt-3">
                  <button
                    type="button"
                    onClick={handleNativeCapture}
                    style={{ margin: 0, padding: '0 12px', height: '40px', fontSize: '0.78rem', boxShadow: 'none' }}
                    className="sm:flex-1 rounded-md bg-[#13161B] hover:border-[#F59E0B] border border-[#232830] text-[#F8FAFC] flex items-center justify-center gap-1.5 font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Camera size={14} className="shrink-0" />
                    <span>Cámara HD</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRetry}
                    style={{ margin: 0, padding: '0 12px', height: '40px', fontSize: '0.78rem', boxShadow: 'none' }}
                    className="sm:flex-1 rounded-md bg-[#13161B] hover:border-[#F59E0B] border border-[#232830] text-[#F8FAFC] flex items-center justify-center gap-1.5 font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <RefreshCw size={14} className="shrink-0" />
                    <span>Reintentar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveReport}
                    disabled={isSaving}
                    style={{ margin: 0, padding: '0 16px', height: '40px', fontSize: '0.82rem', boxShadow: 'none', opacity: isSaving ? 0.7 : 1 }}
                    className="col-span-2 sm:flex-[2] rounded-md bg-[#F59E0B] hover:bg-[#D97706] border-none text-[#0B0D10] flex items-center justify-center gap-2 font-bold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {isSaving ? 'Guardando...' : 'Generar Informe Técnico'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}