import { describe, it, expect } from 'vitest';
import {
  evaluateDrillSchedule,
  calculateTogawaEvacuationSeconds,
  filterEmergencyPlansByCompany,
  buildEmergencyPlanCapaPayload,
  formatEmergencyLocalDate,
} from '../emergencyPlanHelpers';

describe('emergencyPlanHelpers', () => {
  it('calcula tiempo de evacuación Togawa y alerta cuando supera 3 minutos (180s)', () => {
    const ok = calculateTogawaEvacuationSeconds(60, 1.8, 30);
    expect(ok.seconds).toBeLessThanOrEqual(180);
    expect(ok.exceedsLimit).toBe(false);

    const slow = calculateTogawaEvacuationSeconds(300, 1.2, 60);
    expect(slow.seconds).toBeGreaterThan(180);
    expect(slow.exceedsLimit).toBe(true);
    expect(slow.formatted).toContain('m ');
  });

  it('evalúa simulacros vencidos, próximos y programados sin desfase UTC', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    expect(evaluateDrillSchedule('2026-07-01', ref).status).toBe('overdue');
    expect(evaluateDrillSchedule('2026-08-10', ref).status).toBe('upcoming');
    expect(evaluateDrillSchedule('2026-12-01', ref).status).toBe('scheduled');
    expect(formatEmergencyLocalDate('2026-07-15')).toContain('15');
  });

  it('filtra planes de emergencia por empresa activa respetando companyId', () => {
    const plans = [
      { id: '1', companyId: 'c1', companyName: 'Planta Norte' },
      { id: '2', companyId: 'c2', companyName: 'Planta Sur' },
    ];
    const filtered = filterEmergencyPlansByCompany(plans, { id: 'c1', name: 'Planta Norte' });
    expect(filtered.map((p) => p.id)).toEqual(['1']);
  });

  it('construye payload CAPA crítico cuando el simulacro está vencido', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const capa = buildEmergencyPlanCapaPayload(
      {
        id: 'EMP-2',
        title: 'Plan Evacuación Depósito',
        facility: 'Nave Sur',
        brigadeLeader: 'Ing. Gómez',
        nextDrill: '2026-07-01',
        status: 'active',
      },
      ref
    );
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-07-25');
    expect(capa.description).toContain('Vencido');
  });
});
