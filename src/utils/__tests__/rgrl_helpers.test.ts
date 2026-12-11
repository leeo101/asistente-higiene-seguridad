import { describe, it, expect } from 'vitest';
import {
  formatRgrlLocalDate,
  evaluateRgrlAnnualValidity,
  filterRgrlByCompany,
  buildRgrlCapaPayload,
} from '../rgrlHelpers';
import type { RGRLSurvey } from '../../types/rgrl';

function makeSurvey(overrides: Partial<RGRLSurvey> = {}): RGRLSurvey {
  return {
    id: 'RGRL-1',
    companyId: 'comp-a',
    razonSocial: 'Industrias Alfa S.A.',
    cuit: '30-70000000-1',
    establecimientoNombre: 'Planta Norte',
    direccion: 'Ruta 9 Km 40',
    localidad: 'Escobar',
    provincia: 'Buenos Aires',
    artNombre: 'Prevención ART',
    ciiuActividad: '281100',
    cantidadTrabajadores: 30,
    anexo: 'anexo1_351',
    fechaRelevamiento: '2026-06-15',
    profesionalHySNombre: 'Lic. Pérez',
    profesionalHySMatricula: 'Mat. 1234',
    empleadorResponsable: 'Juan Gómez',
    items: [
      {
        id: '1',
        codigo: '1.1',
        seccion: 'Servicio HyS',
        pregunta: '¿Posee servicio HyS?',
        normativa: 'Dec. 1338/96',
        estado: 'CUMPLE',
      },
      {
        id: '2',
        codigo: '5.1',
        seccion: 'Instalaciones Eléctricas',
        pregunta: '¿Protocolo PAT vigente?',
        normativa: 'Res. SRT 900/15',
        estado: 'NO_CUMPLE',
        observacion: 'Protocolo vencido',
      },
    ],
    planRegularizacion: [],
    porcentajeCumplimiento: 50,
    estadoGeneral: 'Crítico (< 75%)',
    createdAt: '2026-06-15T12:00:00.000Z',
    updatedAt: '2026-06-15T12:00:00.000Z',
    ...overrides,
  };
}

describe('rgrlHelpers', () => {
  it('formatea fechas YYYY-MM-DD sin corrimiento UTC-3', () => {
    const formatted = formatRgrlLocalDate('2026-03-01');
    expect(formatted).toMatch(/1\/3\/2026|01\/03\/2026/);
  });

  it('evalúa vigencia anual DDJJ RGRL (vigente, por vencer <= 30d y vencida)', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    expect(evaluateRgrlAnnualValidity('2025-06-01', ref).status).toBe('expired');
    expect(evaluateRgrlAnnualValidity('2025-07-05', ref)).toEqual({
      status: 'expiring',
      daysRemaining: 20,
      dueDateIso: '2026-07-05',
    });
    expect(evaluateRgrlAnnualValidity('2026-06-15', ref).status).toBe('valid');
  });

  it('filtra relevamientos por empresa activa conservando muestra inicial', () => {
    const sample = makeSurvey({ id: 'RGRL-SAMPLE-01', companyId: undefined, razonSocial: 'Demo S.A.' });
    const sA = makeSurvey({ id: 'RGRL-A', companyId: 'comp-a' });
    const sB = makeSurvey({ id: 'RGRL-B', companyId: 'comp-b', razonSocial: 'Beta S.A.' });

    const filtered = filterRgrlByCompany([sample, sA, sB], { id: 'comp-a', name: 'Industrias Alfa' });
    expect(filtered.map((x) => x.id)).toEqual(['RGRL-SAMPLE-01', 'RGRL-A']);
  });

  it('genera payload CAPA crítico cuando el cumplimiento es < 75% o la DDJJ está vencida', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildRgrlCapaPayload(makeSurvey(), ref);

    expect(capa.sourceModule).toBe('rgrl');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-30');
    expect(capa.description).toContain('[5.1] Instalaciones Eléctricas');
  });
});
