import { safeGetLocalStorage } from './storageHelper';

export const HEIGHT_PERMITS_STORAGE_KEY = 'working_height_permits_db';
export const HEIGHT_PERMITS_LEGACY_KEY = 'working_at_height_permits_db';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getHeightLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatHeightLocalDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parseLocalMidday(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString('es-AR');
}

/**
 * Fusiona registros de la clave principal (`working_height_permits_db`) y la clave
 * legacy (`working_at_height_permits_db`) sin duplicados por ID.
 */
export function mergeHeightPermitsLists(primary: any[], legacy: any[]): any[] {
  const seen = new Set<string>();
  const merged: any[] = [];
  for (const item of [...(Array.isArray(primary) ? primary : []), ...(Array.isArray(legacy) ? legacy : [])]) {
    if (!item) continue;
    const id = String(item.id || '');
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    merged.push(item);
  }
  return merged;
}

export function loadMergedHeightPermits(): any[] {
  const primary = safeGetLocalStorage<any[]>(HEIGHT_PERMITS_STORAGE_KEY, []);
  const legacy = safeGetLocalStorage<any[]>(HEIGHT_PERMITS_LEGACY_KEY, []);
  return mergeHeightPermitsLists(primary, legacy);
}

export function permitNeedsHeightCapa(permit: any): boolean {
  if (!permit) return false;
  if (permit.status === 'suspended') return true;
  if (permit.isAuthorized === false || permit.safetyAudit?.isAuthorized === false) return true;
  if (permit.isClearanceSafe === false) return true;
  if (permit.medicalFitness === false) return true;
  if (Number(permit.weather?.windSpeedKmh || 0) > 35) return true;
  if (permit.anchorType === 'untested_unapproved') return true;
  return false;
}

export function filterHeightPermitsByCompany<
  T extends { companyId?: string; companyName?: string; empresa?: string }
>(permits: T[], activeCompany?: { id?: string; name?: string } | null): T[] {
  const list = Array.isArray(permits) ? permits : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((p) => {
    if (!p) return false;
    if (targetId && p.companyId) return String(p.companyId) === targetId;
    const cn = String(p.companyName || p.empresa || '').trim().toLowerCase();
    return !cn || (targetName ? cn.includes(targetName) : true);
  });
}

export function buildHeightCapaPayload(
  permit: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const due = new Date(referenceDate.getTime() + 3 * 24 * 60 * 60 * 1000);
  const dueIso = getHeightLocalTodayIso(due);

  const reasons: string[] = [];
  if (Array.isArray(permit?.safetyAudit?.criticalBlockers) && permit.safetyAudit.criticalBlockers.length > 0) {
    reasons.push(...permit.safetyAudit.criticalBlockers);
  } else {
    if (permit?.isClearanceSafe === false) {
      reasons.push(`Distancia Libre de Caída (DLC) insuficiente (requerida ${permit.dlcRequired || '?'} m vs altura ${permit.height || '?'} m)`);
    }
    if (permit?.medicalFitness === false) {
      reasons.push('Operario sin apto médico vigente para trabajo en altura');
    }
    if (Number(permit?.weather?.windSpeedKmh || 0) > 35) {
      reasons.push(`Velocidad de viento (${permit.weather.windSpeedKmh} km/h) supera límite operativo de 35 km/h`);
    }
    if (permit?.anchorType === 'untested_unapproved') {
      reasons.push('Punto de anclaje no certificado / no ensayado (< 22 kN IRAM 3626)');
    }
    if (permit?.status === 'suspended') {
      reasons.push('Permiso de trabajo en altura suspendido por condición insegura');
    }
  }

  return {
    id: `capa-altura-${Date.now()}`,
    title: `Bloqueo Trabajo en Altura (Res. SRT 61/23) — ${permit?.location || 'Sector'} (${permit?.height || '?'}m)`,
    description: `Desvíos críticos en PTSA (${permit?.workerName || 'Operario'}, altura ${permit?.height || '?'} m): ${
      reasons.join('; ') || 'Condición insegura detectada en permiso de trabajo en altura.'
    }`,
    origin: 'Permiso de Trabajo en Altura (Res. SRT 61/23 & Dec. 911/96)',
    sourceModule: 'working_at_height',
    sourceId: String(permit?.id || ''),
    companyName: permit?.companyName || companyName || '',
    sector: permit?.location || permit?.sector || 'Trabajo en Altura',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: permit?.supervisor || 'Supervisor / Servicio de HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
