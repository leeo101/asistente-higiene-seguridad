import type { VentilationStudy } from '../data/ventilationData';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getVentilationLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isAnemometerCalibrationExpired(
  calibrationDate?: string,
  referenceDate: Date = new Date()
): boolean {
  const cal = parseLocalMidday(calibrationDate);
  if (!cal) return false;
  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = (refMid.getTime() - cal.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > 365;
}

export interface VentilationComplianceEvaluation {
  flowDeficit: boolean;
  highCo2: boolean;
  maxCo2Ppm: number;
  calibrationExpired: boolean;
  needsCapa: boolean;
  reasons: string[];
}

export function evaluateVentilationCompliance(
  study: VentilationStudy,
  referenceDate: Date = new Date()
): VentilationComplianceEvaluation {
  const flowDeficit = !study.isCompliant || Number(study.flowDeficitM3H || 0) > 0;
  const co2Vals = (study.measurementPoints || [])
    .map((p) => Number(p.co2Ppm || 0))
    .filter((v) => v > 0);
  const maxCo2Ppm = co2Vals.length > 0 ? Math.max(...co2Vals) : 0;
  const highCo2 = maxCo2Ppm > 1000;
  const calibrationExpired = isAnemometerCalibrationExpired(
    study.anemometerCalibrationDate,
    referenceDate
  );

  const reasons: string[] = [];
  if (flowDeficit) {
    reasons.push(
      `Déficit de caudal de ${study.flowDeficitM3H} m³/h (${study.totalActualFlowRateM3H} m³/h reales vs ${study.totalRequiredFlowRateM3H} m³/h exigidos Dec. 351/79 Cap. 11; cobertura ${study.coveragePercent}%)`
    );
  }
  if (highCo2) {
    reasons.push(`Concentración de CO₂ elevada (${maxCo2Ppm} ppm > 1000 ppm de referencia)`);
  }
  if (calibrationExpired) {
    reasons.push(
      `Certificado de calibración del anemómetro (${study.anemometerBrandModel || 'Instrumento'}) vencido (> 12 meses)`
    );
  }

  return {
    flowDeficit,
    highCo2,
    maxCo2Ppm,
    calibrationExpired,
    needsCapa: flowDeficit || highCo2 || calibrationExpired,
    reasons,
  };
}

export function buildVentilationCapaPayload(
  study: VentilationStudy,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const evalRes = evaluateVentilationCompliance(study, referenceDate);
  const isCritical = evalRes.flowDeficit || evalRes.highCo2;
  const due = new Date(referenceDate.getTime() + (isCritical ? 15 : 30) * 24 * 60 * 60 * 1000);
  const dueIso = getVentilationLocalTodayIso(due);

  return {
    id: `capa-vent-${Date.now()}`,
    title: `Adecuación Ventilación (Dec. 351/79 Cap. 11) — ${study.sectorName}`,
    description: `Desvíos en Estudio de Ventilación (${study.sectorName}, ${study.volumeM3} m³, ${study.workersCount} operarios): ${
      evalRes.reasons.join('; ') || 'Adecuar sistema de ventilación conforme Dec. 351/79 Cap. 11.'
    }`,
    origin: 'Estudio de Ventilación Industrial (Dec. 351/79 Cap. 11 & Anexo III)',
    sourceModule: 'ventilation',
    sourceId: String(study.id || ''),
    companyName: companyName || '',
    sector: study.sectorName || 'Sector Industrial',
    priority: isCritical ? 'alta' : 'media',
    severity: evalRes.flowDeficit && study.coveragePercent < 70 ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: study.supervisorName || study.evaluatorName || 'Mantenimiento / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}

export function escapeVentilationCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}
