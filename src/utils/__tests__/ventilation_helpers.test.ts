import { describe, it, expect } from 'vitest';
import {
  isAnemometerCalibrationExpired,
  evaluateVentilationCompliance,
  buildVentilationCapaPayload,
  escapeVentilationCsvCell,
} from '../ventilationHelpers';
import type { VentilationStudy } from '../../data/ventilationData';

function makeStudy(overrides: Partial<VentilationStudy> = {}): VentilationStudy {
  return {
    id: 'vent-1',
    sectorName: 'Taller de Soldadura',
    activityType: 'moderada',
    environmentType: 'soldadura_humos',
    date: '2026-06-15',
    evaluatorName: 'Ing. Ruiz',
    evaluatorLicense: 'COPIME 555',
    anemometerBrandModel: 'Testo 410-2',
    anemometerCalibrationDate: '2026-01-10',
    surfaceM2: 200,
    heightM: 4,
    volumeM3: 800,
    workersCount: 10,
    equipments: [],
    naturalOpeningsAreaM2: 4,
    measurementPoints: [{ id: 'p1', location: 'Puesto 1', airVelocityMS: 0.4, co2Ppm: 600 }],
    cubicMetersPerPerson: 80,
    requiredFlowRateByPersonsM3H: 180,
    recommendedAirChangesPerHour: 12,
    requiredFlowRateByVolumeM3H: 9600,
    totalRequiredFlowRateM3H: 9600,
    totalActualFlowRateM3H: 10000,
    actualAirChangesPerHour: 12.5,
    flowDeficitM3H: 0,
    coveragePercent: 104,
    isCompliant: true,
    recommendations: '',
    status: 'conforme',
    createdAt: '2026-06-15T12:00:00.000Z',
    ...overrides,
  };
}

describe('ventilationHelpers', () => {
  it('detecta calibración de anemómetro vencida (> 365 días)', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    expect(isAnemometerCalibrationExpired('2026-01-10', ref)).toBe(false);
    expect(isAnemometerCalibrationExpired('2025-05-01', ref)).toBe(true);
  });

  it('evalúa déficit de caudal, CO2 > 1000 ppm y calibración vencida', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    expect(evaluateVentilationCompliance(makeStudy(), ref).needsCapa).toBe(false);

    const bad = evaluateVentilationCompliance(
      makeStudy({
        isCompliant: false,
        flowDeficitM3H: 3600,
        totalActualFlowRateM3H: 6000,
        coveragePercent: 62,
        anemometerCalibrationDate: '2024-01-01',
        measurementPoints: [{ id: 'p1', location: 'Puesto 1', airVelocityMS: 0.2, co2Ppm: 1250 }],
      }),
      ref
    );
    expect(bad.flowDeficit).toBe(true);
    expect(bad.highCo2).toBe(true);
    expect(bad.calibrationExpired).toBe(true);
    expect(bad.needsCapa).toBe(true);
  });

  it('arma payload CAPA crítico cuando cobertura < 70% y escapa comillas CSV', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildVentilationCapaPayload(
      makeStudy({
        isCompliant: false,
        flowDeficitM3H: 4000,
        totalActualFlowRateM3H: 5600,
        coveragePercent: 58,
      }),
      'Metalúrgica Norte S.A.',
      ref
    );
    expect(capa.sourceModule).toBe('ventilation');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-30');
    expect(capa.description).toContain('Déficit de caudal');
    expect(escapeVentilationCsvCell('Nave "A"')).toBe('"Nave ""A"""');
  });
});
