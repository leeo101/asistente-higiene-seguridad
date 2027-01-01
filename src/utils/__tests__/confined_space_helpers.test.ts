import { describe, it, expect } from 'vitest';
import {
  evaluateConfinedAtmosphereSafety,
  evaluateStratifiedAtmosphere,
  validateConfinedPermitForEmission,
  canAuthorizeConfinedPermit,
  cloneConfinedPermitForShift,
  buildConfinedSpaceCapaPayload,
  generateSequentialPtsecCode,
  buildPtsecPdfFileName,
} from '../confinedSpaceHelpers';

describe('confinedSpaceHelpers (Res. SRT 953/10 & Res. 295/03)', () => {
  describe('evaluateConfinedAtmosphereSafety', () => {
    it('retorna pending y NO apto si no se cargaron lecturas reales', () => {
      const res = evaluateConfinedAtmosphereSafety({ o2: '', lel: '', h2s: '', co: '' });
      expect(res.status).toBe('pending');
      expect(res.isSafeToEnter).toBe(false);
    });

    it('retorna safe para atmósfera normal respirable', () => {
      const res = evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 0, h2s: 0, co: 0 });
      expect(res.status).toBe('safe');
      expect(res.isSafeToEnter).toBe(true);
      expect(res.reasons).toHaveLength(0);
    });

    it('exige 0% LEL cuando hay trabajo en caliente dentro del recinto', () => {
      const res = evaluateConfinedAtmosphereSafety({ o2: 20.9, lel: 1, h2s: 0, co: 0 }, { hotWorkInside: true });
      expect(res.status).toBe('danger');
      expect(res.isSafeToEnter).toBe(false);
      expect(res.reasons[0]).toMatch(/0% LEL/);
    });

    it('detecta peligro por hipoxia (O2 < 19.5%) y por enriquecimiento (O2 > 23.5%)', () => {
      const low = evaluateConfinedAtmosphereSafety({ oxygen: 18.9, lel: 0, h2s: 0, co: 0 });
      expect(low.status).toBe('danger');
      expect(low.isSafeToEnter).toBe(false);

      const high = evaluateConfinedAtmosphereSafety({ oxygen: 24.1, lel: 0, h2s: 0, co: 0 });
      expect(high.status).toBe('danger');
      expect(high.isSafeToEnter).toBe(false);
    });

    it('detecta peligro por LEL > 10%, H2S > 10 ppm o CO > 25 ppm (CMP Res. 295/03)', () => {
      expect(evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 12, h2s: 0, co: 0 }).status).toBe('danger');
      expect(evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 0, h2s: 11, co: 0 }).status).toBe('danger');
      expect(evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 0, h2s: 0, co: 26 }).status).toBe('danger');
    });
  });

  describe('evaluateStratifiedAtmosphere & validateConfinedPermitForEmission', () => {
    it('exige los 3 estratos completos y bloquea emisión si faltan campos obligatorios', () => {
      const emptyPermit = {
        companyName: '',
        spaceName: '',
        location: '',
        gasStrata: {
          techo: { o2: '', lel: '', co: '', h2s: '' },
          medio: { o2: '', lel: '', co: '', h2s: '' },
          piso: { o2: '', lel: '', co: '', h2s: '' },
        },
        instrument: { bumpTestVerified: false },
        team: { entrants: [], attendant: '', supervisor: '' },
      };
      const evalRes = evaluateStratifiedAtmosphere(emptyPermit);
      expect(evalRes.status).toBe('pending');
      expect(evalRes.isSafeToEnter).toBe(false);

      const missing = validateConfinedPermitForEmission(emptyPermit);
      expect(missing.length).toBeGreaterThanOrEqual(7);
    });

    it('aprueba cuando los 3 estratos son seguros y están todos los roles y Bump Test', () => {
      const okStratum = { o2: '20.9', lel: '0', co: '0', h2s: '0', time: '08:00' };
      const validPermit = {
        companyName: 'Acero Sur S.A.',
        spaceName: 'Tanque T-01',
        location: 'Sector Norte',
        gasStrata: { techo: okStratum, medio: okStratum, piso: okStratum },
        instrument: { bumpTestVerified: true },
        team: { entrants: ['Juan Pérez'], attendant: 'Carlos Vigía', supervisor: 'Ing. Gómez' },
      };
      expect(evaluateStratifiedAtmosphere(validPermit).isSafeToEnter).toBe(true);
      expect(validateConfinedPermitForEmission(validPermit)).toHaveLength(0);
    });
  });

  describe('canAuthorizeConfinedPermit & cloneConfinedPermitForShift', () => {
    it('bloquea la autorización si gasMonitoring inicial está en peligro', () => {
      const check = canAuthorizeConfinedPermit({
        id: 'CS-1',
        spaceName: 'Cisterna 1',
        gasMonitoring: { o2: '18.2', lel: '0', co: '0', h2s: '0' },
      });
      expect(check.allowed).toBe(false);
    });

    it('clona limpiando mediciones, firmas y checklists LOTO/Rescate/Ventilación', () => {
      const original = {
        id: 'CS-999',
        status: 'completed',
        companyName: 'Acero Sur S.A.',
        spaceName: 'Reactor R-02',
        isolation: { valvesClosedAndLocked: true },
        rescue: { tripodAndWinchAvailable: true },
        instrument: { brand: 'MSA', bumpTestVerified: true },
        team: { entrants: ['Juan Pérez'], attendant: 'Carlos Vigía', supervisor: 'Ing. Gómez', rescue: 'Brigada' },
      };
      const cloned = cloneConfinedPermitForShift(original, '2027-01-01T07:30:00Z');
      expect(cloned.isolation.valvesClosedAndLocked).toBe(false);
      expect(cloned.rescue.tripodAndWinchAvailable).toBe(false);
      expect(cloned.instrument.bumpTestVerified).toBe(false);
      expect(cloned.gasStrata.techo.o2).toBe('');
    });
  });

  describe('códigos, CAPA y nombres de archivo PTSEC', () => {
    it('genera código secuencial limpio y nombre de archivo descriptivo', () => {
      const code = generateSequentialPtsecCode([{ permitCode: 'EC-2027-001' }, { permitCode: 'EC-2027-002' }]);
      expect(code).toMatch(/^EC-\d{4}-003$/);

      const fileName = buildPtsecPdfFileName({
        permitCode: 'EC-2027-003',
        spaceName: 'Cisterna Principal',
        createdAt: '2027-01-01T10:00:00Z',
      });
      expect(fileName).toBe('PTSEC_EC-2027-003_Cisterna_Principal_01-01-2027.pdf');
    });

    it('genera CAPA crítica ante desvío atmosférico', () => {
      const capa = buildConfinedSpaceCapaPayload(
        { id: 'CS-77', spaceName: 'Cámara Cloacal 3', location: 'Planta Tratamiento', team: { supervisor: 'Ing. Laura Díaz' } },
        { oxygen: 20.9, lel: 0, h2s: 18, co: 0 },
        'Aguas del Sur S.A.'
      );
      expect(capa.priority).toBe('alta');
      expect(capa.companyName).toBe('Aguas del Sur S.A.');
    });
  });
});
