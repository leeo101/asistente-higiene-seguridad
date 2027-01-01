import type { Asset, AssetStatus, InspectionFrequency } from '../pages/AssetQRScanner';

export interface QRResolutionResult {
  type: 'asset' | 'extinguisher' | 'internal_route' | 'unknown';
  asset?: Asset;
  extinguisherId?: string;
  routePath?: string;
  raw: string;
}

const DEFAULT_PUBLIC_BASE_URL = 'https://asistentehs.com';

/**
 * Construye una URL corta de producción para el código QR (ej. https://asistentehs.com/q/AST-1001).
 * Nunca utiliza localhost ni payloads largos, garantizando un QR liviano y escaneable en terreno.
 */
export function buildAssetQrUrl(assetId: string, baseUrlOverride?: string): string {
  const envBase =
    baseUrlOverride ??
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PUBLIC_APP_URL) ??
    DEFAULT_PUBLIC_BASE_URL;

  const trimmed = String(envBase || DEFAULT_PUBLIC_BASE_URL).trim().replace(/\/+$/, '');
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?/i.test(trimmed);
  const safeBase = !trimmed || isLocal ? DEFAULT_PUBLIC_BASE_URL : trimmed;
  return `${safeBase}/q/${encodeURIComponent(String(assetId || '').trim())}`;
}

export function formatAssetArgDate(iso?: string | null): string {
  if (!iso) return '—';
  const trimmed = String(iso).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  const argMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(trimmed);
  if (argMatch) return `${argMatch[1].padStart(2, '0')}/${argMatch[2].padStart(2, '0')}/${argMatch[3]}`;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function calculateNextInspectionDate(
  lastInspectionIso: string,
  frequency: InspectionFrequency = 'Anual'
): string {
  if (!lastInspectionIso || frequency === 'Personalizada') return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(lastInspectionIso).trim());
  const base = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0)
    : new Date(lastInspectionIso);
  if (Number.isNaN(base.getTime())) return '';

  const monthsToAdd =
    frequency === 'Mensual'
      ? 1
      : frequency === 'Trimestral'
      ? 3
      : frequency === 'Semestral'
      ? 6
      : 12;

  const next = new Date(base);
  next.setMonth(next.getMonth() + monthsToAdd);
  const yyyy = next.getFullYear();
  const mm = String(next.getMonth() + 1).padStart(2, '0');
  const dd = String(next.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface AssetInspectionDueInfo {
  status: 'vencida' | 'proxima' | 'al_dia' | 'sin_dato';
  daysRemaining: number | null;
  label: string;
}

export function getAssetInspectionDueStatus(
  nextInspectionIso?: string | null,
  now: Date = new Date()
): AssetInspectionDueInfo {
  if (!nextInspectionIso || !String(nextInspectionIso).trim()) {
    return { status: 'sin_dato', daysRemaining: null, label: 'Sin programar' };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(nextInspectionIso).trim());
  const target = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59)
    : new Date(nextInspectionIso);
  if (Number.isNaN(target.getTime())) {
    return { status: 'sin_dato', daysRemaining: null, label: 'Sin programar' };
  }

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const diffDays = Math.floor((target.getTime() - todayStart.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays < 0) {
    return {
      status: 'vencida',
      daysRemaining: diffDays,
      label: `Vencida hace ${Math.abs(diffDays)} d`
    };
  }
  if (diffDays <= 30) {
    return {
      status: 'proxima',
      daysRemaining: diffDays,
      label: diffDays === 0 ? 'Vence hoy' : `Vence en ${diffDays} d`
    };
  }
  return {
    status: 'al_dia',
    daysRemaining: diffDays,
    label: `Vigente (${formatAssetArgDate(nextInspectionIso)})`
  };
}

export function buildAssetPngFileName(assetId: string): string {
  const cleanId = String(assetId || 'ACTIVO').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return `Etiqueta_QR_${cleanId || 'ACTIVO'}.png`;
}

export function buildAssetBatchPdfFileName(companyName?: string, now: Date = new Date()): string {
  const cleanComp =
    String(companyName || 'General')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'General';
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `Plancha_QR_${cleanComp}_${dd}-${mm}-${yyyy}.pdf`;
}

/**
 * Resuelve el contenido escaneado de un código QR buscando coincidencias en:
 * 1. Inventario de activos QR (`ehs_assets`) por ID, número de serie, URL corta `/q/<id>` o `/asset/<id>`
 * 2. Inventario real de extintores (`extinguishers_inventory`) por ID, número o serie
 * 3. Rutas internas de verificación `/v/...` de cualquier dominio
 */
export function resolveScannedQRCode(
  decodedText: string,
  assets: Asset[] = [],
  extinguishers: any[] = [],
  currentOrigin: string = ''
): QRResolutionResult {
  const raw = String(decodedText || '').trim();
  if (!raw) return { type: 'unknown', raw: '' };

  const upperRaw = raw.toUpperCase();

  // 1. Buscar en activos QR
  const foundAsset = (Array.isArray(assets) ? assets : []).find(
    (a) =>
      upperRaw === String(a.id || '').toUpperCase() ||
      (a.serialNumber && upperRaw === String(a.serialNumber).toUpperCase()) ||
      raw.includes(`/q/${a.id}`) ||
      raw.includes(`/q/${encodeURIComponent(a.id)}`) ||
      raw.includes(`/asset/${a.id}`) ||
      raw.includes(encodeURIComponent(a.id))
  );
  if (foundAsset) {
    return { type: 'asset', asset: foundAsset, raw };
  }

  // 2. QR específico de extintor (`app://asset/extinguisher/<id>`) o match en extinguishers_inventory
  if (raw.startsWith('app://asset/extinguisher/')) {
    const extId = raw.split('/').pop() || '';
    return { type: 'extinguisher', extinguisherId: extId, raw };
  }

  const foundExt = (Array.isArray(extinguishers) ? extinguishers : []).find((ext) => {
    const idStr = String(ext?.id || '').toUpperCase();
    const numStr = String(ext?.numero || '').toUpperCase();
    const serStr = String(ext?.numeroSerie || '').toUpperCase();
    return (
      (idStr && (upperRaw === idStr || raw.includes(`/extintor/${ext.id}`))) ||
      (numStr && upperRaw === numStr) ||
      (serStr && upperRaw === serStr)
    );
  });
  if (foundExt) {
    return { type: 'extinguisher', extinguisherId: String(foundExt.id || foundExt.numero || ''), raw };
  }

  // 3. Ruta interna de verificación `/v/...` (mismo origen u otro origen de despliegue)
  try {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      const parsed = new URL(raw);
      if (parsed.pathname.startsWith('/v/') || (currentOrigin && raw.startsWith(currentOrigin))) {
        return {
          type: 'internal_route',
          routePath: `${parsed.pathname}${parsed.search}${parsed.hash}`,
          raw,
        };
      }
    } else if (raw.startsWith('/v/')) {
      return { type: 'internal_route', routePath: raw, raw };
    }
  } catch {
    // ignore malformed URL
  }

  return { type: 'unknown', raw };
}

