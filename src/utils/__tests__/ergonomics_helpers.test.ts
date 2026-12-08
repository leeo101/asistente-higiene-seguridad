import { describe, it, expect } from 'vitest';
import {
  getErgonomicsRiskTier,
  computeErgonomicsKpis,
  cloneErgonomicsForNewPosition,
  buildErgonomicsCapaPayloads,
} from '../ergonomicsHelpers';

describe('ergonomicsHelpers — Res. SRT 886/15', () => {
  it('classifies risk tiers and computes KPIs accurately', () => {
    const history = [
      { id: '1', nivelRiesgoGlobal: 'Nivel 3 (No Aceptable)' },
      { id: '2', nivelRiesgoGlobal: 'Nivel 2 (Moderado)' },
      { id: '3', nivelRiesgoGlobal: 'Nivel 1 (Aceptable)' },
      { id: '4', riesgo: 'Alto' },
    ];
    expect(getErgonomicsRiskTier(history[0])).toBe('nivel3');
    expect(getErgonomicsRiskTier(history[1])).toBe('nivel2');
    expect(getErgonomicsRiskTier(history[2])).toBe('nivel1');
    expect(getErgonomicsRiskTier(history[3])).toBe('nivel3');

    const kpis = computeErgonomicsKpis(history);
    expect(kpis).toEqual({ total: 4, nivel3: 2, nivel2: 1, nivel1: 1 });
  });

  it('clones a study for a new job position preserving company data and clearing signatures/id', () => {
    const original = {
      id: '999',
      empresa: 'Planta Norte S.A.',
      cuit: '30-12345678-9',
      sector: 'Logística',
      puesto: 'Estibador',
      planilla1: { '1_levantamiento': true },
      medidasAccion: [{ factorRiesgo: 'Levantamiento', medidaPropuesta: 'Usar zorra' }],
      operatorSignature: 'data:image/png;base64,abc',
      supervisorSignature: 'data:image/png;base64,def',
    };
    const cloned = cloneErgonomicsForNewPosition(original, '2026-12-07');
    expect(cloned.id).toBeUndefined();
    expect(cloned.empresa).toBe('Planta Norte S.A.');
    expect(cloned.puesto).toContain('Estibador');
    expect(cloned.fechaEvaluacion).toBe('2026-12-07');
    expect(cloned.medidasAccion).toEqual([]);
    expect(cloned.operatorSignature).toBe('');
    expect(cloned.planilla1).not.toBe(original.planilla1);
  });

  it('builds deduplicated CAPA payloads from Planilla 3 measures or Nivel 3 risk', () => {
    const study = {
      id: 'e1',
      empresa: 'Planta Sur',
      sector: 'Expedición',
      puesto: 'Armador de Pedidos',
      nivelRiesgoGlobal: 'Nivel 3 (No Aceptable)',
      medidasAccion: [
        {
          factorRiesgo: 'Levantamiento Manual',
          medidaPropuesta: 'Incorporar mesa elevadora hidráulica',
          tipoMedida: 'Ingeniería',
          plazo: '30 días',
          responsable: 'Mantenimiento',
        },
      ],
    };

    const first = buildErgonomicsCapaPayloads(study, []);
    expect(first.payloads.length).toBe(1);
    expect(first.payloads[0].priority).toBe('high');
    expect(first.payloads[0].status).toBe('open');
    expect(first.payloads[0].description).toContain('mesa elevadora');

    const second = buildErgonomicsCapaPayloads(study, first.payloads);
    expect(second.payloads.length).toBe(0);
    expect(second.skippedCount).toBe(1);
  });
});
