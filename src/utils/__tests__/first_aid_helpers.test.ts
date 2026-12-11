import { describe, it, expect } from 'vitest';
import {
  evaluateAedStatus,
  evaluateBrigadierStatus,
  computeFirstAidAlerts,
  buildFirstAidCapaPayload,
} from '../firstAidHelpers';
import type { AEDDevice, FirstAidKit, FirstAidBrigadier } from '../../data/firstAidData';

describe('firstAidHelpers', () => {
  it('evalúa estado real de DEA por parches vencidos, batería baja/vencida u operativo', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0); // 2026-07-15
    expect(
      evaluateAedStatus(
        { batteryLevelPercent: 95, batteryExpiryDate: '2028-01-01', padsAdultExpiryDate: '2026-07-01' },
        ref
      )
    ).toBe('pads_expired');

    expect(
      evaluateAedStatus(
        { batteryLevelPercent: 15, batteryExpiryDate: '2028-01-01', padsAdultExpiryDate: '2027-06-01' },
        ref
      )
    ).toBe('battery_warning');

    expect(
      evaluateAedStatus(
        { batteryLevelPercent: 90, batteryExpiryDate: '2028-01-01', padsAdultExpiryDate: '2027-06-01' },
        ref
      )
    ).toBe('operational');
  });

  it('evalúa vigencia de certificación RCP de brigadistas sin desfase UTC', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    expect(evaluateBrigadierStatus('2026-07-10', ref)).toBe('vencido');
    expect(evaluateBrigadierStatus('2026-08-05', ref)).toBe('por_vencer');
    expect(evaluateBrigadierStatus('2027-03-01', ref)).toBe('vigente');
  });

  it('consolida alertas críticas y construye payload CAPA para Primeros Auxilios / DEA', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const aeds = [
      { id: '1', batteryLevelPercent: 95, batteryExpiryDate: '2028-01-01', padsAdultExpiryDate: '2026-06-01', status: 'operational' } as AEDDevice,
    ];
    const kits = [{ id: 'k1', status: 'restock_needed' } as FirstAidKit];
    const brigs = [{ id: 'b1', expiryDate: '2026-07-01', status: 'vigente' } as FirstAidBrigadier];

    const alerts = computeFirstAidAlerts(aeds, kits, brigs, ref);
    expect(alerts.totalCriticalAlerts).toBe(3);

    const capa = buildFirstAidCapaPayload(alerts, 'Planta Norte', ref);
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-07-20');
    expect(capa.description).toContain('Ley 27.159');
    expect(capa.description).toContain('botiquín');
  });
});