/**
 * Importa extintores (`extinguishers_inventory`) y autoelevadores (`forklift_vehicles_db`)
 * al inventario de activos QR sin duplicar por ID o número de serie.
 */
export function mergeRealEquipmentIntoAssets(params: {
  currentAssets: Asset[];
  extinguishers: any[];
  forklifts: any[];
  defaultInspector?: string;
  defaultCompany?: string;
  todayIso?: string;
}): { merged: Asset[]; addedCount: number } {
  const { currentAssets, extinguishers, forklifts } = params;
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const inspector = params.defaultInspector?.trim() || 'Servicio H&S';
  const defaultCompany = params.defaultCompany?.trim() || '';

  const existing = Array.isArray(currentAssets) ? [...currentAssets] : [];
  const seenIds = new Set(existing.map((a) => String(a.id || '').toUpperCase()));
  const seenSerials = new Set(existing.map((a) => String(a.serialNumber || '').toUpperCase()).filter(Boolean));

  let addedCount = 0;
  const toAdd: Asset[] = [];

  const mapExtStatus = (ext: any): AssetStatus => {
    const st = String(ext?.estadoFisico || '').toLowerCase();
    if (st.includes('fuera') || st.includes('descargado') || st.includes('baja')) {
      return 'Fuera de Servicio';
    }
    const vtoRec = String(ext?.vencimientoRecarga || '').slice(0, 10);
    const vtoPh = String(ext?.vencimientoPH || '').slice(0, 10);
    if ((vtoRec && vtoRec < todayIso) || (vtoPh && vtoPh < todayIso)) {
      return 'Requiere Mantenimiento';
    }
    return 'Operativo';
  };

  if (Array.isArray(extinguishers)) {
    extinguishers.forEach((ext, idx) => {
      const serial = String(ext?.numeroSerie || ext?.numero || `EXT-${idx + 1}`).trim();
      const id = `EXT-${String(ext?.numero || ext?.id || idx + 1).replace(/[^a-zA-Z0-9]/g, '')}`;
      if (seenIds.has(id.toUpperCase()) || (serial && seenSerials.has(serial.toUpperCase()))) return;

      seenIds.add(id.toUpperCase());
      if (serial) seenSerials.add(serial.toUpperCase());
      toAdd.push({
        id,
        company: String(ext?.empresa || ext?.company || defaultCompany).trim(),
        name: `Extintor ${ext?.tipo || 'ABC'} #${ext?.numero || idx + 1}`,
        category: 'Extintor',
        location: String(ext?.ubicacion || ext?.sector || 'Planta Principal'),
        serialNumber: serial,
        lastInspection: todayIso,
        inspectionFrequency: 'Trimestral',
        nextInspection:
          String(ext?.vencimientoRecarga || '').slice(0, 10) ||
          calculateNextInspectionDate(todayIso, 'Trimestral'),
        status: mapExtStatus(ext),
        notes: ext?.vencimientoRecarga ? `Vto. Recarga: ${formatAssetArgDate(ext.vencimientoRecarga)}` : '',
        inspector,
      });
      addedCount += 1;
    });
  }

  if (Array.isArray(forklifts)) {
    forklifts.forEach((fl, idx) => {
      const code = String(fl?.interno || fl?.codigo || fl?.patente || `AUTO-${idx + 1}`).trim();
      const id = `FLT-${code.replace(/[^a-zA-Z0-9]/g, '')}`;
      if (seenIds.has(id.toUpperCase()) || seenSerials.has(code.toUpperCase())) return;

      seenIds.add(id.toUpperCase());
      seenSerials.add(code.toUpperCase());
      const stRaw = String(fl?.estado || fl?.status || '').toLowerCase();
      const status: AssetStatus = stRaw.includes('fuera') || stRaw.includes('bloqueado')
        ? 'Fuera de Servicio'
        : stRaw.includes('mant') || stRaw.includes('obs')
        ? 'Requiere Mantenimiento'
        : 'Operativo';

      toAdd.push({
        id,
        company: String(fl?.empresa || fl?.company || defaultCompany).trim(),
        name: `Autoelevador ${fl?.marca || ''} ${fl?.modelo || fl?.model || code}`.trim(),
        category: 'Maquinaria',
        location: String(fl?.sector || fl?.ubicacion || 'Depósito / Logística'),
        serialNumber: code,
        lastInspection: todayIso,
        inspectionFrequency: 'Mensual',
        nextInspection: calculateNextInspectionDate(todayIso, 'Mensual'),
        status,
        notes: fl?.capacidad ? `Capacidad: ${fl.capacidad}` : 'Importado desde Flota Res. SRT 960/15',
        inspector,
      });
      addedCount += 1;
    });
  }

  return {
    merged: [...toAdd, ...existing],
    addedCount,
  };
}

