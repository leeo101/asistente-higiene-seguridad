export type PrintContentMode = 'filled' | 'blank';
export type PrintSignatureMode = 'include' | 'blank' | 'custom';

export interface PrintDocumentOptions {
  contentMode: PrintContentMode;
  signatureMode: PrintSignatureMode;
  customSignatureDataUrl?: string | null;
  includeProfessionalSignature?: boolean;
  includeProfessionalStamp?: boolean;
  includeOperatorSignature?: boolean;
  includeSupervisorSignature?: boolean;
  /** Skip showing the modal when options were already chosen (e.g., from ShareModal) */
  skipPrompt?: boolean;
}

export const DEFAULT_PRINT_OPTIONS: PrintDocumentOptions = {
  contentMode: 'filled',
  signatureMode: 'include',
  customSignatureDataUrl: null,
  includeProfessionalSignature: true,
  includeProfessionalStamp: true,
  includeOperatorSignature: true,
  includeSupervisorSignature: true
};

// Estado efímero activo durante la ejecución de generadores jsPDF
let activePrintOptions: PrintDocumentOptions | null = null;

export function setActivePrintOptions(options: PrintDocumentOptions | null): void {
  activePrintOptions = options;
}

export function getActivePrintOptions(): PrintDocumentOptions | null {
  return activePrintOptions;
}

const STATUS_VALUE_REGEX =
  /^(conforme|no conforme|aprobado|rechazado|pendiente|vigente|vencido|por vencer|apto|no apto|apto con preexistencias|habilitado|no habilitado|s[íi]|no|n\/a|ok|critico|cr[íi]tico|alto|medio|bajo|moderado|grave|leve|abierto|cerrado|en progreso|cumple|no cumple|parcial|seguro|inseguro|[✓✔✗✘✕☑☒●○])$/i;

function isStatusBadgeText(raw: string): boolean {
  const cleaned = raw
    .replace(/^[\s✓✔✗✘✕×⚠⚡•●○▪▫\-–—]+/u, '')
    .replace(/[\s✓✔✗✘✕×]+$/u, '')
    .trim();
  return STATUS_VALUE_REGEX.test(raw.trim()) || (cleaned.length > 0 && STATUS_VALUE_REGEX.test(cleaned));
}

function buildHandwrittenCheckboxesHtml(raw: string): string {
  const box =
    '<span style="display:inline-block;width:10px;height:10px;border:1.3px solid #334155;border-radius:2px;vertical-align:middle;margin-right:3px;background:#ffffff;flex-shrink:0;"></span>';
  const wrap = (items: string[]) =>
    `<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-size:8px;font-weight:700;color:#0f172a;text-transform:none;letter-spacing:0;">${items
      .map((lbl) => `<span style="display:inline-flex;align-items:center;">${box}${lbl}</span>`)
      .join('')}</span>`;

  if (/bajo|medio|alto|cr[íi]tico|moderado|trivial|intolerable|riesgo/i.test(raw)) {
    return wrap(['Bajo', 'Medio', 'Alto']);
  }
  if (/cumple|conforme|dictamen/i.test(raw)) {
    return wrap(['Cumple', 'No', 'N/A']);
  }
  if (/apto/i.test(raw)) {
    return wrap(['Apto', 'No Apto']);
  }
  return wrap(['Sí', 'No', 'N/A']);
}

const DATE_OR_NUM_VALUE_REGEX =
  /^(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d+([.,]\d+)?\s*(%|lux|lx|db|dba|db\(a\)|ohm|ω|m|cm|mm|kg|t|tn|kn|v|kv|a|ma|°c|c|cal\/cm²|m2|m²|m3|m³|hs|h|min|s|l|lts|ppm|mg\/m3|mg\/m³|bar|psi)?)$/i;

