import { describe, it, expect } from 'vitest';
import {
  applyPrintOptionsToClone,
  DEFAULT_PRINT_OPTIONS,
  setActivePrintOptions,
  getActivePrintOptions
} from '../printOptions';

describe('printOptions universal blank & signature engine', () => {
  it('leaves document untouched when contentMode=filled and signatureMode=include', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div>
        <div>Empresa</div>
        <div>Metalúrgica Sur S.A.</div>
      </div>
      <div data-pdf-signatures="true">
        <div data-sig-role="professional">
          <div data-sig-img-container="true">
            <img src="data:image/png;base64,AAA" alt="Firma Profesional" data-sig-img="signature" />
          </div>
          <div data-sig-name="true">ING. JUAN PÉREZ</div>
        </div>
      </div>
    `;

    applyPrintOptionsToClone(root, DEFAULT_PRINT_OPTIONS);

    expect(root.textContent).toContain('Metalúrgica Sur S.A.');
    const sigImg = root.querySelector('img[data-sig-img="signature"]') as HTMLImageElement;
    expect(sigImg.style.display).not.toBe('none');
  });

  it('blanks filled values & status badges while preserving headers, labels and checklist items', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <header>
        <img src="/logo.png" alt="Logo Empresa" />
        <h1>Protocolo de Iluminación</h1>
      </header>
      <div class="field-box">
        <div>Razón Social</div>
        <div>Acero Industrial S.A.</div>
      </div>
      <table>
        <thead>
          <tr><th>#</th><th>Requisito de Verificación</th><th>Estado</th><th>Observaciones</th></tr>
        </thead>
        <tbody>
          <tr><td>1</td><td>Extintores con carga vigente</td><td>CONFORME</td><td>Revisado en mayo</td></tr>
        </tbody>
      </table>
    `;

    applyPrintOptionsToClone(root, {
      ...DEFAULT_PRINT_OPTIONS,
      contentMode: 'blank',
      signatureMode: 'include'
    });

    // Preserva header, logo, label y descripción del checklist
    expect(root.querySelector('h1')?.textContent).toBe('Protocolo de Iluminación');
    expect(root.querySelector('img[alt="Logo Empresa"]')).not.toBeNull();
    expect(root.textContent).toContain('Razón Social');
    expect(root.textContent).toContain('Extintores con carga vigente');

    // Vacía datos cargados y observaciones
    expect(root.textContent).not.toContain('Acero Industrial S.A.');
    expect(root.textContent).not.toContain('Revisado en mayo');
    expect(root.textContent).not.toContain('CONFORME');
  });

  it('replaces ATS checkmark badges like "✓ CUMPLE" with handwritten Cumple / No / N/A checkboxes', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div class="ats-row">
        <span>¿Se dispone de los EPP necesarios?</span>
        <span style="background:#dcfce7;color:#166534;">✓ CUMPLE</span>
        <span>—</span>
      </div>
    `;

    applyPrintOptionsToClone(root, {
      ...DEFAULT_PRINT_OPTIONS,
      contentMode: 'blank',
      signatureMode: 'blank'
    });

    expect(root.textContent).toContain('¿Se dispone de los EPP necesarios?');
    expect(root.textContent).not.toContain('✓ CUMPLE');
    expect(root.textContent).toContain('Cumple');
    expect(root.textContent).toContain('No');
    expect(root.textContent).toContain('N/A');
  });

  it('hides signature and stamp images in blank signature mode while preserving QR validation image', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div data-pdf-signatures="true">
        <div data-sig-role="professional">
          <div data-sig-img-container="true">
            <img src="data:image/png;base64,SIG" alt="Firma Profesional" data-sig-img="signature" />
            <img src="data:image/png;base64,STAMP" alt="Sello Profesional" data-sig-img="stamp" />
          </div>
          <div data-sig-name="true">LIC. MARÍA LÓPEZ</div>
          <div data-sig-license="true">Mat. N° 12345</div>
        </div>
        <div>
          <img src="https://api.qrserver.com/v1/create-qr-code/?data=test" alt="QR Validación" />
        </div>
      </div>
    `;

    applyPrintOptionsToClone(root, {
      ...DEFAULT_PRINT_OPTIONS,
      contentMode: 'blank',
      signatureMode: 'blank'
    });

    const sigImg = root.querySelector('img[data-sig-img="signature"]') as HTMLElement;
    const stampImg = root.querySelector('img[data-sig-img="stamp"]') as HTMLElement;
    const qrImg = root.querySelector('img[alt="QR Validación"]') as HTMLElement;

    expect(sigImg.style.display).toBe('none');
    expect(stampImg.style.display).toBe('none');
    expect(qrImg.style.display).not.toBe('none');
    expect(root.querySelector('[data-sig-name="true"]')?.textContent).toContain('Aclaración:');
  });

  it('injects custom drawn signature and respects stamp toggle in custom mode', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div data-pdf-signatures="true">
        <div data-sig-role="professional">
          <div data-sig-img-container="true">
            <img src="data:image/png;base64,OLD_SIG" alt="Firma Profesional" data-sig-img="signature" />
            <img src="data:image/png;base64,OLD_STAMP" alt="Sello Profesional" data-sig-img="stamp" />
          </div>
        </div>
      </div>
    `;

    applyPrintOptionsToClone(root, {
      contentMode: 'filled',
      signatureMode: 'custom',
      includeProfessionalSignature: true,
      includeProfessionalStamp: false,
      customSignatureDataUrl: 'data:image/png;base64,NEW_CUSTOM_SIG'
    });

    const sigImg = root.querySelector('img[data-sig-img="signature"]') as HTMLImageElement;
    const stampImg = root.querySelector('img[data-sig-img="stamp"]') as HTMLElement;

    expect(sigImg.src).toBe('data:image/png;base64,NEW_CUSTOM_SIG');
    expect(stampImg.style.display).toBe('none');
  });

  it('stores and clears active print options for jsPDF generators', () => {
    setActivePrintOptions({ contentMode: 'blank', signatureMode: 'blank' });
    expect(getActivePrintOptions()?.signatureMode).toBe('blank');
    setActivePrintOptions(null);
    expect(getActivePrintOptions()).toBeNull();
  });

  it('replaces risk level badges (Bajo/Medio/Alto) with risk checkboxes, hides blank-hide blocks, and shows blank-only rows', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div id="title" data-pdf-preserve="true">Espacios Confinados</div>
      <div id="iperc" data-blank-hide="true">AUDITORÍA IPERC: NO CONFORME</div>
      <span id="step-num" data-pdf-preserve="true">01</span>
      <span id="risk-badge">Bajo</span>
      <div id="extra-row" data-blank-only="true" data-blank-display="grid" style="display:none;">Fila extra</div>
    `;

    applyPrintOptionsToClone(root, { contentMode: 'blank', signatureMode: 'include' });

    expect(root.querySelector('#title')?.textContent).toBe('Espacios Confinados');
    expect((root.querySelector('#iperc') as HTMLElement).style.display).toBe('none');
    expect(root.querySelector('#step-num')?.textContent).toBe('01');

    const riskText = root.querySelector('#risk-badge')?.textContent || '';
    expect(riskText).toContain('Bajo');
    expect(riskText).toContain('Medio');
    expect(riskText).toContain('Alto');
    expect(riskText).not.toContain('Sí');

    expect((root.querySelector('#extra-row') as HTMLElement).style.display).toBe('grid');
  });
});
