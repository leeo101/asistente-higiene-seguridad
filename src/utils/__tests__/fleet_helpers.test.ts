import { describe, it, expect } from 'vitest';
import {
  evaluateFleetInspectionStatus,
  summarizeFleetHistory,
  cloneFleetInspectionForShift,
  buildFleetCapaPayload,
  formatFleetCsv,
} from '../fleetHelpers';

const SAMPLE_ITEMS = [
  { id: 'docs_vtv', category: 'Documentación', label: 'VTV / RTO Vigente' },
  { id: 'ext_tires', category: 'Exterior', label: 'Neumáticos >1.6mm' },
  { id: 'sec_extinguisher', category: 'Seguridad', label: 'Matafuegos vigentes' },
];

describe('fleetHelpers (Control de Flota y Transporte de Cargas)', () => {
  describe('evaluateFleetInspectionStatus', () => {
    it('retorna Apto cuando todos los ítems activos están ok o na', () => {
      const res = evaluateFleetInspectionStatus(
        { docs_vtv: 'ok', ext_tires: 'ok', sec_extinguisher: 'na' },
        SAMPLE_ITEMS
      );
      expect(res.status).toBe('Apto');
      expect(res.failCount).toBe(0);
      expect(res.okCount).toBe(2);
    });

    it('retorna No Apto e informa los ítems fallados cuando hay al menos un fail', () => {
      const res = evaluateFleetInspectionStatus(
        { docs_vtv: 'ok', ext_tires: 'fail', sec_extinguisher: 'fail' },
        SAMPLE_ITEMS
      );
      expect(res.status).toBe('No Apto');
      expect(res.failCount).toBe(2);
      expect(res.failedItems.map((f) => f.id)).toEqual(['ext_tires', 'sec_extinguisher']);
    });
  });

  describe('summarizeFleetHistory', () => {
    it('calcula total, aptas, noAptas y porcentaje de cumplimiento', () => {
      const summary = summarizeFleetHistory([
        { status: 'Apto' },
        { status: 'Apto' },
        { status: 'No Apto' },
        { status: 'Apto' },
      ]);
      expect(summary).toEqual({
        total: 4,
        aptas: 3,
        noAptas: 1,
        compliancePct: 75,
      });
    });
  });

  describe('cloneFleetInspectionForShift', () => {
    it('mantiene patente, chofer y código SGC pero limpia firmas, id y observaciones', () => {
      const orig = {
        id: 'FLEET-123',
        sgcCode: 'HH-PO 01-17',
        plate: 'AE 456 BC',
        driver: 'Juan Pérez',
        status: 'No Apto',
        observations: 'Neumático trasero bajo',
        driverSignature: 'data:image/png;base64,aaa',
        supervisorSignature: 'data:image/png;base64,bbb',
      };
      const cloned = cloneFleetInspectionForShift(orig, '2026-04-01', '07:30');
      expect(cloned.id).toBeUndefined();
      expect(cloned.plate).toBe('AE 456 BC');
      expect(cloned.driver).toBe('Juan Pérez');
      expect(cloned.date).toBe('2026-04-01');
      expect(cloned.time).toBe('07:30');
      expect(cloned.status).toBe('Apto');
      expect(cloned.observations).toBe('');
      expect(cloned.driverSignature).toBe('');
      expect(cloned.supervisorSignature).toBe('');
    });
  });

  describe('buildFleetCapaPayload & formatFleetCsv', () => {
    it('arma CAPA crítica con los ítems fallados de la unidad', () => {
      const capa = buildFleetCapaPayload(
        {
          id: 'FLEET-99',
          plate: 'AF 999 ZZ',
          vehicleType: 'Camión Cisterna',
          driver: 'Mario Gómez',
          sgcCode: 'HHPG-01-02',
          checklist: { docs_vtv: 'ok', ext_tires: 'fail', sec_extinguisher: 'fail' },
        },
        SAMPLE_ITEMS,
        'Transporte Patagónico S.A.'
      );
      expect(capa.id).toMatch(/^capa-fleet-/);
      expect(capa.priority).toBe('alta');
      expect(capa.companyName).toBe('Transporte Patagónico S.A.');
      expect(capa.description).toMatch(/AF 999 ZZ/);
      expect(capa.description).toMatch(/Neumáticos/);
    });

    it('genera CSV con BOM UTF-8, separador ; y escape de comillas', () => {
      const csv = formatFleetCsv([
        {
          date: '2026-04-01',
          time: '08:00',
          plate: 'AE 123 CD',
          driver: 'José "Pepe" Silva',
          status: 'Apto',
        },
      ]);
      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain(';');
      expect(csv).toContain('"José ""Pepe"" Silva"');
    });
  });
});
