import type { jsPDF } from 'jspdf';
import {
  openPrintOptionsModal,
  applyPrintOptionsToClone,
  type PrintDocumentOptions
} from './printOptions';

/**
 * Convierte un color oklch(L C H) / oklab a un valor rgb() sRGB compatible con Canvas.
 * Usamos una conversión matemática real para no depender del contexto 2D del navegador.
 */
function oklchToRgb(l: number, c: number, h: number): string {
  // oklch → oklab
  const hRad = (h * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  // oklab → XYZ (D65)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const L3 = l_ ** 3;
  const M3 = m_ ** 3;
  const S3 = s_ ** 3;

  const X = 1.2270138511 * L3 - 0.5577999807 * M3 + 0.2812561490 * S3;
  const Y = -0.0405801784 * L3 + 1.1122568696 * M3 - 0.0716766787 * S3;
  const Z = -0.0763812845 * L3 - 0.4214819784 * M3 + 1.5861632204 * S3;

  // XYZ D65 → linear sRGB
  const rLin =  3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
  const gLin = -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z;
  const bLin =  0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;

  // Linear sRGB → gamma-corrected sRGB
  const toSrgb = (v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    return clamped <= 0.0031308
      ? Math.round(clamped * 12.92 * 255)
      : Math.round((1.055 * Math.pow(clamped, 1 / 2.4) - 0.055) * 255);
  };

  return `rgb(${toSrgb(rLin)}, ${toSrgb(gLin)}, ${toSrgb(bLin)})`;
}

/**
 * Convierte color(srgb R G B / A) → rgba()
 */
function colorSrgbToRgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a})`;
}

/**
 * Parsea y convierte cualquier color CSS moderno a un valor compatible con html2canvas.
 */
function convertModernColor(val: string): string {
  if (!val || typeof val !== 'string') return val;

  // oklch(L% C H) o oklch(L C H / A)
  if (val.includes('oklch')) {
    const m = val.match(/oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
    if (m) {
      const L = val.includes('%') && m[1].endsWith('%') ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
      const C = parseFloat(m[2]);
      const H = parseFloat(m[3]);
      // Normalise L si viene en rango 0-100 como porcentaje
      const Ln = L > 1 ? L / 100 : L;
      return oklchToRgb(Ln, C, H);
    }
  }

  // color(srgb R G B) o color(srgb R G B / A)
  if (val.includes('color(srgb')) {
    const m = val.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/);
    if (m) {
      return colorSrgbToRgba(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), m[4] ? parseFloat(m[4]) : 1);
    }
  }

  // oklab(L A B / alpha) — fallback
  if (val.includes('oklab')) {
    const m = val.match(/oklab\(\s*([\d.]+)%?\s+([\d.-]+)\s+([\d.-]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/);
    if (m) {
      const L = parseFloat(m[1]) > 1 ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
      const a = parseFloat(m[2]);
      const b = parseFloat(m[3]);
      // oklab → oklch para reutilizar la función
      const C = Math.sqrt(a * a + b * b);
      const H = (Math.atan2(b, a) * 180) / Math.PI;
      return oklchToRgb(L, C, H < 0 ? H + 360 : H);
    }
  }

  return val;
}

const NEEDS_CONVERSION = (v: string) =>
  v.includes('oklch') || v.includes('oklab') || v.includes('color(srgb');

function isPrintBlockedForFreeUser(): boolean {
  if (typeof document === 'undefined') return false;
  return document.body.classList.contains('not-pro-user');
}

function triggerPrintPaywall(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'print' } }));
  }
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleTouch =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  return isAppleTouch;
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as any)?.standalone === true
  );
}

/**
 * Muestra una hoja ligera con gesto táctil fresco para iOS cuando navigator.share()
 * expira tras la generación asíncrona del PDF, garantizando que el usuario pueda
 * abrir, guardar en Archivos o imprimir (AirPrint) el documento en modo PWA.
 */
function showIOSPdfActionSheet(blob: Blob, fileName: string, title: string): void {
  if (typeof document === 'undefined') return;

  const existing = document.getElementById('hys-ios-pdf-sheet');
  if (existing) existing.remove();

  const safeFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const blobUrl = URL.createObjectURL(blob);
  const file = new File([blob], safeFileName, { type: 'application/pdf' });

  const overlay = document.createElement('div');
  overlay.id = 'hys-ios-pdf-sheet';
  overlay.className = 'no-print';
  overlay.style.cssText = [
    'position: fixed',
    'inset: 0',
    'z-index: 999999',
    'background: rgba(2, 6, 23, 0.72)',
    'backdrop-filter: blur(8px)',
    '-webkit-backdrop-filter: blur(8px)',
    'display: flex',
    'align-items: flex-end',
    'justify-content: center',
    'padding: 16px',
    'padding-bottom: max(20px, env(safe-area-inset-bottom))'
  ].join('; ');

  const card = document.createElement('div');
  card.style.cssText = [
    'width: 100%',
    'max-width: 420px',
    'background: #0f172a',
    'color: #f8fafc',
    'border: 1px solid #334155',
    'border-radius: 20px',
    'padding: 20px',
    'box-shadow: 0 24px 60px rgba(0,0,0,0.6)',
    'font-family: Inter, system-ui, -apple-system, sans-serif'
  ].join('; ');

  const heading = document.createElement('div');
  heading.textContent = 'PDF listo';
  heading.style.cssText = 'font-size: 16px; font-weight: 800; margin-bottom: 6px; color: #f8fafc;';

  const sub = document.createElement('div');
  sub.textContent = `${safeFileName} — Tocá para guardar en Archivos, compartir o imprimir (AirPrint).`;
  sub.style.cssText = 'font-size: 13px; color: #94a3b8; margin-bottom: 16px; line-height: 1.4; word-break: break-word;';

  const cleanup = () => {
    overlay.remove();
    setTimeout(() => {
      try { URL.revokeObjectURL(blobUrl); } catch {}
    }, 60000);
  };

  const btnPrimary = document.createElement('button');
  btnPrimary.type = 'button';
  btnPrimary.textContent = 'Guardar / Compartir / Imprimir PDF';
  btnPrimary.style.cssText = [
    'width: 100%',
    'padding: 13px 16px',
    'border-radius: 12px',
    'border: none',
    'background: #f59e0b',
    'color: #0b0d10',
    'font-size: 15px',
    'font-weight: 800',
    'cursor: pointer',
    'margin-bottom: 10px'
  ].join('; ');

  btnPrimary.onclick = async () => {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: title || safeFileName,
          files: [file]
        });
        cleanup();
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
    }
    window.open(blobUrl, '_blank', 'noopener');
    cleanup();
  };

  const btnOpen = document.createElement('a');
  btnOpen.href = blobUrl;
  btnOpen.target = '_blank';
  btnOpen.rel = 'noopener noreferrer';
  btnOpen.download = safeFileName;
  btnOpen.textContent = 'Abrir / Descargar en Safari';
  btnOpen.style.cssText = [
    'display: block',
    'width: 100%',
    'text-align: center',
    'padding: 12px 16px',
    'border-radius: 12px',
    'border: 1px solid #334155',
    'background: #1e293b',
    'color: #e2e8f0',
    'font-size: 14px',
    'font-weight: 700',
    'text-decoration: none',
    'margin-bottom: 10px',
    'box-sizing: border-box'
  ].join('; ');
  btnOpen.onclick = () => {
    setTimeout(cleanup, 400);
  };

  const btnClose = document.createElement('button');
  btnClose.type = 'button';
  btnClose.textContent = 'Cerrar';
  btnClose.style.cssText = [
    'width: 100%',
    'padding: 10px 16px',
    'border-radius: 12px',
    'border: none',
    'background: transparent',
    'color: #94a3b8',
    'font-size: 14px',
    'font-weight: 600',
    'cursor: pointer'
  ].join('; ');
  btnClose.onclick = cleanup;

  overlay.onclick = (e) => {
    if (e.target === overlay) cleanup();
  };

  card.appendChild(heading);
  card.appendChild(sub);
  card.appendChild(btnPrimary);
  card.appendChild(btnOpen);
  card.appendChild(btnClose);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

/**
 * Entrega un Blob PDF de forma confiable en Desktop, Android y especialmente iPhone/iOS PWA.
 * En iOS evita revocar el Blob a los 1000ms y usa Web Share API (con fallback de hoja táctil)
 * para que el usuario pueda abrir, guardar en Archivos o imprimir con AirPrint.
 */
export async function deliverPdfBlob(
  blob: Blob,
  fileName: string,
  options?: { title?: string; text?: string; preferShare?: boolean }
): Promise<'shared' | 'downloaded' | 'sheet'> {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const title = options?.title || safeName;

  if (isIOSDevice()) {
    const file = new File([blob], safeName, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title,
          text: options?.text,
          files: [file]
        });
        return 'shared';
      } catch (err: any) {
        if (err?.name === 'AbortError') return 'shared';
        // En iOS, tras un await largo (>1s), navigator.share lanza NotAllowedError:
        // mostramos la hoja con gesto táctil fresco para compartir/guardar/imprimir sin fallos.
        showIOSPdfActionSheet(blob, safeName, title);
        return 'sheet';
      }
    }
    showIOSPdfActionSheet(blob, safeName, title);
    return 'sheet';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch {}
  }, 60000);
  return 'downloaded';
}

/**
 * Imprime o descarga un documento jsPDF de forma compatible con iPhone/iOS PWA.
 * En iOS evita el patrón de iframe 0x0 + autoPrint (roto en WebKit) y usa deliverPdfBlob.
 */
export async function printOrDownloadJsPdf(
  doc: jsPDF,
  fileName: string,
  downloadOnly: boolean
): Promise<void> {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;

  if (isIOSDevice()) {
    const blob = doc.output('blob');
    await deliverPdfBlob(blob, safeName, { title: safeName, preferShare: true });
    return;
  }

  if (downloadOnly) {
    doc.save(safeName);
    return;
  }

  doc.autoPrint();
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = blobUrl;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(blobUrl, '_blank');
      }
      setTimeout(() => {
        try {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          URL.revokeObjectURL(blobUrl);
        } catch {}
      }, 60000);
    }, 250);
  };
}

/**
 * Imprime un elemento HTML en una ventana aislada usando el motor nativo del navegador.
 * En iOS/iPhone PWA (donde iframe.contentWindow.print() falla o imprime en blanco),
 * genera el PDF y abre el flujo nativo de compartir / guardar / AirPrint.
 */
export async function printElementAsDocument(
  elementId: string,
  title: string = 'Documento',
  isLandscape: boolean = false,
  options?: PrintDocumentOptions
): Promise<void> {
  if (isPrintBlockedForFreeUser()) {
    triggerPrintPaywall();
    return;
  }

  let effectiveOptions: PrintDocumentOptions | undefined = options;
  if (!options?.skipPrompt) {
    const chosen = await openPrintOptionsModal(title, options);
    if (!chosen) return; // Usuario canceló
    effectiveOptions = chosen;
  }

  // En iPhone / iPad (Safari y PWA standalone), iframe.contentWindow.print() falla o imprime vacío.
  if (isIOSDevice()) {
    const pdfBlob = await generatePdfBlob(elementId, isLandscape, effectiveOptions);
    const suffix = effectiveOptions?.contentMode === 'blank' ? '_en_blanco' : '';
    const safeName = `${String(title || 'documento_hys').replace(/[^a-z0-9]/gi, '_').toLowerCase()}${suffix}.pdf`;
    await deliverPdfBlob(pdfBlob, safeName, { title, preferShare: true });
    return;
  }

  // Buscar la instancia más específica (preferir el nodo interno .pdf-container / .print-area si existen IDs duplicados)
  const matchingEls = Array.from(document.querySelectorAll(`[id="${elementId}"]`)) as HTMLElement[];
  const el =
    matchingEls.find(node => node.classList.contains('pdf-container') || node.classList.contains('print-area')) ||
    matchingEls[matchingEls.length - 1] ||
    document.getElementById(elementId);

  if (!el) throw new Error(`Elemento "${elementId}" no encontrado`);

  // Recopilar enlaces <link rel="stylesheet"> del documento principal
  const headLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map(link => link.outerHTML)
    .join('\n');

  // Recopilar CSS de la página (con fallback a textContent del <style> para Firefox cuando hay @import externo)
  let rawCss = '';
  try {
    rawCss = Array.from(document.styleSheets)
      .map(sheet => {
        try {
          return Array.from(sheet.cssRules)
            .map(r => r.cssText)
            .join('\n');
        } catch {
          if (sheet.ownerNode && sheet.ownerNode instanceof HTMLStyleElement) {
            return sheet.ownerNode.textContent || '';
          }
          return '';
        }
      })
      .join('\n');
  } catch {
    rawCss = '';
  }

  // Extraer reglas @import para ubicarlas al inicio absoluto del bloque <style>
  const importRules: string[] = [];
  const bodyCss = rawCss.replace(/@import\s+url\([^)]+\)\s*;?/gi, match => {
    importRules.push(match.endsWith(';') ? match : `${match};`);
    return '';
  });
  const pageCss = `${importRules.join('\n')}\n${bodyCss}`;

  const clonedEl = el.cloneNode(true) as HTMLElement;
  if (effectiveOptions) {
    applyPrintOptionsToClone(clonedEl, effectiveOptions);
  }
  const printHtml = clonedEl.outerHTML;

  const originUrl = typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';

  // Asegurar que el elemento impreso no herede clases ni posiciones off-screen y resolver rutas relativas de imágenes (/logo.png)
  const cleanHtml = printHtml
    .replace(/\bats-pdf-offscreen\b/g, '')
    .replace(/\bopacity-0\b/g, '')
    .replace(/\bpointer-events-none\b/g, '')
    .replace(/\baria-hidden="true"/gi, '')
    .replace(/src="\/([^"]*)"/gi, (_m, relPath) => `src="${originUrl}/${relPath}"`)
    .replace(
      /style="([^"]*)"/gi,
      (_match, styleContent) => {
        const sanitized = styleContent
          .replace(/position\s*:\s*(?:absolute|fixed)/gi, 'position: static')
          .replace(/left\s*:\s*-[0-9]+px/gi, 'left: 0')
          .replace(/top\s*:\s*-[0-9]+px/gi, 'top: 0')
          .replace(/opacity\s*:\s*0/gi, 'opacity: 1')
          .replace(/visibility\s*:\s*hidden/gi, 'visibility: visible')
          .replace(/z-index\s*:\s*-[0-9]+/gi, 'z-index: 1');
        return `style="${sanitized}"`;
      }
    );

  const safeTitle = String(title || 'Documento HYS')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const htmlDocument = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <base href="${originUrl}/" />
  <title>${safeTitle}</title>
  ${headLinks}
  <style>
    ${pageCss}

    @media print {
      @page {
        size: A4 ${isLandscape ? 'landscape' : 'portrait'};
        margin: 10mm 10mm 12mm 10mm;
      }
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Inter', 'Segoe UI', Arial, sans-serif !important;
      height: auto !important;
      min-height: 0 !important;
      display: block !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    body > * {
      position: static !important;
      left: auto !important;
      top: auto !important;
      margin: 0 auto !important;
      opacity: 1 !important;
      visibility: visible !important;
      display: block !important;
    }
    /* Neutralizar cualquier clase o estilo de posición offscreen - PREVALECE SIEMPRE */
    .ats-pdf-offscreen, #pdf-portal-container, #pdf-content-print, #pdf-content-forklift, #pdf-sheet-forklift, [id^="pdf-content"], [id^="pdf-sheet"], [id^="pdf-forklift"], [id^="pdf-"], [id*="construction-program"], .pdf-container, .print-area {
      position: static !important;
      left: 0 !important;
      top: 0 !important;
      z-index: auto !important;
      opacity: 1 !important;
      visibility: visible !important;
      display: block !important;
      width: 100% !important;
      max-width: 100% !important;
      background: #ffffff !important;
      margin: 0 !important;
      padding: 0 !important;
      box-sizing: border-box !important;
    }
    .print-area {
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      padding-left: 0 !important;
      padding-right: 0 !important;
      margin: 0 !important;
    }
    tr, td, th,
    .avoid-break,
    .avoid-break-strictly,
    .break-inside-avoid,
    .pdf-signatures-wrapper,
    .pdf-signatures-container,
    .pdf-brand-container,
    .signature-block,
    .ext-row,
    .hazard-row,
    [data-avoid-break] {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    thead { display: table-header-group !important; }
    tfoot { display: table-footer-group !important; }
    table {
      page-break-inside: auto !important;
      width: 100% !important;
      min-width: 0 !important;
      max-width: 100% !important;
      table-layout: fixed !important;
      border-collapse: collapse !important;
      box-sizing: border-box !important;
    }
    th, td {
      word-wrap: break-word !important;
      overflow-wrap: break-word !important;
      word-break: break-word !important;
      white-space: normal !important;
      box-sizing: border-box !important;
    }
  </style>
</head>
<body>
  <div class="pdf-container print-area" style="display:block !important; visibility:visible !important; opacity:1 !important; background:#ffffff !important; color:#0f172a !important; width:100% !important; max-width:100% !important; padding:0 1px !important; box-sizing:border-box !important;">
    ${cleanHtml}
  </div>
</body>
</html>`;

  // Usar iframe con dimensiones A4 reales fuera de pantalla y Blob URL para evitar que Firefox sobrescriba con about:blank
  const blob = new Blob([htmlDocument], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-modals allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = isLandscape ? '297mm' : '210mm';
  iframe.style.height = isLandscape ? '210mm' : '297mm';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.zIndex = '-9999';

  await new Promise<void>(resolve => {
    const timeout = setTimeout(resolve, 1200);
    iframe.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    iframe.src = blobUrl;
    document.body.appendChild(iframe);
  });

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      // Esperar brevemente a que las imágenes dentro del iframe terminen de cargarse sin perder la activación del usuario
      const images = Array.from(doc.querySelectorAll('img'));
      await Promise.all(
        images.map(img => {
          if (img.complete && img.naturalWidth > 0) return Promise.resolve();
          return new Promise<void>(resolve => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
            setTimeout(resolve, 500);
          });
        })
      );
    }
  } catch {
    // En algunos navegadores móviles (Chrome Android con iframe sandbox/blob), leer contentWindow.document
    // lanza SecurityError si el frame aún navega o se aísla el origen; continuamos de forma segura.
  }

  // Margen corto para mantener activo el user gesture de impresión en Chrome/Edge
  await new Promise(r => setTimeout(r, 120));

  try {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  } catch (err) {
    console.error('Error imprimiendo desde iframe, fallback a window.print:', err);
    window.print();
  } finally {
    setTimeout(() => {
      try {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        URL.revokeObjectURL(blobUrl);
      } catch {}
    }, 60000);
  }
}

