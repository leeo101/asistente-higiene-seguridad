import { describe, it, expect } from 'vitest';
import {
  PPE_KIT_PRESETS,
  filterPPEItems,
  mergePPEWorkerSuggestions,
  buildPPERenewalDraft,
  buildPPEKitItems,
  buildExpiredPPECapaPayload,
} from '../ppeHelpers';
import type { PPEItem } from '../../types/ppe';

const fixedNow = new Date('2026-12-07T12:00:00Z');

function makeItem(overrides: Partial<PPEItem>): PPEItem {
  return {
    id: 1,
    type: 'Casco de seguridad',
    responsible: 'Juan Pérez',
    workerDni: '',
    puesto: '',
    brand: '',
    model: '',
    quantity: '1',
    purchaseDate: '2026-06-01',
    lifeMonths: 12,
    certStandard: 'IRAM',
    certNumber: '',
    addedAt: '2026-06-01T00:00:00Z',
    ...overrides,
  };
}

describe('ppeHelpers — Control y Entrega de EPP (Res. SRT 299/11)', () => {
  it('provides 4 role-based PPE kit presets and builds batch items', () => {
    expect(PPE_KIT_PRESETS.length).toBe(4);
    const items = buildPPEKitItems({
      kit: PPE_KIT_PRESETS[0],
      responsible: 'Juan Pérez',
      workerDni: '30123456',
      puesto: 'Albañil',
      company: 'Constructora Sur',
      purchaseDate: '2026-12-07',
    });
    expect(items.length).toBe(PPE_KIT_PRESETS[0].items.length);
    expect(items[0].responsible).toBe('Juan Pérez');
    expect(items[0].certStandard).toBe('IRAM');
  });

  it('filters PPE items by status (active, expiring, expired) and search text', () => {
    const list: PPEItem[] = [
      makeItem({ id: 1, type: 'Casco de seguridad', responsible: 'Juan Pérez', purchaseDate: '2026-06-01', lifeMonths: 24 }),
      makeItem({ id: 2, type: 'Guantes de trabajo', responsible: 'María Gómez', purchaseDate: '2026-09-20', lifeMonths: 3 }),
      makeItem({ id: 3, type: 'Calzado de seguridad', responsible: 'Carlos López', purchaseDate: '2024-01-01', lifeMonths: 12 }),
    ];
    expect(filterPPEItems(list, { status: 'active', now: fixedNow }).map((i) => i.id)).toEqual([1]);
    expect(filterPPEItems(list, { status: 'expiring', now: fixedNow }).map((i) => i.id)).toEqual([2]);
    expect(filterPPEItems(list, { status: 'expired', now: fixedNow }).map((i) => i.id)).toEqual([3]);
    expect(filterPPEItems(list, { search: 'gómez', now: fixedNow }).map((i) => i.id)).toEqual([2]);
  });

  it('merges worker suggestions across PPE history, medical db and roster', () => {
    const ppe: PPEItem[] = [
      makeItem({ id: 1, type: 'Casco de seguridad', responsible: 'Juan Pérez', workerDni: '', puesto: 'Operario', purchaseDate: '2026-01-01', lifeMonths: 24 }),
    ];
    const med = [{ nombre: 'Juan Pérez', dni: '30123456', sector: 'Planta' }];
    const roster = [{ fullName: 'Ana Torres', dni: '35111222', puesto: 'Soldadora' }];
    const suggestions = mergePPEWorkerSuggestions(ppe, med, roster);
    expect(suggestions.length).toBe(2);
    const juan = suggestions.find((w) => w.name === 'Juan Pérez')!;
    expect(juan.dni).toBe('30123456');
    expect(juan.puesto).toBe('Operario');
  });

  it('builds a renewal draft with today date and Reposición por Vencimiento reason', () => {
    const old: PPEItem = makeItem({
      id: 99,
      type: 'Calzado de seguridad',
      responsible: 'Carlos López',
      workerDni: '28999111',
      puesto: 'Tornero',
      size: '42',
      brand: 'Ombú',
      purchaseDate: '2024-05-01',
      lifeMonths: 12,
      certStandard: 'IRAM',
      certNumber: 'IRAM 3610',
    });
    const draft = buildPPERenewalDraft(old, '2026-12-07');
    expect(draft.id).toBe('');
    expect(draft.purchaseDate).toBe('2026-12-07');
    expect(draft.deliveryReason).toBe('Reposición por Vencimiento');
    expect(draft.size).toBe('42');
    expect(draft.brand).toBe('Ombú');
  });

  it('builds high-priority CAPA payload for expired PPEs', () => {
    expect(buildExpiredPPECapaPayload({ expiredItems: [] })).toBeNull();
    const capa = buildExpiredPPECapaPayload({
      expiredItems: [
        makeItem({ id: 3, type: 'Arnés de seguridad', responsible: 'Carlos López', purchaseDate: '2020-01-01', lifeMonths: 60 }),
      ],
      company: 'Planta Sur',
    });
    expect(capa).not.toBeNull();
    expect(capa!.priority).toBe('high');
    expect(capa!.status).toBe('open');
    expect(capa!.description).toContain('Arnés de seguridad');
  });
});
