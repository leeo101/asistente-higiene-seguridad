import { describe, it, expect } from 'vitest';
import {
  formatHeightLocalDate,
  mergeHeightPermitsLists,
  permitNeedsHeightCapa,
  filterHeightPermitsByCompany,
  buildHeightCapaPayload,
} from '../workingAtHeightHelpers';

describe('workingAtHeightHelpers', () => {
  it('fusiona listas principal y legacy sin duplicados por ID y formatea fechas sin desfase UTC-3', () => {
    const merged = mergeHeightPermitsLists(
      [{ id: 'ALT-1', workerName: 'Juan' }],
      [
        { id: 'ALT-1', workerName: 'Juan Viejo' },
        { id: 'ALT-2', workerName: 'Pedro' },
      ]
    );
    expect(merged.map((x) => x.id)).toEqual(['ALT-1', 'ALT-2']);
    expect(merged[0].workerName).toBe('Juan');
    expect(formatHeightLocalDate('2026-03-01')).toMatch(/1\/3\/2026|01\/03\/2026/);
  });

  it('detecta permisos que requieren CAPA por DLC, viento >35 km/h, apto médico o suspensión', () => {
    expect(permitNeedsHeightCapa({ status: 'active', isAuthorized: true, isClearanceSafe: true, medicalFitness: true })).toBe(false);
    expect(permitNeedsHeightCapa({ isClearanceSafe: false })).toBe(true);
    expect(permitNeedsHeightCapa({ weather: { windSpeedKmh: 42 } })).toBe(true);
    expect(permitNeedsHeightCapa({ status: 'suspended' })).toBe(true);
  });

  it('filtra por empresa activa y arma payload CAPA crítico con vencimiento a 3 días', () => {
    const list = [
      { id: '1', companyId: 'comp-a', companyName: 'Constructora Sur' },
      { id: '2', companyId: 'comp-b', companyName: 'Otra Obra' },
    ];
    expect(
      filterHeightPermitsByCompany(list, { id: 'comp-a', name: 'Constructora Sur' }).map((x) => x.id)
    ).toEqual(['1']);

    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildHeightCapaPayload(
      {
        id: 'ALT-99',
        workerName: 'Lucas Torres',
        supervisor: 'Ing. Paz',
        location: 'Cubierta Nave 2',
        height: '5.0',
        dlcRequired: 5.8,
        isClearanceSafe: false,
        weather: { windSpeedKmh: 40 },
      },
      'Constructora Sur S.A.',
      ref
    );
    expect(capa.sourceModule).toBe('working_at_height');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-18');
    expect(capa.description).toContain('DLC');
    expect(capa.description).toContain('40 km/h');
  });
});