/**
 * Genera un PDF desde un elemento HTML por su ID y lo devuelve como Blob.
 * Motor: html2canvas (rasterizado local) → jsPDF. Sin llamada a servidores externos.
 *
 * Mejoras v2:
 *  - Conversión matemática real de oklch/oklab/color(srgb) → rgb()
 *  - Patch de getComputedStyle para interceptar todos los valores de color al vuelo
 *  - Escala dinámica inteligente para no exceder el límite de Canvas (~16.8K × 16.8K px)
 *  - Timeout de 35s con limpieza garantizada del DOM
 */
export async function generatePdfBlob(
  elementId: string,
  isLandscape: boolean = false,
  options?: PrintDocumentOptions
): Promise<Blob> {
  if (isPrintBlockedForFreeUser()) {
    triggerPrintPaywall();
    throw new Error('PRO_PRINT_REQUIRED');
  }

  const TIMEOUT_MS = 35000;

  const generatePromise = (async (): Promise<Blob> => {
    // ── Encontrar el elemento ──────────────────────────────────────────────────
    const elements = document.querySelectorAll(`[id="${elementId}"]`);
    let originalElement: HTMLElement | null = null;
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i] as HTMLElement;
      if (el.closest('.active-portal-print') || el.closest('.ats-pdf-offscreen') || i === 0) {
        originalElement = el;
        break;
      }
    }
    if (!originalElement) throw new Error(`Elemento con id '${elementId}' no encontrado.`);

    await new Promise(r => setTimeout(r, 50));

    // ── Auto-detectar orientación apaisada (Landscape) solo si fue configurada explícitamente ──
    let effectiveLandscape = isLandscape;
    if (!effectiveLandscape && originalElement) {
      const isExplicitLandscape =
        originalElement.getAttribute('data-orientation') === 'landscape' ||
        originalElement.classList.contains('landscape-document') ||
        originalElement.classList.contains('ats-landscape') ||
        originalElement.querySelector('[data-orientation="landscape"], .landscape-document, .ats-landscape') !== null;
      if (isExplicitLandscape) {
        effectiveLandscape = true;
      }
    }

    // ── Dimensiones A4 internas exactas @ 96 DPI (con márgenes de 10mm por lado) ──
    const MM_TO_PX = 96 / 25.4; // 3.7795…
    const pageInnerWidthMM = (effectiveLandscape ? 297 : 210) - 20;
    const pageInnerHeightMM = (effectiveLandscape ? 210 : 297) - 20;
    const targetWidth = Math.floor(pageInnerWidthMM * MM_TO_PX);

    // ── Contenedor off-screen ─────────────────────────────────────────────────
    const offscreenContainer = document.createElement('div');
    offscreenContainer.setAttribute('data-pdf-offscreen', 'true');
    offscreenContainer.style.cssText = [
      'position: fixed',
      'left: 0',
      'top: 0',
      'z-index: -99999',
      `width: ${targetWidth}px`,
      'height: auto',
      'overflow: hidden',
      'visibility: visible',
      'opacity: 1',
      'pointer-events: none',
      'background: #ffffff',
      'margin: 0',
      'padding: 0'
    ].join('; ');

    const clone = originalElement.cloneNode(true) as HTMLElement;
    if (options) {
      applyPrintOptionsToClone(clone, options);
    }
    clone.style.cssText += [
      `; width: ${targetWidth}px !important`,
      `max-width: ${targetWidth}px !important`,
      'height: auto !important',
      'min-height: 0 !important',
      'display: block !important',
      'position: relative !important',
      'top: 0 !important',
      'left: 0 !important',
      'transform: none !important',
      'background: #ffffff !important',
      'color: #000000',
      'box-shadow: none !important',
      'border-radius: 0',
      'box-sizing: border-box !important',
      'margin: 0 auto !important',
      'opacity: 1 !important',
      'visibility: visible !important'
    ].join('; ');

    offscreenContainer.appendChild(clone);
    document.body.appendChild(offscreenContainer);

    // ── Patch 1: Convertir colores modernos en los estilos inline del clon ────
    const colorCache = new Map<string, string>();
    const cachedConvert = (val: string): string => {
      if (!NEEDS_CONVERSION(val)) return val;
      if (colorCache.has(val)) return colorCache.get(val)!;
      const result = convertModernColor(val);
      colorCache.set(val, result);
      return result;
    };

    clone.querySelectorAll('*').forEach((el: Element) => {
      const htmlEl = el as HTMLElement;

      // Convertir inline styles
      if (htmlEl.style?.cssText && NEEDS_CONVERSION(htmlEl.style.cssText)) {
        htmlEl.style.cssText = htmlEl.style.cssText.replace(
          /oklch\([^)]+\)|oklab\([^)]+\)|color\(srgb[^)]+\)/g,
          m => cachedConvert(m)
        );
      }

      // Expandir overflow/maxHeight para que el clon sea completamente visible
      const style = window.getComputedStyle(htmlEl);
      if (
        (style.overflow === 'hidden' || style.overflowY === 'hidden' || style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        htmlEl.clientHeight > 150
      ) {
        htmlEl.style.setProperty('overflow', 'visible', 'important');
        htmlEl.style.setProperty('overflow-y', 'visible', 'important');
        htmlEl.style.setProperty('overflow-x', 'hidden', 'important');
      }
      if (style.maxHeight !== 'none' && htmlEl.clientHeight > 150) {
        htmlEl.style.setProperty('max-height', 'none', 'important');
      }
      htmlEl.classList.remove('h-screen', 'max-h-screen', 'overflow-y-auto');
      if (htmlEl.clientHeight > 150) htmlEl.classList.remove('overflow-hidden');
    });

    // ── Patch 2: Interceptar getComputedStyle al vuelo durante html2canvas ────
    const originalGetComputedStyle = window.getComputedStyle;
    window.getComputedStyle = function (el: Element, pseudo?: string | null) {
      const style = originalGetComputedStyle(el, pseudo);
      return new Proxy(style, {
        get(target: any, prop: string) {
          if (prop === 'getPropertyValue') {
            return (p: string) => cachedConvert(target.getPropertyValue(p));
          }
          const val = target[prop];
          if (typeof val === 'string' && NEEDS_CONVERSION(val)) return cachedConvert(val);
          return typeof val === 'function' ? val.bind(target) : val;
        }
      });
    };

    // ── Patch 3: Limpiar alturas mínimas artificiales y max-heights en el clon ────
    clone.querySelectorAll('*').forEach((el: Element) => {
      const htmlEl = el as HTMLElement;
      // Remover min-h-[297mm] y min-h-screen en los hijos para evitar espacios en blanco o desfasajes
      if (htmlEl.className && typeof htmlEl.className === 'string') {
        if (htmlEl.className.includes('min-h-')) {
          htmlEl.style.setProperty('min-height', '0', 'important');
        }
      }
      // Asegurar que contenedores de firmas y bloques críticos tengan break-inside avoid nativo
      if (
        htmlEl.matches(
          '.pdf-signatures-wrapper, .pdf-signatures-container, .pdf-brand-container, .signature-block, .avoid-break, .avoid-break-strictly, .break-inside-avoid, tr, [data-avoid-break]'
        )
      ) {
        htmlEl.style.setProperty('page-break-inside', 'avoid', 'important');
        htmlEl.style.setProperty('break-inside', 'avoid', 'important');
      }
    });

    // ── Inyectar CSS global de soporte para saltos de página en el clon ───────
    const injectStyle = document.createElement('style');
    injectStyle.textContent = `
      tr, td, th,
      .avoid-break,
      .avoid-break-strictly,
      .break-inside-avoid,
      .pdf-signatures-wrapper,
      .pdf-signatures-container,
      .pdf-brand-container,
      .signature-block,
      .ext-row,
      .hazard-row,
      p, li, h1, h2, h3, h4,
      .report-callout,
      [data-avoid-break] {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        -webkit-column-break-inside: avoid !important;
      }
      p {
        orphans: 2 !important;
        widows: 2 !important;
      }
      .report-development-box {
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        background: transparent !important;
      }
      thead { display: table-header-group !important; }
      tfoot { display: table-footer-group !important; }
      table { page-break-inside: auto !important; }
      .page-break-before, .force-page-break {
        page-break-before: always !important;
        break-before: page !important;
      }
      img[width="1"][height="1"],
      body > div[style*="visibility: hidden"] > img,
      body > div[style*="nowrap"] > img {
        display: inline !important;
        vertical-align: baseline !important;
      }
    `;
    clone.insertBefore(injectStyle, clone.firstChild);

    // Inyectar también en document.head principal porque FontMetrics(document) mide en document.body
    const globalMetricsFix = document.createElement('style');
    globalMetricsFix.setAttribute('data-h2c-metrics-fix', 'true');
    globalMetricsFix.textContent = `
      img[width="1"][height="1"],
      body > div[style*="visibility: hidden"] > img,
      body > div[style*="nowrap"] > img {
        display: inline !important;
        vertical-align: baseline !important;
      }
    `;
    document.head.appendChild(globalMetricsFix);

    // Compensar el +2px hardcoded de html2canvas en FontMetrics (img.offsetTop - span.offsetTop + 2)
    const origFillText = CanvasRenderingContext2D.prototype.fillText;
    const origStrokeText = CanvasRenderingContext2D.prototype.strokeText;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, x: number, y: number, maxWidth?: number) {
      const adjustedY = this.textBaseline === 'alphabetic' ? y - 1.5 : y;
      if (maxWidth !== undefined) {
        return origFillText.call(this, text, x, adjustedY, maxWidth);
      }
      return origFillText.call(this, text, x, adjustedY);
    };
    CanvasRenderingContext2D.prototype.strokeText = function (text: string, x: number, y: number, maxWidth?: number) {
      const adjustedY = this.textBaseline === 'alphabetic' ? y - 1.5 : y;
      if (maxWidth !== undefined) {
        return origStrokeText.call(this, text, x, adjustedY, maxWidth);
      }
      return origStrokeText.call(this, text, x, adjustedY);
    };

    // ── Detectar y ajustar saltos de página calibrados con html2pdf ──────────
    // Dimensiones de corte exactas de html2pdf:
    // inner.width = pageSize.width - margin.left - margin.right = 210 - 20 = 190mm (portrait)
    // inner.height = pageSize.height - margin.top - margin.bottom = 297 - 20 = 277mm (portrait)
    // ratio = inner.height / inner.width
    // pxPageHeight = Math.floor(targetWidth * ratio)
    const exactPageRatio = pageInnerHeightMM / pageInnerWidthMM;
    const exactPxPageHeight = Math.floor(targetWidth * exactPageRatio);

    try {
      await waitForImages(clone);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const renderWait = ('ontouchstart' in window || window.innerWidth < 768) ? 500 : 200;
      await new Promise(r => setTimeout(r, renderWait));

      const ATOMIC_SELECTOR =
        '[data-avoid-break], .pdf-signatures-wrapper, .pdf-brand-container, .avoid-break, .avoid-break-strictly, .break-inside-avoid, .report-callout, .signature-block, tbody.ext-row, tr';

      const cloneRect = clone.getBoundingClientRect();
      if (cloneRect.height > exactPxPageHeight + 12) {
        const candidates = Array.from(
          clone.querySelectorAll(`.page-break-before, .force-page-break, ${ATOMIC_SELECTOR}`)
        ) as HTMLElement[];

        for (const el of candidates) {
          // Ignorar contenedores raíz del documento PDF
          if (
            el === clone ||
            el.classList.contains('pdf-container') ||
            el.classList.contains('print-area') ||
            el.id?.startsWith('pdf-') ||
            el.id?.endsWith('-wrap')
          ) {
            continue;
          }

          // Si el elemento está dentro de un bloque atómico padre que ya cabe en 1 página, no partirlo por dentro
          const parentAtomic = el.parentElement?.closest(ATOMIC_SELECTOR) as HTMLElement | null;
          if (
            parentAtomic &&
            parentAtomic !== clone &&
            !parentAtomic.classList.contains('pdf-container') &&
            !parentAtomic.classList.contains('print-area') &&
            parentAtomic.getBoundingClientRect().height < exactPxPageHeight * 0.88
          ) {
            continue;
          }

          // No insertar divs de salto como hijos directos de un flex row o grid
          const parentStyle = el.parentElement ? originalGetComputedStyle(el.parentElement) : null;
          if (
            parentStyle &&
            ((parentStyle.display.includes('flex') && !parentStyle.flexDirection.startsWith('column')) ||
              parentStyle.display.includes('grid'))
          ) {
            continue;
          }

          const elRect = el.getBoundingClientRect();
          const freshCloneRect = clone.getBoundingClientRect();
          const topPx = elRect.top - freshCloneRect.top;
          const heightPx = elRect.height;

          if (heightPx <= 0) continue;

          const isExplicitBefore =
            el.classList.contains('page-break-before') || el.classList.contains('force-page-break');

          const pageAtTop = Math.floor(topPx / exactPxPageHeight);
          const safetyBuffer = 18;
          const pageAtBottom = Math.floor((topPx + heightPx + safetyBuffer) / exactPxPageHeight);

          const shouldPushToNextPage =
            (isExplicitBefore && topPx % exactPxPageHeight > 24) ||
            (pageAtBottom > pageAtTop && heightPx < exactPxPageHeight - safetyBuffer - 10);

          if (shouldPushToNextPage) {
            const spaceLeftOnPage = (pageAtTop + 1) * exactPxPageHeight - topPx;
            const spacerHeight = Math.ceil(spaceLeftOnPage) + 8;

            if (el.tagName === 'TBODY') {
              const colCount = el.closest('table')?.querySelectorAll('thead tr th').length ?? 7;
              const spacerTbody = document.createElement('tbody');
              const spacerTr = document.createElement('tr');
              const spacerTd = document.createElement('td');
              spacerTd.setAttribute('colspan', String(colCount));
              spacerTd.style.cssText = `height: ${spacerHeight}px; padding: 0; border: none !important; background: transparent !important; visibility: hidden;`;
              spacerTr.appendChild(spacerTd);
              spacerTbody.appendChild(spacerTr);
              el.parentNode?.insertBefore(spacerTbody, el);
            } else if (el.tagName === 'TR') {
              const colCount = el.closest('table')?.querySelectorAll('thead tr th').length || el.children.length || 4;
              const spacerTr = document.createElement('tr');
              const spacerTd = document.createElement('td');
              spacerTd.setAttribute('colspan', String(colCount));
              spacerTd.style.cssText = `height: ${spacerHeight}px; padding: 0 !important; border: none !important; background: transparent !important;`;
              spacerTr.appendChild(spacerTd);
              el.parentNode?.insertBefore(spacerTr, el);
            } else {
              el.style.setProperty('margin-top', '0px', 'important');
              const newTopPx = el.getBoundingClientRect().top - clone.getBoundingClientRect().top;
              const exactSpacerHeight = Math.max(4, Math.ceil((pageAtTop + 1) * exactPxPageHeight - newTopPx) + 8);
              const spacerDiv = document.createElement('div');
              spacerDiv.style.cssText = `display: block; width: 100%; height: ${exactSpacerHeight}px; margin: 0; padding: 0; border: none; background: transparent;`;
              el.parentNode?.insertBefore(spacerDiv, el);
            }
            await new Promise(r => requestAnimationFrame(r));
          }
        }
      }

      offscreenContainer.getBoundingClientRect();
      clone.getBoundingClientRect();

      // ── Escala dinámica inteligente ───────────────────────────────────────────
      // WebKit iOS tiene un límite duro de ~16.7M px por canvas (4096x4096) y menos RAM disponible.
      // Si se supera, iPhone devuelve un canvas vacío/blanco o un PDF ilegible.
      const isIOS = isIOSDevice();
      const isMob = isIOS || 'ontouchstart' in window || window.innerWidth < 768;
      const MAX_CANVAS_AREA = isIOS ? 10_000_000 : 25_000_000;
      const totalHeight = Math.max(clone.scrollHeight, clone.clientHeight, 1);
      const totalArea = targetWidth * totalHeight;
      const maxAreaScale = Math.sqrt(MAX_CANVAS_AREA / totalArea);
      const maxDimScale = isIOS ? 14000 / Math.max(totalHeight, targetWidth) : 10;
      const maxSafeScale = Math.min(maxAreaScale, maxDimScale);
      const targetScale = isIOS ? 1.6 : isMob ? 2.2 : 3.0;
      const minScale = isIOS ? 0.85 : 1.5;
      const dynamicScale = Math.max(minScale, Math.min(targetScale, maxSafeScale));

      const opt = {
        margin: [10, 10, 10, 10] as [number, number, number, number],
        filename: 'documento.pdf',
        image: isIOS
          ? { type: 'jpeg' as const, quality: 0.92 }
          : { type: 'png' as const, quality: 1.0 },
        html2canvas: {
          scale: dynamicScale,
          useCORS: true,
          allowTaint: false,
          logging: false,
          windowWidth: targetWidth,
          width: targetWidth,
          x: 0,
          y: 0,
          scrollX: 0,
          scrollY: 0,
          backgroundColor: '#ffffff'
        },
        jsPDF: {
          unit: 'mm' as const,
          format: 'a4' as const,
          orientation: (effectiveLandscape ? 'landscape' : 'portrait') as 'landscape' | 'portrait'
        },
        pagebreak: {
          mode: [] as any,
          before: [],
          after: [],
          avoid: []
        }
      };

      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || (html2pdfModule as any);
      const worker = html2pdf().set(opt).from(clone).toPdf();
      const pdfBlob: Blob = await worker.get('pdf').then((pdf: any) => {
        const totalPages = pdf.internal.getNumberOfPages();
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        for (let i = 1; i <= totalPages; i++) {
          pdf.setPage(i);
          pdf.setFontSize(7);
          pdf.setTextColor(150, 163, 184);
          pdf.text(
            'Asistente HYS · Sistema de Gestión EHS',
            pageWidth / 2,
            pageHeight - 5,
            { align: 'center' }
          );
          pdf.text(
            `Página ${i} de ${totalPages}`,
            pageWidth - 10,
            pageHeight - 5,
            { align: 'right' }
          );
        }
        return pdf.output('blob');
      });

      return pdfBlob;
    } finally {
      window.getComputedStyle = originalGetComputedStyle;
      CanvasRenderingContext2D.prototype.fillText = origFillText;
      CanvasRenderingContext2D.prototype.strokeText = origStrokeText;
      if (globalMetricsFix.parentNode) {
        globalMetricsFix.parentNode.removeChild(globalMetricsFix);
      }
    }
  })();

  // Timeout de seguridad
  const timeoutPromise = new Promise<never>((_, reject) => {
    const t = setTimeout(
      () => reject(new Error('La generación del PDF excedió el límite de tiempo (35s). Intentá con menos datos.')),
      TIMEOUT_MS
    );
    generatePromise.finally(() => clearTimeout(t)).catch(() => {});
  });

  try {
    return await Promise.race([generatePromise, timeoutPromise]);
  } finally {
    // Limpieza garantizada del DOM
    const container = document.querySelector('[data-pdf-offscreen="true"]');
    if (container?.parentNode) container.parentNode.removeChild(container);
  }
}

/**
 * Espera a que todas las <img> del clon estén completamente cargadas.
 * Incluye imágenes base64 (firmas, logos) que pueden tardar en decodificarse.
 */
function waitForImages(element: HTMLElement): Promise<void> {
  const images = Array.from(element.querySelectorAll('img'));
  if (images.length === 0) return Promise.resolve();

  const promises = images.map(img => {
    if (!img.crossOrigin && img.src && !img.src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise<void>(resolve => {
      const timeout = setTimeout(() => resolve(), 3500);
      img.onload = () => { clearTimeout(timeout); resolve(); };
      img.onerror = () => { clearTimeout(timeout); resolve(); };
    });
  });

  return Promise.all(promises).then(() => undefined);
}
