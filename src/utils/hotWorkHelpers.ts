import type { HotWorkPermitData } from '../data/hotWorkData';
import { NFPA_51B_REQUIREMENTS } from '../data/hotWorkData';

export function getHotWorkLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface HotWorkComplianceEvaluation {
  atmosphereSafe: boolean;
  lelUnsafe: boolean;
  oxygenUnsafe: boolean;
  missingCriticalChecks: string[];
  postCheckShort: boolean; // < 60 min (NFPA 51B-2024)
  needsCapa: boolean;
  reasons: string[];
}

export function evaluateHotWorkCompliance(permit: HotWorkPermitData): HotWorkComplianceEvaluation {
  const gasReq = Boolean(permit?.gasMeasurement?.required);
  const lel = Number(permit?.gasMeasurement?.lelPercent ?? 0);
  const o2 = Number(permit?.gasMeasurement?.oxygenPercent ?? 20.9);

  // NFPA 51B / Dec. 351/79: 0% LEL obligatorio para trabajo en caliente y O2 19.5% - 23.5%
  const lelUnsafe = gasReq && lel > 0;
  const oxygenUnsafe = gasReq && (o2 < 19.5 || o2 > 23.5);
  const atmosphereSafe = !lelUnsafe && !oxygenUnsafe;

  const missingCriticalChecks = NFPA_51B_REQUIREMENTS.filter(
    (req) => req.critical && !(permit?.checklist as any)?.[req.id]
  ).map((req) => req.label);

  const postCheckShort = Number(permit?.fireWatchPostCheckTime ?? 0) < 60;

  const reasons: string[] = [];
  if (lelUnsafe) {
    reasons.push(`Atmósfera explosiva detectada (${lel}% LEL; NFPA 51B exige 0% LEL)`);
  }
  if (oxygenUnsafe) {
    reasons.push(`Concentración de O2 fuera de rango seguro (${o2}%; admisible 19.5% - 23.5%)`);
  }
  if (missingCriticalChecks.length > 0) {
    reasons.push(`Controles críticos NFPA 51B incumplidos: ${missingCriticalChecks.join(', ')}`);
  }
  if (postCheckShort) {
    reasons.push(`Guardia de vigía post-trabajo insuficiente (${permit?.fireWatchPostCheckTime ?? 0} min < 60 min NFPA 51B)`);
  }
  if (permit?.status === 'suspended') {
    reasons.push('Permiso de trabajo en caliente suspendido por desvío operativo');
  }

  return {
    atmosphereSafe,
    lelUnsafe,
    oxygenUnsafe,
    missingCriticalChecks,
    postCheckShort,
    needsCapa: !atmosphereSafe || missingCriticalChecks.length > 0 || postCheckShort || permit?.status === 'suspended',
    reasons,
  };
}

export function filterHotWorkByCompany(
  permits: HotWorkPermitData[],
  activeCompany?: { id?: string; name?: string } | null
): HotWorkPermitData[] {
  const list = Array.isArray(permits) ? permits : [];
  if (!activeCompany?.id) return list;
  const targetId = String(activeCompany.id).trim();

  return list.filter((p) => {
    if (!p) return false;
    if (!p.companyId) return true;
    return String(p.companyId) === targetId;
  });
}

export function buildHotWorkCapaPayload(
  permit: HotWorkPermitData,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const evalRes = evaluateHotWorkCompliance(permit);
  const isCritical = !evalRes.atmosphereSafe || evalRes.missingCriticalChecks.length > 0;
  const due = new Date(referenceDate.getTime() + (isCritical ? 2 : 7) * 24 * 60 * 60 * 1000);
  const dueIso = getHotWorkLocalTodayIso(due);

  return {
    id: `capa-hotwork-${Date.now()}`,
    title: `Desvío Trabajo en Caliente ${permit.permitNumber} — ${permit.area || permit.location}`,
    description: `Incumplimientos NFPA 51B en permiso ${permit.permitNumber} (${permit.location} - ${permit.area}, operador: ${permit.operatorName}): ${
      evalRes.reasons.join('; ') || 'Revisar controles preventivos de incendio.'
    }`,
    origin: 'Permisos de Trabajo en Caliente (NFPA 51B / Dec. 351/79)',
    sourceModule: 'hot_work',
    sourceId: String(permit.id || ''),
    companyName: companyName || permit.location || '',
    sector: permit.area || permit.location || 'Área de Soldadura / Corte',
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: permit.supervisorName || permit.fireWatchName || 'Supervisor / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
