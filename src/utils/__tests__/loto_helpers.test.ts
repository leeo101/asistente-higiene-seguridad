import { describe, it, expect } from 'vitest';
import {
  filterLotoByCompany,
  summarizeLotoProcedures,
  countGoldenRulesCompleted,
  buildLotoCapaPayload,
  formatLotoCsv,
} from '../lotoHelpers';

describe('lotoHelpers', () => {
  const sampleProcedures = [
    {
      id: 'LOTO-1',
      companyId: 'c1',
      companyName: 'Planta Norte',
      equipmentName: 'Compresor Principal',
      equipmentTag: 'CMP-01',
      location: 'Sala de Máquinas',
      status: 'pending',
      energyTypes: ['electrical', 'pneumatic'],
      hasElectricalRisk: true,
      fiveGoldenRulesElectrical: {
        corteEfectivo: true,
        bloqueoEnclavamiento: true,
        verificacionAusencia: false,
        puestaATierraCorto: false,
        senalizacionZona: true,
      },
      zeroEnergyVerification: { tested: false, method: 'try_start' },
      supervisor: 'Ing. Ruiz',
      createdAt: '2026-05-10T12:00:00Z',
    },
    {
      id: 'LOTO-2',
      companyId: 'c2',
      companyName: 'Planta Sur',
      equipmentName: 'Bomba Hidráulica',
      status: 'completed',
      energyTypes: ['hydraulic'],
      zeroEnergyVerification: { tested: true, method: 'manometer' },
    },
  ];

  it('filters LOTO records by active company', () => {
    const filtered = filterLotoByCompany(sampleProcedures, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('LOTO-1');
  });

  it('summarizes procedures, active LOTOs, and energy types', () => {
    const summary = summarizeLotoProcedures(sampleProcedures, [sampleProcedures[0]]);
    expect(summary.total).toBe(2);
    expect(summary.active).toBe(1);
    expect(summary.pending).toBe(1);
    expect(summary.completed).toBe(1);
    expect(summary.energyTypes.electrical).toBe(1);
    expect(summary.energyTypes.hydraulic).toBe(1);
  });

  it('counts completed electrical golden rules and generates high-priority CAPA when incomplete', () => {
    expect(countGoldenRulesCompleted(sampleProcedures[0])).toBe(3);
    const capa = buildLotoCapaPayload(sampleProcedures[0], 'Planta Norte');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.description).toContain('Energía Cero');
    expect(capa.description).toContain('3/5');
  });

  it('formats CSV with UTF-8 BOM, semicolon delimiter, and golden rules ratio', () => {
    const csv = formatLotoCsv([sampleProcedures[0]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Compresor Principal"');
    expect(csv).toContain('"3/5"');
    expect(csv).toContain('"NO"');
  });
});
