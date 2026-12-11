import { describe, it, expect } from 'vitest';
import {
  evaluateDeadlineStatus,
  computeLegalMatrixMetrics,
  buildLegalMatrixCsv,
  buildLegalCapaPayload,
} from '../legalMatrixHelpers';
import { LegalRequirement } from '../../data/legalMatrixData';

const makeReq = (overrides: Partial<LegalRequirement> = {}): LegalRequirement => ({
  id: 'req-1',
  category: 'riesgo_electrico',
  categoryLabel: 'Riesgo Eléctrico y PAT',
  normative: 'Res. SRT 900/15',
  articles: 'Anexo I',
  jurisdiction: 'nacional',
  title: 'Medición de Puesta a Tierra',
  obligationDescription: 'Medición anual de resistencia de puesta a tierra.',
  requiredEvidence: 'Protocolo firmado.',
  periodicity: 'anual',
  status: 'conforme',
  ...overrides,
});

describe('legalMatrixHelpers', () => {
  it('detecta plazos vencidos y por vencer solo en requisitos no conformes o en proceso', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0); // 2026-07-15
    expect(evaluateDeadlineStatus('2026-07-10', 'no_conforme', ref).status).toBe('overdue');
    expect(evaluateDeadlineStatus('2026-07-25', 'en_proceso', ref).status).toBe('due_soon');
    expect(evaluateDeadlineStatus('2026-09-01', 'no_conforme', ref).status).toBe('on_track');
    expect(evaluateDeadlineStatus('2026-07-10', 'conforme', ref).status).toBe('none');
  });

  it('calcula métricas globales excluyendo no_aplica y contando vencidos', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const list = [
      makeReq({ id: '1', status: 'conforme' }),
      makeReq({ id: '2', status: 'no_conforme', deadlineDate: '2026-07-01' }),
      makeReq({ id: '3', status: 'en_proceso', deadlineDate: '2026-07-20' }),
      makeReq({ id: '4', status: 'no_aplica' }),
    ];
    const m = computeLegalMatrixMetrics(list, ref);
    expect(m.applicableCount).toBe(3);
    expect(m.complianceRate).toBe(33);
    expect(m.isHighRisk).toBe(true);
    expect(m.overdueCount).toBe(1);
    expect(m.dueSoonCount).toBe(1);
  });

  it('genera CSV con BOM UTF-8 y escape de comillas', () => {
    const csv = buildLegalMatrixCsv([
      makeReq({ title: 'Plan "A" de Evacuación', evidenceNotes: 'Acta N° 1' }),
    ]);
    expect(csv.startsWith('\uFEFFID,CATEGORIA,NORMATIVA')).toBe(true);
    expect(csv).toContain('"Plan ""A"" de Evacuación"');
    expect(csv).toContain('"Acta N° 1"');
  });

  it('construye payload CAPA individual y masivo para desvíos legales', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const single = buildLegalCapaPayload(
      [makeReq({ id: 'r1', status: 'no_conforme', deadlineDate: '2026-08-01', responsiblePerson: 'Ing. Ruiz' })],
      'Planta Sur',
      ref
    );
    expect(single.title).toContain('Medición de Puesta a Tierra');
    expect(single.dueDate).toBe('2026-08-01');
    expect(single.responsible).toBe('Ing. Ruiz');

    const bulk = buildLegalCapaPayload(
      [makeReq({ id: 'r1', status: 'no_conforme' }), makeReq({ id: 'r2', status: 'no_conforme', title: 'Extintores' })],
      'Planta Sur',
      ref
    );
    expect(bulk.title).toContain('2 Incumplimiento(s)');
    expect(bulk.description).toContain('Extintores');
  });
});
