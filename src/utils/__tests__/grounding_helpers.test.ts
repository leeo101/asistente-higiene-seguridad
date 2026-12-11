import { describe, it, expect } from 'vitest';
import {
  formatGroundingLocalDate,
  getLocalDatePlusOneYear,
  evaluateGroundingValidity,
  filterGroundingByCompany,
  buildGroundingCapaPayload,
} from '../groundingHelpers';
import { evaluateFullGroundingProtocol } from '../srtProtocols';
import type { GroundingProtocol } from '../../types/grounding';

function makeProtocol(overrides: Partial<GroundingProtocol> = {}): GroundingProtocol {
  return {
    id: 'PAT-100',
    companyId: 'comp-a',
    razonSocial: 'Metalúrgica Sur S.A.',
    cuit: '30-70000000-1',
    establecimiento: 'Planta Avellaneda',
    direccion: 'Av. Mitre 1200',
    localidad: 'Avellaneda',
    provincia: 'Buenos Aires',
    actividadPrincipal: 'Metalurgia',
    fechaMedicion: '2026-06-15',
    fechaVencimiento: '2027-06-15',
    profesionalNombre: 'Ing. Pérez',
    profesionalMatricula: 'COPIME 1234',
    profesionalTitulo: 'Ingeniero en HyS',
    instrumentoMarca: 'Megger',
    instrumentoModelo: 'DET-4TD2',
    instrumentoNroSerie: 'MG-100',
    instrumentoFechaCalibracion: '2026-01-10',
    instrumentoCertificadoNro: 'INTI-2026',
    instrumentoLaboratorio: 'INTI',
    tensionSuministro: '380/220 V',
    esquemaConexionTierra: 'TT',
    tipoAcometida: 'Subterránea',
    transformadorPropio: false,
    estadoSuelo: 'Normal',
    tensionSeguridadContacto: 50,
    jabalinas: [
      {
        id: '1',
        codigo: 'PAT-01',
        ubicacion: 'Tablero General',
        tipoElectrodo: 'Jabalina Cobre/Acero (Hincada)',
        resistenciaMedida: 4.5,
        resistenciaMaximaAdmisible: 10,
        camaraInspeccion: true,
        borneDesconexion: true,
        estadoFisico: 'Bueno',
        conforme: true,
      },
    ],
    continuidadMasas: [
      {
        id: '1',
        codigo: 'CM-01',
        elemento: 'Carcasa Tablero',
        ubicacion: 'Sala Eléctrica',
        resistenciaContinuidad: 0.2,
        continuidadConforme: true,
      },
    ],
    diferenciales: [
      {
        id: '1',
        codigo: 'ID-01',
        tableroUbicacion: 'Tablero General',
        circuitoProtegido: 'Tomas',
        corrienteSensibilidadMa: 30,
        tiempoDisparoMs: 22,
        pulsadorTestFunciona: true,
        conforme: true,
      },
    ],
    fotos: [],
    cumpleNormativa: true,
    conclusiones: '',
    recomendaciones: [],
    createdAt: '2026-06-15T12:00:00.000Z',
    updatedAt: '2026-06-15T12:00:00.000Z',
    ...overrides,
  };
}

describe('groundingHelpers', () => {
  it('calcula vencimiento anual en fecha local y formatea sin corrimiento UTC-3', () => {
    expect(getLocalDatePlusOneYear('2026-03-01')).toBe('2027-03-01');
    const formatted = formatGroundingLocalDate('2026-03-01');
    expect(formatted).toMatch(/1\/3\/2026|01\/03\/2026/);
  });

  it('evalúa vigencia anual del protocolo (vigente, por vencer y vencido)', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    expect(evaluateGroundingValidity('2026-06-14', ref).status).toBe('expired');
    expect(evaluateGroundingValidity('2026-07-10', ref).status).toBe('expiring');
    expect(evaluateGroundingValidity('2026-07-10', ref).daysRemaining).toBe(25);
    expect(evaluateGroundingValidity('2027-06-15', ref).status).toBe('valid');
  });

  it('filtra protocolos por empresa activa respetando companyId, razonSocial y muestra inicial', () => {
    const sample = makeProtocol({ id: 'PAT-SAMPLE-01', companyId: undefined, razonSocial: 'Logística Demo' });
    const pA = makeProtocol({ id: 'PAT-A', companyId: 'comp-a', razonSocial: 'Metalúrgica Sur S.A.' });
    const pB = makeProtocol({ id: 'PAT-B', companyId: 'comp-b', razonSocial: 'Otra Planta S.A.' });

    const filtered = filterGroundingByCompany([sample, pA, pB], {
      id: 'comp-a',
      name: 'Metalúrgica Sur',
    });

    expect(filtered.map((x) => x.id)).toEqual(['PAT-SAMPLE-01', 'PAT-A']);
  });

  it('genera payload CAPA completo ante desvíos de jabalinas, diferenciales y calibración vencida', () => {
    const proto = makeProtocol({
      instrumentoFechaCalibracion: '2023-01-01',
      plazoAdecuacionDias: 15,
      jabalinas: [
        {
          id: '1',
          codigo: 'PAT-01',
          ubicacion: 'Tablero General',
          tipoElectrodo: 'Jabalina Cobre/Acero (Hincada)',
          resistenciaMedida: 55,
          resistenciaMaximaAdmisible: 10,
          camaraInspeccion: true,
          borneDesconexion: true,
          estadoFisico: 'Malo',
          conforme: false,
        },
      ],
      diferenciales: [
        {
          id: '1',
          codigo: 'ID-01',
          tableroUbicacion: 'Tablero General',
          circuitoProtegido: 'Tomas',
          corrienteSensibilidadMa: 30,
          tiempoDisparoMs: 350,
          pulsadorTestFunciona: false,
          conforme: false,
        },
      ],
    });
    const evalData = evaluateFullGroundingProtocol(proto);
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const capa = buildGroundingCapaPayload(proto, evalData, ref);

    expect(capa.sourceModule).toBe('grounding');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-06-30');
    expect(capa.description).toContain('jabalina(s) fuera de límite');
    expect(capa.description).toContain('diferencial(es) fuera de parámetro');
    expect(capa.description).toContain('calibración');
  });
});
