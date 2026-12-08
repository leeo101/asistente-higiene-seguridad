import { describe, it, expect } from 'vitest';
import {
  isFindingOverdue,
  buildCapaFromAuditFinding,
  cloneAuditForFollowUp,
  summarizeAuditDeviations
} from '../auditHelpers';

describe('Auditorías EHS — Hallazgos Vencidos, Escalamiento a CAPA y Seguimiento', () => {
  it('detecta correctamente hallazgos vencidos y días de atraso (ignora cerrados/verificados)', () => {
    const ref = new Date('2026-12-10T12:00:00');
    const overdueOpen = isFindingOverdue({ status: 'open', dueDate: '2026-12-05' }, ref);
    expect(overdueOpen.overdue).toBe(true);
    expect(overdueOpen.daysOverdue).toBeGreaterThanOrEqual(4);

    const closedOld = isFindingOverdue({ status: 'closed', dueDate: '2026-12-01' }, ref);
    expect(closedOld.overdue).toBe(false);

    const futureOpen = isFindingOverdue({ status: 'open', dueDate: '2026-12-20' }, ref);
    expect(futureOpen.overdue).toBe(false);
  });

  it('escala un hallazgo crítico a CAPA con prioridad crítica y plazo de 3 días', () => {
    const ref = new Date('2026-12-10T12:00:00');
    const capa = buildCapaFromAuditFinding(
      {
        id: 'FIND-1',
        auditId: 'AUD-1',
        title: 'Tablero eléctrico sin disyuntor diferencial',
        description: 'Tablero principal nave 2 sin protección 30mA',
        correctiveAction: 'Instalar disyuntor diferencial 30mA',
        severity: 'critical',
        responsible: 'Jefe Mantenimiento',
        status: 'open'
      },
      'Auditoría Legal SRT',
      ref
    );

    expect(capa.priority).toBe('critical');
    expect(capa.source).toBe('audit');
    expect(capa.dueDate).toBe('2026-12-13');
    expect(capa.findingId).toBe('FIND-1');
    expect(capa.correctiveActions.length).toBe(1);
  });

  it('clona una auditoría para seguimiento reiniciando respuestas del checklist', () => {
    const cloned = cloneAuditForFollowUp(
      {
        id: 'AUD-99',
        title: 'Auditoría Planta Norte',
        auditType: 'internal',
        checklist: [
          { id: '1', question: '¿RGRL vigente?', status: 'no', observation: 'Falta presentar', dueDate: '2026-10-01' }
        ]
      },
      '2026-12-10'
    );

    expect(cloned.id).toBe('');
    expect(cloned.auditType).toBe('surveillance');
    expect(cloned.title).toContain('[Seguimiento]');
    expect(cloned.date).toBe('2026-12-10');
    expect(cloned.checklist[0].status).toBe('na');
    expect(cloned.checklist[0].observation).toBe('');
  });

  it('resume desvíos por severidad y cuenta los que carecen de responsable o fecha límite', () => {
    const summary = summarizeAuditDeviations([
      { status: 'si' },
      { status: 'no', severity: 'critical', responsible: 'Juan', dueDate: '2026-12-20' },
      { status: 'no', severity: 'major', responsible: '', dueDate: '' },
      { status: 'no', severity: 'minor', responsible: 'Ana', dueDate: '' }
    ]);

    expect(summary.totalNo).toBe(3);
    expect(summary.critical).toBe(1);
    expect(summary.major).toBe(1);
    expect(summary.minor).toBe(1);
    expect(summary.missingActionOwner).toBe(2);
  });
});
