import { describe, it, expect } from 'vitest';
import {
  validateForkliftDriverEligibility,
  validateForkliftVehicleReadiness
} from '../../data/forkliftSrt960Data';

describe('Autoelevadores — Validadores Res. SRT 960/15 (Art. 4 y Art. 6)', () => {
  const refDate = new Date('2026-12-10T12:00:00');

  it('aprueba conductor habilitado con >= 10 hs, credencial y apto médico vigentes', () => {
    const res = validateForkliftDriverEligibility(
      {
        status: 'habilitado',
        courseHours: 10,
        expiryDate: '2027-06-01',
        medicalFitStatus: 'apto',
        medicalFitExpiry: '2027-06-01'
      },
      refDate
    );
    expect(res.eligible).toBe(true);
    expect(res.computedStatus).toBe('habilitado');
    expect(res.reasons).toHaveLength(0);
  });

  it('bloquea conductor con capacitación menor a 10 hs o aptitud NO APTO o credencial vencida', () => {
    const lowHours = validateForkliftDriverEligibility(
      {
        status: 'habilitado',
        courseHours: 6,
        expiryDate: '2027-06-01',
        medicalFitStatus: 'apto',
        medicalFitExpiry: '2027-06-01'
      },
      refDate
    );
    expect(lowHours.eligible).toBe(false);
    expect(lowHours.computedStatus).toBe('vencido');

    const noApto = validateForkliftDriverEligibility(
      {
        status: 'habilitado',
        courseHours: 12,
        expiryDate: '2027-06-01',
        medicalFitStatus: 'no_apto',
        medicalFitExpiry: '2027-06-01'
      },
      refDate
    );
    expect(noApto.eligible).toBe(false);
    expect(noApto.computedStatus).toBe('suspendido');

    const expired = validateForkliftDriverEligibility(
      {
        status: 'habilitado',
        courseHours: 10,
        expiryDate: '2026-11-01',
        medicalFitStatus: 'apto',
        medicalFitExpiry: '2027-01-01'
      },
      refDate
    );
    expect(expired.eligible).toBe(false);
    expect(expired.computedStatus).toBe('vencido');
  });

  it('detecta equipo fuera de servicio, service vencido por horómetro y matafuego vencido', () => {
    const badVeh = validateForkliftVehicleReadiness(
      {
        status: 'fuera_de_servicio',
        currentHours: 1550,
        nextServiceHours: 1500,
        fireExtinguisherNumber: 'EXT-01',
        fireExtinguisherExpiry: '2026-10-01'
      },
      refDate
    );
    expect(badVeh.ready).toBe(false);
    expect(badVeh.blocked).toBe(true);
    expect(badVeh.serviceOverdue).toBe(true);
    expect(badVeh.hoursOverdue).toBe(50);
    expect(badVeh.extinguisherExpired).toBe(true);
    expect(badVeh.alerts.length).toBe(3);

    const okVeh = validateForkliftVehicleReadiness(
      {
        status: 'operativo',
        currentHours: 1200,
        nextServiceHours: 1500,
        fireExtinguisherNumber: 'EXT-01',
        fireExtinguisherExpiry: '2027-05-01'
      },
      refDate
    );
    expect(okVeh.ready).toBe(true);
    expect(okVeh.alerts).toHaveLength(0);
  });
});
