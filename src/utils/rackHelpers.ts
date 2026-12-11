import type { RackSystem, RackInspectionReport, RackRiskLevel } from '../data/rackInspectionData';
import { IRAM_38500_LIMITS } from '../data/rackInspectionData';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getRackLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRackDatePlusOneYear(
  baseDateStr?: string,
  referenceDate: Date = new Date()
): string {
  const base =
    parseLocalMidday(baseDateStr) ||
    new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate(), 12, 0, 0);
  const next = new Date(base.getFullYear() + 1, base.getMonth(), base.getDate(), 12, 0, 0);
  return getRackLocalTodayIso(next);
}

export interface RackInspectionValidity {
  status: 'expired' | 'expiring' | 'valid' | 'unknown';
  daysRemaining: number | null;
}

export function evaluateRackInspectionValidity(
  nextInspectionDate?: string,
  referenceDate: Date = new Date()
): RackInspectionValidity {
  const due = parseLocalMidday(nextInspectionDate);
  if (!due) return { status: 'unknown', daysRemaining: null };

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const daysRemaining = Math.round((due.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));
  if (daysRemaining < 0) return { status: 'expired', daysRemaining };
  if (daysRemaining <= 30) return { status: 'expiring', daysRemaining };
  return { status: 'valid', daysRemaining };
}

export function filterRacksByCompany<T extends { id?: string; companyId?: string }>(
  items: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany?.id) return list;
  const targetId = String(activeCompany.id).trim();

  return list.filter((item) => {
    if (!item) return false;
    // Conservar ejemplos por defecto o registros sin companyId asignado para no ocultar datos heredados
    if (!item.companyId) return true;
    return String(item.companyId) === targetId;
  });
}

export interface IramDeformationResult {
  level: RackRiskLevel;
  label: string;
  tol: number;
  text: string;
}

export function evaluateIram38500Deformation(
  component: 'puntal_trans' | 'puntal_long' | 'larguero',
  measuredMm: number,
  beamLengthM: number = 2.7
): IramDeformationResult {
  const val = Number(measuredMm) || 0;
  if (component === 'puntal_trans') {
    const tol = IRAM_38500_LIMITS.puntalLongitudinal.amberThresholdMm; // 3mm
    const red = IRAM_38500_LIMITS.puntalLongitudinal.redThresholdMm; // 6mm
    if (val >= red) {
      return {
        level: 'rojo',
        label: 'NIVEL ROJO (Peligro Crítico)',
        tol,
        text: 'Deformación crítica. Descarga inmediata obligatoria del vano.',
      };
    }
    if (val > tol) {
      return {
        level: 'ambar',
        label: 'NIVEL ÁMBAR (Reparar < 4 sem)',
        tol,
        text: 'Supera tolerancia admisible. Prohibido volver a cargar al retirar pallet.',
      };
    }
    return {
      level: 'verde',
      label: 'NIVEL VERDE (Vigilancia)',
      tol,
      text: 'Dentro de la tolerancia admisible de 3.0 mm según IRAM 38500.',
    };
  }

  if (component === 'puntal_long') {
    const tol = IRAM_38500_LIMITS.puntalTransversal.amberThresholdMm; // 5mm
    const red = IRAM_38500_LIMITS.puntalTransversal.redThresholdMm; // 10mm
    if (val >= red) {
      return {
        level: 'rojo',
        label: 'NIVEL ROJO (Peligro Crítico)',
        tol,
        text: 'Deformación crítica en plano del pasillo. Descarga inmediata.',
      };
    }
    if (val > tol) {
      return {
        level: 'ambar',
        label: 'NIVEL ÁMBAR (Reparar < 4 sem)',
        tol,
        text: 'Supera tolerancia admisible de 5.0 mm. Reparación obligatoria.',
      };
    }
    return {
      level: 'verde',
      label: 'NIVEL VERDE (Vigilancia)',
      tol,
      text: 'Dentro de la tolerancia admisible de 5.0 mm según IRAM 38500.',
    };
  }

  const lengthM = Math.max(0.5, Number(beamLengthM) || 2.7);
  const tol = (lengthM * 1000) / IRAM_38500_LIMITS.largueroVertical.toleranceDivisor;
  const roundedTol = Number(tol.toFixed(1));
  if (val > tol * 1.5) {
    return {
      level: 'rojo',
      label: 'NIVEL ROJO (Flecha Excesiva)',
      tol: roundedTol,
      text: 'Flecha supera ampliamente L/200. Riesgo de flexión irreversible o desenganche.',
    };
  }
  if (val > tol) {
    return {
      level: 'ambar',
      label: 'NIVEL ÁMBAR (Flecha Superior)',
      tol: roundedTol,
      text: `Supera la flecha elástica admisible de ${roundedTol.toFixed(1)} mm (L/200). Reducir carga.`,
    };
  }
  return {
    level: 'verde',
    label: 'NIVEL VERDE (Conforme)',
    tol: roundedTol,
    text: `Flecha dentro del límite elástico admisible L/200 (${roundedTol.toFixed(1)} mm).`,
  };
}

