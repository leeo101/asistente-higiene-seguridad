import { describe, it, expect } from 'vitest';
import {
  filterAccidentsByCompany,
  summarizeAccidents,
  getAccidentRootCause,
  buildAccidentCapaPayload,
  buildAccidentCsvRows,
} from '../accidentHelpers';

describe('accidentHelpers', () => {
  const sampleRecords = [
    {
      id: 'acc-1',
      companyId: 'c1',
      empresa: 'Planta Norte S.A.',
      fecha: '2026-05-10',
      ubicacion: 'Taller Mecanizado',
      gravedad: 'Grave',
      victimaNombre: 'Carlos Gómez',
      lesion: 'Fractura de muñeca',
      diasIltEstimados: '30',
      hhtTotal: '100000',
      dotacionExpuesta: '40',
      porques: ['Tropezó', 'Falta baranda', 'Ausencia de inspección previa'],
      medidas: [
        {
          accion: 'Instalar baranda perimetral',
          jerarquia: 'ingenieria',
          responsable: 'Jefe Mantenimiento',
          fechaLimite: '2026-05-15',
        },
      ],
    },
    {
      id: 'acc-2',
      companyId: 'c2',
      empresa: 'Logística Sur',
      fecha: '2026-05-12',
      ubicacion: 'Depósito',
      gravedad: 'Leve',
      victimaNombre: 'Juan Pérez',
      diasIltEstimados: '0',
    },
  ];

  it('filters accidents by active company id or name', () => {
    const filtered = filterAccidentsByCompany(sampleRecords, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('acc-1');
  });

  it('summarizes severity counts and total lost days', () => {
    const summary = summarizeAccidents(sampleRecords);
    expect(summary).toEqual({
      total: 2,
      leve: 1,
      moderado: 0,
      graveMortal: 1,
      totalLostDays: 30,
    });
  });

  it('extracts root cause from last non-empty 5-why entry', () => {
    expect(getAccidentRootCause(sampleRecords[0])).toBe('Ausencia de inspección previa');
    expect(getAccidentRootCause({ porques: ['', ''], problemaCentral: 'Caída' })).toBe('Caída');
  });

  it('builds a populated CAPA payload with root cause, corrective actions, company, and priority', () => {
    const capa = buildAccidentCapaPayload(sampleRecords[0], 'Planta Norte S.A.', 'Ing. Ruiz');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.companyName).toBe('Planta Norte S.A.');
    expect(capa.rootCauseAnalysis).toBe('Ausencia de inspección previa');
    expect(capa.responsible).toBe('Jefe Mantenimiento');
    expect(capa.dueDate).toBe('2026-05-15');
    expect(capa.correctiveActions).toHaveLength(1);
    expect(capa.status).toBe('abierta');
  });

  it('builds CSV rows with calculated IF, IG, II rates and root cause', () => {
    const rows = buildAccidentCsvRows(sampleRecords);
    expect(rows).toHaveLength(2);
    expect(rows[0].indiceFrecuencia).toBeGreaterThan(0);
    expect(rows[0].causaRaiz).toBe('Ausencia de inspección previa');
    expect(rows[1].indiceFrecuencia).toBe(0);
  });
});
