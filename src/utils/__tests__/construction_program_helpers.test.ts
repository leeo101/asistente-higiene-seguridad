import { describe, it, expect } from 'vitest';
import {
  getMinWeeklyHoursRes231,
  evaluateConstructionProgramCompliance,
  filterConstructionProgramsByCompany,
  buildConstructionCapaPayload,
} from '../constructionProgramHelpers';
import type { ConstructionProgramData } from '../../data/constructionSafetyData';

describe('constructionProgramHelpers', () => {
  it('calcula horas profesionales mínimas semanales según escala Res. SRT 231/96', () => {
    expect(getMinWeeklyHoursRes231(10)).toBe(3);
    expect(getMinWeeklyHoursRes231(35)).toBe(5);
    expect(getMinWeeklyHoursRes231(80)).toBe(10);
    expect(getMinWeeklyHoursRes231(120)).toBe(15);
    expect(getMinWeeklyHoursRes231(200)).toBe(30);
  });

  it('detecta déficit de horas y obra iniciada sin aprobación ART', () => {
    const ref = new Date(2026, 6, 15, 12, 0, 0);
    const prog = {
      id: 'prog_1',
      programNumber: 'OBRA-100',
      contractorName: 'Constructora Sur S.A.',
      siteAddress: 'Av. Mitre 1200',
      estimatedWorkers: 60,
      startDate: '2026-07-01',
      status: 'submitted_to_art',
      hygieneService: {
        professionalName: 'Ing. López',
        enrollmentNumber: 'MP-1234',
        weeklyVisitHours: 5,
        emergencyClinic: 'Clínica ART',
        emergencyPhone: '0800',
      },
    } as ConstructionProgramData;

    const ev = evaluateConstructionProgramCompliance(prog, ref);
    expect(ev.minRequiredHours).toBe(10);
    expect(ev.hoursDeficit).toBe(true);
    expect(ev.startedWithoutArtApproval).toBe(true);
    expect(ev.needsCapa).toBe(true);

    const capa = buildConstructionCapaPayload(prog, ref);
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-07-20');
    expect(capa.description).toContain('231/96');
    expect(capa.description).toContain('51/97');
  });

  it('filtra programas de obra por empresa activa respetando companyId', () => {
    const list = [
      { id: '1', companyId: 'c1', contractorName: 'Constructora A' },
      { id: '2', companyId: 'c2', contractorName: 'Constructora B' },
    ] as ConstructionProgramData[];
    const filtered = filterConstructionProgramsByCompany(list, { id: 'c1', name: 'Constructora A' });
    expect(filtered.map((p) => p.id)).toEqual(['1']);
  });
});
