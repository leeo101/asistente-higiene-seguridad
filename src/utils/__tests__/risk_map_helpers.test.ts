import { describe, it, expect } from 'vitest';
import {
  isEvacuationMap,
  filterRiskMapsByCompany,
  summarizeRiskMaps,
  buildRiskMapDuplicate,
  buildRiskMapCsvRows,
} from '../riskMapHelpers';

describe('riskMapHelpers', () => {
  const sampleMaps = [
    {
      id: 'm1',
      companyId: 'c1',
      empresa: 'Planta Norte',
      sector: 'Planta Baja',
      fecha: '2026-05-10',
      elements: [
        { id: 1, type: 'arrow' },
        { id: 2, type: 'icon', iconId: 'YOU_ARE_HERE' },
      ],
    },
    {
      id: 'm2',
      companyId: 'c2',
      empresa: 'Planta Sur',
      sector: 'Taller',
      fecha: '2026-05-11',
      elements: [
        { id: 3, type: 'icon', iconId: 'FIRE_EXTINGUISHER' },
        { id: 4, type: 'rect' },
      ],
    },
  ];

  it('detects evacuation maps vs risk maps', () => {
    expect(isEvacuationMap(sampleMaps[0])).toBe(true);
    expect(isEvacuationMap(sampleMaps[1])).toBe(false);
  });

  it('filters maps by active company and computes metrics', () => {
    const filtered = filterRiskMapsByCompany(sampleMaps, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('m1');

    const summary = summarizeRiskMaps(sampleMaps);
    expect(summary).toEqual({ total: 2, sectors: 2, elements: 4, evacuation: 1 });
  });

  it('duplicates a map with a fresh id, date, and sector suffix', () => {
    const dup = buildRiskMapDuplicate(sampleMaps[0], '2026-06-01');
    expect(dup.id).not.toBe(sampleMaps[0].id);
    expect(dup.sector).toBe('Planta Baja (Copia)');
    expect(dup.fecha).toBe('2026-06-01');
  });

  it('builds CSV rows with type and ISO signage count', () => {
    const rows = buildRiskMapCsvRows(sampleMaps);
    expect(rows).toHaveLength(2);
    expect(rows[0].tipo).toBe('Plano de Evacuación');
    expect(rows[0].senaleticasIso).toBe(1);
    expect(rows[1].tipo).toBe('Mapa de Riesgos');
  });
});
