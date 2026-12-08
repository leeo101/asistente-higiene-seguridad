import { describe, it, expect } from 'vitest';
import {
  resolveScannedQRCode,
  mergeRealEquipmentIntoAssets,
  buildAssetCapaPayload,
} from '../assetQrHelpers';
import type { Asset } from '../../pages/AssetQRScanner';

describe('assetQrHelpers — Escáner QR de Activos', () => {
  const sampleAssets: Asset[] = [
    {
      id: 'AST-1001',
      name: 'Extintor PQS 10kg',
      category: 'Extintor',
      location: 'Pasillo Principal',
      serialNumber: 'EQ-88392',
      lastInspection: '2026-12-01',
      status: 'Operativo',
    },
  ];

  it('resolves QR codes for assets, extinguishers and cross-origin /v/ routes', () => {
    expect(resolveScannedQRCode('AST-1001', sampleAssets).type).toBe('asset');
    expect(resolveScannedQRCode('https://otro-dominio.com/v/guest/asset/AST-1001?name=X', sampleAssets).type).toBe('asset');
    expect(resolveScannedQRCode('eq-88392', sampleAssets).type).toBe('asset');

    const extRes = resolveScannedQRCode(
      'EXT-09',
      sampleAssets,
      [{ id: 'ext_9', numero: 'EXT-09', numeroSerie: 'SER-99' }]
    );
    expect(extRes.type).toBe('extinguisher');
    expect(extRes.extinguisherId).toBe('ext_9');

    const routeRes = resolveScannedQRCode('https://app.midominio.com/v/uid1/fireload/99?print=true', sampleAssets);
    expect(routeRes.type).toBe('internal_route');
    expect(routeRes.routePath).toBe('/v/uid1/fireload/99?print=true');
  });

  it('imports extinguishers and forklifts into QR assets without duplicates', () => {
    const { merged, addedCount } = mergeRealEquipmentIntoAssets({
      currentAssets: sampleAssets,
      extinguishers: [
        { id: '1', numero: '01', tipo: 'ABC 10kg', ubicacion: 'Depósito', numeroSerie: 'EQ-88392', vencimientoRecarga: '2027-01-01' }, // duplicado por serie
        { id: '2', numero: '02', tipo: 'CO2 5kg', ubicacion: 'Tablero', numeroSerie: 'CO2-555', vencimientoRecarga: '2025-01-01' }, // vencido -> Requiere Mantenimiento
      ],
      forklifts: [
        { interno: 'AUTO-05', marca: 'Toyota', modelo: '8FG25', sector: 'Expedición', estado: 'Operativo' },
      ],
      defaultInspector: 'Ing. Pérez',
      todayIso: '2026-12-07',
    });

    expect(addedCount).toBe(2);
    expect(merged.length).toBe(3);
    const co2 = merged.find((a) => a.serialNumber === 'CO2-555')!;
    expect(co2.status).toBe('Requiere Mantenimiento');
    const fl = merged.find((a) => a.serialNumber === 'AUTO-05')!;
    expect(fl.category).toBe('Maquinaria');
  });

  it('builds CAPA payloads only for non-operational assets', () => {
    expect(buildAssetCapaPayload(sampleAssets[0])).toBeNull();

    const capa = buildAssetCapaPayload(
      {
        ...sampleAssets[0],
        status: 'Fuera de Servicio',
        notes: 'Manómetro despresurizado',
      },
      'Planta Sur'
    );
    expect(capa).not.toBeNull();
    expect(capa!.priority).toBe('high');
    expect(capa!.status).toBe('open');
    expect(capa!.description).toContain('Manómetro despresurizado');
  });
});
