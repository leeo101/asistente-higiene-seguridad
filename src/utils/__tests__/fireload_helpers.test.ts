import { describe, it, expect } from 'vitest';
import {
  FIRE_SECTOR_PRESETS,
  evaluateExtinguisherCoverage,
  validateFireLoadForm,
  cloneFireLoadForNewSector,
  buildFireLoadConditionsSummary,
  buildFireLoadCapaPayload,
} from '../fireLoadHelpers';
import { evaluateFullFireLoadProtocol } from '../srtProtocols';

describe('fireLoadHelpers — Dec. 351/79 Anexo VII', () => {
  it('exposes 5 valid sector presets with non-empty materials', () => {
    expect(FIRE_SECTOR_PRESETS.length).toBe(5);
    for (const preset of FIRE_SECTOR_PRESETS) {
      expect(preset.materiales.length).toBeGreaterThan(0);
      expect(preset.superficieSugerida).toBeGreaterThan(0);
    }
  });

  it('detects compliant extinguisher coverage for a sector', () => {
    const ext = [
      { numero: '01', tipo: 'ABC', ubicacion: 'Depósito Central', empresa: 'Planta Sur', vencimientoRecarga: '2027-05-01', estadoFisico: 'Operativo' },
      { numero: '02', tipo: 'ABC', ubicacion: 'Depósito Central', empresa: 'Planta Sur', vencimientoRecarga: '2027-06-01', estadoFisico: 'Operativo' },
      { numero: '03', tipo: 'CO2', ubicacion: 'Oficinas', empresa: 'Planta Sur', vencimientoRecarga: '2027-06-01', estadoFisico: 'Operativo' },
    ];
    const res = evaluateExtinguisherCoverage({
      extinguishers: ext,
      minRequired: 2,
      sector: 'Depósito Central',
      empresa: 'Planta Sur',
      today: '2026-12-07',
    });
    expect(res.cumple).toBe(true);
    expect(res.status).toBe('cumple');
    expect(res.operativos).toBe(2);
    expect(res.deficit).toBe(0);
    expect(res.vencidos).toBe(0);
  });

  it('flags deficit and expired extinguishers accurately', () => {
    const ext = [
      { numero: '01', tipo: 'ABC', ubicacion: 'Taller Mecánico', empresa: 'Planta Sur', vencimientoRecarga: '2027-01-01', estadoFisico: 'Operativo' },
      { numero: '02', tipo: 'ABC', ubicacion: 'Taller Mecánico', empresa: 'Planta Sur', vencimientoRecarga: '2025-01-01', estadoFisico: 'Operativo' },
    ];
    const res = evaluateExtinguisherCoverage({
      extinguishers: ext,
      minRequired: 3,
      sector: 'Taller Mecánico',
      empresa: 'Planta Sur',
      today: '2026-12-07',
    });
    expect(res.cumple).toBe(false);
    expect(res.status).toBe('deficit');
    expect(res.operativos).toBe(1);
    expect(res.vencidos).toBe(1);
    expect(res.deficit).toBe(2);
  });

  it('returns sin_inventario when no extinguishers exist', () => {
    const res = evaluateExtinguisherCoverage({
      extinguishers: [],
      minRequired: 2,
      sector: 'Depósito',
      empresa: 'Planta Sur',
    });
    expect(res.status).toBe('sin_inventario');
    expect(res.deficit).toBe(2);
    expect(res.cumple).toBe(false);
  });

  it('validates required fire load fields before saving', () => {
    expect(validateFireLoadForm({ sector: '', superficie: 0, materiales: [] }).valid).toBe(false);
    expect(
      validateFireLoadForm({
        sector: 'Depósito A',
        superficie: 200,
        materiales: [{ nombre: 'Madera (General)', peso: 0, poderCalorifico: 4400 }],
      }).valid
    ).toBe(false);
    expect(
      validateFireLoadForm({
        sector: 'Depósito A',
        superficie: 200,
        materiales: [{ nombre: 'Madera (General)', peso: 500, poderCalorifico: 4400 }],
      }).valid
    ).toBe(true);
  });

  it('clones a study preserving company details while resetting id, signatures and conclusion', () => {
    const original = {
      id: '12345',
      cuit: '30-12345678-9',
      razonSocial: 'Logística Sur S.A.',
      sector: 'Depósito A',
      conclusion: 'Conclusión vieja',
      operatorSignature: 'data:image/png;base64,abc',
      supervisorSignature: 'data:image/png;base64,def',
      materiales: [{ nombre: 'Papel y Cartón', peso: 400, poderCalorifico: 4000 }],
    };
    const cloned = cloneFireLoadForNewSector(original, '2026-12-07');
    expect(cloned.id).toBe('');
    expect(cloned.cuit).toBe('30-12345678-9');
    expect(cloned.razonSocial).toBe('Logística Sur S.A.');
    expect(cloned.sector).toContain('Depósito A');
    expect(cloned.conclusion).toBe('');
    expect(cloned.operatorSignature).toBe('');
    expect(cloned.supervisorSignature).toBe('');
    expect(cloned.materiales).not.toBe(original.materiales);
  });

  it('builds S/C/E conditions summary and CAPA payload for deficit', () => {
    const metrics = evaluateFullFireLoadProtocol({
      superficie: 500,
      riesgo: 'R2',
      ventilacion: 'natural',
      materiales: [{ nombre: 'Alcohol Etílico', peso: 1000, poderCalorifico: 6400 }],
    });
    const summary = buildFireLoadConditionsSummary(metrics, 'R2');
    expect(summary.length).toBe(5);
    expect(summary[0].codigo).toContain('S1');

    const coverage = evaluateExtinguisherCoverage({
      extinguishers: [],
      minRequired: metrics.minExtintores,
      sector: 'Inflamables',
      empresa: 'Planta Sur',
    });
    const capa = buildFireLoadCapaPayload({
      empresa: 'Planta Sur',
      sector: 'Inflamables',
      metrics,
      coverage,
    });
    expect(capa.status).toBe('open');
    expect(capa.priority).toBe('high');
    expect(capa.description).toContain('Déficit');
  });
});
