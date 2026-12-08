import { describe, it, expect } from 'vitest';
import {
  evaluateConfinedAtmosphereSafety,
  canAuthorizeConfinedPermit,
  cloneConfinedPermitForShift,
  buildConfinedSpaceCapaPayload,
} from '../confinedSpaceHelpers';

describe('confinedSpaceHelpers (Res. SRT 953/10 & Res. 295/03)', () => {
  describe('evaluateConfinedAtmosphereSafety', () => {
    it('retorna safe para atmósfera normal respirable', () => {
      const res = evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 0, h2s: 0, co: 0 });
      expect(res.status).toBe('safe');
      expect(res.isSafeToEnter).toBe(true);
      expect(res.reasons).toHaveLength(0);
    });

    it('soporta formato string con clave o2 del formulario (gasMonitoring)', () => {
      const res = evaluateConfinedAtmosphereSafety({ o2: '20.8', lel: '0', h2s: '0', co: '0' });
      expect(res.status).toBe('safe');
      expect(res.isSafeToEnter).toBe(true);
    });

    it('detecta peligro por hipoxia (O2 < 19.5%) y por enriquecimiento (O2 > 23.5%)', () => {
      const low = evaluateConfinedAtmosphereSafety({ oxygen: 18.9, lel: 0, h2s: 0, co: 0 });
      expect(low.status).toBe('danger');
      expect(low.isSafeToEnter).toBe(false);
      expect(low.reasons[0]).toMatch(/O₂ bajo/);

      const high = evaluateConfinedAtmosphereSafety({ oxygen: 24.1, lel: 0, h2s: 0, co: 0 });
      expect(high.status).toBe('danger');
      expect(high.isSafeToEnter).toBe(false);
      expect(high.reasons[0]).toMatch(/O₂ enriquecido/);
    });

    it('detecta peligro por LEL > 10%, H2S > 10 ppm o CO > 25 ppm (CMP Res. 295/03)', () => {
      expect(evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 12, h2s: 0, co: 0 }).status).toBe('danger');
      expect(evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 0, h2s: 11, co: 0 }).status).toBe('danger');
      expect(evaluateConfinedAtmosphereSafety({ oxygen: 20.9, lel: 0, h2s: 0, co: 26 }).status).toBe('danger');
    });

    it('detecta warning cuando hay trazas por debajo del límite peligroso', () => {
      const res = evaluateConfinedAtmosphereSafety({ oxygen: 20.1, lel: 2, h2s: 0, co: 5 });
      expect(res.status).toBe('warning');
      expect(res.isSafeToEnter).toBe(true);
      expect(res.reasons.length).toBeGreaterThan(0);
    });
  });

  describe('canAuthorizeConfinedPermit', () => {
    it('bloquea la autorización si gasMonitoring inicial está en peligro', () => {
      const check = canAuthorizeConfinedPermit({
        id: 'CS-1',
        spaceName: 'Cisterna 1',
        gasMonitoring: { o2: '18.2', lel: '0', co: '0', h2s: '0' },
      });
      expect(check.allowed).toBe(false);
      expect(check.reason).toMatch(/953\/10/);
    });

    it('bloquea la autorización si la última lectura atmosférica es peligrosa', () => {
      const check = canAuthorizeConfinedPermit({
        id: 'CS-2',
        spaceName: 'Pozo de Bombeo',
        gasMonitoring: { o2: '20.9', lel: '0', co: '0', h2s: '0' },
        atmosphericReadings: [
          { oxygen: 20.9, lel: 0, h2s: 0, co: 0, status: 'safe' },
          { oxygen: 20.9, lel: 15, h2s: 0, co: 0, status: 'danger' },
        ],
      });
      expect(check.allowed).toBe(false);
      expect(check.reason).toMatch(/LEL crítico/);
    });

    it('bloquea la autorización si isSafeToEnter es false explícitamente', () => {
      const check = canAuthorizeConfinedPermit({
        id: 'CS-3',
        spaceName: 'Silo Norte',
        isSafeToEnter: false,
      });
      expect(check.allowed).toBe(false);
    });

    it('permite la autorización cuando todos los parámetros son seguros', () => {
      const check = canAuthorizeConfinedPermit({
        id: 'CS-4',
        spaceName: 'Tanque Agua',
        isSafeToEnter: true,
        gasMonitoring: { o2: '20.9', lel: '0', co: '0', h2s: '0' },
        atmosphericReadings: [{ oxygen: 20.9, lel: 0, h2s: 0, co: 0, status: 'safe' }],
      });
      expect(check.allowed).toBe(true);
    });
  });

  describe('cloneConfinedPermitForShift', () => {
    it('conserva recinto, peligros y equipo, pero resetea id, estado, firmas y mediciones', () => {
      const original = {
        id: 'CS-999',
        status: 'completed',
        companyName: 'Acero Sur S.A.',
        spaceName: 'Reactor R-02',
        spaceType: 'vessel',
        hazards: ['atmospheric', 'thermal'],
        team: { entrants: ['Juan Pérez'], attendant: 'Carlos Vigía', supervisor: 'Ing. Gómez', rescue: 'Brigada' },
        gasMonitoring: { o2: '20.9', lel: '0', co: '0', h2s: '0', time: '08:00', stratum: 'piso' },
        atmosphericReadings: [{ oxygen: 20.9, lel: 0, h2s: 0, co: 0, status: 'safe' }],
        operatorSignature: 'data:image/png;base64,abc',
        supervisorSignature: 'data:image/png;base64,def',
        validFrom: '2026-01-01T08:00:00Z',
        validUntil: '2026-01-01T16:00:00Z',
        isSafeToEnter: true,
      };

      const cloned = cloneConfinedPermitForShift(original, '2026-01-02T07:30:00Z');
      expect(cloned.id).toBe('');
      expect(cloned.status).toBe('pending');
      expect(cloned.createdAt).toBe('2026-01-02T07:30:00Z');
      expect(cloned.spaceName).toBe('Reactor R-02');
      expect(cloned.companyName).toBe('Acero Sur S.A.');
      expect(cloned.hazards).toEqual(['atmospheric', 'thermal']);
      expect(cloned.team.attendant).toBe('Carlos Vigía');
      expect(cloned.atmosphericReadings).toEqual([]);
      expect(cloned.gasMonitoring.o2).toBe('');
      expect(cloned.gasMonitoring.stratum).toBe('piso');
      expect(cloned.operatorSignature).toBe('');
      expect(cloned.supervisorSignature).toBe('');
      expect(cloned.validFrom).toBeUndefined();
      expect(cloned.validUntil).toBeUndefined();
    });
  });

  describe('buildConfinedSpaceCapaPayload', () => {
    it('genera una CAPA crítica con los motivos del desvío atmosférico', () => {
      const capa = buildConfinedSpaceCapaPayload(
        {
          id: 'CS-77',
          spaceName: 'Cámara Cloacal 3',
          location: 'Planta Tratamiento',
          team: { supervisor: 'Ing. Laura Díaz' },
        },
        { oxygen: 20.9, lel: 0, h2s: 18, co: 0 },
        'Aguas del Sur S.A.'
      );

      expect(capa.id).toMatch(/^capa-cs-/);
      expect(capa.priority).toBe('alta');
      expect(capa.status).toBe('abierta');
      expect(capa.companyName).toBe('Aguas del Sur S.A.');
      expect(capa.responsible).toBe('Ing. Laura Díaz');
      expect(capa.description).toMatch(/H₂S tóxico/);
    });
  });
});
