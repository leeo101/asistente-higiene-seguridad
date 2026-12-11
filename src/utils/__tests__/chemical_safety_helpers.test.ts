import { describe, it, expect } from 'vitest';
import {
  formatChemicalLocalDate,
  isHighRiskCarcinogen,
  filterChemicalsByCompany,
  buildChemicalCapaPayload,
} from '../chemicalSafetyHelpers';

describe('chemicalSafetyHelpers', () => {
  it('formatea fecha local sin corrimiento UTC-3 y detecta carcinógenos A1/A2', () => {
    expect(formatChemicalLocalDate('2026-03-01')).toMatch(/1\/3\/2026|01\/03\/2026/);
    expect(isHighRiskCarcinogen('A1 (Carcinógeno humano confirmado)')).toBe(true);
    expect(isHighRiskCarcinogen('A2 (Sospechoso en humanos)')).toBe(true);
    expect(isHighRiskCarcinogen('A4 (No clasificable en humanos)')).toBe(false);
  });

  it('filtra sustancias por empresa activa usando companyId o nombre', () => {
    const items = [
      { id: '1', companyId: 'comp-a', empresa: 'Química Sur S.A.' },
      { id: '2', companyId: 'comp-b', empresa: 'Otra Planta S.A.' },
      { id: '3', empresa: 'Química Sur' },
    ];
    const filtered = filterChemicalsByCompany(items, { id: 'comp-a', name: 'Química Sur' });
    expect(filtered.map((x) => x.id)).toEqual(['1', '3']);
  });

  it('genera payload CAPA crítico por superación de CMP, A1 y vía dérmica', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    const capa = buildChemicalCapaPayload(
      {
        id: 'chem-1',
        name: 'Benceno',
        casNumber: '71-43-2',
        empresa: 'Química Sur S.A.',
        sector: 'Laboratorio',
        puesto: 'Analista',
        unidadMedicion: 'ppm',
        cmp: 0.5,
        concentracionMedida: 0.8,
        viaDermica: true,
        carcinogenicidad: 'A1 (Carcinógeno humano confirmado)',
      },
      ref
    );

    expect(capa.sourceModule).toBe('chemical_safety');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-25');
    expect(capa.description).toContain('Supera CMP');
    expect(capa.description).toContain('A1');
    expect(capa.description).toContain('Vía Dérmica');
  });
});
