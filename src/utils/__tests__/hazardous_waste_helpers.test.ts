import { describe, it, expect } from 'vitest';
import {
  formatContainerTypeLabel,
  normalizeHazardCode,
  evaluateWasteCompliance,
  buildHazardousWasteCapaPayload,
} from '../hazardousWasteHelpers';
import type { HazardousWasteRecord } from '../../data/hazardousWasteData';

function makeRecord(overrides: Partial<HazardousWasteRecord> = {}): HazardousWasteRecord {
  return {
    id: 'hw_1',
    companyId: 'comp-1',
    entryDate: '2026-01-10',
    currentY: 'Y8',
    hazardR: 'H3',
    description: 'Aceite mineral usado',
    quantityKg: 400,
    containerType: 'drum_200l',
    containerQuantity: 2,
    physicalState: 'liquido',
    generatorArea: 'Mantenimiento',
    storageLocation: 'Depósito Transitorio',
    status: 'stored',
    createdAt: '2026-01-10T12:00:00.000Z',
    ...overrides,
  };
}

describe('hazardousWasteHelpers', () => {
  it('normaliza códigos heredados R -> H y formatea etiquetas de contenedor', () => {
    expect(normalizeHazardCode('R3')).toBe('H3');
    expect(normalizeHazardCode('H8')).toBe('H8');
    expect(formatContainerTypeLabel('drum_200l')).toBe('Tambor 200L');
    expect(formatContainerTypeLabel('ibc_1000l')).toBe('IBC 1.000L');
  });

  it('detecta acopio próximo al límite (>= 300d) y excedido (> 365d) según Ley 24.051', () => {
    const ref = new Date(2026, 11, 10, 12, 0, 0); // 2026-12-10
    const near = evaluateWasteCompliance(makeRecord({ entryDate: '2026-01-20' }), ref);
    expect(near.storageNearLimit).toBe(true);
    expect(near.storageExceeded).toBe(false);

    const exceeded = evaluateWasteCompliance(makeRecord({ entryDate: '2025-10-01' }), ref);
    expect(exceeded.storageExceeded).toBe(true);
    expect(exceeded.needsCapa).toBe(true);
  });

  it('detecta falta de manifiesto o certificado de disposición final en partidas tratadas', () => {
    const ref = new Date(2026, 5, 15, 12, 0, 0);
    const res = evaluateWasteCompliance(
      makeRecord({ status: 'disposed', manifestNumber: '', disposalCertificateNumber: '' }),
      ref
    );
    expect(res.missingManifest).toBe(true);
    expect(res.missingDisposalCert).toBe(true);
    expect(res.needsCapa).toBe(true);
  });

  it('construye payload CAPA con prioridad alta cuando el acopio supera 365 días', () => {
    const ref = new Date(2026, 11, 10, 12, 0, 0);
    const capa = buildHazardousWasteCapaPayload(
      makeRecord({ entryDate: '2025-09-01' }),
      'Industria Modelo S.A.',
      ref
    );
    expect(capa.sourceModule).toBe('hazardous_waste');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.dueDate).toBe('2026-12-20');
    expect(capa.description).toContain('Acopio transitorio excedido');
  });
});
