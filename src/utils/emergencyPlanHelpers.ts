export type DrillScheduleStatus = 'overdue' | 'upcoming' | 'scheduled' | 'none';

export interface DrillScheduleEvaluation {
  status: DrillScheduleStatus;
  diffDays: number | null;
  label: string;
}

export interface EvacuationTimeResult {
  seconds: number;
  formatted: string;
  exceedsLimit: boolean;
}

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatEmergencyLocalDate(dateStr?: string): string {
  const d = parseLocalMidday(dateStr);
  return d ? d.toLocaleDateString('es-AR') : '-';
}

export function evaluateDrillSchedule(
  nextDrill?: string,
  referenceDate: Date = new Date()
): DrillScheduleEvaluation {
  const dt = parseLocalMidday(nextDrill);
  if (!dt) return { status: 'none', diffDays: null, label: 'Sin fecha' };

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((dt.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { status: 'overdue', diffDays, label: `Vencido (${Math.abs(diffDays)}d)` };
  }
  if (diffDays <= 60) {
    return { status: 'upcoming', diffDays, label: `En ${diffDays}d` };
  }
  return { status: 'scheduled', diffDays, label: 'Programado' };
}

/**
 * Fórmula de Togawa (evacuación Dec. 351/79 Anexo VII):
 * T (s) = N / (A * K) + D / V
 * K = 1.3 pers / (m·s), V = 0.6 m/s
 */
export function calculateTogawaEvacuationSeconds(
  peopleCount: number | string,
  exitWidthMeters: number | string,
  maxDistanceMeters: number | string
): EvacuationTimeResult {
  const n = Math.max(0, parseFloat(String(peopleCount || 0)) || 0);
  const a = Math.max(0.5, parseFloat(String(exitWidthMeters || 1.2)) || 1.2);
  const d = Math.max(0, parseFloat(String(maxDistanceMeters || 0)) || 0);

  const K = 1.3;
  const V = 0.6;
  const seconds = Math.round(n / (a * K) + d / V);
  const mins = Math.floor(seconds / 60);
  const remSec = seconds % 60;
  const formatted = mins > 0 ? `${mins}m ${String(remSec).padStart(2, '0')}s` : `${remSec}s`;

  return {
    seconds,
    formatted,
    exceedsLimit: seconds > 180,
  };
}

export function filterEmergencyPlansByCompany<
  T extends { id?: string; companyId?: string; companyName?: string; facility?: string }
>(
  plans: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(plans) ? plans : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((p) => {
    if (!p) return false;
    if (targetId && p.companyId) return String(p.companyId) === targetId;
    const comp = String(p.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName)) || p.id === 'EMP-101';
  });
}

export function buildEmergencyPlanCapaPayload(
  plan: any,
  referenceDate: Date = new Date()
) {
  const drill = evaluateDrillSchedule(plan?.nextDrill, referenceDate);
  const due = new Date(referenceDate.getTime() + 10 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  const reason =
    drill.status === 'overdue'
      ? `Simulacro de evacuación vencido (${drill.label})`
      : 'Plan de Emergencia pendiente de revisión y aprobación vigente';

  return {
    id: `capa-emp-${Date.now()}`,
    title: `Regularización Plan de Emergencia — ${plan?.facility || plan?.title || 'Establecimiento'}`,
    description: `${reason} en "${plan?.title || 'Plan de Evacuación'}" (${plan?.facility || 'Planta'}). Líder de brigada: ${plan?.brigadeLeader || 'Sin asignar'}. Cumplimiento Ley 19.587 / Dec. 351/79 Anexo VII.`,
    origin: 'Plan de Emergencia y Evacuación',
    sourceModule: 'emergency_plan',
    sourceId: String(plan?.id || ''),
    companyName: plan?.companyName || plan?.facility || '',
    sector: plan?.facility || 'Comité de Emergencias',
    priority: 'alta',
    severity: drill.status === 'overdue' ? 'critica' : 'moderada',
    status: 'abierta',
    responsible: plan?.brigadeLeader || 'Responsable de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