export function buildRackInspectionCapaPayload(
  inspection: RackInspectionReport,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const isRed = inspection.overallResult === 'peligro_rojo_descarga_inmediata';
  const plazoDias = isRed ? 1 : 28; // Rojo: descarga inmediata (24h); Ámbar: < 4 semanas (IRAM 38500)
  const due = new Date(referenceDate.getTime() + plazoDias * 24 * 60 * 60 * 1000);
  const dueIso = getRackLocalTodayIso(due);

  const damageSummary = (inspection.damages || [])
    .filter((d) => d.damageLevel === 'rojo' || d.damageLevel === 'ambar')
    .map(
      (d) =>
        `Vano ${d.bayNumber} Nivel ${d.levelNumber} (${d.componentLabel}: ${d.measuredDeformationMm} mm vs tol. ${d.allowableToleranceMm} mm — ${d.damageLevel.toUpperCase()})`
    )
    .join('; ');

  return {
    id: `capa-rack-${Date.now()}`,
    title: `${isRed ? 'DESCARGA INMEDIATA' : 'Reparación Estructural'} Rack ${inspection.rackCode} — IRAM 38500`,
    description: `Resultado ${isRed ? 'SEMÁFORO ROJO (Peligro de colapso)' : 'SEMÁFORO ÁMBAR (Reparación < 4 semanas)'} en ${inspection.warehouseSector}. ${
      damageSummary || inspection.conclusions || 'Requiere intervención estructural según norma IRAM 38500.'
    }`,
    origin: 'Inspección de Racks (IRAM 38500 / EN 15635)',
    sourceModule: 'racks',
    sourceId: String(inspection.id || ''),
    companyName: companyName || '',
    sector: inspection.warehouseSector || inspection.rackCode,
    priority: isRed ? 'alta' : 'media',
    severity: isRed ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: inspection.inspectorName || 'Jefe de Depósito / Mantenimiento',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}

export function buildExpiredRackCapaPayload(
  rack: RackSystem,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const due = new Date(referenceDate.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dueIso = getRackLocalTodayIso(due);
  return {
    id: `capa-rack-exp-${Date.now()}`,
    title: `Inspección Anual Vencida — Rack ${rack.rackCode} (${rack.warehouseSector})`,
    description: `La estantería ${rack.rackCode} (${rack.rackTypeLabel}, ${rack.manufacturer}) posee inspección IRAM 38500 vencida desde ${rack.nextInspectionDate}. Programar auditoría pericial anual obligatoria.`,
    origin: 'Inspección de Racks (IRAM 38500 / EN 15635)',
    sourceModule: 'racks',
    sourceId: String(rack.id || ''),
    companyName: companyName || '',
    sector: rack.warehouseSector || rack.rackCode,
    priority: rack.currentStatus === 'peligro_rojo' ? 'alta' : 'media',
    severity: rack.currentStatus === 'peligro_rojo' ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: 'Responsable de Depósito / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
