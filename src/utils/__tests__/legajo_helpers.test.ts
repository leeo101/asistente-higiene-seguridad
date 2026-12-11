import { describe, it, expect } from 'vitest';
import {
  getLegajoCompletionPercent,
  getExpiredAmbienteStudies,
  getLegajoStatusInfo,
  filterLegajosByCompany,
  summarizeLegajos,
  buildLegajoCapaPayload,
  buildLegajoCsvRows,
} from '../legajoHelpers';

describe('legajoHelpers', () => {
  const refDate = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15

  it('calculates completion percentage across all 8 chapters including instalaciones and orden', () => {
    const legajo = {
      empresa: { razonSocial: 'ACME', cuit: '' },
      instalaciones: { tablerosElectricos: true, proteccionDiferencial: false },
      orden: { pasajesLibres: true, botiquinCompleto: true },
    };
    // 4 filled out of 6 total = 67%
    expect(getLegajoCompletionPercent(legajo)).toBe(67);
  });

  it('detects expired studies across all 6 environmental protocols and estudios array', () => {
    const legajo = {
      ambiente: {
        iluminacionFecha: '2026-01-10', // valid
        estresTermicoFecha: '2024-03-01', // expired (> 365 days)
        estudios: [
          { id: 'contaminantes', nombre: 'Contaminantes Químicos', fecha: '2025-01-01' }, // expired
        ],
      },
    };
    const expired = getExpiredAmbienteStudies(legajo, refDate);
    expect(expired).toContain('Estrés Térmico (Res. 295/03)');
    expect(expired).toContain('Contaminantes Químicos');
    expect(getLegajoStatusInfo(legajo, refDate).text).toBe('Vencido');
  });

  it('filters legajos by active company id or name and summarizes counts', () => {
    const list = [
      { id: '1', companyId: 'c1', companyName: 'Planta Norte', empresa: { razonSocial: 'Planta Norte' } },
      { id: '2', companyId: 'c2', companyName: 'Planta Sur', ambiente: { ruidoFecha: '2024-01-01' } },
    ];

    const filtered = filterLegajosByCompany(list, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('1');

    const summary = summarizeLegajos(list, refDate);
    expect(summary.total).toBe(2);
    expect(summary.completos).toBe(1);
    expect(summary.vencidos).toBe(1);
  });

  it('builds CAPA payload with high priority when studies are expired and CSV rows', () => {
    const legajo = {
      id: 'leg-10',
      companyName: 'Industria Sur',
      cuit: '30-70000000-9',
      updatedAt: refDate.getTime(),
      empresa: { razonSocial: 'Industria Sur', responsableSeguridad: 'Ing. López' },
      ambiente: { puestaTierraFecha: '2024-02-01' },
    };

    const capa = buildLegajoCapaPayload(legajo, 'Industria Sur', refDate);
    expect(capa.priority).toBe('alta');
    expect(capa.sourceModule).toBe('legajos');
    expect(capa.description).toContain('Puesta a Tierra');

    const rows = buildLegajoCsvRows([legajo], refDate);
    expect(rows).toHaveLength(1);
    expect(rows[0].estado).toBe('Vencido');
    expect(rows[0].estudiosVencidos).toContain('Puesta a Tierra');
  });
});
