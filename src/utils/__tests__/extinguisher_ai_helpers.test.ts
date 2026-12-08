import { describe, it, expect } from 'vitest';
import {
  formatExtDateAr,
  normalizeExtinguisherStatus,
  evaluateExtinguisherAiAptitude,
  buildExtinguisherAiCapaPayload,
} from '../extinguisherAiHelpers';

describe('extinguisherAiHelpers (IRAM 3517-2 / Dec. 351/79 Cap. 18)', () => {
  describe('formatExtDateAr & normalizeExtinguisherStatus', () => {
    it('formatea fechas YYYY-MM-DD a DD/MM/YYYY sin desfase UTC-3', () => {
      expect(formatExtDateAr('2026-08-20')).toBe('20/08/2026');
      expect(formatExtDateAr('')).toBe('S/D');
    });

    it('normaliza estados vigentes, por vencer y vencidos', () => {
      expect(normalizeExtinguisherStatus({ status: 'vencido' })).toBe('vencido');
      expect(normalizeExtinguisherStatus({ expirationStatus: 'por_vencer' })).toBe('por_vencer');
      expect(normalizeExtinguisherStatus({ status: 'vigente' })).toBe('vigente');
    });
  });

  describe('evaluateExtinguisherAiAptitude', () => {
    it('evalúa un extintor en condiciones óptimas como APTO / BAJO (100%)', () => {
      const res = evaluateExtinguisherAiAptitude({
        type: 'ABC',
        status: 'vigente',
        manometerStatus: 'zona_verde',
        sealStatus: 'intacto',
        pinStatus: 'presente',
        hoseStatus: 'bueno',
        cylinderStatus: 'optimo',
        signageStatus: 'conforme',
        accessStatus: 'libre',
      });
      expect(res.isOperational).toBe(true);
      expect(res.compliancePct).toBe(100);
      expect(res.riskLevel).toBe('BAJO');
      expect(res.deficiencies).toHaveLength(0);
    });

    it('marca como NO APTO / CRÍTICO un extintor con manómetro descargado aunque el marbete figure vigente', () => {
      const res = evaluateExtinguisherAiAptitude({
        type: 'ABC',
        status: 'vigente',
        manometerStatus: 'descargado',
        sealStatus: 'intacto',
        pinStatus: 'presente',
        hoseStatus: 'bueno',
      });
      expect(res.isOperational).toBe(false);
      expect(res.riskLevel).toBe('CRÍTICO');
      expect(res.deadline).toMatch(/24 hs/);
      expect(res.deficiencies[0]).toMatch(/descargado/i);
    });

    it('evalúa CO2 sin manómetro como operativo si la carga y componentes están bien', () => {
      const res = evaluateExtinguisherAiAptitude({
        type: 'CO2',
        status: 'vigente',
        manometerStatus: 'no_aplica',
      });
      expect(res.isManometerOk).toBe(true);
      expect(res.isOperational).toBe(true);
    });

    it('marca como MEDIO cuando es operativo pero falta chapa baliza o acceso obstruido', () => {
      const res = evaluateExtinguisherAiAptitude({
        type: 'ABC',
        status: 'vigente',
        manometerStatus: 'zona_verde',
        signageStatus: 'faltante',
        accessStatus: 'obstruido',
      });
      expect(res.isOperational).toBe(true);
      expect(res.riskLevel).toBe('MEDIO');
      expect(res.deficiencies).toHaveLength(2);
      expect(res.compliancePct).toBe(75);
    });
  });

  describe('buildExtinguisherAiCapaPayload', () => {
    it('arma una CAPA de prioridad alta con desvíos y acción inmediata', () => {
      const capa = buildExtinguisherAiCapaPayload(
        {
          id: '1700001',
          extinguisherNumber: 'EXT-014',
          type: 'ABC',
          status: 'vencido',
          manometerStatus: 'descargado',
          location: 'Depósito Químicos',
          nextCheck: '2025-11-10',
        },
        'Industrias Delta S.A.'
      );
      expect(capa.id).toMatch(/^capa-extai-/);
      expect(capa.priority).toBe('alta');
      expect(capa.severity).toBe('critica');
      expect(capa.companyName).toBe('Industrias Delta S.A.');
      expect(capa.description).toMatch(/EXT-014/);
      expect(capa.description).toMatch(/descargado/i);
    });
  });
});
