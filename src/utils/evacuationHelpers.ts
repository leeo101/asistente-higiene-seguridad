import { calculateEvacuationUASAndRSET } from './srtProtocols';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getEvacuationLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeEvacuationDateInput(val?: any, referenceDate: Date = new Date()): string {
  if (!val) return getEvacuationLocalTodayIso(referenceDate);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(val).trim());
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const d = parseLocalMidday(String(val));
  return d ? getEvacuationLocalTodayIso(d) : getEvacuationLocalTodayIso(referenceDate);
}

export function formatEvacuationLocalDate(dateVal?: any, fallbackToday: boolean = false): string {
  if (!dateVal) return fallbackToday ? new Date().toLocaleDateString('es-AR') : '-';
  const d = parseLocalMidday(String(dateVal));
  if (!d) return fallbackToday ? new Date().toLocaleDateString('es-AR') : String(dateVal);
  return d.toLocaleDateString('es-AR');
}

export interface EvacuationComplianceSummary {
  cumpleAnchoSalida: boolean;
  cumpleDistanciaRecorrido: boolean;
  anchoMinimoReglamentarioM: number;
  distanciaMaximaAdmisibleM: number;
  uasRequeridas: number;
  rsetTotalSeg: number;
  rsetCritical: boolean; // > 180 s (3 min)
  isCompliant: boolean;
  needsCapa: boolean;
  reasons: string[];
}

export function evaluateEvacuationSimulation(sim: any): EvacuationComplianceSummary {
  const uas =
    sim?.uasEval && typeof sim.uasEval.cumpleAnchoSalida === 'boolean'
      ? sim.uasEval
      : calculateEvacuationUASAndRSET({
          occupants: Number(sim?.peopleCount) || 1,
          exitWidthM: Number(sim?.exitWidth) || 1.2,
          distanceM: Number(sim?.maxDistance) || 30,
          buildingType: sim?.buildingType || 'nuevo',
          isBasement: Boolean(sim?.isBasement),
          preMovementSec: Number(sim?.preMovementSec ?? 60),
          flowRate: Number(sim?.specificFlow) || 1.3,
          walkSpeed: Number(sim?.walkingSpeed) || 1.2,
        });

  const rsetTotalSeg = Number(uas.rsetTotalSeg || 0);
  const rsetCritical = rsetTotalSeg > 180;

  const reasons: string[] = [];
  if (!uas.cumpleAnchoSalida) {
    reasons.push(
      `Ancho de salida insuficiente (${sim?.exitWidth || 0} m vs mínimo reglamentario ${uas.anchoMinimoReglamentarioM} m para ${uas.uasRequeridas} UAS — Dec. 351/79 Anexo VII)`
    );
  }
  if (!uas.cumpleDistanciaRecorrido) {
    reasons.push(
      `Distancia máxima de recorrido excedida (${sim?.maxDistance || 0} m > ${uas.distanciaMaximaAdmisibleM} m admisibles)`
    );
  }
  if (rsetCritical) {
    reasons.push(`Tiempo total de escape RSET elevado (${rsetTotalSeg} s > 180 s)`);
  }

  const isCompliant = uas.cumpleAnchoSalida && uas.cumpleDistanciaRecorrido && !rsetCritical;

  return {
    cumpleAnchoSalida: uas.cumpleAnchoSalida,
    cumpleDistanciaRecorrido: uas.cumpleDistanciaRecorrido,
    anchoMinimoReglamentarioM: uas.anchoMinimoReglamentarioM,
    distanciaMaximaAdmisibleM: uas.distanciaMaximaAdmisibleM,
    uasRequeridas: uas.uasRequeridas,
    rsetTotalSeg,
    rsetCritical,
    isCompliant,
    needsCapa: !isCompliant,
    reasons,
  };
}

export function filterEvacuationByCompany<
  T extends { companyId?: string; companyName?: string }
>(items: T[], activeCompany?: { id?: string; name?: string } | null): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany?.id) return list;
  const targetId = String(activeCompany.id).trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((item) => {
    if (!item) return false;
    if (item.companyId) return String(item.companyId) === targetId;
    const cn = String(item.companyName || '').trim().toLowerCase();
    return !cn || (targetName ? cn.includes(targetName) : true);
  });
}

export function buildEvacuationCapaPayload(
  sim: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const evalRes = evaluateEvacuationSimulation(sim);
  const isCritical = !evalRes.cumpleAnchoSalida || !evalRes.cumpleDistanciaRecorrido;
  const due = new Date(referenceDate.getTime() + (isCritical ? 15 : 30) * 24 * 60 * 60 * 1000);
  const dueIso = getEvacuationLocalTodayIso(due);

  return {
    id: `capa-evac-${Date.now()}`,
    title: `Adecuación Medios de Escape (Dec. 351/79) — ${sim?.sector || 'Sector Evaluado'}`,
    description: `Desvío en Simulación de Evacuación (${sim?.peopleCount || 0} pers., salida ${sim?.exitWidth || 0} m, RSET ${evalRes.rsetTotalSeg} s): ${
      evalRes.reasons.join('; ') || 'Adecuar medios de escape conforme Dec. 351/79 Anexo VII y NFPA 101.'
    }`,
    origin: 'Simulador de Evacuación (Dec. 351/79 Anexo VII / NFPA 101)',
    sourceModule: 'evacuation_simulator',
    sourceId: String(sim?.id || ''),
    companyName: sim?.companyName || companyName || '',
    sector: sim?.sector || 'Edificio / Planta',
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: sim?.evaluator || 'Servicio de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
