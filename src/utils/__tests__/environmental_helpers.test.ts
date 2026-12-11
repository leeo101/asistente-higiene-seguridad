import { describe, it, expect } from 'vitest';
import {
  evaluateEnvironmentalStatus,
  formatLocalDateAr,
  filterEnvByCompany,
  buildEnvMeasurementCapaPayload,
  buildEnvIncidentCapaPayload,
} from '../environmentalHelpers';

describe('environmentalHelpers', () => {
  it('no marca crítico por presión atmosférica (1013 hPa) o temperatura cuando el contaminante está normal', () => {
    const status = evaluateEnvironmentalStatus(
      { temp: '24', humidity: '55', pressure: '1013', pm25: '12', co2: '420' },
      '25 µg/m³'
    );
    expect(status).toBe('normal');

    const exceeded = evaluateEnvironmentalStatus(
      { temp: '24', pressure: '1013', pm25: '32' },
      '25 µg/m³'
    );
    expect(exceeded).toBe('critical');

    const badPh = evaluateEnvironmentalStatus({ ph: '4.5', pressure: '1013' });
    expect(badPh).toBe('critical');
  });

  it('formatea fechas ISO YYYY-MM-DD sin desfase de día por UTC', () => {
    const formatted = formatLocalDateAr('2026-07-15');
    expect(formatted).toContain('15');
    expect(formatted).toContain('2026');
  });

  it('filtra registros ambientales por empresa activa respetando companyId', () => {
    const items = [
      { id: '1', companyId: 'c1', companyName: 'Planta Norte' },
      { id: '2', companyId: 'c2', companyName: 'Planta Sur' },
      { id: '3', stationName: 'Legacy sin empresa' },
    ];
    const filtered = filterEnvByCompany(items, { id: 'c1', name: 'Planta Norte' });
    expect(filtered.map((i) => i.id)).toEqual(['1', '3']);
  });

  it('construye payloads CAPA consistentes para mediciones e incidentes ambientales', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const mCapa = buildEnvMeasurementCapaPayload(
      { id: 'ENV-1', stationName: 'Chimenea 2', location: 'Nave B', regulatoryLimit: '25 µg/m³' },
      'Planta Norte',
      ref
    );
    expect(mCapa.status).toBe('abierta');
    expect(mCapa.dueDate).toBe('2026-07-22');
    expect(mCapa.companyName).toBe('Planta Norte');

    const iCapa = buildEnvIncidentCapaPayload(
      { id: 'E-INC-1', type: 'Derrame / Fuga', severity: 'Grave', location: 'Depósito' },
      'Planta Norte',
      ref
    );
    expect(iCapa.severity).toBe('critica');
    expect(iCapa.sourceId).toBe('E-INC-1');
  });
});
