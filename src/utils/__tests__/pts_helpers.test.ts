import { describe, it, expect } from 'vitest';
import {
  evaluatePtsReviewStatus,
  incrementPtsVersion,
  filterPtsByCompany,
  buildPtsCapaPayload,
} from '../ptsHelpers';

describe('ptsHelpers', () => {
  it('evalúa revisión anual de PTS sin desfase UTC (vencida, por vencer y al día)', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    expect(evaluatePtsReviewStatus('2026-07-01', ref).status).toBe('overdue');
    expect(evaluatePtsReviewStatus('2026-08-05', ref).status).toBe('expiring');
    expect(evaluatePtsReviewStatus('2027-01-15', ref).status).toBe('valid');
  });

  it('incrementa automáticamente la versión documental (Rev. 01 -> Rev. 02)', () => {
    expect(incrementPtsVersion('Rev. 01')).toBe('Rev. 02');
    expect(incrementPtsVersion('Rev. 09')).toBe('Rev. 10');
    expect(incrementPtsVersion('v2')).toBe('v3');
    expect(incrementPtsVersion('')).toBe('Rev. 02');
  });

  it('filtra PTS por empresa activa respetando companyId', () => {
    const list = [
      { id: '1', companyId: 'c1', companyName: 'Planta Norte' },
      { id: '2', companyId: 'c2', companyName: 'Planta Sur' },
      { id: '3' },
    ];
    const filtered = filterPtsByCompany(list, { id: 'c1', name: 'Planta Norte' });
    expect(filtered.map((p) => p.id)).toEqual(['1', '3']);
  });

  it('construye payload CAPA crítico cuando la revisión del PTS está vencida', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const capa = buildPtsCapaPayload(
      {
        id: 'pts-1',
        code: 'PTS-ALT-01',
        version: 'Rev. 01',
        title: 'Trabajo en Altura',
        categoryLabel: 'Trabajos en Altura',
        nextReviewDate: '2026-07-01',
      },
      'Planta Norte',
      ref
    );
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-07-25');
    expect(capa.title).toContain('PTS-ALT-01');
  });
});
