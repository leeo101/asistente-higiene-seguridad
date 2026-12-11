import { describe, it, expect } from 'vitest';
import {
  evaluateRarValidity,
  validateRarWorkers,
  formatRarLocalDate,
  hasRarCriticalFindings,
  buildRarCapaPayload,
} from '../rarHelpers';
import type { RARSurvey, WorkerExposure } from '../../types/rar';

const makeWorker = (overrides: Partial<WorkerExposure> = {}): WorkerExposure => ({
  id: '1',
  cuil: '20-34981204-5',
  nombre: 'Álvarez, Roberto',
  puesto: 'Soldador',
  sector: 'Taller',
  fechaIngreso: '2021-01-01',
  agentesCodigos: ['80001'],
  horasExposicionDiaria: 8,
  diasExposicionSemanal: 5,
  eppAdecuado: true,
  ...overrides,
});

describe('rarHelpers', () => {
  it('evalúa vigencia anual RAR sin desfase UTC (vencida, por vencer y vigente)', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0); // 2026-07-15
    expect(evaluateRarValidity('2026-07-10', ref).status).toBe('expired');
    expect(evaluateRarValidity('2026-08-05', ref).status).toBe('expiring');
    expect(evaluateRarValidity('2027-01-01', ref).status).toBe('valid');
    expect(formatRarLocalDate('2026-07-15')).toContain('15');
  });

  it('detecta CUILs duplicados y nombres faltantes al validar nómina RAR', () => {
    const res = validateRarWorkers([
      makeWorker({ id: '1', cuil: '20-34981204-5', nombre: 'Juan Pérez' }),
      makeWorker({ id: '2', cuil: '20-34981204-5', nombre: 'Otro Operario' }),
    ]);
    expect(res.valid).toBe(false);
    expect(res.duplicateCuils).toContain('20-34981204-5');

    const ok = validateRarWorkers([makeWorker()]);
    expect(ok.valid).toBe(true);
  });

  it('detecta cancerígenos Res. 81/19 y falta de EPP para disparar CAPA', () => {
    const survey = {
      id: 'RAR-1',
      razonSocial: 'Metalúrgica Sur S.A.',
      establecimientoNombre: 'Planta 1',
      trabajadores: [
        makeWorker({ id: '1', agentesCodigos: ['40002'], eppAdecuado: false }), // 40002 cancerígeno
      ],
    } as RARSurvey;

    const findings = hasRarCriticalFindings(survey);
    expect(findings.hasCarcinogens).toBe(true);
    expect(findings.missingEppCount).toBe(1);
    expect(findings.shouldTriggerCapa).toBe(true);

    const capa = buildRarCapaPayload(survey, new Date(2026, 6, 15, 12, 0, 0));
    expect(capa.status).toBe('abierta');
    expect(capa.dueDate).toBe('2026-07-25');
    expect(capa.description).toContain('81/19');
    expect(capa.description).toContain('299/11');
  });
});
