import React, { useEffect, useState } from 'react';
import { X, Mail, Copy, Check, Printer, Download, QrCode } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { createPortal } from 'react-dom';
import { useMemo } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { usePaywall } from '../hooks/usePaywall';
import { generatePdfBlob, printElementAsDocument, deliverPdfBlob } from '../utils/pdfHelper';
import {
  DEFAULT_PRINT_OPTIONS,
  openPrintOptionsModal,
  type PrintDocumentOptions
} from '../utils/printOptions';
import { auth } from '../firebase';
import { publishPublicHtmlSnapshot } from '../services/cloudSync';
import QRModal from './QRModal';

interface ShareModalProps {
  isOpen?: boolean;
  open?: boolean;
  onClose: () => void;
  title: string;
  rawMessage?: string;
  text?: string;
  elementIdToPrint?: string;
  fileName?: string;
  autoPrint?: boolean;
  isLandscape?: boolean;
}

export default function ShareModal({
  isOpen,
  open,
  onClose,
  title,
  rawMessage,
  text,
  elementIdToPrint,
  fileName: propFileName,
  autoPrint,
  isLandscape = false
}: ShareModalProps) {
  const { isPro } = usePaywall();
  const displayOpen = isOpen !== undefined ? isOpen : open;
  const message = rawMessage !== undefined ? rawMessage : text || '';

  const [copied, setCopied] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [pendingShareFile, setPendingShareFile] = useState<File | null>(null);
  const [publicQrUrl, setPublicQrUrl] = useState<string | null>(null);
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [printOptions, setPrintOptions] = useState<PrintDocumentOptions>(DEFAULT_PRINT_OPTIONS);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!displayOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [displayOpen, onClose]);

  useEffect(() => {
    if (displayOpen && autoPrint) {
       setTimeout(() => {
           handlePrint();
       }, 500);
    }
  }, [displayOpen, autoPrint]);

  if (!displayOpen) return null;



  const handleCopy = () => {
    if (!message) return;
    navigator.clipboard.writeText(message);
    setCopied(true);
    toast.success('Resumen copiado');
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = async () => {
    if (!isPro) {
      toast.error('La impresión de reportes es exclusiva para miembros PRO 💎', { duration: 4000 });
      return;
    }

    if (!elementIdToPrint) {
      toast.error('No se ha especificado el contenido a imprimir.');
      return;
    }

    setIsGenerating(true);

    if (Capacitor.isNativePlatform()) {
      // En la app nativa: generar PDF y usar el printer nativo
      toast.loading('Generando PDF para imprimir...', { id: 'pdf-gen' });
      try {
        await new Promise(r => setTimeout(r, 100));
        const pdfBlob = await generatePdfBlob(elementIdToPrint, isLandscape, { ...printOptions, skipPrompt: true });
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = reject;
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(pdfBlob);
        });
        const base64String = base64Data.split(',')[1];
        const safeName = propFileName
          ? propFileName.endsWith('.pdf') ? propFileName : `${propFileName}.pdf`
          : `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'reporte'}.pdf`;
        toast.dismiss('pdf-gen');
        // @ts-ignore
        const { Printer } = await import('@capgo/capacitor-printer');
        await Printer.printBase64({ data: base64String, mimeType: 'application/pdf', name: safeName });
        onClose();
      } catch (err) {
        console.error('Error printing natively:', err);
        toast.error('Error en impresión nativa. Compartiendo PDF...', { id: 'pdf-gen' });
        handleNativeShare('Imprimir');
      } finally {
        setIsGenerating(false);
      }
    } else {
      // Web: abrir ventana de impresión aislada con todo el CSS de la página
      // Produce calidad vectorial perfecta — fuentes, colores y diseño exactos
      toast.loading('Preparando impresión...', { id: 'pdf-gen' });
      try {
        await new Promise(r => setTimeout(r, 200));
        await printElementAsDocument(elementIdToPrint, title, isLandscape, { ...printOptions, skipPrompt: true });
        toast.dismiss('pdf-gen');
        onClose();
      } catch (err) {
        console.error('Error al imprimir:', err);
        toast.dismiss('pdf-gen');
        toast.error('Error al preparar la impresión. Intentando descarga...');
        // Fallback: descargar/compartir PDF compatible con iOS
        try {
          const pdfBlob = await generatePdfBlob(elementIdToPrint, isLandscape, { ...printOptions, skipPrompt: true });
          const safeName = propFileName
            ? propFileName.endsWith('.pdf') ? propFileName : `${propFileName}.pdf`
            : `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'reporte'}.pdf`;
          await deliverPdfBlob(pdfBlob, safeName, { title });
        } catch (pdfErr) {
          console.error('Fallback PDF también falló:', pdfErr);
        }
      } finally {
        setIsGenerating(false);
      }
    }
  };

  const handleNativeShare = async (optLabel: string) => {
    if (!isPro) {
      toast.error('La exportación en PDF es exclusiva para miembros PRO 💎', { duration: 4000 });
      return;
    }

    if (!elementIdToPrint) {
      toast.error("No se ha especificado el contenido a imprimir.");
      return;
    }

    setIsGenerating(true);
    toast.loading('Generando PDF...', { id: 'pdf-gen' });

    try {
      // Delay más generoso para que el toast se muestre Y el navegador termine de pintar
      // antes de que html2canvas bloquee el hilo principal
      await new Promise((resolve) => setTimeout(resolve, 300));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const pdfBlob = await generatePdfBlob(elementIdToPrint, isLandscape, { ...printOptions, skipPrompt: true });

      const safeName = propFileName ?
      propFileName.endsWith('.pdf') ? propFileName : `${propFileName}.pdf` :
      `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'reporte'}.pdf`;
      const fileName = safeName;

      if (Capacitor.isNativePlatform()) {
        try {
          // Convert blob to base64
          const base64Data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(pdfBlob);
          });
          const base64String = base64Data.split(',')[1];

          const savedFile = await Filesystem.writeFile({
            path: fileName,
            data: base64String,
            directory: Directory.Cache
          });

          await Share.share({
            title: title || 'Reporte de Seguridad',
            text: message || 'Adjunto el reporte PDF.',
            files: [savedFile.uri],
            dialogTitle: 'Compartir PDF'
          });
          toast.success('¡Compartido con éxito!', { id: 'pdf-gen' });
        } catch (nativeErr) {
          console.error("Error nativo al compartir:", nativeErr);
          toast.error('Error al compartir en dispositivo móvil.', { id: 'pdf-gen' });
        }
        return;
      }

      const triggerDownload = () => {
        void deliverPdfBlob(pdfBlob, fileName, { title: title || fileName, text: message });
        toast.success('¡PDF listo!', { id: 'pdf-gen' });
      };

      const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
      const shareData = { files: [file] };

      const fallbackShare = () => {
        triggerDownload();
        if (!isMobile) {
          const opt = options.find((o) => o.label === optLabel);
          if (opt && opt.url && optLabel !== 'Imprimir') {
            setTimeout(() => {
              window.open(opt.url, '_blank');
              toast.success(`PDF listo. Adjúntalo en ${optLabel}.`, { id: 'pdf-gen' });
            }, 1000);
          }
        }
      };

      if (navigator.canShare && navigator.canShare(shareData)) {
        try {
          await navigator.share(shareData);
          toast.success('¡Compartido con éxito!', { id: 'pdf-gen' });
        } catch (shareErr: any) {
          console.warn("Native share failed, falling back:", shareErr);
          if (shareErr.name === 'NotAllowedError' || shareErr.message?.toLowerCase().includes('user gesture')) {
            setPendingShareFile(file);
            toast.success('PDF listo. Toca el botón para enviar.', { id: 'pdf-gen', duration: 4000 });
          } else if (shareErr.name === 'AbortError') {
            // El usuario canceló el selector de compartir — no es un error
            toast.dismiss('pdf-gen');
          } else {
            fallbackShare();
          }
        }
      } else {
        fallbackShare();
      }
    } catch (error: any) {
      console.error("Error generating/sharing PDF:", error);
      toast.error(`Error: ${error?.message || 'Error desconocido al generar PDF'}`, { id: 'pdf-gen', duration: 5000 });
    } finally {
      setIsGenerating(false);
    }
  };


  const handleDirectDownload = async () => {
    if (!isPro) {
      toast.error('La descarga de PDFs es exclusiva para miembros PRO 💎', { duration: 4000 });
      return;
    }

    if (!elementIdToPrint) {
      toast.error("No se ha especificado el contenido a descargar.");
      return;
    }

    setIsGenerating(true);
    toast.loading('Generando PDF...', { id: 'pdf-gen' });

    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const pdfBlob = await generatePdfBlob(elementIdToPrint, isLandscape, { ...printOptions, skipPrompt: true });

      const safeName = propFileName ?
        (propFileName.endsWith('.pdf') ? propFileName : `${propFileName}.pdf`) :
        `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'reporte'}.pdf`;

      if (Capacitor.isNativePlatform()) {
        try {
          const base64Data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(pdfBlob);
          });
          const base64String = base64Data.split(',')[1];

          await Filesystem.writeFile({
            path: safeName,
            data: base64String,
            directory: Directory.Cache
          });

          toast.success('¡PDF descargado con éxito!', { id: 'pdf-gen' });
          onClose();
        } catch (nativeErr) {
          console.error("Error al guardar archivo nativo:", nativeErr);
          toast.error('Error al guardar el archivo PDF.', { id: 'pdf-gen' });
        }
        return;
      }

      // Web direct download (compatible con iOS/iPhone PWA y escritorio)
      const delivery = await deliverPdfBlob(pdfBlob, safeName, { title: title || safeName, text: message });
      toast.success(
        delivery === 'sheet' ? 'PDF listo para guardar o compartir' : '¡PDF descargado con éxito!',
        { id: 'pdf-gen' }
      );
      onClose();
    } catch (error: any) {
      console.error("Error generating/downloading PDF:", error);
      toast.error(`Error: ${error?.message || 'Error al descargar PDF'}`, { id: 'pdf-gen', duration: 5000 });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleShowPublicQr = async () => {
    const targetId = elementIdToPrint || 'pdf-content';
    const el = document.getElementById(targetId) || document.querySelector('.pdf-container') as HTMLElement | null;
    if (!el) {
      toast.error('No se encontró el documento para generar el código QR.');
      return;
    }

    setIsGeneratingQr(true);
    const toastId = toast.loading('Preparando vista pública para QR...');
    try {
      const clone = el.cloneNode(true) as HTMLElement;
      clone.classList.remove('ats-pdf-offscreen', 'print-only', 'print-only-strict', 'hidden');
      clone.removeAttribute('data-pdf-offscreen');
      clone.style.display = 'block';
      clone.style.position = 'static';
      clone.style.left = 'auto';
      clone.style.top = 'auto';
      clone.style.zIndex = 'auto';
      clone.style.opacity = '1';
      clone.style.visibility = 'visible';
      clone.style.pointerEvents = 'auto';

      // Asegurar que ningún hijo oculto por clases de impresión quede invisible en el visor QR
      clone.querySelectorAll('.print-only, .print-only-strict').forEach((node) => {
        const htmlNode = node as HTMLElement;
        htmlNode.classList.remove('print-only', 'print-only-strict');
        htmlNode.style.display = 'block';
        htmlNode.style.visibility = 'visible';
        htmlNode.style.opacity = '1';
        if (htmlNode.style.position === 'fixed' || htmlNode.style.left?.includes('-999')) {
          htmlNode.style.position = 'static';
          htmlNode.style.left = 'auto';
          htmlNode.style.top = 'auto';
        }
      });
      clone.querySelectorAll('.no-print').forEach((node) => node.remove());

      // Convertir cualquier <canvas> (como firmas o QR internos) a <img> dataURL
      const origCanvases = el.querySelectorAll('canvas');
      const cloneCanvases = clone.querySelectorAll('canvas');
      origCanvases.forEach((origC, idx) => {
        try {
          const dataUrl = origC.toDataURL('image/png');
          const img = document.createElement('img');
          img.src = dataUrl;
          img.style.width = `${origC.clientWidth || origC.width}px`;
          img.style.height = `${origC.clientHeight || origC.height}px`;
          img.style.display = 'inline-block';
          if (cloneCanvases[idx] && cloneCanvases[idx].parentNode) {
            cloneCanvases[idx].parentNode?.replaceChild(img, cloneCanvases[idx]);
          }
        } catch {
          /* ignore */
        }
      });

      const uid = auth.currentUser?.uid || 'guest';
      const snapshotId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const ok = await publishPublicHtmlSnapshot(uid, snapshotId, title || 'Reporte HYS', clone.outerHTML, isLandscape);
      toast.dismiss(toastId);

      if (ok) {
        const shareUrl = `${window.location.origin}/v/${uid}/snapshot/${snapshotId}`;
        setPublicQrUrl(shareUrl);
      } else {
        toast.error('No se pudo sincronizar el QR público en la nube.');
      }
    } catch (err) {
      console.error('Error al generar QR público:', err);
      toast.error('Error al generar el QR público.', { id: toastId });
    } finally {
      setIsGeneratingQr(false);
    }
  };

  const options = [
  {
    label: 'WhatsApp',
    icon:
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>,

    url: `https://wa.me/?text=${encodeURIComponent(message)}`,
    bg: '#25D366',
    color: '#ffffff',
    hijack: true
  },
  {
    label: 'Correo',
    icon: <Mail size={22} />,
    url: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`,
    bg: '#3b82f6',
    color: '#ffffff',
    hijack: true
  },
  {
    label: 'Descargar',
    icon: <Download size={22} />,
    onClick: handleDirectDownload,
    bg: '#8b5cf6',
    color: '#ffffff',
    hijack: false
  },
  {
    label: 'Imprimir',
    icon: <Printer size={22} />,
    onClick: handlePrint,
    bg: '#1e293b',
    color: '#ffffff',
    hijack: false
  }];

  if (autoPrint) {
    return <div style={{ display: 'none' }} className="print-hidden-helper"></div>;
  }

  return createPortal(
    <div className="share-modal-overlay" onClick={onClose}>
            <div className="share-modal-container" onClick={(e) => e.stopPropagation()}>
                
                <button
          onClick={onClose}
          className="share-close-btn"
          title="Cerrar">
                    ✕
                </button>

                <div className="share-modal-content">
                    <div className="share-drag-handle" />

                    <div className="share-header">
                        <div className="share-logo-box">
                            <img
                src="/logo.png"
                alt="Logo"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                  const parent = (e.target as HTMLImageElement).parentElement;
                  if (parent) parent.innerHTML = '<div style="color:var(--color-primary)"><svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg></div>';
                }} className="w-[100%] h-[100%] object-" />
              
                        </div>
                        <h2 className="share-title">
                            Compartir Reporte
                        </h2>
                        <p className="share-subtitle">
                            {title}
                        </p>
                    </div>

                    {elementIdToPrint && (
                      <div
                        style={{
                          background: 'var(--color-background)',
                          border: '1px solid var(--color-border)',
                          borderRadius: '10px',
                          padding: '10px 12px',
                          marginBottom: '12px',
                          textAlign: 'left',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)' }}>
                            Contenido PDF
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => setPrintOptions((p) => ({ ...p, contentMode: 'filled' }))}
                              style={{
                                padding: '4px 9px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                border: printOptions.contentMode === 'filled' ? '1px solid #F59E0B' : '1px solid var(--color-border)',
                                background: printOptions.contentMode === 'filled' ? '#F59E0B' : 'var(--color-surface)',
                                color: printOptions.contentMode === 'filled' ? '#0B0D10' : 'var(--color-text-muted)'
                              }}
                            >
                              Con datos
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPrintOptions((p) => ({
                                  ...p,
                                  contentMode: 'blank',
                                  signatureMode: p.signatureMode === 'include' ? 'blank' : p.signatureMode
                                }))
                              }
                              style={{
                                padding: '4px 9px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                border: printOptions.contentMode === 'blank' ? '1px solid #F59E0B' : '1px solid var(--color-border)',
                                background: printOptions.contentMode === 'blank' ? '#F59E0B' : 'var(--color-surface)',
                                color: printOptions.contentMode === 'blank' ? '#0B0D10' : 'var(--color-text-muted)'
                              }}
                            >
                              En blanco (a mano)
                            </button>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)' }}>
                            Firmas
                          </span>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => setPrintOptions((p) => ({ ...p, signatureMode: 'include' }))}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                border: printOptions.signatureMode === 'include' ? '1px solid #F59E0B' : '1px solid var(--color-border)',
                                background: printOptions.signatureMode === 'include' ? '#F59E0B' : 'var(--color-surface)',
                                color: printOptions.signatureMode === 'include' ? '#0B0D10' : 'var(--color-text-muted)'
                              }}
                            >
                              Guardada
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintOptions((p) => ({ ...p, signatureMode: 'blank' }))}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                border: printOptions.signatureMode === 'blank' ? '1px solid #F59E0B' : '1px solid var(--color-border)',
                                background: printOptions.signatureMode === 'blank' ? '#F59E0B' : 'var(--color-surface)',
                                color: printOptions.signatureMode === 'blank' ? '#0B0D10' : 'var(--color-text-muted)'
                              }}
                            >
                              En blanco
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const chosen = await openPrintOptionsModal(title, { ...printOptions, signatureMode: 'custom' });
                                if (chosen) setPrintOptions(chosen);
                              }}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                border: printOptions.signatureMode === 'custom' ? '1px solid #F59E0B' : '1px solid var(--color-border)',
                                background: printOptions.signatureMode === 'custom' ? '#F59E0B' : 'var(--color-surface)',
                                color: printOptions.signatureMode === 'custom' ? '#0B0D10' : 'var(--color-text-muted)'
                              }}
                            >
                              Elegir / Dibujar
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="m-[0.75rem_0] text-center">
                        <p className="m-[0_0_0.6rem] text-[0.75rem] font-[800] text-[var(--color-text)]">
                            {elementIdToPrint ? 'Enviá el PDF por:' : 'Compartir enlace:'}
                        </p>

                        <div className="share-grid">
                            {pendingShareFile ?
              <button
                onClick={async () => {
                  try {
                    await navigator.share({ files: [pendingShareFile] });
                    setPendingShareFile(null);
                  } catch (e) {
                    console.warn(e);
                  }
                }}
                className="share-item-button share-btn-now">
                
                                    ¡Compartir Ahora! 🚀
                                </button> :
              options.map((opt) => {
                const isHijacked = opt.hijack && elementIdToPrint;

                return (
                  <a
                    key={opt.label}
                    href={opt.onClick ? '#' : isHijacked ? '#' : opt.url}
                    target={isHijacked ? '_self' : '_blank'}
                    rel="noreferrer"
                    onClick={async (e) => {
                      if (opt.onClick) {
                        e.preventDefault();
                        opt.onClick();
                      } else if (isHijacked) {
                        e.preventDefault();
                        if (isGenerating) return;
                        await handleNativeShare(opt.label);
                      }
                    }}
                    className="share-item-button share-opt-btn"
                    style={{
                      background: opt.bg,
                      border: `1px solid ${opt.color}20`,
                      color: opt.color,
                      opacity: isGenerating && isHijacked ? 0.7 : 1,
                      pointerEvents: isGenerating && isHijacked ? 'none' : 'auto'
                    }}>
                    
                                        <span className="flex shrink-0">
                                            {isGenerating && isHijacked ? <div className="spinner-mini" /> : opt.icon}
                                        </span>
                                        {isGenerating && isHijacked ? 'Generando...' : opt.label}
                                    </a>);

              })}
                        </div>
                    </div>

                    {elementIdToPrint && (
                      <div className="mb-3">
                        <button
                          type="button"
                          onClick={handleShowPublicQr}
                          disabled={isGeneratingQr}
                          style={{
                            width: '100%',
                            padding: '0.85rem 1rem',
                            borderRadius: '14px',
                            background: 'linear-gradient(135deg, #059669, #10b981)',
                            color: '#ffffff',
                            border: 'none',
                            fontWeight: 900,
                            fontSize: '0.88rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.5rem',
                            cursor: isGeneratingQr ? 'wait' : 'pointer',
                            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
                          }}
                        >
                          <QrCode size={20} />
                          <span>{isGeneratingQr ? 'Generando QR Público...' : 'Mostrar Código QR (Ver sin loguearse)'}</span>
                        </button>
                      </div>
                    )}

                    {publicQrUrl && (
                      <QRModal
                        text={publicQrUrl}
                        title={title || 'Reporte Público H&S'}
                        onClose={() => setPublicQrUrl(null)}
                      />
                    )}

                    {message ?
          <div className="share-message-box">
                            <button
              onClick={handleCopy}
              className="share-copy-btn"
              style={{
                background: copied ? '#22c55e' : 'var(--color-surface)',
                color: copied ? 'white' : 'var(--color-primary)'
              }}>
              
                                {copied ? <Check size={16} /> : <Copy size={16} />}
                            </button>
                            <p className="share-message-text">
                                {message}
                            </p>
                        </div> :
          null}

                    {/* Safe area padding for iOS home bar */}
                    <div className="mobile-safe-area" />
                </div>

                <style>{`
                    @media print {
                        .share-modal-overlay,
                        .share-modal-container {
                            display: none !important;
                        }
                    }
                    .share-modal-overlay {
                        position: fixed;
                        top: 0; left: 0; right: 0; bottom: 0;
                        background-color: rgba(15, 23, 42, 0.85);
                        backdrop-filter: blur(12px);
                        -webkit-backdrop-filter: blur(12px);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        z-index: 999999;
                        padding: 1.5rem;
                        box-sizing: border-box;
                    }
                    .share-modal-container {
                        position: relative;
                        width: 100%;
                        max-width: min(440px, 100%);
                        box-sizing: border-box;
                    }
                    .share-modal-content {
                        background: var(--color-surface);
                        border-radius: 28px;
                        width: 100%;
                        max-height: 85vh;
                        overflow-y: auto;
                        padding: 2rem;
                        box-shadow: 0 25px 70px -10px rgba(0, 0, 0, 0.5);
                        border: 1px solid rgba(255,255,255,0.1);
                        position: relative;
                        box-sizing: border-box;
                    }
                    .share-drag-handle {
                        display: none;
                        width: 40px;
                        height: 4px;
                        background: var(--color-border);
                        border-radius: 9999px;
                        margin: 0 auto 1rem;
                        opacity: 0.6;
                    }
                    .share-close-btn {
                        position: absolute;
                        top: 1rem;
                        right: 1rem;
                        background: #ef4444;
                        border: none;
                        border-radius: 50%;
                        width: 40px;
                        height: 40px;
                        cursor: pointer;
                        color: #ffffff;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        z-index: 10;
                        box-shadow: 0 4px 14px rgba(239, 68, 68, 0.35);
                        transition: all 0.2s;
                        font-size: 1.1rem;
                        font-weight: 900;
                    }
                    .share-close-btn:hover {
                        background: #dc2626;
                        transform: scale(1.1);
                        box-shadow: 0 6px 20px rgba(239, 68, 68, 0.5);
                    }
                    .share-header {
                        text-align: center;
                        margin-bottom: 1.5rem;
                    }
                    .share-logo-box {
                        width: 72px;
                        height: 72px;
                        background: #ffffff;
                        border-radius: 20px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        margin: 0 auto 0.75rem;
                        box-shadow: 0 6px 20px -4px rgba(0, 0, 0, 0.2);
                        padding: 8px;
                        border: 1px solid var(--color-border);
                    }
                    .share-title {
                        font-size: 1.35rem;
                        font-weight: 900;
                        color: var(--color-text);
                        margin-bottom: 0.35rem;
                        letter-spacing: -0.3px;
                        word-break: normal;
                        overflow-wrap: break-word;
                        hyphens: manual;
                        line-height: 1.25;
                    }
                    .share-subtitle {
                        color: var(--color-text-muted);
                        font-size: 0.82rem;
                        font-weight: 600;
                        margin: 0;
                        padding: 0 0.5rem;
                        line-height: 1.4;
                        word-break: normal;
                        overflow-wrap: break-word;
                        hyphens: manual;
                    }
                    .share-grid {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 0.6rem;
                    }
                    .share-item-button {
                        display: flex;
                        align-items: center;
                        gap: 0.5rem;
                        border-radius: 14px;
                        text-decoration: none;
                        font-weight: 800;
                        transition: all 0.2s;
                        justify-content: center;
                        cursor: pointer;
                        white-space: nowrap;
                    }
                    .share-btn-now {
                        padding: 0.9rem;
                        background: #22c55e;
                        border: 1px solid rgba(255,255,255,0.2);
                        color: #ffffff;
                        font-size: 0.9rem;
                        grid-column: 1 / -1;
                        box-shadow: 0 4px 15px rgba(34, 197, 94, 0.4);
                    }
                    .share-opt-btn {
                        padding: 0.85rem 0.5rem;
                        font-size: 0.88rem;
                    }
                    .share-message-box {
                        padding: 0.85rem 1rem;
                        background: var(--color-background);
                        border-radius: 14px;
                        border: 1.5px dashed var(--color-border);
                        position: relative;
                        margin-top: 0.75rem;
                        min-width: 0;
                    }
                    .share-copy-btn {
                        position: absolute;
                        right: 0.6rem;
                        top: 50%;
                        transform: translateY(-50%);
                        border: 1px solid var(--color-border);
                        border-radius: 10px;
                        padding: 0.5rem;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        box-shadow: 0 4px 10px rgba(0,0,0,0.05);
                        transition: all 0.2s;
                    }
                    .share-message-text {
                        font-size: 0.78rem;
                        color: var(--color-text-muted);
                        margin: 0;
                        padding-right: 2.8rem;
                        word-break: normal;
                        overflow-wrap: break-word;
                        hyphens: manual;
                        white-space: pre-wrap;
                        font-weight: 600;
                        line-height: 1.45;
                    }
                    .mobile-safe-area {
                        display: none;
                    }
                    .share-item-button:hover {
                        filter: brightness(0.92);
                        transform: translateY(-2px);
                        box-shadow: 0 6px 16px rgba(0,0,0,0.18);
                    }
                    .share-item-button:active {
                        transform: translateY(0px);
                        filter: brightness(0.85);
                    }
                    .spinner-mini {
                        width: 18px;
                        height: 18px;
                        border: 2px solid currentColor;
                        border-radius: 50%;
                        border-top-color: transparent;
                        animation: spin 0.8s linear infinite;
                    }
                    @keyframes spin {
                        to { transform: rotate(360deg); }
                    }
                    @keyframes slideUp {
                        from { transform: translateY(100%); }
                        to { transform: translateY(0); }
                    }
                    @media (max-width: 767px) {
                        .share-modal-overlay {
                            align-items: center;
                            padding: 1rem;
                        }
                        .share-modal-container {
                            max-width: 100%;
                            width: 100%;
                        }
                        .share-modal-content {
                            border-radius: 24px;
                            max-height: 90vh;
                            padding: 1.5rem 1.25rem;
                            border-bottom: 1px solid rgba(255,255,255,0.1);
                            animation: fadeInScale 0.25s cubic-bezier(0.16, 1, 0.3, 1);
                        }
                        .share-drag-handle {
                            display: none;
                        }
                        .share-close-btn {
                            position: absolute;
                            top: 0.75rem;
                            right: 0.75rem;
                            width: 44px;
                            height: 44px;
                            background: #ef4444;
                            color: #ffffff;
                            border-radius: 50%;
                            z-index: 999999;
                            box-shadow: 0 4px 16px rgba(239, 68, 68, 0.5);
                            font-size: 1.15rem;
                        }
                        .share-header {
                            margin-bottom: 1rem;
                            margin-top: 1.5rem;
                        }
                        .share-logo-box {
                            display: none;
                        }
                        .share-title {
                            font-size: 1.15rem;
                        }
                        .share-subtitle {
                            font-size: 0.8rem;
                        }
                        .share-grid {
                            grid-template-columns: 1fr 1fr;
                            gap: 0.5rem;
                        }
                        .share-opt-btn {
                            padding: 0.75rem 0.5rem;
                            font-size: 0.8rem;
                            border-radius: 14px;
                        }
                        .mobile-safe-area {
                            display: block;
                            height: env(safe-area-inset-bottom, 12px);
                        }
                    }
                    @keyframes fadeInScale {
                        from { opacity: 0; transform: scale(0.93); }
                        to { opacity: 1; transform: scale(1); }
                    }
                `}</style>
            </div>
        </div>,
    document.body
  );
};