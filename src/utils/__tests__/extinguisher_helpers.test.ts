import { describe, it, expect } from 'vitest';
import {
  evaluateExtinguisherExpiration,
  evaluateExtinguisherLifespan,
  getExtinguisherCategory,
  filterExtinguishersByCompany,
  buildExtinguishersCapaPayload,
} from '../extinguisherHelpers';

describe('extinguisherHelpers', () => {
  const ref = new Date(2026, 4, 15, 12, 0, 0); // 2026-05-15

  it('evaluates direct expiration dates without adding +1 or +5 years', () => {
    expect(evaluateExtinguisherExpiration('2026-05-01', ref).text).toBe('Vencido');
    expect(evaluateExtinguisherExpiration('2026-05-25', ref).text).toBe('Por vencer');
    expect(evaluateExtinguisherExpiration('2026-10-15', ref).text).toBe('Vigente');
  });

  it('evaluates IRAM 3517-2 lifespan: 20 years for ABC PQS vs 30 years for CO2', () => {
    // Manufactured 2005 -> 21 years old in 2026
    const abc = evaluateExtinguisherLifespan('2005-01-01', 'ABC (PQS)', ref);
    expect(abc.maxYears).toBe(20);
    expect(abc.shortText).toBe('DAR DE BAJA');

    const co2 = evaluateExtinguisherLifespan('2005-01-01', 'BC (CO2)', ref);
    expect(co2.maxYears).toBe(30);
    expect(co2.shortText).toBe('Vigente');
  });

  it('categorizes extinguishers and filters by active company', () => {
    const items = [
      { id: '1', companyId: 'c1', empresa: 'Planta Norte', numero: 'EXT-01', vencimientoRecarga: '2026-04-01' },
      { id: '2', companyId: 'c2', empresa: 'Planta Sur', numero: 'EXT-02', vencimientoRecarga: '2027-01-01', vencimientoPH: '2029-01-01' },
      { id: '3', companyId: 'c2', empresa: 'Planta Sur', numero: 'EXT-03' },
    ];

    expect(getExtinguisherCategory(items[0], ref)).toBe('vencidos');
    expect(getExtinguisherCategory(items[1], ref)).toBe('operativos');
    expect(getExtinguisherCategory(items[2], ref)).toBe('sinDatos');

    const filtered = filterExtinguishersByCompany(items, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('1');
  });

  it('builds a high-priority CAPA payload for expired extinguishers', () => {
    const capa = buildExtinguishersCapaPayload(
      [{ id: '1', numero: 'EXT-01', ubicacion: 'Depósito', empresa: 'Planta Norte' }],
      'Planta Norte',
      ref
    );
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.description).toContain('#EXT-01 (Depósito)');
  });
});
