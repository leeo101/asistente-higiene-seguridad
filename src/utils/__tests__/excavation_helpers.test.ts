import { describe, it, expect } from 'vitest';
import {
  formatExcavationDateAr,
  getShoringLabel,
  validateExcavationPermit,
  hasExcavationSafetyAlert,
  cloneExcavationPermitForNextDay,
  buildExcavationCapaPayload,
  formatExcavationCsv,
} from '../excavationHelpers';
import type { ExcavationPermitData } from '../../data/excavationData';

function makePermit(overrides: Partial<ExcavationPermitData> = {}): ExcavationPermitData {
  return {
    id: 'exc_1',
    permitNumber: 'EXC-100001',
    date: '2026-03-15',
    location: 'Traza Gas Sector Norte',
    projectOrSite: 'Planta Industrial Sur',
    depthMeters: 1.8,
    widthMeters: 1.0,
    lengthMeters: 12.0,
    soilType: 'B',
    slopeRatio: '1 : 1 (45°)',
    shoringType: 'trench_box',
    requiresShoring: true,
    checklist: {
      soilClassificationVerified: true,
      utilitiesLocated: true,
      spoilDistance1m: true,
      safeAccessLadders7m: true,
      machineryDistanceSafe: true,
      perimeterBarricades: true,
      atmosphereTested: true,
      waterControlInstalled: true,
    },
    operatorName: 'Carlos Ruiz',
    supervisorName: 'Ing. Martín Vega',
    competentPersonName: 'Lic. Ana Pérez',
    status: 'active',
    createdAt: '2026-03-15T10:00:00Z',
    ...overrides,
  };
}

describe('excavationHelpers (Dec. 911/96 Cap. 10 & Res. SRT 550/11)', () => {
  describe('formatExcavationDateAr & getShoringLabel', () => {
    it('formatea YYYY-MM-DD a DD/MM/YYYY sin desfase UTC-3', () => {
      expect(formatExcavationDateAr('2026-03-15')).toBe('15/03/2026');
      expect(formatExcavationDateAr('2026-01-01')).toBe('01/01/2026');
    });

    it('traduce códigos de entibado a etiquetas legibles en español', () => {
      expect(getShoringLabel('trench_box')).toMatch(/Caja Metálica Blindada/);
      expect(getShoringLabel('sloped_only')).toMatch(/Talud Inclinado/);
      expect(getShoringLabel('none')).toMatch(/Sin Entibado/);
    });
  });

  describe('validateExcavationPermit', () => {
    it('bloquea excavaciones > 1.20m sin entibado/talud (Art. 142) y sin sondeo de interferencias (Art. 140)', () => {
      const noShoring = validateExcavationPermit({
        depthMeters: 1.8,
        shoringType: 'none',
        checklist: { utilitiesLocated: true },
      });
      expect(noShoring.valid).toBe(false);
      expect(noShoring.errors[0]).toMatch(/1,20 m/);

      const noUtilities = validateExcavationPermit({
        depthMeters: 1.0,
        shoringType: 'none',
        checklist: { utilitiesLocated: false },
      });
      expect(noUtilities.valid).toBe(false);
      expect(noUtilities.errors[0]).toMatch(/Art\. 140/);
    });

    it('aprueba excavación válida y emite advertencias si faltan controles no bloqueantes', () => {
      const res = validateExcavationPermit({
        depthMeters: 1.6,
        shoringType: 'trench_box',
        checklist: {
          utilitiesLocated: true,
          soilClassificationVerified: true,
          perimeterBarricades: true,
          atmosphereTested: false,
        },
      });
      expect(res.valid).toBe(true);
      expect(res.warnings[0]).toMatch(/Art\. 150/);
    });
  });

  describe('hasExcavationSafetyAlert & buildExcavationCapaPayload', () => {
    it('detecta alerta en permiso suspendido o con control crítico incumplido y arma CAPA', () => {
      const clean = makePermit();
      expect(hasExcavationSafetyAlert(clean)).toBe(false);

      const suspended = makePermit({ status: 'suspended' });
      expect(hasExcavationSafetyAlert(suspended)).toBe(true);

      const missingBarricade = makePermit({
        checklist: { ...clean.checklist, perimeterBarricades: false },
      });
      expect(hasExcavationSafetyAlert(missingBarricade)).toBe(true);

      const capa = buildExcavationCapaPayload(missingBarricade, 'Constructora Sur S.A.');
      expect(capa.id).toMatch(/^capa-exc-/);
      expect(capa.priority).toBe('alta');
      expect(capa.companyName).toBe('Constructora Sur S.A.');
      expect(capa.description).toMatch(/Art\. 145/);
    });
  });

  describe('cloneExcavationPermitForNextDay & formatExcavationCsv', () => {
    it('clona para nueva jornada reseteando firmas y controles diarios', () => {
      const orig = makePermit({
        status: 'completed',
        operatorSignature: 'data:image/png;base64,abc',
        supervisorSignature: 'data:image/png;base64,def',
      });
      const cloned = cloneExcavationPermitForNextDay(orig, '2026-03-16');
      expect(cloned.id).toBeUndefined();
      expect(cloned.date).toBe('2026-03-16');
      expect(cloned.status).toBe('active');
      expect(cloned.operatorSignature).toBeUndefined();
      expect(cloned.checklist?.utilitiesLocated).toBe(true);
      expect(cloned.checklist?.perimeterBarricades).toBe(false);
    });

    it('genera CSV con BOM UTF-8, separador ; y etiquetas legibles', () => {
      const csv = formatExcavationCsv([makePermit({ location: 'Sector "B" Norte' })]);
      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain(';');
      expect(csv).toContain('"Sector ""B"" Norte"');
      expect(csv).toContain('Caja Metálica Blindada');
    });
  });
});
