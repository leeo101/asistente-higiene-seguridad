import { describe, it, expect } from 'vitest';
import {
  computeGeneralRiskLevel,
  filterGeneralRiskHistoryByCompany,
  buildGeneralRiskCapaPayload,
} from '../aiGeneralRiskHelpers';

describe('aiGeneralRiskHelpers', () => {
  it('calcula riskLevel automáticamente según cantidad y severidad de detecciones IA', () => {
    expect(computeGeneralRiskLevel({ detections: [] }, 0)).toBe('BAJO');
    expect(computeGeneralRiskLevel({ detections: [{ label: 'Desorden leve' }] }, 1)).toBe('MEDIO');
    expect(
      computeGeneralRiskLevel({ detections: [{ label: 'Pasillo obstruido' }, { label: 'Caja mal estibada' }] }, 2)
    ).toBe('ALTO');
    expect(
      computeGeneralRiskLevel({ detections: [{ label: 'Riesgo eléctrico en tablero abierto' }] }, 1)
    ).toBe('CRÍTICO');
  });

  it('filtra historial de Riesgos IA por empresa activa conservando registros locales sin asignar', () => {
    const items = [
      { id: 1, company: 'Empresa Local' },
      { id: 2, companyId: 'comp-a', company: 'Planta Norte S.A.' },
      { id: 3, companyId: 'comp-b', company: 'Otra Empresa S.A.' },
    ];
    const filtered = filterGeneralRiskHistoryByCompany(items, { id: 'comp-a', name: 'Planta Norte' });
    expect(filtered.map((x) => x.id)).toEqual([1, 2]);
  });

  it('genera payload CAPA urgente (3 días) cuando el nivel es CRÍTICO o ALTO', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    const capa = buildGeneralRiskCapaPayload(
      {
        id: 12345,
        company: 'Planta Norte S.A.',
        location: 'Depósito Químicos',
        findingsCount: 2,
        analysis: {
          detections: [
            { label: 'Extintor bloqueado' },
            { label: 'Cableado eléctrico expuesto' },
          ],
        },
      },
      ref
    );

    expect(capa.sourceModule).toBe('ai_general_risks');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-18');
    expect(capa.description).toContain('Extintor bloqueado');
  });
});