function isStructuralElement(el: HTMLElement): boolean {
  if (el.closest('[data-pdf-signatures="true"]')) return true;
  if (el.closest('[data-pdf-preserve="true"]')) return true;
  if (el.closest('header')) return true;
  const tag = el.tagName;
  if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'TH' || tag === 'LABEL' || tag === 'DT') {
    return true;
  }
  return false;
}

function isLikelyLabelText(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (t.endsWith(':')) return true;
  // Títulos de sección numerados tipo "1. DATOS GENERALES" o "I - OBJETO"
  if (/^(\d+[\.\)\-]|[IVX]+[\.\)\-])\s+[A-ZÁÉÍÓÚÑ]/u.test(t) && t.length < 90) return true;
  return false;
}

function looksLikeSignatureImg(img: HTMLImageElement): boolean {
  if (looksLikeLogoOrQrImg(img)) return false;
  const alt = (img.getAttribute('alt') || '').toLowerCase();
  const dataRole = img.getAttribute('data-sig-img') || '';
  if (dataRole === 'signature' || dataRole === 'stamp') return true;
  if (img.closest('[data-pdf-signatures="true"]')) return true;
  return /firma|sello|signature|stamp/i.test(alt);
}

function looksLikeLogoOrQrImg(img: HTMLImageElement): boolean {
  const alt = (img.getAttribute('alt') || '').toLowerCase();
  const src = (img.getAttribute('src') || '').toLowerCase();
  if (/logo|qr|marca|escudo|icono|icon|bandera/i.test(alt)) return true;
  if (/\/logo|\/logos\/|favicon|icon-/i.test(src)) return true;
  if (img.closest('header') || img.closest('[data-pdf-preserve="true"]')) return true;
  return false;
}

function applySignatureOptionsToClone(root: HTMLElement, options: PrintDocumentOptions): void {
  const mode = options.signatureMode;
  if (mode === 'include') return;

  const sigWrappers = Array.from(root.querySelectorAll('[data-pdf-signatures="true"]')) as HTMLElement[];

  if (mode === 'blank') {
    // Ocultar todas las imágenes de firma y sello en bloques PdfSignatures (preservando QR de validación)
    sigWrappers.forEach((wrapper) => {
      wrapper.querySelectorAll('img').forEach((img) => {
        if (looksLikeLogoOrQrImg(img as HTMLImageElement)) return;
        (img as HTMLElement).style.display = 'none';
      });
      // Asegurar espacio vertical limpio para firmar a mano
      wrapper.querySelectorAll('[data-sig-img-container="true"]').forEach((box) => {
        const el = box as HTMLElement;
        el.style.minHeight = '56px';
      });
      // Si además el contenido está en blanco, dejar nombre/matrícula como línea editable en blanco
      if (options.contentMode === 'blank') {
        wrapper.querySelectorAll('[data-sig-name="true"]').forEach((nameEl) => {
          const el = nameEl as HTMLElement;
          el.textContent = 'Aclaración: ______________________';
          el.style.fontWeight = '600';
          el.style.color = '#475569';
          el.style.fontSize = '9px';
        });
        wrapper.querySelectorAll('[data-sig-license="true"]').forEach((licEl) => {
          (licEl as HTMLElement).style.display = 'none';
        });
      }
    });

    // También cubrir plantillas PDF personalizadas que no usan PdfSignatures
    root.querySelectorAll('img').forEach((img) => {
      if (looksLikeSignatureImg(img as HTMLImageElement)) {
        (img as HTMLElement).style.display = 'none';
      }
    });
    return;
  }

  // mode === 'custom'
  const showProSig = options.includeProfessionalSignature !== false;
  const showProStamp = options.includeProfessionalStamp !== false;
  const showOpSig = options.includeOperatorSignature !== false;
  const showSupSig = options.includeSupervisorSignature !== false;
  const customSig = options.customSignatureDataUrl || null;

  sigWrappers.forEach((wrapper) => {
    const boxes = Array.from(wrapper.querySelectorAll('[data-sig-role]')) as HTMLElement[];
    boxes.forEach((box) => {
      const role = box.getAttribute('data-sig-role');
      const imgContainer = box.querySelector('[data-sig-img-container="true"]') as HTMLElement | null;

      if (role === 'operator' && !showOpSig) {
        box.querySelectorAll('img').forEach((img) => ((img as HTMLElement).style.display = 'none'));
      }
      if (role === 'supervisor' && !showSupSig) {
        box.querySelectorAll('img').forEach((img) => ((img as HTMLElement).style.display = 'none'));
      }
      if (role === 'professional') {
        const sigImg = box.querySelector('img[data-sig-img="signature"]') as HTMLImageElement | null;
        const stampImg = box.querySelector('img[data-sig-img="stamp"]') as HTMLImageElement | null;

        if (!showProStamp && stampImg) {
          stampImg.style.display = 'none';
        }

        if (!showProSig) {
          if (sigImg) sigImg.style.display = 'none';
        } else if (customSig) {
          if (sigImg) {
            sigImg.src = customSig;
            sigImg.style.display = 'block';
          } else if (imgContainer) {
            const newImg = document.createElement('img');
            newImg.src = customSig;
            newImg.alt = 'Firma Profesional';
            newImg.setAttribute('data-sig-img', 'signature');
            newImg.style.cssText = 'max-height:54px;max-width:145px;width:auto;height:auto;object-fit:contain;display:block;margin:0;';
            imgContainer.insertBefore(newImg, imgContainer.firstChild);
          }
        }
      }
    });
  });

  // Fallback para plantillas sin PdfSignatures
  if (sigWrappers.length === 0) {
    root.querySelectorAll('img').forEach((img) => {
      const el = img as HTMLImageElement;
      if (!looksLikeSignatureImg(el)) return;
      const isStamp = /sello|stamp/i.test(el.alt || '');
      if (isStamp && !showProStamp) {
        el.style.display = 'none';
      } else if (!isStamp && !showProSig) {
        el.style.display = 'none';
      } else if (!isStamp && customSig) {
        el.src = customSig;
      }
    });
  }
}

