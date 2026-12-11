import { describe, it, expect } from 'vitest';
import {
  getRackDatePlusOneYear,
  evaluateRackInspectionValidity,
  filterRacksByCompany,
  evaluateIram38500Deformation,
  buildRackInspectionCapaPayload,
  buildExpiredRackCapaPayload,
  escapeCsvCell,
} from '../rackHelpers';
import type { RackInspectionReport, RackSystem } from '../../data/rackInspectionData';

describe('rackHelpers', () => {
  it('calcula próxima inspección anual desde fecha base sin corrimiento UTC y evalúa vigencia', () => {
    expect(getRackDatePlusOneYear('2026-04-10')).toBe('2027-04-10');

    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    expect(evaluateRackInspectionValidity('2026-06-10', ref).status).toBe('expired');
    expect(evaluateRackInspectionValidity('2026-07-05', ref)).toEqual({
      status: 'expiring',
      daysRemaining: 20,
    });
    expect(evaluateRackInspectionValidity('2027-06-15', ref).status).toBe('valid');
  });

  it('clasifica deformaciones IRAM 38500 para puntales y largueros L/200', () => {
    expect(evaluateIram38500Deformation('puntal_trans', 2.5).level).toBe('verde');
    expect(evaluateIram38500Deformation('puntal_trans', 4.5).level).toBe('ambar');
    expect(evaluateIram38500Deformation('puntal_trans', 6.0).level).toBe('rojo');

    // Larguero de 2.7m -> tol = 13.5mm
    expect(evaluateIram38500Deformation('larguero', 10, 2.7).level).toBe('verde');
    expect(evaluateIram38500Deformation('larguero', 15, 2.7).level).toBe('ambar');
    expect(evaluateIram38500Deformation('larguero', 22, 2.7).level).toBe('rojo');
  });

  it('filtra racks por empresa activa conservando registros heredados/demo sin companyId', () => {
    const items = [
      { id: 'demo-1' },
      { id: 'r-a', companyId: 'comp-a' },
      { id: 'r-b', companyId: 'comp-b' },
    ];
    const filtered = filterRacksByCompany(items, { id: 'comp-a', name: 'Empresa A' });
    expect(filtered.map((x) => x.id)).toEqual(['demo-1', 'r-a']);
  });

  it('arma payloads CAPA con plazos IRAM 38500 (24h rojo / 28d ámbar / 7d vencido) y escapa CSV', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
    const redInsp: RackInspectionReport = {
      id: 'insp-1',
      rackId: 'rack-1',
      rackCode: 'RACK-A01',
      warehouseSector: 'Nave Central',
      inspectionDate: '2026-06-15',
      inspectorName: 'Ing. Gómez',
      inspectorRegistration: 'COPIME 100',
      overallResult: 'peligro_rojo_descarga_inmediata',
      generalChecks: {
        loadPlatesPresent: true,
        safetyPinsPresent: true,
        groundAnchorsSecured: true,
        columnProtectorsPresent: true,
        verticalityCompliant: false,
        clearAisles: true,
        palletConditionGood: true,
      },
      damages: [
        {
          id: 'd1',
          bayNumber: 3,
          levelNumber: 0,
          component: 'puntal',
          componentLabel: 'Puntal Frente',
          damageLevel: 'rojo',
          measuredDeformationMm: 12,
          allowableToleranceMm: 5,
          description: 'Impacto de autoelevador',
          correctiveAction: 'Descarga inmediata',
          isResolved: false,
        },
      ],
      conclusions: 'Riesgo crítico',
      actionPlan: 'Descargar',
      immediateUnloadRequired: true,
      createdAt: '2026-06-15',
    };

    const redCapa = buildRackInspectionCapaPayload(redInsp, 'Logística Sur', ref);
    expect(redCapa.priority).toBe('alta');
    expect(redCapa.severity).toBe('critica');
    expect(redCapa.dueDate).toBe('2026-06-16');
    expect(redCapa.description).toContain('Vano 3 Nivel 0');

    const amberCapa = buildRackInspectionCapaPayload(
      { ...redInsp, overallResult: 'riesgo_ambar', immediateUnloadRequired: false },
      'Logística Sur',
      ref
    );
    expect(amberCapa.dueDate).toBe('2026-07-13');

    const rack: RackSystem = {
      id: 'rack-1',
      rackCode: 'RACK-A01',
      warehouseSector: 'Nave Central',
      rackType: 'selectivo',
      rackTypeLabel: 'Selectivo Convencional',
      manufacturer: 'Mecalux',
      installationYear: 2022,
      totalBays: 6,
      totalLevels: 4,
      maxBayLoadKg: 12000,
      maxLevelLoadKg: 2000,
      lastInspectionDate: '2025-01-01',
      nextInspectionDate: '2026-01-01',
      currentStatus: 'conforme',
    };
    const expCapa = buildExpiredRackCapaPayload(rack, 'Logística Sur', ref);
    expect(expCapa.dueDate).toBe('2026-06-22');
    expect(escapeCsvCell('Nave "A", Pasillo 1')).toBe('"Nave ""A"", Pasillo 1"');
  });
});
