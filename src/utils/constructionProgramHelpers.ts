import type { ConstructionProgramData } from '../data/constructionSafetyData';

/**
 * Horas profesionales semanales mínimas en obra según Res. SRT 231/96 (Art. 2):
 * - 1 a 15 trabajadores: 3 hs/sem
 * - 16 a 50 trabajadores: 5 hs/sem
 * - 51 a 100 trabajadores: 10 hs/sem
 * - 101 a 150 trabajadores: 15 hs/sem
 * - Más de 150 trabajadores: 30 hs/sem
 */
export function getMinWeeklyHoursRes231(estimatedWorkers: number): number {
  const n = Math.max(1, Number(estimatedWorkers) || 1);
  if (n <= 15) return 3;
  if (n <= 50) return 5;
  if (n <= 100) return 10;
  if (n <= 150) return 15;
  return 30;
}

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface ConstructionComplianceEvaluation {
  minRequiredHours: number;
  assignedHours: number;
  hoursDeficit: boolean;
  startedWithoutArtApproval: boolean;
  needsCapa: boolean;
}

export function evaluateConstructionProgramCompliance(
  program: ConstructionProgramData,
  referenceDate: Date = new Date()
): ConstructionComplianceEvaluation {
  const minRequiredHours = getMinWeeklyHoursRes231(program.estimatedWorkers || 1);
  const assignedHours = Number(program.hygieneService?.weeklyVisitHours || 0);
  const hoursDeficit = assignedHours < minRequiredHours;

  const start = parseLocalMidday(program.startDate);
  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const startedWithoutArtApproval =
    !!start &&
    start.getTime() <= refMid.getTime() &&
    program.status !== 'approved_by_art';

  return {
    minRequiredHours,
    assignedHours,
    hoursDeficit,
    startedWithoutArtApproval,
    needsCapa: hoursDeficit || startedWithoutArtApproval,
  };
}

export function filterConstructionProgramsByCompany(
  programs: ConstructionProgramData[],
  activeCompany?: { id?: string; name?: string } | null
): ConstructionProgramData[] {
  const list = Array.isArray(programs) ? programs : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((p) => {
    if (!p) return false;
    if (targetId && p.companyId) return String(p.companyId) === targetId;
    const cn = String(p.contractorName || '').trim().toLowerCase();
    return !cn || (targetName && cn.includes(targetName));
  });
}

export function buildConstructionCapaPayload(
  program: ConstructionProgramData,
  referenceDate: Date = new Date()
) {
  const evalRes = evaluateConstructionProgramCompliance(program, referenceDate);
  const due = new Date(referenceDate.getTime() + 5 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  const reasons: string[] = [];
  if (evalRes.hoursDeficit) {
    reasons.push(
      `Horas profesionales semanales insuficientes (${evalRes.assignedHours} hs asignadas vs ${evalRes.minRequiredHours} hs mínimas Res. SRT 231/96 para ${program.estimatedWorkers} trabajadores)`
    );
  }
  if (evalRes.startedWithoutArtApproval) {
    reasons.push(
      `Obra con inicio ${program.startDate} sin aprobación formal de ART (Res. SRT 51/97)`
    );
  }

  return {
    id: `capa-obra-${Date.now()}`,
    title: `Regularización Programa de Obra ${program.programNumber} — ${program.contractorName}`,
    description: `Desvíos legales en Programa de Seguridad de Obra (${program.siteAddress || 'Obra'}): ${reasons.join('; ')}.`,
    origin: 'Programa de Seguridad de Obra (Res. SRT 51/97 & 231/96)',
    sourceModule: 'construction_safety_program',
    sourceId: String(program.id || ''),
    companyName: program.contractorName || '',
    sector: program.siteAddress || 'Obra en Construcción',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: program.hygieneService?.professionalName || 'Servicio de Higiene y Seguridad en Obra',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
