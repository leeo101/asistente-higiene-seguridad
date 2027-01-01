import { describe, it, expect } from 'vitest';
import {
  evaluateFleetInspectionStatus,
  validateFleetInspectionForEmission,
  summarizeFleetHistory,
  cloneFleetInspectionForShift,
  buildFleetCapaPayload,
  formatFleetCsv,
  formatFleetArgDate,
  generateSequentialFleetCode,
  buildFleetPdfFileName,
} from '../fleetHelpers';

const SAMPLE_ITEMS = [
  { id: 'docs_vtv', category: 'Documentación', label: 'VTV / RTO Vigente' },
  { id: 'ext_tires', category: 'Exterior', label: 'Neumáticos >1.6mm' },
  { id: 'sec_extinguisher', category: 'Seguridad', label: 'Matafuegos vigentes' },
];

describe('fleetHelpers (Control de Flota y Transporte de Cargas)', () => {
  describe('evaluateFleetInspectionStatus', () => {
    it('retorna Pendiente si hay ítems sin responder (no asume ok por defecto)', () => {
      const res = evaluateFleetInspectionStatus({ docs_vtv: 'ok' }, SAMPLE_ITEMS);
      expect(res.status).toBe('Pendiente');
      expect(res.pendingCount).toBe(2);
      expect(res.okCount).toBe(1);
    });

    it('retorna Apto cuando todos los ítems activos están ok o na', () => {
      const res = evaluateFleetInspectionStatus(
        { docs_vtv: 'ok', ext_tires: 'ok', sec_extinguisher: 'na' },
        SAMPLE_ITEMS
      );
      expect(res.status).toBe('Apto');
      expect(res.failCount).toBe(0);
      expect(res.pendingCount).toBe(0);
      expect(res.okCount).toBe(2);
      expect(res.naCount).toBe(1);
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

  describe('validateFleetInspectionForEmission', () => {
    it('bloquea emisión si faltan empresa, patente, conductor, km o ítems pendientes', () => {
      const res = validateFleetInspectionForEmission(
        { companyName: '', plate: '', driver: '', mileage: '', checklist: {} },
        SAMPLE_ITEMS
      );
      expect(res.valid).toBe(false);
      expect(res.errors.length).toBeGreaterThanOrEqual(5);
    });

    it('aprueba emisión cuando todos los campos obligatorios e ítems están completos', () => {
      const res = validateFleetInspectionForEmission(
        {
          companyName: 'Transporte Sur S.A.',
          plate: 'AF 412 KK',
          driver: 'Juan Pérez',
          mileage: '120500',
          checklist: { docs_vtv: 'ok', ext_tires: 'ok', sec_extinguisher: 'ok' },
        },
        SAMPLE_ITEMS
      );
      expect(res.valid).toBe(true);
      expect(res.evalResult.status).toBe('Apto');
    });
  });

  describe('summarizeFleetHistory', () => {
    it('retorna compliancePct null cuando no hay inspecciones (evita mostrar 100%)', () => {
      expect(summarizeFleetHistory([])).toEqual({
        total: 0,
        aptas: 0,
        noAptas: 0,
        compliancePct: null,
      });
    });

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

  describe('formatFleetArgDate, generateSequentialFleetCode & buildFleetPdfFileName', () => {
    it('formatea fechas DD/MM/AAAA, genera código correlativo y arma nombre de PDF', () => {
      expect(formatFleetArgDate('2027-01-01')).toBe('01/01/2027');
      expect(generateSequentialFleetCode([{ inspectionCode: 'FLT-2027-004' }])).toMatch(/^FLT-\d{4}-005$/);
      expect(buildFleetPdfFileName({ plate: 'AF 412 KK', date: '2027-01-01' })).toBe(
        'Checklist_Flota_AF_412_KK_01-01-2027'
      );
    });
  });

  describe('cloneFleetInspectionForShift', () => {
    it('mantiene patente, chofer y código SGC pero reinicia checklist, optCard, firmas y observaciones', () => {
      const orig = {
        id: 'FLT-2027-001',
        sgcCode: 'HH-PO 01-17',
        plate: 'AE 456 BC',
        driver: 'Juan Pérez',
        status: 'No Apto',
        optCard: 'si',
        checklist: { docs_vtv: 'ok' },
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
      expect(cloned.status).toBe('Pendiente');
      expect(cloned.checklist).toEqual({});
      expect(cloned.optCard).toBe('');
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

    it('genera CSV UTF-8 con fechas DD/MM/AAAA y separador ;', () => {
      const csv = formatFleetCsv([
        {
          date: '2027-01-01',
          time: '08:00',
          sgcCode: 'HH-PO 01-17',
          sgcRevision: '04',
          companyName: 'Transporte Sur',
          plate: 'AF 412 KK',
          driver: 'Juan Pérez',
          optCard: 'si',
          status: 'Apto',
        },
      ]);
      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain('"01/01/2027"');
      expect(csv).toContain('"Sí"');
    });
  });
});
