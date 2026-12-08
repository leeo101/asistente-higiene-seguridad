export interface AuditFindingRecord {
  id: string;
  auditId: string;
  checklistItemId?: string | number;
  title: string;
  description?: string;
  correctiveAction?: string;
  severity: 'critical' | 'major' | 'minor' | 'observation' | 'opportunity';
  responsible?: string;
  dueDate?: string;
  status: 'open' | 'in_progress' | 'closed' | 'verified';
  capaId?: string;
  createdAt?: string;
}

export interface OverdueFindingInfo {
  overdue: boolean;
  daysOverdue: number;
}

/**
 * Determina si un hallazgo de auditoría está vencido respecto a la fecha de referencia.
 */
export function isFindingOverdue(
  finding: Pick<AuditFindingRecord, 'status' | 'dueDate'>,
  referenceDate: Date = new Date()
): OverdueFindingInfo {
  if (!finding.dueDate) return { overdue: false, daysOverdue: 0 };
  if (finding.status === 'closed' || finding.status === 'verified') {
    return { overdue: false, daysOverdue: 0 };
  }

  const due = new Date(`${finding.dueDate.split('T')[0]}T23:59:59`);
  if (Number.isNaN(due.getTime())) return { overdue: false, daysOverdue: 0 };

  const diffMs = referenceDate.getTime() - due.getTime();
  if (diffMs <= 0) return { overdue: false, daysOverdue: 0 };

  const daysOverdue = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  return { overdue: true, daysOverdue };
}

/**
 * Construye una Acción Correctiva/Preventiva (CAPA) lista para guardar en ehs_capa_db
 * a partir de un hallazgo de auditoría.
 */
export function buildCapaFromAuditFinding(
  finding: AuditFindingRecord,
  auditTitle: string = 'Auditoría EHS',
  referenceDate: Date = new Date()
): any {
  const priorityMap: Record<string, { priority: 'critical' | 'high' | 'medium' | 'low'; days: number }> = {
    critical: { priority: 'critical', days: 3 },
    major: { priority: 'high', days: 7 },
    minor: { priority: 'medium', days: 15 },
    observation: { priority: 'low', days: 30 },
    opportunity: { priority: 'low', days: 30 }
  };

  const mapped = priorityMap[finding.severity] || { priority: 'medium', days: 15 };
  const due = new Date(referenceDate);
  due.setDate(due.getDate() + mapped.days);
  const defaultDueDate = due.toISOString().split('T')[0];

  const nowIso = referenceDate.toISOString();
  const capaId = `CAPA-AUD-${Date.now()}`;

  return {
    id: capaId,
    title: `[Auditoría] ${finding.title}`,
    description: finding.correctiveAction || finding.description || finding.title,
    capaType: finding.severity === 'opportunity' ? 'improvement' : 'corrective',
    source: 'audit',
    priority: mapped.priority,
    originDate: nowIso.split('T')[0],
    dueDate: finding.dueDate || defaultDueDate,
    responsible: finding.responsible || '',
    team: [],
    relatedProcess: auditTitle,
    problemStatement: finding.description || finding.title,
    rootCauseMethod: '5why',
    rootCauseAnalysis: '',
    immediateActions: [],
    correctiveActions: finding.correctiveAction
      ? [
          {
            id: `act_${Date.now()}`,
            description: finding.correctiveAction,
            responsible: finding.responsible || '',
            dueDate: finding.dueDate || defaultDueDate,
            completed: false
          }
        ]
      : [],
    controlType: 'administrative',
    effectivenessCriteria: 'Verificación de cierre del desvío en próxima auditoría de seguimiento',
    status: 'open',
    auditId: finding.auditId,
    findingId: finding.id,
    createdAt: nowIso,
    openedAt: nowIso,
    completedAt: '',
    closedAt: '',
    observations: `Escalado automáticamente desde ${auditTitle} (Hallazgo ${finding.id}).`
  };
}

/**
 * Clona una auditoría existente para iniciar una auditoría de seguimiento/periódica
 * con fecha actual y checklist reiniciado.
 */
export function cloneAuditForFollowUp(audit: any, todayIso?: string): any {
  const today = todayIso || new Date().toISOString().split('T')[0];
  const baseTitle = (audit?.title || 'Auditoría EHS').replace(/^\[Seguimiento\]\s*/i, '');
  const clonedChecklist = Array.isArray(audit?.checklist)
    ? audit.checklist.map((item: any) => ({
        ...item,
        status: 'na' as const,
        observation: '',
        dueDate: ''
      }))
    : [];

  return {
    ...audit,
    id: '',
    title: `[Seguimiento] ${baseTitle}`,
    auditType: 'surveillance',
    date: today,
    scheduledDate: today,
    status: 'in_progress',
    checklist: clonedChecklist,
    closingMeeting: {
      ...(audit?.closingMeeting || {}),
      conclusions: ''
    },
    createdAt: '',
    updatedAt: ''
  };
}

export interface DeviationSummary {
  totalNo: number;
  critical: number;
  major: number;
  minor: number;
  observation: number;
  missingActionOwner: number;
}

/**
 * Resume desvíos (No Conformes) del checklist de una auditoría y detecta cuántos carecen de responsable o fecha límite.
 */
export function summarizeAuditDeviations(checklist: any[] = []): DeviationSummary {
  const deviations = (checklist || []).filter((item) => item?.status === 'no');
  let critical = 0;
  let major = 0;
  let minor = 0;
  let observation = 0;
  let missingActionOwner = 0;

  for (const d of deviations) {
    const sev = d.severity || 'major';
    if (sev === 'critical') critical++;
    else if (sev === 'major') major++;
    else if (sev === 'minor') minor++;
    else observation++;

    if (!d.responsible?.trim() || !d.dueDate?.trim()) {
      missingActionOwner++;
    }
  }

  return {
    totalNo: deviations.length,
    critical,
    major,
    minor,
    observation,
    missingActionOwner
  };
}
