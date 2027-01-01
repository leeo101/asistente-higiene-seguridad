import { describe, it, expect } from 'vitest';
import {
  getLiquidLimitsForDestination,
  evaluateIndustrialEnvironmentSample,
  buildEnvironmentalCapaPayload,
} from '../../data/industrialEnvironmentData';

describe('industrialEnvironmentData — Efluentes y Emisiones Industriales', () => {
  it('applies stricter limits for curso_agua_superficial vs cloaca', () => {
    const cloaca = getLiquidLimitsForDestination('cloaca');
    const river = getLiquidLimitsForDestination('curso_agua_superficial');
    expect(cloaca.dbo5Max).toBe(200);
    expect(river.dbo5Max).toBe(50);
    expect(river.dqoMax).toBe(250);
  });

  it('returns pending status when no parameters are measured yet', () => {
    const res = evaluateIndustrialEnvironmentSample({
      sampleType: 'liquid_effluent',
      dischargeDestination: 'cloaca',
      liquidParameters: {},
    });
    expect(res.status).toBe('pending');
    expect(res.hasMeasuredParams).toBe(false);
    expect(res.isCompliant).toBe(false);
  });

  it('supports custom provincial normative reference and custom limits without mixing air/water laws', () => {
    const res = evaluateIndustrialEnvironmentSample({
      sampleType: 'liquid_effluent',
      dischargeDestination: 'cloaca',
      normativeJurisdiction: 'provincial_custom',
      customNormativeRef: 'Dec. Prov. Mendoza 778/96',
      customLiquidLimits: { dbo5Max: 100 },
      liquidParameters: { dbo5MgL: 120 },
    });
    expect(res.status).toBe('exceeded_limits');
    expect(res.resolvedNormRef).toContain('Dec. Prov. Mendoza 778/96');
    expect(res.resolvedNormRef).not.toContain('20.284');
    expect(res.exceededParams[0].name).toBe('DBO5');
  });

  it('evaluates the same liquid sample as compliant in cloaca but exceeded in curso_agua_superficial', () => {
    const sample = {
      ph: 7.4,
      tempC: 26,
      dbo5MgL: 120,
      dqoMgL: 310,
      oilsAndGreaseMgL: 30,
      settleableSolidsMlL: 0.5,
      dailyFlowM3Day: 40,
    };

    const resCloaca = evaluateIndustrialEnvironmentSample({
      sampleType: 'liquid_effluent',
      dischargeDestination: 'cloaca',
      liquidParameters: sample,
    });
    expect(resCloaca.isCompliant).toBe(true);
    expect(resCloaca.exceededParams.length).toBe(0);

    const resRiver = evaluateIndustrialEnvironmentSample({
      sampleType: 'liquid_effluent',
      dischargeDestination: 'curso_agua_superficial',
      liquidParameters: sample,
    });
    expect(resRiver.isCompliant).toBe(false);
    expect(resRiver.exceededParams.map((p) => p.name)).toContain('DBO5');
    expect(resRiver.exceededParams.map((p) => p.name)).toContain('DQO');
  });

  it('detects gas emission exceedances accurately and references Ley 20.284', () => {
    const res = evaluateIndustrialEnvironmentSample({
      sampleType: 'gas_emission',
      gasParameters: {
        particulateMatterMgNm3: 190,
        coPpm: 200,
        noxMgNm3: 150,
        so2MgNm3: 100,
        gasFlowM3H: 2500,
        gasTempC: 150,
      },
    });
    expect(res.isCompliant).toBe(false);
    expect(res.exceededParams.length).toBe(1);
    expect(res.exceededParams[0].name).toContain('Material Particulado');
    expect(res.resolvedNormRef).toContain('20.284');
  });

  it('builds a high-priority CAPA payload listing exceeded parameters and returns null when compliant', () => {
    const compliantCapa = buildEnvironmentalCapaPayload({
      sampleType: 'liquid_effluent',
      dischargeDestination: 'cloaca',
      liquidParameters: {
        ph: 7.2,
        tempC: 25,
        dbo5MgL: 90,
        dqoMgL: 220,
        oilsAndGreaseMgL: 20,
        settleableSolidsMlL: 0.3,
        dailyFlowM3Day: 30,
      },
    });
    expect(compliantCapa).toBeNull();

    const exceededCapa = buildEnvironmentalCapaPayload(
      {
        reportNumber: 'AMB-999111',
        date: '2026-12-07',
        sampleType: 'liquid_effluent',
        pointName: 'Cámara de Toma Final',
        dischargeDestination: 'curso_agua_superficial',
        liquidParameters: {
          ph: 9.2,
          tempC: 39,
          dbo5MgL: 110,
          dqoMgL: 200,
          oilsAndGreaseMgL: 20,
          settleableSolidsMlL: 0.5,
          dailyFlowM3Day: 60,
        },
      },
      'Planta Sur S.A.'
    );
    expect(exceededCapa).not.toBeNull();
    expect(exceededCapa!.priority).toBe('high');
    expect(exceededCapa!.status).toBe('open');
    expect(exceededCapa!.description).toContain('pH');
    expect(exceededCapa!.description).toContain('Temperatura');
    expect(exceededCapa!.description).toContain('DBO5');
  });
});
