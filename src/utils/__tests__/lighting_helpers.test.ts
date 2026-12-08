import { describe, it, expect } from 'vitest';
import {
  formatLightingDateAr,
  validateLightingReportInput,
  isLightingNonCompliant,
  cloneLightingStudyForRemeasure,
  buildLightingCapaPayload,
} from '../lightingHelpers';

describe('lightingHelpers (Iluminación Laboral — Res. SRT 84/12 & Dec. 351/79 Anexo IV)', () => {
  describe('formatLightingDateAr', () => {
    it('formatea YYYY-MM-DD a DD/MM/YYYY sin desfase UTC-3', () => {
      expect(formatLightingDateAr('2026-07-09')).toBe('09/07/2026');
      expect(formatLightingDateAr('')).toBe('-');
    });
  });

  describe('validateLightingReportInput', () => {
    it('exige sector y al menos una medición mayor a 0 Lux', () => {
      const invalid = validateLightingReportInput(
        { sector: '', mediciones: [{ luxMedido: 0 }] },
        {}
      );
      expect(invalid.valid).toBe(false);
      expect(invalid.errors).toHaveLength(2);
    });

    it('aprueba estudio válido y advierte por calibración vencida o baja uniformidad', () => {
      const res = validateLightingReportInput(
        { sector: 'Oficina Técnica', mediciones: [{ luxMedido: 520 }, { luxMedido: 210 }] },
        { calibracionVencida: true, uniformidadConforme: false }
      );
      expect(res.valid).toBe(true);
      expect(res.warnings).toHaveLength(2);
      expect(res.warnings[0]).toMatch(/24 meses/);
      expect(res.warnings[1]).toMatch(/uniformidad/i);
    });
  });

  describe('isLightingNonCompliant', () => {
    it('detecta no conformidad por promedio, dictamen o factor de uniformidad < 0.50', () => {
      expect(isLightingNonCompliant({ results: { cumplePromedio: true, uniformidadConforme: true, factorUniformidad: 0.72 } })).toBe(false);
      expect(isLightingNonCompliant({ results: { cumplePromedio: false } })).toBe(true);
      expect(isLightingNonCompliant({ results: { cumplePromedio: true, uniformidadConforme: false } })).toBe(true);
      expect(isLightingNonCompliant({ results: { cumplePromedio: true, factorUniformidad: 0.42 } })).toBe(true);
    });
  });

  describe('cloneLightingStudyForRemeasure & buildLightingCapaPayload', () => {
    it('clona la grilla e instrumento pero limpia lux medidos, conclusión y firmas', () => {
      const orig = {
        id: '123',
        datos: {
          empresa: 'Planta Norte',
          sector: 'Laboratorio',
          luxRequerido: 500,
          conclusion: 'Texto viejo',
          operatorSignature: 'sig1',
          supervisorSignature: 'sig2',
          mediciones: [
            { id: '1', codigoPunto: 'P1', ubicacion: 'Mesada 1', luxMedido: 540 },
            { id: '2', codigoPunto: 'P2', ubicacion: 'Mesada 2', luxMedido: 490 },
          ],
        },
      };
      const cloned = cloneLightingStudyForRemeasure(orig);
      expect(cloned.sector).toBe('Laboratorio');
      expect(cloned.conclusion).toBe('');
      expect(cloned.operatorSignature).toBe('');
      expect(cloned.mediciones).toHaveLength(2);
      expect(cloned.mediciones[0].luxMedido).toBe('');
      expect(cloned.mediciones[0].ubicacion).toBe('Mesada 1');
    });

    it('construye una CAPA con Emed, exigencia, uniformidad y puntos deficientes', () => {
      const capa = buildLightingCapaPayload(
        {
          id: 'lux-55',
          empresa: 'Fábrica Sur S.A.',
          sector: 'Taller Mecánico',
          datos: { luxRequerido: 500, tipoTarea: 'Tornería fina' },
          results: { promedioLux: 310, factorUniformidad: 0.44, puntosNoCumplen: 4 },
        },
        'Fábrica Sur S.A.'
      );
      expect(capa.id).toMatch(/^capa-lux-/);
      expect(capa.priority).toBe('alta');
      expect(capa.companyName).toBe('Fábrica Sur S.A.');
      expect(capa.description).toMatch(/310 Lux/);
      expect(capa.description).toMatch(/0\.44/);
      expect(capa.description).toMatch(/Puntos deficientes: 4/);
    });
  });
});
