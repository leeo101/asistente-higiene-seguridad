import { describe, it, expect } from 'vitest';
import {
  calculateArcFlash,
  calculateShockBoundaries,
  validateDielectricGlove
} from '../../data/arcFlashData';

describe('Arco Eléctrico (IEEE 1584 / NFPA 70E / Res. SRT 3068/14 & 592/04 / IRAM 3604)', () => {
  it('diferencia normativa BT (Res. 3068/14) vs MT/AT (Res. 592/04) y calcula LAL/LAR', () => {
    const bt = calculateArcFlash(380, 15, 0.1, 45, 'vcb');
    expect(bt.applicableRegulation).toContain('3068/14');
    expect(bt.limitedApproachMeters).toBe(1.0);
    expect(bt.restrictedApproachMeters).toBe(0.3);

    const mt = calculateArcFlash(13200, 15, 0.1, 90, 'substation');
    expect(mt.applicableRegulation).toContain('592/04');
    expect(mt.limitedApproachMeters).toBe(1.5);
    expect(mt.restrictedApproachMeters).toBe(0.7);
  });

  it('aplica factor de envolvente (VOA < VCB < substation)', () => {
    const voa = calculateArcFlash(380, 20, 0.15, 45, 'voa');
    const vcb = calculateArcFlash(380, 20, 0.15, 45, 'vcb');
    const sub = calculateArcFlash(380, 20, 0.15, 45, 'substation');
    expect(voa.incidentEnergy).toBeLessThan(vcb.incidentEnergy);
    expect(vcb.incidentEnergy).toBeLessThan(sub.incidentEnergy);
  });

  it('valida clase de guante dieléctrico frente a tensión y vencimiento semestral (180 días)', () => {
    // Clase 0 (máx 1000 V) en 13.200 V -> inválido, requiere Clase 2
    const invalidClass = validateDielectricGlove('0', 13200, new Date().toISOString().slice(0, 10));
    expect(invalidClass.isClassValid).toBe(false);
    expect(invalidClass.requiredMinClass).toBe('2');
    expect(invalidClass.errors.length).toBeGreaterThan(0);

    // Ensayo con más de 180 días -> vencido
    const expired = validateDielectricGlove('0', 380, '2024-01-01');
    expect(expired.isClassValid).toBe(true);
    expect(expired.isTestExpired).toBe(true);

    // Clase 2 en 13.200 V con ensayo reciente -> válido
    const ok = validateDielectricGlove('2', 13200, new Date().toISOString().slice(0, 10));
    expect(ok.isClassValid).toBe(true);
    expect(ok.isTestExpired).toBe(false);
    expect(ok.errors).toHaveLength(0);
  });

  it('devuelve fronteras de choque 0 m para muy baja tensión de seguridad <= 50V', () => {
    expect(calculateShockBoundaries(24)).toEqual({ limitedApproachMeters: 0, restrictedApproachMeters: 0 });
  });
});
