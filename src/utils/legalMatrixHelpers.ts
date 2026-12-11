import { ComplianceStatus, LegalRequirement } from '../data/legalMatrixData';

export type DeadlineStatus = 'overdue' | 'due_soon' | 'on_track' | 'none';

export interface DeadlineEvaluation {
  status: DeadlineStatus;
  diffDays: number | null;
}

export interface LegalMatrixMetrics {
  total: number;
  applicableCount: number;
  conformes: number;
  noConformes: number;
  enProceso: number;
  noAplica: number;
  overdueCount: number;
  dueSoonCount: number;
  complianceRate: number;
  isHighRisk: boolean;
  isModerateRisk: boolean;
}

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function evaluateDeadlineStatus(
  deadlineDate?: string,
  status?: ComplianceStatus,
  referenceDate: Date = new Date()
): DeadlineEvaluation {
  if (status !== 'no_conforme' && status !== 'en_proceso') {
    return { status: 'none', diffDays: null };
  }
  const due = parseLocalMidday(deadlineDate);
  if (!due) return { status: 'none', diffDays: null };

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((due.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return { status: 'overdue', diffDays };
  if (diffDays <= 15) return { status: 'due_soon', diffDays };
  return { status: 'on_track', diffDays };
}

export function computeLegalMatrixMetrics(
  requirements: LegalRequirement[],
  referenceDate: Date = new Date()
): LegalMatrixMetrics {
  const list = Array.isArray(requirements) ? requirements : [];
  const applicable = list.filter((r) => r.status !== 'no_aplica');
  const conformes = applicable.filter((r) => r.status === 'conforme').length;
  const noConformes = applicable.filter((r) => r.status === 'no_conforme').length;
  const enProceso = applicable.filter((r) => r.status === 'en_proceso').length;
  const noAplica = list.filter((r) => r.status === 'no_aplica').length;

  let overdueCount = 0;
  let dueSoonCount = 0;
  list.forEach((r) => {
    const dl = evaluateDeadlineStatus(r.deadlineDate, r.status, referenceDate);
    if (dl.status === 'overdue') overdueCount++;
    else if (dl.status === 'due_soon') dueSoonCount++;
  });

  const complianceRate =
    applicable.length > 0 ? Math.round((conformes / applicable.length) * 100) : 100;

  return {
    total: list.length,
    applicableCount: applicable.length,
    conformes,
    noConformes,
    enProceso,
    noAplica,
    overdueCount,
    dueSoonCount,
    complianceRate,
    isHighRisk: complianceRate < 65,
    isModerateRisk: complianceRate >= 65 && complianceRate < 85,
  };
}

export function buildLegalMatrixCsv(requirements: LegalRequirement[]): string {
  const headers = [
    'ID',
    'CATEGORIA',
    'NORMATIVA',
    'ARTICULOS',
    'REQUISITO',
    'FRECUENCIA',
    'ESTADO',
    'EVIDENCIA_OBJETIVA',
    'PLAN_ACCION',
    'PLAZO',
    'RESPONSABLE',
  ];

  const esc = (v?: string) => `"${String(v || '').replace(/"/g, '""')}"`;

  const rows = (Array.isArray(requirements) ? requirements : []).map((r) =>
    [
      esc(r.id),
      esc(r.categoryLabel),
      esc(r.normative),
      esc(r.articles),
      esc(r.title),
      esc(r.periodicity),
      esc(r.status),
      esc(r.evidenceNotes),
      esc(r.actionPlan),
      esc(r.deadlineDate),
      esc(r.responsiblePerson),
    ].join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export function buildLegalCapaPayload(
  items: LegalRequirement[],
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const list = Array.isArray(items) ? items : [];
  const isSingle = list.length === 1;
  const first = list[0];
  const fallbackDue = new Date(referenceDate.getTime() + 15 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const title = isSingle
    ? `Adecuación Legal: ${first.title}`
    : `Regularización Matriz Legal — ${list.length} Incumplimiento(s) Detectado(s)`;

  const description = isSingle
    ? `Incumplimiento legal (${first.normative} — ${first.articles}): ${first.obligationDescription}${first.actionPlan ? ` | Plan propuesto: ${first.actionPlan}` : ''}`
    : `Se registraron ${list.length} requisito(s) legales NO CONFORMES en la evaluación ISO 45001 (9.1.2): ${list
        .slice(0, 8)
        .map((r) => `${r.title} (${r.normative})`)
        .join('; ')}${list.length > 8 ? ` y ${list.length - 8} más` : ''}.`;

  return {
    id: `capa-legal-${Date.now()}`,
    title,
    description,
    origin: 'Matriz de Cumplimiento Legal (ISO 45001)',
    sourceModule: 'legal_compliance_matrix',
    sourceId: String(first?.id || 'legal_matrix'),
    companyName: companyName || '',
    sector: isSingle ? first.categoryLabel : 'Cumplimiento Legal / HyS',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: (isSingle && first.responsiblePerson) || 'Responsable de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: (isSingle && first.deadlineDate) || fallbackDue,
  };
}
