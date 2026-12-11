function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getDrillLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDrillLocalDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parseLocalMidday(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString('es-AR');
}

export function parseDrillSeconds(item: any): number {
  if (typeof item?.tiempoTotalSegundos === 'number' && item.tiempoTotalSegundos >= 0) {
    return item.tiempoTotalSegundos;
  }
  const parts = String(item?.tiempoVisual || '00:00').split(':');
  const mins = parseInt(parts[0], 10) || 0;
  const secs = parseInt(parts[1], 10) || 0;
  return mins * 60 + secs;
}

export interface DrillDeviationEvaluation {
  totalSeconds: number;
  slowEvacuation: boolean; // > 5 min (300 s)
  alarmFailed: boolean;
  roleFailed: boolean;
  hasDeviations: boolean;
  reasons: string[];
}

export function evaluateDrillDeviations(item: any): DrillDeviationEvaluation {
  const totalSeconds = parseDrillSeconds(item);
  const slowEvacuation = totalSeconds > 300;
  const alarmVal = String(item?.['alarmaSonó'] ?? item?.alarmaSono ?? 'Sí').trim().toLowerCase();
  const roleVal = String(item?.rolCumplido ?? 'Sí').trim().toLowerCase();
  const alarmFailed = alarmVal === 'no' || alarmVal === 'false';
  const roleFailed = roleVal === 'no' || roleVal === 'false';

  const reasons: string[] = [];
  if (slowEvacuation) {
    reasons.push(`Tiempo de evacuación excedido (${item?.tiempoVisual || `${Math.floor(totalSeconds / 60)}m`} > 05:00 min)`);
  }
  if (alarmFailed) {
    reasons.push('Falla en sistema de alarma / aviso de evacuación');
  }
  if (roleFailed) {
    reasons.push('Incumplimiento del rol de emergencia / brigada');
  }

  return {
    totalSeconds,
    slowEvacuation,
    alarmFailed,
    roleFailed,
    hasDeviations: slowEvacuation || alarmFailed || roleFailed,
    reasons,
  };
}

export function calculateDrillLegalCompliance(
  drills: any[],
  referenceDate: Date = new Date()
): { percent: number; label: string; drillsLastYear: number } {
  const list = Array.isArray(drills) ? drills : [];
  if (list.length === 0) {
    return { percent: 0, label: 'Sin actas', drillsLastYear: 0 };
  }

  const oneYearAgo = new Date(
    referenceDate.getFullYear() - 1,
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0
  );

  const drillsLastYear = list.filter((d) => {
    const dt = parseLocalMidday(d?.fecha || d?.date);
    return dt ? dt.getTime() >= oneYearAgo.getTime() : false;
  }).length;

  const compliantCount = list.filter((d) => !evaluateDrillDeviations(d).hasDeviations).length;
  const operativeRatio = compliantCount / list.length;
  const annualRatio = Math.min(1, drillsLastYear / 2); // Meta: 2 simulacros/año (Ley 5920 / buenas prácticas)
  const percent = Math.round(((operativeRatio * 0.6) + (annualRatio * 0.4)) * 100);

  const label =
    percent >= 90 ? 'Cumplido' : percent >= 60 ? 'Parcial' : 'A mejorar';

  return { percent, label, drillsLastYear };
}

export function filterDrillsByCompany<T extends { companyId?: string; empresa?: string }>(
  drills: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(drills) ? drills : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((d) => {
    if (!d) return false;
    if (targetId && d.companyId) return String(d.companyId) === targetId;
    const emp = String(d.empresa || '').trim().toLowerCase();
    return !emp || (targetName ? emp.includes(targetName) : true);
  });
}

export function buildDrillCapaPayload(item: any, referenceDate: Date = new Date()) {
  const evalRes = evaluateDrillDeviations(item);
  const isCritical = evalRes.alarmFailed || evalRes.slowEvacuation;
  const due = new Date(referenceDate.getTime() + (isCritical ? 10 : 20) * 24 * 60 * 60 * 1000);
  const dueIso = getDrillLocalTodayIso(due);

  return {
    id: `capa-simulacro-${Date.now()}`,
    title: `Mejora de Evacuación (${item?.hipotesis || 'Simulacro'}) — ${item?.empresa || 'Establecimiento'}`,
    description: `Desvíos detectados en acta de simulacro del ${formatDrillLocalDate(item?.fecha)} (tiempo ${
      item?.tiempoVisual || 'S/D'
    }, ${item?.evacuados || 0} evacuados): ${
      evalRes.reasons.join('; ') || item?.observaciones || 'Revisar plan de evacuación y brigada.'
    }`,
    origin: 'Actas de Simulacros (Ley 19.587 / Ley 5920)',
    sourceModule: 'drills',
    sourceId: String(item?.id || ''),
    companyName: item?.empresa || '',
    sector: item?.sector || item?.origen || 'Planta / Edificio',
    priority: isCritical ? 'alta' : 'media',
    severity: evalRes.alarmFailed ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: item?.evaluador || 'Coordinador de Emergencias / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
