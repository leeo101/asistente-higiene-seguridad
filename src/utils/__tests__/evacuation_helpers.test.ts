import { describe, it, expect } from 'vitest';
import {
  sanitizeEvacuationDateInput,
  formatEvacuationLocalDate,
  evaluateEvacuationSimulation,
  filterEvacuationByCompany,
  buildEvacuationCapaPayload,
} from '../evacuationHelpers';

describe('evacuationHelpers', () => {
  it('sanitiza y formatea fechas YYYY-MM-DD sin corrimiento UTC-3', () => {
    expect(sanitizeEvacuationDateInput('2026-03-01')).toBe('2026-03-01');
    expect(formatEvacuationLocalDate('2026-03-01')).toMatch(/1\/3\/2026|01\/03\/2026/);
  });

  it('evalúa cumplimiento Dec. 351/79 Anexo VII (UAS, distancia) y RSET > 180s', () => {
    const ok = evaluateEvacuationSimulation({
      peopleCount: 50,
      exitWidth: 1.5,
      maxDistance: 25,
      buildingType: 'nuevo',
      isBasement: false,
      preMovementSec: 30,
    });
    expect(ok.isCompliant).toBe(true);
    expect(ok.needsCapa).toBe(false);

    const bad = evaluateEvacuationSimulation({
      peopleCount: 300,
      exitWidth: 1.0,
      maxDistance: 45,
      buildingType: 'nuevo',
      isBasement: true,
      preMovementSec: 60,
    });
    expect(bad.cumpleAnchoSalida).toBe(false);
    expect(bad.cumpleDistanciaRecorrido).toBe(false);
    expect(bad.rsetCritical).toBe(true);
    expect(bad.needsCapa).toBe(true);
  });

  it('filtra por empresa activa y genera payload CAPA crítico ante incumplimiento de salidas', () => {
    const items = [
      { id: '1', companyId: 'comp-a', companyName: 'Planta Norte' },
      { id: '2', companyId: 'comp-b', companyName: 'Planta Sur' },
      { id: '3' },
    ];
    expect(
      filterEvacuationByCompany(items, { id: 'comp-a', name: 'Planta Norte' }).map((x) => x.id)
    ).toEqual(['1', '3']);

    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildEvacuationCapaPayload(
      {
        id: 'EVAC-1',
        sector: 'Subsuelo Archivo',
        evaluator: 'Ing. Ruiz',
        peopleCount: 150,
        exitWidth: 0.9,
        maxDistance: 35,
        isBasement: true,
        preMovementSec: 60,
      },
      'Planta Norte S.A.',
      ref
    );
    expect(capa.sourceModule).toBe('evacuation_simulator');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-30');
    expect(capa.description).toContain('Ancho de salida insuficiente');
    expect(capa.description).toContain('Distancia máxima de recorrido excedida');
  });
});
