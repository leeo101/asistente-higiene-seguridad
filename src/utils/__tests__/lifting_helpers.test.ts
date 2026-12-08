import { describe, it, expect } from 'vitest';
import {
  formatLiftingDateAr,
  evaluateLiftingPlanSafety,
  cloneLiftingPlanForShift,
  buildLiftingCapaPayload,
} from '../liftingHelpers';

describe('liftingHelpers (Hidrogrúas e Izaje — ASME B30.5 / OSHA 1926.1400)', () => {
  describe('formatLiftingDateAr', () => {
    it('formatea YYYY-MM-DD a DD/MM/YYYY sin desfase UTC-3', () => {
      expect(formatLiftingDateAr('2026-05-25')).toBe('25/05/2026');
      expect(formatLiftingDateAr('')).toBe('—');
    });
  });

  describe('evaluateLiftingPlanSafety', () => {
    it('aprueba un izaje estándar (< 75%, viento ≤ 32 km/h, checklist completo)', () => {
      const res = evaluateLiftingPlanSafety({
        location: 'Nave 3 - Montaje Motor',
        loadWeight: '3000',
        equipmentCapacity: '6000',
        windSpeed: '18',
        checklist: {
          groundStable: true,
          areaIsolated: true,
          weatherGood: true,
          powerLinesClear: true,
          elementsInspected: true,
        },
      });
      expect(res.validToSave).toBe(true);
      expect(res.loadPercentage).toBe(50);
      expect(res.isCritical).toBe(false);
      expect(res.isOverload).toBe(false);
      expect(res.isWindUnsafe).toBe(false);
      expect(res.warnings).toHaveLength(0);
    });

    it('bloquea sobrecarga (> 100%) y viento peligroso (> 32 km/h)', () => {
      const overload = evaluateLiftingPlanSafety({
        location: 'Patio Cargas',
        loadWeight: '10500',
        equipmentCapacity: '10000',
        windSpeed: '15',
      });
      expect(overload.validToSave).toBe(false);
      expect(overload.isOverload).toBe(true);
      expect(overload.errors[0]).toMatch(/Sobrecarga/);

      const wind = evaluateLiftingPlanSafety({
        location: 'Patio Cargas',
        loadWeight: '4000',
        equipmentCapacity: '10000',
        windSpeed: '40',
      });
      expect(wind.validToSave).toBe(false);
      expect(wind.isWindUnsafe).toBe(true);
      expect(wind.errors[0]).toMatch(/32 km\/h/);
    });

    it('marca izaje crítico (≥ 75% y ≤ 100%) con advertencia sin bloquear', () => {
      const res = evaluateLiftingPlanSafety({
        location: 'Planta Compresora',
        loadWeight: '8000',
        equipmentCapacity: '10000',
        windSpeed: '20',
        checklist: {
          groundStable: true,
          areaIsolated: true,
          weatherGood: true,
          powerLinesClear: true,
          elementsInspected: true,
        },
      });
      expect(res.validToSave).toBe(true);
      expect(res.isCritical).toBe(true);
      expect(res.isOverload).toBe(false);
      expect(res.warnings[0]).toMatch(/Izaje Crítico/);
    });
  });

  describe('cloneLiftingPlanForShift & buildLiftingCapaPayload', () => {
    it('clona maniobra conservando equipo y pesos pero limpiando firmas e id', () => {
      const orig = {
        id: 'LIFT-777',
        location: 'Muelle Carga 2',
        equipment: 'Hidrogrúa',
        loadWeight: '4500',
        equipmentCapacity: '8000',
        operatorSignature: 'data:image/png;base64,abc',
        supervisorSignature: 'data:image/png;base64,def',
      };
      const cloned = cloneLiftingPlanForShift(orig, '2026-06-01');
      expect(cloned.id).toBeUndefined();
      expect(cloned.date).toBe('2026-06-01');
      expect(cloned.equipment).toBe('Hidrogrúa');
      expect(cloned.operatorSignature).toBe('');
      expect(cloned.supervisorSignature).toBe('');
    });

    it('genera CAPA con detalle de porcentaje de carga y supervisor', () => {
      const capa = buildLiftingCapaPayload(
        {
          id: 'LIFT-88',
          location: 'Subestación Norte',
          equipment: 'Hidrogrúa 15T',
          loadWeight: '9000',
          equipmentCapacity: '10000',
          personnel: { supervisor: 'Ing. Roberto Salas' },
          checklist: { groundStable: true, areaIsolated: false },
        },
        'Energía Sur S.A.'
      );
      expect(capa.id).toMatch(/^capa-lift-/);
      expect(capa.priority).toBe('alta');
      expect(capa.companyName).toBe('Energía Sur S.A.');
      expect(capa.responsible).toBe('Ing. Roberto Salas');
      expect(capa.description).toMatch(/90%/);
    });
  });
});
