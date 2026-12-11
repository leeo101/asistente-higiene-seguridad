import { describe, it, expect } from 'vitest';
import {
  formatDrillLocalDate,
  evaluateDrillDeviations,
  calculateDrillLegalCompliance,
  filterDrillsByCompany,
  buildDrillCapaPayload,
} from '../drillHelpers';

describe('drillHelpers', () => {
  it('formatea fechas locales y detecta desvíos de tiempo (>5 min), alarma y rol', () => {
    expect(formatDrillLocalDate('2026-03-01')).toMatch(/1\/3\/2026|01\/03\/2026/);

    const ok = evaluateDrillDeviations({ tiempoVisual: '02:45', alarmaSonó: 'Sí', rolCumplido: 'Sí' });
    expect(ok.hasDeviations).toBe(false);

    const bad = evaluateDrillDeviations({ tiempoVisual: '06:15', alarmaSonó: 'No', rolCumplido: 'No' });
    expect(bad.hasDeviations).toBe(true);
    expect(bad.slowEvacuation).toBe(true);
    expect(bad.alarmFailed).toBe(true);
    expect(bad.roleFailed).toBe(true);
  });

  it('calcula conformidad legal real según meta de 2 simulacros anuales y ausencia de desvíos', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    expect(calculateDrillLegalCompliance([], ref).percent).toBe(0);

    const full = calculateDrillLegalCompliance(
      [
        { fecha: '2026-01-15', tiempoVisual: '02:30', alarmaSonó: 'Sí', rolCumplido: 'Sí' },
        { fecha: '2026-05-20', tiempoVisual: '03:10', alarmaSonó: 'Sí', rolCumplido: 'Sí' },
      ],
      ref
    );
    expect(full.percent).toBe(100);
    expect(full.label).toBe('Cumplido');

    const partial = calculateDrillLegalCompliance(
      [{ fecha: '2026-05-20', tiempoVisual: '06:30', alarmaSonó: 'No', rolCumplido: 'Sí' }],
      ref
    );
    expect(partial.percent).toBe(20);
  });

  it('filtra simulacros por empresa activa y arma payload CAPA crítico por falla de alarma', () => {
    const items = [
      { id: '1', companyId: 'comp-a', empresa: 'Planta Sur S.A.' },
      { id: '2', companyId: 'comp-b', empresa: 'Otra S.A.' },
    ];
    expect(filterDrillsByCompany(items, { id: 'comp-a', name: 'Planta Sur' }).map((x) => x.id)).toEqual(['1']);

    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildDrillCapaPayload(
      {
        id: 'd-1',
        empresa: 'Planta Sur S.A.',
        hipotesis: 'Incendio',
        fecha: '2026-06-10',
        tiempoVisual: '06:10',
        evacuados: 45,
        alarmaSonó: 'No',
        rolCumplido: 'Sí',
      },
      ref
    );
    expect(capa.sourceModule).toBe('drills');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-25');
    expect(capa.description).toContain('Falla en sistema de alarma');
  });
});
