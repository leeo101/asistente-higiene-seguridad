import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}`;

let previewProc = null;
let browser = null;

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Preview server did not start at ${url} within ${timeoutMs}ms`);
}

describe('Asistente HYS — E2E Critical Flows', { timeout: 120000 }, () => {
  before(async () => {
    const isWin = process.platform === 'win32';
    previewProc = spawn(
      isWin ? 'cmd.exe' : 'npx',
      isWin
        ? ['/c', 'npx', 'vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1']
        : ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
      { stdio: 'pipe', windowsHide: true }
    );
    await waitForServer(BASE_URL);
    browser = await chromium.launch({ headless: true });
  });

  after(async () => {
    if (browser) await browser.close();
    if (previewProc && previewProc.pid) {
      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', String(previewProc.pid), '/f', '/t'], { stdio: 'ignore' });
        } else {
          previewProc.kill('SIGTERM');
        }
      } catch {
        // ignore
      }
    }
  });

  it('Home / Landing carga sin errores JS críticos', async () => {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    const title = await page.title();
    assert.ok(title.length > 0, 'Page should have a non-empty title');
    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    await page.close();
  });

  it('Las 5 calculadoras públicas SRT cargan y calculan en vivo', async () => {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const routes = [
      { path: '/calculadora-carga-de-fuego', expectedText: 'Carga de Fuego' },
      { path: '/calculadora-iluminacion-srt-84', expectedText: 'Iluminación Laboral' },
      { path: '/calculadora-dlc-altura', expectedText: 'Distancia Libre de Caída' },
      { path: '/calculadora-ruido-srt-85', expectedText: 'Ruido Laboral' },
      { path: '/calculadora-estres-termico-tgbh', expectedText: 'Estrés Térmico TGBH' },
    ];

    for (const r of routes) {
      await page.goto(`${BASE_URL}${r.path}`, { waitUntil: 'networkidle' });
      const heading = await page.locator('h1').first().textContent();
      assert.ok(
        heading && heading.includes(r.expectedText),
        `Expected h1 on ${r.path} to contain "${r.expectedText}", got "${heading}"`
      );
    }

    // Interacción en vivo en Calculadora de Ruido (85/12)
    await page.goto(`${BASE_URL}/calculadora-ruido-srt-85`, { waitUntil: 'networkidle' });
    const dbInput = page.locator('input[type="number"]').first();
    await dbInput.fill('75');
    await page.waitForTimeout(150);
    const bodyText = await page.locator('body').textContent();
    assert.ok(bodyText.includes('CUMPLE'), 'Noise calculator should show CUMPLE for 75 dBA');
    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    await page.close();
  });

  it('Firma remota (/sign) acepta enlace vigente y bloquea enlace expirado', async () => {
    const page = await browser.newPage();

    // 1. Enlace vigente
    const futureExp = Date.now() + 30 * 60 * 1000;
    await page.goto(`${BASE_URL}/sign?permitId=E2E-1&role=supervisor&exp=${futureExp}`, {
      waitUntil: 'networkidle',
    });
    const validText = await page.locator('body').textContent();
    assert.ok(validText.includes('Supervisor de Trabajo'), 'Should render role title for supervisor');
    assert.ok(validText.includes('Hasta '), 'Should display link expiration time badge');
    assert.equal(await page.locator('canvas').count(), 1, 'Should render signature canvas');

    // 2. Enlace expirado
    const pastExp = Date.now() - 60 * 1000;
    await page.goto(`${BASE_URL}/sign?permitId=E2E-1&role=supervisor&exp=${pastExp}`, {
      waitUntil: 'networkidle',
    });
    const expiredText = await page.locator('body').textContent();
    assert.ok(
      expiredText.includes('Enlace de Firma Expirado'),
      'Expired link should block signing and display expiration message'
    );
    assert.equal(await page.locator('canvas').count(), 0, 'Expired link should not render canvas');

    await page.close();
  });

  it('Rutas protegidas redirigen a /login y Legislación pública carga correctamente', async () => {
    const page = await browser.newPage();

    await page.goto(`${BASE_URL}/legislation`, { waitUntil: 'networkidle' });
    const legText = await page.locator('body').textContent();
    assert.ok(legText.includes('19.587') || legText.includes('Legislación'), 'Legislation page should render');

    await page.goto(`${BASE_URL}/work-permit`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    assert.ok(page.url().includes('/login'), `Expected redirect to /login, got ${page.url()}`);

    await page.close();
  });

  it('Vista móvil (390x844) sin desbordamiento horizontal en Calculadoras y Login', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

    for (const path of ['/calculadoras', '/login']) {
      await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      assert.ok(overflow <= 4, `Unexpected horizontal overflow (${overflow}px) on mobile for ${path}`);
    }

    await page.close();
  });
});
