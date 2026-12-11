export type PtsReviewStatus = 'overdue' | 'expiring' | 'valid' | 'unknown';

export interface PtsReviewEvaluation {
  status: PtsReviewStatus;
  diffDays: number | null;
  label: string;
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

export function getLocalDatePlusOneYear(referenceDate: Date = new Date()): string {
  const d = new Date(
    referenceDate.getFullYear() + 1,
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function evaluatePtsReviewStatus(
  nextReviewDate?: string,
  referenceDate: Date = new Date()
): PtsReviewEvaluation {
  const target = parseLocalMidday(nextReviewDate);
  if (!target) return { status: 'unknown', diffDays: null, label: 'Sin fecha' };

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((target.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { status: 'overdue', diffDays, label: `Revisión vencida (${Math.abs(diffDays)}d)` };
  }
  if (diffDays <= 30) {
    return { status: 'expiring', diffDays, label: `Vence en ${diffDays}d` };
  }
  return { status: 'valid', diffDays, label: 'Al día' };
}

export function incrementPtsVersion(version?: string): string {
  const v = String(version || '').trim();
  const revMatch = /^(Rev\.?\s*)(\d+)$/i.exec(v);
  if (revMatch) {
    const next = Number(revMatch[2]) + 1;
    return `Rev. ${String(next).padStart(2, '0')}`;
  }
  const numMatch = /(\d+)/.exec(v);
  if (numMatch) {
    const next = Number(numMatch[1]) + 1;
    return v.replace(numMatch[1], String(next).padStart(numMatch[1].length, '0'));
  }
  return 'Rev. 02';
}

export function filterPtsByCompany<T extends { companyId?: string; companyName?: string }>(
  items: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((p) => {
    if (!p) return false;
    if (targetId && p.companyId) return String(p.companyId) === targetId;
    const comp = String(p.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function buildPtsCapaPayload(
  proc: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const review = evaluatePtsReviewStatus(proc?.nextReviewDate, referenceDate);
  const due = new Date(referenceDate.getTime() + 10 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  const reason =
    review.status === 'overdue'
      ? `Revisión anual vencida (${review.label})`
      : 'Procedimiento pendiente de revisión y aprobación';

  return {
    id: `capa-pts-${Date.now()}`,
    title: `Actualización PTS ${proc?.code || ''} — ${proc?.title || 'Procedimiento'}`.trim(),
    description: `${reason} para el Procedimiento de Trabajo Seguro "${proc?.title || ''}" (${proc?.code || 'S/C'} ${proc?.version || ''}). Categoría: ${proc?.categoryLabel || 'General'}. Cumplimiento ISO 45001 (Cláusula 7.5).`,
    origin: 'Procedimientos de Trabajo Seguro (PTS)',
    sourceModule: 'pts_procedures',
    sourceId: String(proc?.id || ''),
    companyName: companyName || proc?.companyName || '',
    sector: proc?.categoryLabel || 'Operaciones / HyS',
    priority: review.status === 'overdue' ? 'alta' : 'media',
    severity: review.status === 'overdue' ? 'critica' : 'moderada',
    status: 'abierta',
    responsible: proc?.preparedBy || 'Servicio de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
