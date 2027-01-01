import { describe, it, expect } from 'vitest';
import {
  isThermalCalibrationExpired,
  getThermalCalibrationAgeMonths,
  formatThermalArgDate,
  buildThermalPdfFileName,
  validateThermalProtocolInput,
  summarizeThermalHistory,
  cloneThermalRecordForRemeasure,
  buildThermalCapaPayload,
  formatThermalCsv,
  isThermalNonCompliant,
} from '../thermalHelpers';

describe('thermalHelpers (Res. MTEySS 295/03 & Res. SRT 30/2023)', () => {
  describe('isThermalCalibrationExpired & getThermalCalibrationAgeMonths', () => {
    it('detecta calibración vencida (> 12 meses) y vigente (≤ 12 meses) respecto a fecha de relevamiento', () => {
      expect(isThermalCalibrationExpired('2024-01-01', '2026-01-01')).toBe(true);
      expect(isThermalCalibrationExpired('2025-06-15', '2026-05-07')).toBe(false);
      expect(isThermalCalibrationExpired('2025-06-15', '2026-07-05')).toBe(true);
      expect(isThermalCalibrationExpired('', '2026-01-01')).toBe(false);
      expect(getThermalCalibrationAgeMonths('2025-06-15', '2026-05-07')).toBeLessThan(12);
    });
  });

  describe('formatThermalArgDate & buildThermalPdfFileName', () => {
    it('formatea fechas a DD/MM/AAAA y genera nombre de archivo descriptivo', () => {
      expect(formatThermalArgDate('2025-06-15')).toBe('15/06/2025');
      expect(formatThermalArgDate('5/7/2026')).toBe('05/07/2026');
      expect(
        buildThermalPdfFileName({
          razonSocial: 'San Juan S.R.L.',
          trabajador: { puesto: 'Operador Horno' },
          fecha: '2026-07-05',
        })
      ).toBe('Protocolo_Carga_Termica_San_Juan_S_R_L_Operador_Horno_05-07-2026');
    });
  });

  describe('validateThermalProtocolInput', () => {
    it('exige razón social, puesto, instrumental, Tbh, Tg y Tbs cuando hay carga solar', () => {
      const missingAll = validateThermalProtocolInput({
        razonSocial: '',
        puesto: '',
        instModelo: '',
        tbh: '',
        tg: '',
      });
      expect(missingAll.valid).toBe(false);
      expect(missingAll.errors.length).toBeGreaterThanOrEqual(4);

      const withSolarMissingTbs = validateThermalProtocolInput({
        razonSocial: 'Metalúrgica Sur',
        puesto: 'Operador Exterior',
        instModelo: 'QUESTemp 34',
        tbh: '25.0',
        tg: '34.0',
        cargaSolar: true,
        tbs: '',
      });
      expect(withSolarMissingTbs.valid).toBe(false);
      expect(withSolarMissingTbs.errors[0]).toMatch(/Bulbo Seco/);
    });

    it('emite alertas metrológicas por deriva > 0.5°C y calibración vencida (> 12 meses) sin bloquear el guardado', () => {
      const res = validateThermalProtocolInput({
        razonSocial: 'Acero S.A.',
        puesto: 'Fundidor',
        instModelo: 'QUESTemp 34',
        tbh: '26.2',
        tg: '36.5',
        cargaSolar: false,
        verifPre: 25.0,
        verifPost: 25.8,
        fechaCalibracion: '2024-01-01',
        fecha: '2026-02-01',
      });
      expect(res.valid).toBe(true);
      expect(res.drift).toBe(0.8);
      expect(res.calibrationExpired).toBe(true);
      expect(res.warnings).toHaveLength(2);
    });
  });

  describe('summarizeThermalHistory & isThermalNonCompliant', () => {
    it('clasifica correctamente protocolos modernos y legados', () => {
      const records = [
        { metricas: { dictamenGeneral: 'CONFORME' } },
        { metricas: { dictamenGeneral: 'ZONA DE ACCIÓN (VLA)' } },
        { metricas: { dictamenGeneral: 'SUPERA LMPE (VLE)' } },
        { metricas: { dictamenGeneral: 'CRÍTICO / TRABAJO SUSPENDIDO' } },
        { resultados: { admisible: true } },
      ];
      const summary = summarizeThermalHistory(records);
      expect(summary).toEqual({
        total: 5,
        conformes: 2,
        zonaAccion: 1,
        superaLmpe: 1,
        criticos: 1,
      });

      expect(isThermalNonCompliant(records[0])).toBe(false);
      expect(isThermalNonCompliant(records[2])).toBe(true);
      expect(isThermalNonCompliant(records[3])).toBe(true);
      expect(isThermalNonCompliant({ metricas: { dictamenGeneral: 'CONFORME' }, frio: { categoriaRiesgoFrio: 'Alto Riesgo (Congelación)' } })).toBe(true);
    });
  });

  describe('cloneThermalRecordForRemeasure', () => {
    it('mantiene puesto e instrumento pero limpia firmas y actualiza la fecha', () => {
      const orig = {
        id: 12345,
        fecha: '2025-12-01',
        razonSocial: 'Metalúrgica Sur',
        trabajador: { puesto: 'Hornero', sector: 'Fundición', ritmo: 'pesado', cav: 1 },
        instrumento: { marca: '3M', modelo: 'QT34', numeroSerie: 'SN-1', fechaCalibracionLaboratorio: '2025-05-01' },
        ambiental: { tbh: 27, tg: 38, cargaSolar: false },
        operatorSignature: 'data:image/png;base64,xxx',
        professionalSignature: 'data:image/png;base64,yyy',
      };
      const cloned = cloneThermalRecordForRemeasure(orig, '2026-02-10');
      expect(cloned.fecha).toBe('2026-02-10');
      expect(cloned.puesto).toBe('Hornero');
      expect(cloned.instSerie).toBe('SN-1');
      expect(cloned.operatorSignature).toBe('');
      expect(cloned.professionalSignature).toBe('');
      expect(cloned.id).toBeUndefined();
    });
  });

  describe('buildThermalCapaPayload & formatThermalCsv', () => {
    it('genera CAPA crítica con TGBH, VLE, régimen e hidratación', () => {
      const capa = buildThermalCapaPayload(
        {
          id: 99,
          trabajador: { puesto: 'Operador Horno 2', sector: 'Acería' },
          metricas: {
            tgbhEfectivo: 32.4,
            vlePermisible: 28.0,
            dictamenGeneral: 'CRÍTICO / TRABAJO SUSPENDIDO',
            regimenRecomendado: '25% trabajo / 75% descanso',
            tasaHidratacionMlPorHora: 1200,
          },
        },
        'Acero S.A.'
      );
      expect(capa.id).toMatch(/^capa-term-/);
      expect(capa.priority).toBe('alta');
      expect(capa.companyName).toBe('Acero S.A.');
      expect(capa.description).toMatch(/32\.4°C/);
      expect(capa.description).toMatch(/1200 ml\/h/);
    });

    it('escapa correctamente comillas dobles en el CSV con BOM UTF-8', () => {
      const csv = formatThermalCsv([
        {
          fecha: '2026-01-15',
          razonSocial: 'Planta "Norte" S.A.',
          trabajador: { puesto: 'Soldador', sector: 'Nave 1' },
          ambiental: { tbh: 25, tg: 31, cargaSolar: false },
          metricas: { tgbhMedido: 26.8, tgbhEfectivo: 26.8, vlePermisible: 28, vlaAccion: 25, dictamenGeneral: 'CONFORME' },
        },
      ]);
      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain('"Planta ""Norte"" S.A."');
    });
  });
});
