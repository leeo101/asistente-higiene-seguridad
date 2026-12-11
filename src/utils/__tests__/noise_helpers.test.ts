import { describe, it, expect } from 'vitest';
import {
  formatNoiseLocalDate,
  getEffectiveNoiseLevel,
  isNoiseProtocolCritical,
  isNoiseProtocolInvalid,
  countUniqueExposedWorkers,
  filterNoiseByCompany,
  buildNoiseCapaPayload,
} from '../noiseHelpers';

describe('noiseHelpers', () => {
  it('formatea fecha local sin corrimiento UTC-3 y prioriza LEX,8h sobre Lavg', () => {
    expect(formatNoiseLocalDate('2026-03-01')).toMatch(/1\/3\/2026|01\/03\/2026/);
    expect(getEffectiveNoiseLevel({ levels: { lavg: 83, lex8h: 87.2 } })).toBe(87.2);
    expect(isNoiseProtocolCritical({ levels: { lavg: 83, lex8h: 87.2 } })).toBe(true);
    expect(isNoiseProtocolCritical({ levels: { lavg: 82, lex8h: 82 } })).toBe(false);
  });

  it('cuenta trabajadores únicos por CUIL o nombre cuando no existe workerId', () => {
    const count = countUniqueExposedWorkers([
      { workerName: 'Juan Pérez' },
      { workerName: 'juan pérez' },
      { trabajadorCuil: '20-30111222-3', workerName: 'María López' },
      { trabajadorNombre: 'Carlos Gómez' },
    ]);
    expect(count).toBe(3);
  });

  it('filtra mediciones por empresa activa usando companyId o razón social', () => {
    const items = [
      { id: '1', companyId: 'comp-a', empresa: 'Planta Sur' },
      { id: '2', companyId: 'comp-b', empresa: 'Planta Norte' },
      { id: '3', empresa: 'Planta Sur S.A.' },
    ];
    const filtered = filterNoiseByCompany(items, { id: 'comp-a', name: 'Planta Sur' });
    expect(filtered.map((x) => x.id)).toEqual(['1', '3']);
  });

  it('detecta medición inválida y genera payload CAPA crítico por superación de LMPE', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const item = {
      id: 'NA-500',
      empresa: 'Planta Sur S.A.',
      sector: 'Prensas',
      puestoTrabajo: 'Operador Prensa 2',
      workerName: 'Juan Pérez',
      levels: { lavg: 89.5, lex8h: 89.5, dose: 280 },
      evalMetrics: {
        limiteExcedido: true,
        calibracionLaboratorioVencida: true,
        dictamenGeneral: 'MEDICIÓN INVÁLIDA (FONDO/CALIBRACIÓN)',
      },
    };
    expect(isNoiseProtocolInvalid(item)).toBe(true);
    const capa = buildNoiseCapaPayload(item, ref);
    expect(capa.sourceModule).toBe('noise_assessment');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-30');
    expect(capa.description).toContain('Supera LMPE');
    expect(capa.description).toContain('Calibración de laboratorio');
  });
});
