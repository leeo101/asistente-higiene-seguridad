import { describe, it, expect } from 'vitest';
import {
  calcKpiMetrics,
  filterKpisByCompany,
  summarizeAccidentsForPeriod,
  calculateDaysSinceLastAccident,
  calculateAccumulatedKpis,
  buildKpiCsvRows,
  type KPIEntry,
} from '../safetyKpiHelpers';

describe('safetyKpiHelpers', () => {
  it('calculates SRT/OIT IF, IFCA, IG, and II accurately', () => {
    const metrics = calcKpiMetrics({
      horasTrabajadas: 50000,
      numeroDeTrabajadores: 200,
      accidentesConBaja: 2,
      accidentesSinBaja: 1,
      diasPerdidos: 25,
    });

    expect(metrics.indiceFrecuencia).toBe(60); // 3 * 1e6 / 50000
    expect(metrics.indiceFrecuenciaAusentismo).toBe(40); // 2 * 1e6 / 50000
    expect(metrics.indiceGravedad).toBe(0.5); // 25 * 1000 / 50000
    expect(metrics.tasaIncidencia).toBe(10); // 2 * 1000 / 200
  });

  it('imports accidents for a given period using real AccidentInvestigation fields (fecha, diasIltEstimados, gravedad)', () => {
    const accidents = [
      { id: 1, companyId: 'c1', empresa: 'Planta Norte', fecha: '2026-05-03', gravedad: 'Grave', diasIltEstimados: '18' },
      { id: 2, companyId: 'c1', empresa: 'Planta Norte', fecha: '2026-05-20', gravedad: 'Leve', diasIltEstimados: '0' },
      { id: 3, companyId: 'c2', empresa: 'Otra Empresa', fecha: '2026-05-10', gravedad: 'Moderado', diasIltEstimados: '7' },
      { id: 4, companyId: 'c1', empresa: 'Planta Norte', fecha: '2026-04-29', gravedad: 'Moderado', diasIltEstimados: '5' },
    ];

    const summary = summarizeAccidentsForPeriod(accidents, '2026-05', { id: 'c1', name: 'Planta Norte' });
    expect(summary).toEqual({
      total: 2,
      accidentesConBaja: 1,
      accidentesSinBaja: 1,
      diasPerdidos: 18,
    });
  });

  it('calculates non-negative days since last accident filtered by company', () => {
    const ref = new Date(2026, 4, 25, 12, 0, 0); // 2026-05-25
    const accidents = [
      { id: 1, companyId: 'c1', fecha: '2026-05-15' },
      { id: 2, companyId: 'c2', fecha: '2026-05-24' },
    ];
    expect(calculateDaysSinceLastAccident(accidents, { id: 'c1', name: 'Planta Norte' }, ref)).toBe(10);
    expect(calculateDaysSinceLastAccident([], null, ref)).toBe(365);
  });

  it('filters KPI entries by active company and computes accumulated metrics and CSV rows', () => {
    const entries: KPIEntry[] = [
      {
        id: 'k1',
        companyId: 'c1',
        companyName: 'Planta Norte',
        period: '2026-04',
        label: 'Abr 2026',
        horasTrabajadas: 40000,
        numeroDeTrabajadores: 100,
        accidentesConBaja: 1,
        accidentesSinBaja: 0,
        diasPerdidos: 10,
        enfermedadesProfesionales: 0,
        createdAt: '2026-04-30',
      },
      {
        id: 'k2',
        companyId: 'c1',
        companyName: 'Planta Norte',
        period: '2026-05',
        label: 'May 2026',
        horasTrabajadas: 60000,
        numeroDeTrabajadores: 100,
        accidentesConBaja: 1,
        accidentesSinBaja: 2,
        diasPerdidos: 20,
        enfermedadesProfesionales: 0,
        createdAt: '2026-05-31',
      },
      {
        id: 'k3',
        companyId: 'c2',
        companyName: 'Otra',
        period: '2026-05',
        label: 'May 2026',
        horasTrabajadas: 10000,
        numeroDeTrabajadores: 20,
        accidentesConBaja: 0,
        accidentesSinBaja: 0,
        diasPerdidos: 0,
        enfermedadesProfesionales: 0,
        createdAt: '2026-05-31',
      },
    ];

    const filtered = filterKpisByCompany(entries, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(2);

    const acc = calculateAccumulatedKpis(filtered);
    expect(acc.totalHoras).toBe(100000);
    expect(acc.totalConBaja).toBe(2);
    expect(acc.totalDiasPerdidos).toBe(30);
    expect(acc.metrics.indiceFrecuencia).toBe(40);
    expect(acc.metrics.indiceGravedad).toBe(0.3);

    const csvRows = buildKpiCsvRows(filtered);
    expect(csvRows).toHaveLength(2);
    expect(csvRows[0].ifTotal).toBe(25);
  });
});
