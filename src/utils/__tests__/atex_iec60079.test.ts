import { describe, it, expect } from 'vitest';
import {
  validateATEXEquipment,
  suggestATEXZone,
  evaluateATEXAssessmentStatus,
  getRequiredTempClass,
  type ATEXEquipmentItem,
  type ATEXSafetyControls
} from '../../data/atexData';

const baseEquip: ATEXEquipmentItem = {
  id: 'eq_1',
  tag: 'MOT-01',
  description: 'Motor bomba solvente',
  exMarking: 'II 2G Ex d IIB T4 Gb',
  protectionMode: 'Ex_d',
  gasGroup: 'IIB',
  tempClass: 'T4',
  ipRating: 'IP66',
  certificateNumber: 'INTI-2025-01',
  complianceStatus: 'compliant'
};

const allControls: ATEXSafetyControls = {
  groundingBonding: true,
  gasDetectionSystem: true,
  nonSparkingTools: true,
  antistaticFootwearRequired: true,
  hotWorkPermitMandatory: true,
  exConduitSealsVerified: true,
  explosionReliefVenting: true,
  areaSignageAtExPosted: true
};

describe('ATEX / IEC 60079 — Validación de Equipos Ex y Zonificación', () => {
  it('rechaza equipos NO Ex y exige Ex ia en Zona 0', () => {
    const nonEx = validateATEXEquipment({ ...baseEquip, protectionMode: 'standard_non_ex' }, '2');
    expect(nonEx.valid).toBe(false);

    const exdInZ0 = validateATEXEquipment(baseEquip, '0');
    expect(exdInZ0.valid).toBe(false);
    expect(exdInZ0.errors.some((e) => e.includes('Ex ia'))).toBe(true);

    const exiaInZ0 = validateATEXEquipment({ ...baseEquip, protectionMode: 'Ex_ia' }, '0');
    expect(exiaInZ0.valid).toBe(true);
  });

  it('detecta cruce inválido entre grupos de Gases (IIA-IIC) y Polvos (IIIA-IIIC)', () => {
    const gasInDust = validateATEXEquipment(baseEquip, '21');
    expect(gasInDust.valid).toBe(false);

    const validDust = validateATEXEquipment(
      { ...baseEquip, protectionMode: 'Ex_t', gasGroup: 'IIIB' },
      '21'
    );
    expect(validDust.valid).toBe(true);
  });

  it('valida Clase Térmica (T1-T6) contra temperatura de autoignición de la sustancia', () => {
    expect(getRequiredTempClass(180)).toBe('T4');
    const badTemp = validateATEXEquipment({ ...baseEquip, tempClass: 'T3' }, '1', 180);
    expect(badTemp.valid).toBe(false);

    const okTemp = validateATEXEquipment({ ...baseEquip, tempClass: 'T4' }, '1', 180);
    expect(okTemp.valid).toBe(true);
  });

  it('sugiere zonas IEC 60079-10 correctamente y evalúa estado global del estudio', () => {
    expect(suggestATEXZone('gas_vapor', 'continuous', 'low').zone).toBe('0');
    expect(suggestATEXZone('combustible_dust', 'primary', 'medium').zone).toBe('21');
    expect(suggestATEXZone('gas_vapor', 'secondary', 'high').zone).toBe('2');

    const okEval = evaluateATEXAssessmentStatus([baseEquip], allControls, '1', 280);
    expect(okEval.status).toBe('valid');
    expect(okEval.nonCompliantCount).toBe(0);

    const failEval = evaluateATEXAssessmentStatus([baseEquip], allControls, '0', 280);
    expect(failEval.status).toBe('action_required');
    expect(failEval.nonCompliantCount).toBe(1);
  });
});
