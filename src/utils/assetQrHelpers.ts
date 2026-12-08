import type { Asset, AssetStatus } from '../pages/AssetQRScanner';

export interface QRResolutionResult {
  type: 'asset' | 'extinguisher' | 'internal_route' | 'unknown';
  asset?: Asset;
  extinguisherId?: string;
  routePath?: string;
  raw: string;
}

/**
 * Resuelve el contenido escaneado de un código QR buscando coincidencias en:
 * 1. Inventario de activos QR (`ehs_assets`) por ID, número de serie o URL `/asset/<id>`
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
  todayIso?: string;
}): { merged: Asset[]; addedCount: number } {
  const { currentAssets, extinguishers, forklifts } = params;
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10);
  const inspector = params.defaultInspector?.trim() || 'Servicio H&S';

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
        name: `Extintor ${ext?.tipo || 'ABC'} #${ext?.numero || idx + 1}`,
        category: 'Extintor',
        location: String(ext?.ubicacion || ext?.sector || 'Planta Principal'),
        serialNumber: serial,
        lastInspection: todayIso,
        status: mapExtStatus(ext),
        notes: ext?.vencimientoRecarga ? `Vto. Recarga: ${ext.vencimientoRecarga}` : '',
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
        name: `Autoelevador ${fl?.marca || ''} ${fl?.modelo || fl?.model || code}`.trim(),
        category: 'Maquinaria',
        location: String(fl?.sector || fl?.ubicacion || 'Depósito / Logística'),
        serialNumber: code,
        lastInspection: todayIso,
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
    description: `Activo "${asset.name}" (Serie: ${asset.serialNumber}, Categoría: ${asset.category}) en "${asset.location}" reportado como "${asset.status}" en inspección QR del ${asset.lastInspection}.${
      asset.notes ? ` Observaciones: ${asset.notes}` : ''
    }`,
    source: 'Escáner QR de Activos',
    capaType: 'corrective',
    priority: isCritical ? 'high' : 'medium',
    status: 'open',
    company: companyName || 'Empresa',
    sector: asset.location || 'Planta',
    responsible: asset.inspector || 'Mantenimiento / H&S',
    dueDate,
    normativeRef: 'Dec. 351/79 — Control de Activos e Instalaciones Críticas',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
