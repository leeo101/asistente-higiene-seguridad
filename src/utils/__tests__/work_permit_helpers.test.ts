import { describe, it, expect } from 'vitest';
import {
  evaluatePermitValidity,
  generatePermitNumber,
  loadActiveLotoProcedures,
  filterPermitsByCompany,
  hasPermitBlockingFailures,
  buildWorkPermitCapaPayload,
  formatPermitLocalDate,
} from '../workPermitHelpers';

describe('workPermitHelpers', () => {
  it('evalúa vigencia de permiso por fecha y horario local (programado, vigente, vencido)', () => {
    const morning = new Date(2026, 6, 15, 7, 30, 0);
    const midday = new Date(2026, 6, 15, 13, 0, 0);
    const evening = new Date(2026, 6, 15, 19, 0, 0);

    expect(evaluatePermitValidity('2026-07-15', '08:00', '18:00', morning).status).toBe('scheduled');
    expect(evaluatePermitValidity('2026-07-15', '08:00', '18:00', midday).status).toBe('active');
    expect(evaluatePermitValidity('2026-07-15', '08:00', '18:00', evening).status).toBe('expired');
    expect(formatPermitLocalDate('2026-07-15')).toContain('15');
  });

  it('carga procedimientos LOTO activos desde loto_procedures_db excluyendo liberados', () => {
    const storage: Record<string, any[]> = {
      loto_procedures_db: [
        { id: 'L1', equipmentName: 'Tablero Principal', status: 'activo' },
        { id: 'L2', equipmentName: 'Bomba 2', status: 'liberado' },
      ],
      loto_active_db: [{ id: 'L3', equipmentName: 'Compresor', status: 'bloqueado' }],
    };
    const active = loadActiveLotoProcedures((k) => storage[k] || []);
    expect(active.map((a) => a.id)).toEqual(['L1', 'L3']);
  });

  it('genera numeración correlativa PT-AAAA-XXX y filtra permisos por empresa', () => {
    const num = generatePermitNumber([{ id: '1' }, { id: '2' }], new Date(2026, 6, 15));
    expect(num).toBe('PT-2026-003');

    const filtered = filterPermitsByCompany(
      [
        { id: '1', companyId: 'c1', empresa: 'Planta Norte' },
        { id: '2', companyId: 'c2', empresa: 'Planta Sur' },
      ],
      { id: 'c1', name: 'Planta Norte' }
    );
    expect(filtered.map((p) => p.id)).toEqual(['1']);
  });

  it('detecta controles fallidos y construye payload CAPA para PTAR', () => {
    const permit = {
      id: 'PT-99',
      numeroPermiso: 'PT-2026-009',
      empresa: 'Planta Norte',
      obra: 'Nave 3',
      tipoPermiso: 'altura',
      checklist: [
        { pregunta: 'Arnés verificado', estado: 'Cumple' },
        { pregunta: 'Línea de vida certificada', estado: 'No Cumple' },
      ],
    };
    expect(hasPermitBlockingFailures(permit)).toBe(true);
    const capa = buildWorkPermitCapaPayload(permit, new Date(2026, 6, 15, 12, 0, 0));
    expect(capa.status).toBe('abierta');
    expect(capa.dueDate).toBe('2026-07-18');
    expect(capa.description).toContain('Línea de vida certificada');
  });
});