function applyBlankContentToClone(root: HTMLElement): void {
  // 1. Limpiar inputs, textareas y selects reales si existen
  root.querySelectorAll('input, textarea, select').forEach((node) => {
    if (node instanceof HTMLInputElement) {
      if (node.type === 'checkbox' || node.type === 'radio') {
        node.checked = false;
        node.removeAttribute('checked');
      } else {
        node.value = '';
        node.setAttribute('value', '');
        node.removeAttribute('placeholder');
      }
    } else if (node instanceof HTMLTextAreaElement) {
      node.value = '';
      node.textContent = '';
    } else if (node instanceof HTMLSelectElement) {
      node.selectedIndex = -1;
    }
  });

  // 0. Ocultar contadores/resúmenes marcados para omitirse en modo en blanco
  root.querySelectorAll('[data-blank-hide="true"]').forEach((node) => {
    (node as HTMLElement).style.display = 'none';
  });

  // 0b. Mostrar filas o renglones adicionales exclusivos del modo en blanco
  root.querySelectorAll('[data-blank-only="true"]').forEach((node) => {
    const el = node as HTMLElement;
    el.classList.remove('hidden');
    if (el.style.display === 'none') {
      el.style.display = el.getAttribute('data-blank-display') || '';
    }
  });

  // 2. Ocultar fotos de evidencia / hallazgos (preservando logos, QR y firmas)
  root.querySelectorAll('img').forEach((node) => {
    const img = node as HTMLImageElement;
    if (looksLikeLogoOrQrImg(img) || looksLikeSignatureImg(img)) return;
    if (img.width >= 60 || img.src.startsWith('data:image/') || img.src.includes('firebasestorage')) {
      const placeholder = document.createElement('div');
      placeholder.style.cssText =
        'border:1px dashed #94a3b8;border-radius:4px;min-height:60px;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:9px;text-transform:uppercase;letter-spacing:0.05em;';
      placeholder.textContent = 'Espacio para registro / croquis';
      img.replaceWith(placeholder);
    }
  });

  // 3. Limpiar tablas de datos (preservando <th>, columna de N° y columna descriptiva de ítems en checklists)
  root.querySelectorAll('table').forEach((table) => {
    if (table.closest('[data-pdf-signatures="true"]')) return;
    const headers = Array.from(table.querySelectorAll('thead th')).map((th) =>
      (th.textContent || '').trim().toLowerCase()
    );
    const isChecklistTable = headers.some((h) =>
      /requisito|ítem|item|criterio|verificaci[óo]n|pregunta|punto|control|aspecto|condici[óo]n/i.test(h)
    );

    table.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = Array.from(tr.children).filter((c) => c.tagName === 'TD') as HTMLElement[];
      cells.forEach((td, colIdx) => {
        if (td.closest('[data-pdf-preserve="true"]')) return;
        if ((td as HTMLTableCellElement).colSpan > 1) return;
        const text = (td.textContent || '').trim();
        if (!text) return;

        // Mantener número de fila (# / N°)
        if (colIdx === 0 && /^#?\d{1,3}[\.\)]?$/.test(text)) return;

        // En checklists mantener la descripción del requisito a verificar, vaciar estado y observaciones
        const colHeader = headers[colIdx] || '';
        if (
          isChecklistTable &&
          /requisito|ítem|item|criterio|verificaci[óo]n|pregunta|punto|descripci[óo]n|aspecto|condici[óo]n/i.test(colHeader)
        ) {
          return;
        }

        // Si es columna de estado/cumplimiento o badge de estado, poner casillas limpias para tildar a mano
        if (
          isStatusBadgeText(text) ||
          /estado|dictamen|cumple|si\s*\/\s*no|ok|resultado|apto|conforme/i.test(colHeader)
        ) {
          td.innerHTML = buildHandwrittenCheckboxesHtml(`${colHeader} ${text}`);
          td.style.textAlign = 'center';
          return;
        }

        // En columna de observaciones/desvíos, poner línea punteada para escribir a mano
        if (/observaci|desv[íi]o|comentario|acci[óo]n|detalle/i.test(colHeader)) {
          td.innerHTML = '<div style="border-bottom:1px dotted #64748b;height:14px;width:100%;"></div>';
          return;
        }

        // Vaciar el resto de las celdas de datos manteniendo altura escribible
        td.textContent = '';
        td.style.minHeight = '22px';
        td.style.height = '24px';
      });
    });
  });

  // 4. Limpiar bloques clave-valor (etiqueta arriba + valor abajo, o "Etiqueta: Valor")
  const allElements = Array.from(root.querySelectorAll('div, p, span, dd, li')) as HTMLElement[];
  for (const el of allElements) {
    if (isStructuralElement(el)) continue;
    if (el.closest('table')) continue;

    // 4a. Elementos con marcador explícito data-pdf-field="value"
    if (el.getAttribute('data-pdf-field') === 'value') {
      el.textContent = '';
      el.style.borderBottom = '1px dotted #94a3b8';
      el.style.minHeight = '16px';
      continue;
    }

    // 4b. Patrón "<strong>Etiqueta:</strong> Valor" en un mismo elemento hoja
    if (
      el.children.length === 1 &&
      (el.children[0].tagName === 'STRONG' || el.children[0].tagName === 'B' || el.children[0].tagName === 'SPAN')
    ) {
      const firstChild = el.children[0] as HTMLElement;
      const labelTxt = (firstChild.textContent || '').trim();
      const fullTxt = (el.textContent || '').trim();
      if (labelTxt.endsWith(':') && fullTxt.length > labelTxt.length) {
        // Remover nodos de texto posteriores al label y dejar línea escribible
        Array.from(el.childNodes).forEach((n) => {
          if (n !== firstChild) n.remove();
        });
        const line = document.createElement('span');
        line.style.cssText =
          'display:inline-block;min-width:90px;border-bottom:1px dotted #94a3b8;margin-left:4px;';
        line.innerHTML = '&nbsp;';
        el.appendChild(line);
        continue;
      }
    }

    // Solo procesar elementos hoja (sin hijos HTML) para evitar borrar encabezados padres
    if (el.children.length > 0) continue;
    const text = (el.textContent || '').trim();
    if (!text) continue;

    // 4c. Badges de estado sueltos (✓ CUMPLE, NO CUMPLE, CONFORME, APTO, N/A, etc.)
    if (isStatusBadgeText(text)) {
      el.innerHTML = buildHandwrittenCheckboxesHtml(text);
      el.style.background = 'transparent';
      el.style.backgroundColor = 'transparent';
      el.style.color = '#0f172a';
      el.style.border = 'none';
      el.style.padding = '0';
      el.style.textTransform = 'none';
      continue;
    }

    // 4c2. Guión vacío en observaciones ("—" o "-") -> línea punteada escribible
    if (text === '—' || text === '-') {
      el.innerHTML = '<span style="display:inline-block;min-width:90px;width:100%;border-bottom:1px dotted #64748b;height:13px;">&nbsp;</span>';
      continue;
    }

    // 4d. Patrón Label arriba + Valor abajo dentro de un contenedor de 2 hijos
    const parent = el.parentElement;
    if (parent && parent.children.length === 2 && parent.children[1] === el) {
      const prev = parent.children[0] as HTMLElement;
      const prevText = (prev.textContent || '').trim();
      if (prevText && prevText.length < 60 && !isLikelyLabelText(text)) {
        // Si es un texto largo (observaciones / conclusiones), dejar líneas para escribir a mano
        if (text.length > 65 || el.tagName === 'P') {
          el.innerHTML =
            '<div style="border-bottom:1px dotted #94a3b8;height:20px;"></div><div style="border-bottom:1px dotted #94a3b8;height:20px;"></div><div style="border-bottom:1px dotted #94a3b8;height:20px;"></div>';
        } else {
          el.textContent = '';
          el.style.borderBottom = '1px dotted #94a3b8';
          el.style.minHeight = '16px';
          el.style.marginTop = '4px';
        }
        continue;
      }
    }

    // 4e. Fechas, mediciones numéricas o valores puntuales
    if (DATE_OR_NUM_VALUE_REGEX.test(text) && !isLikelyLabelText(text)) {
      el.textContent = '';
      el.style.borderBottom = '1px dotted #94a3b8';
      el.style.minWidth = '48px';
      el.style.display = el.tagName === 'SPAN' ? 'inline-block' : el.style.display;
      el.style.minHeight = '14px';
      continue;
    }

    // 4f. Párrafos narrativos largos fuera de avisos legales (observaciones / conclusiones)
    if (
      el.tagName === 'P' &&
      text.length > 90 &&
      !/ley\s*19\.?587|dec(reto)?\.?\s*351|res(oluci[óo]n)?\.?\s*srt|declaraci[óo]n\s*jurada|presente\s*documento/i.test(text)
    ) {
      el.innerHTML =
        '<div style="border-bottom:1px dotted #94a3b8;height:20px;"></div><div style="border-bottom:1px dotted #94a3b8;height:20px;"></div><div style="border-bottom:1px dotted #94a3b8;height:20px;"></div>';
    }
  }
}

