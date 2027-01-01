import { describe, it, expect } from 'vitest';
import {
  OFFICIAL_PLANILLA1_FACTORS,
  calculateNioshSrt886,
  evaluateFullErgonomicsProtocol
} from '../srtProtocols';
import { buildErgonomicsPdfFileName } from '../../components/ErgonomicsPdfGenerator';

describe('Protocolo de Ergonomía Laboral — Resolución S.R.T. N° 886/15', () => {
  it('debe contener los 9 factores de riesgo oficiales (A a I) en Planilla 1', () => {
    expect(OFFICIAL_PLANILLA1_FACTORS).toHaveLength(9);
    const ids = OFFICIAL_PLANILLA1_FACTORS.map(f => f.id);
    expect(ids).toEqual([
      '1_levantamiento',
      '2_empuje',
      '3_transporte',
      '4_bipedestacion',
      '5_movimientos_repetitivos',
      '6_posturas_forzadas',
      '7_vibraciones',
      '8_confort_termico',
      '9_estres_contacto'
    ]);
    expect(OFFICIAL_PLANILLA1_FACTORS.map(f => f.planillaDerivada)).toEqual([
      'Planilla 2.A',
      'Planilla 2.B',
      'Planilla 2.C',
      'Planilla 2.D',
      'Planilla 2.E',
      'Planilla 2.F',
      'Planilla 2.G',
      'Planilla 2.H',
      'Planilla 2.I'
    ]);
  });

  describe('Planilla 2.A — Ecuación de Levantamiento NIOSH (Res. SRT 886/15)', () => {
    it('debe calcular Nivel 1 (Aceptable) con carga ligera y geometría óptima (LC = 25 kg por defecto)', () => {
      const res = calculateNioshSrt886({
        pesoCargaKg: 10,
        distanciaHCm: 25,
        distanciaVCm: 75,
        desplazamientoDCm: 25,
        anguloTorsionDeg: 0,
        frecuenciaLiftsMin: 0.2,
        calidadAgarre: 'Bueno'
      });

      expect(res.constanteCargaKg).toBe(25);
      expect(res.lprKg).toBe(25);
      expect(res.indiceLevantamiento).toBe(0.4);
      expect(res.nivelRiesgo).toBe('Nivel 1 (Aceptable)');
    });

    it('debe permitir elegir constante de carga LC = 23 kg (NIOSH 1991)', () => {
      const res = calculateNioshSrt886({
        pesoCargaKg: 11.5,
        constanteCargaKg: 23,
        distanciaHCm: 25,
        distanciaVCm: 75,
        desplazamientoDCm: 25,
        anguloTorsionDeg: 0,
        frecuenciaLiftsMin: 0.2,
        calidadAgarre: 'Bueno'
      });

      expect(res.constanteCargaKg).toBe(23);
      expect(res.lprKg).toBe(23);
      expect(res.indiceLevantamiento).toBe(0.5);
    });

    it('debe calcular Nivel 2 (Moderado) cuando el IL se encuentra entre 1.0 y 1.5', () => {
      const res = calculateNioshSrt886({
        pesoCargaKg: 16,
        distanciaHCm: 40,
        distanciaVCm: 75,
        desplazamientoDCm: 25,
        anguloTorsionDeg: 0,
        frecuenciaLiftsMin: 1,
        calidadAgarre: 'Bueno'
      });

      expect(res.indiceLevantamiento).toBeGreaterThan(1.0);
      expect(res.indiceLevantamiento).toBeLessThanOrEqual(1.5);
      expect(res.nivelRiesgo).toBe('Nivel 2 (Moderado)');
    });

    it('debe clasificar como Nivel 3 (No Aceptable) si excede 25 kg o IL > 1.5', () => {
      const res = calculateNioshSrt886({
        pesoCargaKg: 32,
        distanciaHCm: 50,
        distanciaVCm: 50,
        desplazamientoDCm: 50,
        anguloTorsionDeg: 30,
        frecuenciaLiftsMin: 4,
        calidadAgarre: 'Regular'
      });

      expect(res.indiceLevantamiento).toBeGreaterThan(1.5);
      expect(res.nivelRiesgo).toBe('Nivel 3 (No Aceptable)');
    });
  });

  describe('Evaluación Integral del Protocolo (Planilla 1 + 2 + 3)', () => {
    it('debe generar Planilla 3 concreta para cada factor marcado y dictaminar Nivel 3 ante levantamiento crítico', () => {
      const evalResult = evaluateFullErgonomicsProtocol({
        planilla1: {
          '1_levantamiento': true,
          '2_empuje': true,
          '3_transporte': false,
          '4_bipedestacion': true,
          '5_movimientos_repetitivos': false,
          '6_posturas_forzadas': false,
          '7_vibraciones': false,
          '8_confort_termico': true,
          '9_estres_contacto': false
        } as any,
        calculoLevantamiento: {
          pesoCargaKg: 28,
          distanciaHCm: 45,
          distanciaVCm: 75,
          desplazamientoDCm: 50,
          anguloTorsionDeg: 0,
          frecuenciaLiftsMin: 2,
          duracionHoras: 1,
          calidadAgarre: 'Bueno',
          lprKg: 12,
          indiceLevantamiento: 2.33,
          multiplicadores: { HM: 0.56, VM: 1.0, DM: 0.91, AM: 1.0, FM: 0.75, CM: 1.0 },
          nivelRiesgo: 'Nivel 3 (No Aceptable)'
        }
      });

      expect(evalResult.factoresIdentificadosCount).toBe(4);
      expect(evalResult.nivelRiesgoGlobal).toBe('Nivel 3 (No Aceptable)');
      expect(evalResult.riesgoRetro).toBe('Alto');
      // 4 factores + capacitación transversal = 5 medidas concretas
      expect(evalResult.medidasSugeridas.length).toBeGreaterThanOrEqual(5);
      expect(evalResult.medidasSugeridas.some(m => m.tipoMedida === 'Ingeniería')).toBe(true);
    });

    it('debe dictaminar Nivel 1 (Aceptable) cuando no hay factores marcados', () => {
      const evalResult = evaluateFullErgonomicsProtocol({
        planilla1: {
          '1_levantamiento': false,
          '2_empuje': false,
          '3_transporte': false,
          '4_bipedestacion': false,
          '5_movimientos_repetitivos': false,
          '6_posturas_forzadas': false,
          '7_vibraciones': false,
          '8_confort_termico': false,
          '9_estres_contacto': false
        } as any
      });

      expect(evalResult.factoresIdentificadosCount).toBe(0);
      expect(evalResult.nivelRiesgoGlobal).toBe('Nivel 1 (Aceptable)');
      expect(evalResult.riesgoRetro).toBe('Tolerable');
    });

    it('genera nombre de archivo descriptivo con fecha argentina', () => {
      const fileName = buildErgonomicsPdfFileName({
        empresa: 'San Juan S.R.L.',
        puesto: 'Operario Depósito',
        fechaEvaluacion: '2027-01-01'
      });
      expect(fileName).toBe('Protocolo_Ergonomia_886-15_San_Juan_S_R_L_Operario_Deposito_01-01-2027.pdf');
    });
  });
});
