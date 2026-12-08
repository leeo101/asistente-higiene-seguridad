import { safeGetLocalStorage } from './storageHelper';

export interface ActiveModuleComplianceSnapshot {
  hasValidPAT: boolean;
  hasValidLighting: boolean;
  hasValidNoise: boolean;
  hasValidFireLoad: boolean;
  hasValidExtinguishers: boolean;
  hasValidPPE: boolean;
  hasValidErgonomics: boolean;
  details: string[];
}

function isWithinDays(dateStr: string | undefined, maxDays: number): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  const diffDays = (Date.now() - d.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= -30 && diffDays <= maxDays;
}

/**
 * Detecta protocolos vigentes reales cargados en otros módulos de la app
 * para pre-completar automáticamente el RGRL (Res. SRT 463/09).
 */
export function detectActiveModuleCompliance(): ActiveModuleComplianceSnapshot {
  const details: string[] = [];

  const patList = safeGetLocalStorage<any[]>('grounding_protocols_db', []);
  const hasValidPAT = patList.some(
    (p) => p.cumpleNormativa !== false && isWithinDays(p.fechaMedicion || p.createdAt, 365)
  );
  if (hasValidPAT) details.push('PAT Res. 900/15 vigente');

  const lightingList = safeGetLocalStorage<any[]>('lighting_reports_db', []);
  const hasValidLighting = lightingList.some((l) => isWithinDays(l.fecha || l.date || l.createdAt, 365));
  if (hasValidLighting) details.push('Iluminación Res. 84/12 vigente');

  const noiseList = safeGetLocalStorage<any[]>('noise_assessments_db', []);
  const hasValidNoise = noiseList.some((n) => isWithinDays(n.fecha || n.date || n.createdAt, 365));
  if (hasValidNoise) details.push('Ruido Res. 85/12 vigente');

  const fireLoadList = safeGetLocalStorage<any[]>('fireload_history', []);
  const hasValidFireLoad = fireLoadList.length > 0;
  if (hasValidFireLoad) details.push('Estudio de Carga de Fuego cargado');

  const extList = safeGetLocalStorage<any[]>('extinguishers_inventory', []);
  const hasValidExtinguishers =
    extList.length > 0 &&
    extList.some((e) => {
      if (!e.vencimientoRecarga) return false;
      const d = new Date(e.vencimientoRecarga);
      return !isNaN(d.getTime()) && d.getTime() >= Date.now();
    });
  if (hasValidExtinguishers) details.push('Extintores con recarga vigente');

  const ppeList = safeGetLocalStorage<any[]>('ppe_deliveries_db', []);
  const hasValidPPE = ppeList.some((p) => isWithinDays(p.date || p.deliveryDate || p.createdAt, 365));
  if (hasValidPPE) details.push('Constancias EPP Res. 299/11');

  const ergoList = safeGetLocalStorage<any[]>('ergonomics_history', []);
  const hasValidErgonomics = ergoList.some((e) => isWithinDays(e.date || e.createdAt, 365));
  if (hasValidErgonomics) details.push('Evaluación Ergonomía Res. 886/15');

  return {
    hasValidPAT,
    hasValidLighting,
    hasValidNoise,
    hasValidFireLoad,
    hasValidExtinguishers,
    hasValidPPE,
    hasValidErgonomics,
    details,
  };
}
