import { describe, it, expect } from 'vitest';
import {
  formatStopCardLocalDate,
  stopCardNeedsCapa,
  filterStopCardsByCompany,
  buildStopCardCapaPayload,
} from '../stopCardHelpers';

describe('stopCardHelpers', () => {
  it('formatea fechas YYYY-MM-DD sin corrimiento UTC-3 y distingue tarjetas que requieren CAPA', () => {
    expect(formatStopCardLocalDate('2026-03-01')).toMatch(/1\/3\/2026|01\/03\/2026/);
    expect(stopCardNeedsCapa({ type: 'Acto Seguro' })).toBe(false);
    expect(stopCardNeedsCapa({ type: 'Condición Insegura' })).toBe(true);
    expect(stopCardNeedsCapa({ type: 'Acto Inseguro' })).toBe(true);
    expect(stopCardNeedsCapa({ type: 'Casi Accidente' })).toBe(true);
  });

  it('filtra tarjetas por empresa activa conservando registros heredados sin companyId', () => {
    const cards = [
      { id: '1', companyId: 'comp-a', companyName: 'Planta Norte' },
      { id: '2', companyId: 'comp-b', companyName: 'Planta Sur' },
      { id: '3' },
    ];
    expect(
      filterStopCardsByCompany(cards, { id: 'comp-a', name: 'Planta Norte' }).map((c) => c.id)
    ).toEqual(['1', '3']);
  });

  it('arma payload CAPA crítico (3 días) para Casi Accidente usando actionTaken y observer', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildStopCardCapaPayload(
      {
        id: 'st-1',
        date: '2026-06-15',
        type: 'Casi Accidente',
        location: 'Depósito Expedición',
        description: 'Caída de pallet mal zunchado desde nivel 2',
        actionTaken: 'Se valló el pasillo y se reubicó la carga',
        observer: 'Carlos Díaz',
      },
      'Planta Norte S.A.',
      ref
    );

    expect(capa.sourceModule).toBe('stop_cards');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-18');
    expect(capa.description).toContain('Carlos Díaz');
    expect(capa.description).toContain('Se valló el pasillo');
  });
});