export function buildAssetCapaPayload(
  asset: Asset,
  companyName?: string
): Record<string, any> | null {
  if (!asset || asset.status === 'Operativo') return null;

  const now = new Date();
  const isCritical = asset.status === 'Fuera de Servicio';
  const dueDate = new Date(now.getTime() + (isCritical ? 5 : 15) * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    id: `CAPA-QR-${asset.id}-${Date.now()}`,
    title: `${isCritical ? 'Bloqueo / Fuera de Servicio' : 'Mantenimiento Correctivo'} — ${asset.name} (${asset.id})`,
    description: `Activo "${asset.name}" (Serie: ${asset.serialNumber}, Categoría: ${asset.category}) en "${asset.location}" reportado como "${asset.status}" en inspección QR del ${formatAssetArgDate(asset.lastInspection)}.${
      asset.notes ? ` Observaciones: ${asset.notes}` : ''
    }`,
    source: 'Escáner QR de Activos',
    capaType: 'corrective',
    priority: isCritical ? 'high' : 'medium',
    status: 'open',
    company: companyName || asset.company || '',
    sector: asset.location || 'Planta',
    responsible: asset.inspector || 'Mantenimiento / H&S',
    dueDate,
    normativeRef: 'Dec. 351/79 — Control de Activos e Instalaciones Críticas',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
