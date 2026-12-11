import { safeGetLocalStorage } from './storageHelper';
import { evaluateWorkPermitCompliance } from './srtProtocols';

export type PermitValidityStatus = 'active' | 'expired' | 'scheduled' | 'unknown';

export interface PermitValidityEvaluation {
  status: PermitValidityStatus;
  label: string;
}

function parseLocalDateParts(dateStr?: string): { y: number; m: number; d: number } | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (!iso) return null;
  return { y: Number(iso[1]), m: Number(iso[2]) - 1, d: Number(iso[3]) };
}

function parseTimeParts(timeStr?: string, fallbackH = 0, fallbackM = 0): { h: number; min: number } {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '').trim());
  if (!m) return { h: fallbackH, min: fallbackM };
  return { h: Math.min(23, Number(m[1])), min: Math.min(59, Number(m[2])) };
}

export function formatPermitLocalDate(dateStr?: string): string {
  const parts = parseLocalDateParts(dateStr);
  if (parts) {
    return new Date(parts.y, parts.m, parts.d, 12, 0, 0).toLocaleDateString('es-AR');
  }
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? String(dateStr) : d.toLocaleDateString('es-AR');
}

export function evaluatePermitValidity(
  fecha?: string,
  validezDesde?: string,
  validezHasta?: string,
  referenceDate: Date = new Date()
): PermitValidityEvaluation {
  const parts = parseLocalDateParts(fecha);
  if (!parts) return { status: 'unknown', label: 'Sin fecha' };

  const startT = parseTimeParts(validezDesde, 0, 0);
  const endT = parseTimeParts(validezHasta, 23, 59);

  const startDt = new Date(parts.y, parts.m, parts.d, startT.h, startT.min, 0);
  const endDt = new Date(parts.y, parts.m, parts.d, endT.h, endT.min, 59);

  if (referenceDate.getTime() > endDt.getTime()) {
    return { status: 'expired', label: 'Vencido' };
  }
  if (referenceDate.getTime() < startDt.getTime()) {
    return { status: 'scheduled', label: 'Programado' };
  }
  return { status: 'active', label: 'Vigente' };
}

export function generatePermitNumber(
  existing: any[],
  referenceDate: Date = new Date()
): string {
  const year = referenceDate.getFullYear();
  const count = (Array.isArray(existing) ? existing.length : 0) + 1;
  return `PT-${year}-${String(count).padStart(3, '0')}`;
}

export function loadActiveLotoProcedures(reader?: (key: string) => any[]): any[] {
  const read = reader || ((k: string) => safeGetLocalStorage<any[]>(k, []));
  const primary = read('loto_procedures_db');
  const legacy = read('loto_active_db');
  const combined = [
    ...(Array.isArray(primary) ? primary : []),
    ...(Array.isArray(legacy) ? legacy : []),
  ];

  const seen = new Set<string>();
  return combined.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const status = String(item.status || item.estado || '').toLowerCase();
    // Excluir procedimientos ya liberados/cerrados/archivados
    if (status === 'liberado' || status === 'cerrado' || status === 'archivado' || status === 'released') {
      return false;
    }
    const id = String(item.id || item.code || item.codigo || '');
    if (id && seen.has(id)) return false;
    if (id) seen.add(id);
    return true;
  });
}

export function filterPermitsByCompany<T extends { companyId?: string; empresa?: string }>(
  items: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((item) => {
    if (!item) return false;
    if (targetId && item.companyId) return String(item.companyId) === targetId;
    const emp = String(item.empresa || '').trim().toLowerCase();
    return !emp || (targetName && emp.includes(targetName));
  });
}

export function hasPermitBlockingFailures(permit: any): boolean {
  if (!permit) return false;
  const compliance = evaluateWorkPermitCompliance(permit);
  if (compliance.verdict === 'BLOQUEADO') return true;
  const checklist = Array.isArray(permit.checklist) ? permit.checklist : [];
  return checklist.some((c: any) => c.estado === 'No Cumple' || c.estado === 'NO');
}

export function buildWorkPermitCapaPayload(
  permit: any,
  referenceDate: Date = new Date()
) {
  const failedItems = (Array.isArray(permit?.checklist) ? permit.checklist : [])
    .filter((c: any) => c.estado === 'No Cumple' || c.estado === 'NO')
    .map((c: any) => c.pregunta)
    .filter(Boolean);

  const due = new Date(referenceDate.getTime() + 3 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  return {
    id: `capa-ptar-${Date.now()}`,
    title: `Desvío en Permiso de Trabajo #${permit?.numeroPermiso || permit?.id || 'S/N'} — ${permit?.empresa || 'Obra'}`,
    description:
      failedItems.length > 0
        ? `Controles preventivos en NO CUMPLE en Permiso de Trabajo (${permit?.tipoPermiso || 'Especial'}) en ${permit?.obra || 'Planta'}: ${failedItems.slice(0, 5).join('; ')}.`
        : `Permiso de Trabajo bloqueado por incumplimiento de requisitos críticos de liberación en ${permit?.obra || 'Planta'}.`,
    origin: 'Permiso de Trabajo Especial (PTAR)',
    sourceModule: 'work_permit',
    sourceId: String(permit?.id || ''),
    companyName: permit?.empresa || '',
    sector: permit?.obra || 'Operaciones / Alto Riesgo',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: permit?.professionalName || 'Responsable de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