/**
 * Aplica las opciones de impresión (contenido en blanco y/o modo de firmas) sobre un clon DOM del PDF.
 */
export function applyPrintOptionsToClone(
  clonedRoot: HTMLElement,
  options?: PrintDocumentOptions | null
): void {
  if (!options) return;
  if (options.contentMode === 'blank') {
    applyBlankContentToClone(clonedRoot);
  }
  applySignatureOptionsToClone(clonedRoot, options);
}

/**
 * Modal universal (Industrial Técnico) para elegir antes de imprimir:
 *  - Contenido: Con datos cargados | En blanco (para llenar a mano)
 *  - Firmas: Guardadas | En blanco (a mano) | Elegir / Dibujar firma ahora
 */
export function openPrintOptionsModal(
  documentTitle: string = 'Documento PDF',
  initial?: Partial<PrintDocumentOptions>
): Promise<PrintDocumentOptions | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve({ ...DEFAULT_PRINT_OPTIONS, ...initial, skipPrompt: true });
  }

  return new Promise((resolve) => {
    const existing = document.getElementById('hys-print-options-modal');
    if (existing) existing.remove();

    const state: PrintDocumentOptions = {
      ...DEFAULT_PRINT_OPTIONS,
      ...initial
    };

    const overlay = document.createElement('div');
    overlay.id = 'hys-print-options-modal';
    overlay.className = 'no-print';
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483640',
      'background:rgba(11,13,16,0.82)',
      'backdrop-filter:blur(6px)',
      '-webkit-backdrop-filter:blur(6px)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:16px',
      'overflow-y:auto',
      'font-family:Inter,system-ui,-apple-system,sans-serif'
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:100%',
      'max-width:480px',
      'background:#14181F',
      'color:#F8FAFC',
      'border:1px solid rgba(255,255,255,0.12)',
      'border-radius:10px',
      'overflow:hidden',
      'box-shadow:0 24px 64px rgba(0,0,0,0.6)',
      'margin:auto'
    ].join(';');

    card.innerHTML = `
      <div style="height:3px;background:#F59E0B;width:100%;"></div>
      <div style="padding:16px 20px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="min-width:0;">
          <div style="font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#F59E0B;">Opciones de Impresión / PDF</div>
          <div id="hys-po-title" style="font-size:14px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;"></div>
        </div>
        <button type="button" id="hys-po-close" aria-label="Cerrar" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);color:#94A3B8;border-radius:6px;width:30px;height:30px;cursor:pointer;font-size:16px;font-weight:700;display:flex;align-items:center;justify-content:center;">✕</button>
      </div>

      <div style="padding:18px 20px;display:flex;flex-direction:column;gap:16px;">
        <!-- 1. Contenido -->
        <div>
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#94A3B8;margin-bottom:8px;">1. Contenido del documento</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" data-content="filled" style="padding:10px 12px;border-radius:7px;text-align:left;cursor:pointer;transition:all 0.15s;">
              <div style="font-size:12px;font-weight:800;">Con datos cargados</div>
              <div style="font-size:10px;opacity:0.75;margin-top:2px;">Impresión normal completa</div>
            </button>
            <button type="button" data-content="blank" style="padding:10px 12px;border-radius:7px;text-align:left;cursor:pointer;transition:all 0.15s;">
              <div style="font-size:12px;font-weight:800;">En blanco (a mano)</div>
              <div style="font-size:10px;opacity:0.75;margin-top:2px;">Planilla vacía para completar</div>
            </button>
          </div>
        </div>

        <!-- 2. Firmas -->
        <div>
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#94A3B8;margin-bottom:8px;">2. Firmas y Sello</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
            <button type="button" data-sig="include" style="padding:9px 8px;border-radius:7px;text-align:center;cursor:pointer;transition:all 0.15s;">
              <div style="font-size:11px;font-weight:800;">Guardada</div>
              <div style="font-size:9.5px;opacity:0.75;margin-top:2px;">Del perfil</div>
            </button>
            <button type="button" data-sig="blank" style="padding:9px 8px;border-radius:7px;text-align:center;cursor:pointer;transition:all 0.15s;">
              <div style="font-size:11px;font-weight:800;">En blanco</div>
              <div style="font-size:9.5px;opacity:0.75;margin-top:2px;">Firmar a mano</div>
            </button>
            <button type="button" data-sig="custom" style="padding:9px 8px;border-radius:7px;text-align:center;cursor:pointer;transition:all 0.15s;">
              <div style="font-size:11px;font-weight:800;">Elegir firma</div>
              <div style="font-size:9.5px;opacity:0.75;margin-top:2px;">Dibujar / elegir</div>
            </button>
          </div>
        </div>

        <!-- Panel Firma Personalizada -->
        <div id="hys-po-custom-panel" style="display:none;background:#0B0D10;border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:12px;flex-direction:column;gap:10px;">
          <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11px;font-weight:600;color:#CBD5E1;">
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="hys-po-chk-pro" checked /> Firma Profesional</label>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="hys-po-chk-stamp" checked /> Sello</label>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="hys-po-chk-op" checked /> Operador</label>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="hys-po-chk-sup" checked /> Supervisión</label>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:#94A3B8;">Dibujá o subí una firma para esta impresión (opcional)</span>
              <div style="display:flex;gap:6px;">
                <label style="font-size:10px;font-weight:700;color:#F59E0B;cursor:pointer;padding:2px 6px;border:1px solid rgba(245,158,11,0.35);border-radius:4px;">
                  Subir PNG
                  <input type="file" id="hys-po-upload" accept="image/*" style="display:none;" />
                </label>
                <button type="button" id="hys-po-clear-canvas" style="font-size:10px;font-weight:700;color:#94A3B8;background:transparent;border:1px solid rgba(255,255,255,0.15);border-radius:4px;padding:2px 6px;cursor:pointer;">Limpiar</button>
              </div>
            </div>
            <div style="background:#ffffff;border-radius:6px;border:1px solid #334155;height:96px;position:relative;overflow:hidden;touch-action:none;">
              <canvas id="hys-po-canvas" width="420" height="96" style="width:100%;height:100%;display:block;cursor:crosshair;"></canvas>
            </div>
          </div>
        </div>
      </div>

      <div style="padding:14px 20px;border-top:1px solid rgba(255,255,255,0.08);background:#0B0D10;display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" id="hys-po-cancel" style="padding:9px 14px;border-radius:6px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);color:#E2E8F0;font-size:12px;font-weight:700;cursor:pointer;">Cancelar</button>
        <button type="button" id="hys-po-confirm" style="padding:9px 18px;border-radius:6px;background:#F59E0B;border:none;color:#0B0D10;font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:0.04em;cursor:pointer;">Imprimir / PDF</button>
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const titleEl = card.querySelector('#hys-po-title') as HTMLElement;
    titleEl.textContent = documentTitle || 'Documento PDF';

    const contentBtns = Array.from(card.querySelectorAll('button[data-content]')) as HTMLButtonElement[];
    const sigBtns = Array.from(card.querySelectorAll('button[data-sig]')) as HTMLButtonElement[];
    const customPanel = card.querySelector('#hys-po-custom-panel') as HTMLElement;
    const canvas = card.querySelector('#hys-po-canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    const chkPro = card.querySelector('#hys-po-chk-pro') as HTMLInputElement;
    const chkStamp = card.querySelector('#hys-po-chk-stamp') as HTMLInputElement;
    const chkOp = card.querySelector('#hys-po-chk-op') as HTMLInputElement;
    const chkSup = card.querySelector('#hys-po-chk-sup') as HTMLInputElement;
    const uploadInput = card.querySelector('#hys-po-upload') as HTMLInputElement;

    let drawing = false;
    let hasCustomDraw = false;

    if (ctx) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    const getCanvasPos = (ev: MouseEvent | TouchEvent) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      const pt = 'touches' in ev ? ev.touches[0] : ev;
      return {
        x: (pt.clientX - rect.left) * scaleX,
        y: (pt.clientY - rect.top) * scaleY
      };
    };

    const startDraw = (ev: MouseEvent | TouchEvent) => {
      ev.preventDefault();
      if (!ctx) return;
      drawing = true;
      hasCustomDraw = true;
      const { x, y } = getCanvasPos(ev);
      ctx.beginPath();
      ctx.moveTo(x, y);
    };

    const moveDraw = (ev: MouseEvent | TouchEvent) => {
      if (!drawing || !ctx) return;
      ev.preventDefault();
      const { x, y } = getCanvasPos(ev);
      ctx.lineTo(x, y);
      ctx.stroke();
    };

    const endDraw = () => {
      drawing = false;
    };

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', moveDraw);
    window.addEventListener('mouseup', endDraw);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', moveDraw, { passive: false });
    canvas.addEventListener('touchend', endDraw);

    card.querySelector('#hys-po-clear-canvas')?.addEventListener('click', () => {
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasCustomDraw = false;
      state.customSignatureDataUrl = null;
    });

    uploadInput.addEventListener('change', () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          state.customSignatureDataUrl = reader.result;
          hasCustomDraw = false;
          if (ctx) {
            const img = new Image();
            img.onload = () => {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              const ratio = Math.min((canvas.width - 16) / img.width, (canvas.height - 12) / img.height);
              const w = img.width * ratio;
              const h = img.height * ratio;
              ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
            };
            img.src = reader.result;
          }
        }
      };
      reader.readAsDataURL(file);
    });

    const syncStyles = () => {
      contentBtns.forEach((b) => {
        const active = b.dataset.content === state.contentMode;
        b.style.background = active ? 'rgba(245,158,11,0.16)' : '#0B0D10';
        b.style.border = active ? '1.5px solid #F59E0B' : '1px solid rgba(255,255,255,0.12)';
        b.style.color = active ? '#F59E0B' : '#CBD5E1';
      });
      sigBtns.forEach((b) => {
        const active = b.dataset.sig === state.signatureMode;
        b.style.background = active ? 'rgba(245,158,11,0.16)' : '#0B0D10';
        b.style.border = active ? '1.5px solid #F59E0B' : '1px solid rgba(255,255,255,0.12)';
        b.style.color = active ? '#F59E0B' : '#CBD5E1';
      });
      customPanel.style.display = state.signatureMode === 'custom' ? 'flex' : 'none';
    };

    contentBtns.forEach((b) => {
      b.addEventListener('click', () => {
        state.contentMode = b.dataset.content as PrintContentMode;
        // Al elegir planilla en blanco, sugerir firma en blanco automáticamente (el usuario puede cambiarlo)
        if (state.contentMode === 'blank' && state.signatureMode === 'include') {
          state.signatureMode = 'blank';
        }
        syncStyles();
      });
    });

    sigBtns.forEach((b) => {
      b.addEventListener('click', () => {
        state.signatureMode = b.dataset.sig as PrintSignatureMode;
        syncStyles();
      });
    });

    syncStyles();

    const cleanupModal = (result: PrintDocumentOptions | null) => {
      window.removeEventListener('mouseup', endDraw);
      window.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      resolve(result);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cleanupModal(null);
    };
    window.addEventListener('keydown', onKeyDown);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cleanupModal(null);
    });
    card.querySelector('#hys-po-close')?.addEventListener('click', () => cleanupModal(null));
    card.querySelector('#hys-po-cancel')?.addEventListener('click', () => cleanupModal(null));

    card.querySelector('#hys-po-confirm')?.addEventListener('click', () => {
      const finalOptions: PrintDocumentOptions = {
        contentMode: state.contentMode,
        signatureMode: state.signatureMode,
        includeProfessionalSignature: chkPro.checked,
        includeProfessionalStamp: chkStamp.checked,
        includeOperatorSignature: chkOp.checked,
        includeSupervisorSignature: chkSup.checked,
        customSignatureDataUrl:
          state.signatureMode === 'custom'
            ? state.customSignatureDataUrl || (hasCustomDraw ? canvas.toDataURL('image/png') : null)
            : null,
        skipPrompt: true
      };
      cleanupModal(finalOptions);
    });
  });
}
