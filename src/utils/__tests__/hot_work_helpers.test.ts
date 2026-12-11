import { describe, it, expect } from 'vitest';
import {
  evaluateHotWorkCompliance,
  filterHotWorkByCompany,
  buildHotWorkCapaPayload,
} from '../hotWorkHelpers';
import type { HotWorkPermitData } from '../../data/hotWorkData';

function makePermit(overrides: Partial<HotWorkPermitData> = {}): HotWorkPermitData {
  return {
    id: 'hw_1',
    companyId: 'comp-a',
    permitNumber: 'HOT-100001',
    date: '2026-06-15',
    startTime: '08:00',
    endTime: '17:00',
    location: 'Planta Sur',
    area: 'Taller Mantenimiento',
    activityType: 'smaw',
    description: 'Soldadura de soporte metálico',
    operatorName: 'Juan Pérez',
    supervisorName: 'Ing. Gómez',
    fireWatchName: 'Pedro Ruiz',
    fireWatchPostCheckTime: 60,
    gasMeasurement: {
      required: true,
      oxygenPercent: 20.9,
      lelPercent: 0,
      coPpm: 0,
      h2sPpm: 0,
      testedAt: '08:00',
      testerName: 'Ing. Gómez',
      equipmentModel: 'MSA Altair 4XR',
    },
    checklist: {
      combustiblesCleared11m: true,
      floorsProtected: true,
      wallHolesCovered: true,
      pipesPurgedInerted: true,
      extinguisherOnSite: true,
      extinguisherType: 'ABC 5kg',
      fireScreensInstalled: true,
      ventilationActive: true,
      sprinklersProtected: true,
      fireWatchAssigned: true,
    },
    ppe: {
      weldingHelmet: true,
      leatherGloves: true,
      leatherApron: true,
      safetyBoots: true,
      respiratorFumes: true,
      earProtection: true,
    },
    status: 'active',
    notes: '',
    createdAt: '2026-06-15T11:00:00.000Z',
    ...overrides,
  };
}

describe('hotWorkHelpers', () => {
  it('exige estrictamente 0% LEL, O2 entre 19.5%-23.5% y controles críticos NFPA 51B', () => {
    expect(evaluateHotWorkCompliance(makePermit()).needsCapa).toBe(false);

    const lelBad = evaluateHotWorkCompliance(
      makePermit({
        gasMeasurement: {
          required: true,
          oxygenPercent: 20.9,
          lelPercent: 2,
          coPpm: 0,
          h2sPpm: 0,
          testedAt: '08:00',
          testerName: 'Test',
          equipmentModel: 'MSA',
        },
      })
    );
    expect(lelBad.lelUnsafe).toBe(true);
    expect(lelBad.atmosphereSafe).toBe(false);
    expect(lelBad.needsCapa).toBe(true);

    const o2Bad = evaluateHotWorkCompliance(
      makePermit({
        gasMeasurement: {
          required: true,
          oxygenPercent: 18.5,
          lelPercent: 0,
          coPpm: 0,
          h2sPpm: 0,
          testedAt: '08:00',
          testerName: 'Test',
          equipmentModel: 'MSA',
        },
      })
    );
    expect(o2Bad.oxygenUnsafe).toBe(true);
    expect(o2Bad.needsCapa).toBe(true);
  });

  it('filtra permisos por empresa activa conservando registros heredados sin companyId', () => {
    const list = [
      makePermit({ id: '1', companyId: 'comp-a' }),
      makePermit({ id: '2', companyId: 'comp-b' }),
      makePermit({ id: '3', companyId: undefined }),
    ];
    expect(filterHotWorkByCompany(list, { id: 'comp-a' }).map((p) => p.id)).toEqual(['1', '3']);
  });

  it('arma payload CAPA crítico (2 días) cuando faltan ítems críticos NFPA 51B', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const bad = makePermit({
      fireWatchPostCheckTime: 30,
      checklist: {
        ...makePermit().checklist,
        extinguisherOnSite: false,
        combustiblesCleared11m: false,
      },
    });
    const capa = buildHotWorkCapaPayload(bad, 'Planta Sur S.A.', ref);

    expect(capa.sourceModule).toBe('hot_work');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-17');
    expect(capa.description).toContain('Radio de 11 metros');
    expect(capa.description).toContain('Extintor manual');
  });
});
