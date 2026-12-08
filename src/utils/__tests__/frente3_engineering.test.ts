import { describe, it, expect } from 'vitest';
import {
  calculateLightingGridMinimumPoints,
  calculateEvacuationUASAndRSET
} from '../srtProtocols';
import { calculateNIOSH, calculateREBA } from '../ergonomicsCalculators';

describe('Frente 3 - Ingeniería Normativa SRT (Iluminación K, Evacuación UAS/RSET, REBA)', () => {
  it('calcula correctamente el Índice de Local K y grilla mínima N=(x+2)^2 (IRAM-AADL J 20-06)', () => {
    // Local 12m x 8m, H = 3m -> K = (12*8)/(3*20) = 96/60 = 1.6 -> x = 2 -> N = (2+2)^2 = 16
    const res = calculateLightingGridMinimumPoints(12, 8, 3);
    expect(res.valido).toBe(true);
    expect(res.indiceLocalK).toBe(1.6);
    expect(res.x).toBe(2);
    expect(res.minimoPuntosRequeridos).toBe(16);

    // Local muy grande K >= 3 -> x = 4 -> N = 36
    const big = calculateLightingGridMinimumPoints(30, 30, 3);
    expect(big.x).toBe(4);
    expect(big.minimoPuntosRequeridos).toBe(36);
  });

  it('calcula UAS (Dec. 351/79 Art. 172) y RSET con pre-movimiento (NFPA 101)', () => {
    // 250 ocupantes -> n = ceil(250/100) = 3 UAS -> Edificio nuevo: 1.10 + 0.55 = 1.65 m
    const res = calculateEvacuationUASAndRSET({
      occupants: 250,
      exitWidthM: 1.5,
      distanceM: 35,
      buildingType: 'nuevo',
      preMovementSec: 60
    });
    expect(res.uasRequeridas).toBe(3);
    expect(res.anchoMinimoReglamentarioM).toBe(1.65);
    expect(res.cumpleAnchoSalida).toBe(false);
    expect(res.cumpleDistanciaRecorrido).toBe(true);
    expect(res.rsetTotalSeg).toBeGreaterThan(60);
  });

  it('aplica duración y altura V en NIOSH (Res. SRT 886/15 LC=25 kg)', () => {
    const shortDur = calculateNIOSH({
      loadWeightKg: 15,
      horizontalDistanceCm: 30,
      verticalDistanceCm: 75,
      verticalTravelCm: 30,
      asymmetryAngleDeg: 0,
      frequencyLiftsPerMin: 5,
      durationHours: 1,
      couplingQuality: 'Buena'
    });
    const longDur = calculateNIOSH({
      loadWeightKg: 15,
      horizontalDistanceCm: 30,
      verticalDistanceCm: 75,
      verticalTravelCm: 30,
      asymmetryAngleDeg: 0,
      frequencyLiftsPerMin: 5,
      durationHours: 8,
      couplingQuality: 'Buena'
    });
    expect(longDur.multipliers.FM).toBeLessThan(shortDur.multipliers.FM);
    expect(longDur.liftingIndex).toBeGreaterThan(shortDur.liftingIndex);
  });

  it('evalúa correctamente el score postural REBA (Planilla 2.F Res. SRT 886/15)', () => {
    const low = calculateREBA({
      trunkScore: 1,
      neckScore: 1,
      legsScore: 1,
      loadScore: 0,
      upperArmScore: 1,
      lowerArmScore: 1,
      wristScore: 1,
      couplingScore: 0,
      activityScore: 0
    });
    expect(low.finalScore).toBe(1);
    expect(low.actionLevel).toBe(0);

    const high = calculateREBA({
      trunkScore: 4,
      neckScore: 2,
      legsScore: 3,
      loadScore: 2,
      upperArmScore: 4,
      lowerArmScore: 2,
      wristScore: 2,
      couplingScore: 2,
      activityScore: 2
    });
    expect(high.finalScore).toBeGreaterThanOrEqual(11);
    expect(high.actionLevel).toBe(4);
    expect(high.riskLevel).toBe('Muy Alto');
  });
});
