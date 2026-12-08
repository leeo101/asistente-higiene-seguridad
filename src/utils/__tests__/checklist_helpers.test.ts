import { describe, it, expect } from 'vitest';
import {
  markPendingItemsOkInSection,
  resetClonedChecklistSections,
  computeChecklistHistoryKpis,
  countChecklistNcItems,
  buildChecklistCapaPayloads,
} from '../checklistHelpers';

describe('checklistHelpers — Control de Checklists', () => {
  it('marks only pending items as OK without overwriting FAIL or NA', () => {
    const sections = [
      {
        id: 'sec1',
        title: 'Andamios',
        items: [
          { text: 'Base firme', status: null },
          { text: 'Barandas', status: 'FAIL', observation: 'Falta zócalo' },
          { text: 'Escalera', status: 'NA' },
          { text: 'Arriostramiento', status: '' },
        ],
      },
    ];
    const { sections: next, updatedCount } = markPendingItemsOkInSection(sections, 'sec1');
    expect(updatedCount).toBe(2);
    expect(next[0].items[0].status).toBe('OK');
    expect(next[0].items[1].status).toBe('FAIL');
    expect(next[0].items[2].status).toBe('NA');
    expect(next[0].items[3].status).toBe('OK');
  });

  it('resets status, observation and obs when duplicating checklist sections', () => {
    const sections = [
      {
        id: 'sec1',
        title: 'Tableros',
        items: [
          { text: 'Disyuntor', status: 'FAIL', observation: 'No dispara', obs: 'Legacy obs' },
        ],
      },
    ];
    const cloned = resetClonedChecklistSections(sections);
    expect(cloned[0].items[0].status).toBeNull();
    expect(cloned[0].items[0].observation).toBe('');
    expect(cloned[0].items[0].obs).toBe('');
    expect(sections[0].items[0].status).toBe('FAIL');
  });

  it('computes history KPIs including average compliance percentage', () => {
    const history = [
      {
        id: '1',
        activeSections: [
          { items: [{ status: 'OK' }, { status: 'OK' }, { status: 'NA' }] },
        ],
      },
      {
        id: '2',
        activeSections: [
          { items: [{ status: 'OK' }, { status: 'FAIL' }] },
        ],
      },
    ];
    const kpis = computeChecklistHistoryKpis(history);
    expect(kpis.total).toBe(2);
    expect(kpis.aprobados).toBe(1);
    expect(kpis.conDesvios).toBe(1);
    expect(kpis.promedioConformidad).toBe(75);
  });

  it('builds CAPA payloads from NC items and deduplicates against existing CAPAs', () => {
    const sections = [
      {
        id: 'sec1',
        title: 'Amoladora',
        items: [
          { text: 'Guarda protectora metálica 180°', status: 'FAIL', observation: 'Guarda retirada' },
          { text: 'Mango lateral', status: 'OK' },
        ],
      },
    ];
    expect(countChecklistNcItems(sections)).toBe(1);

    const first = buildChecklistCapaPayloads({
      checklistId: 'chk1',
      checklistTitle: 'Checklist Amoladora',
      empresa: 'Metalúrgica Sur',
      sectorOrEquipo: 'Taller 2',
      sections,
      existingCapas: [],
    });
    expect(first.payloads.length).toBe(1);
    expect(first.payloads[0].status).toBe('open');
    expect(first.payloads[0].priority).toBe('high');
    expect(first.payloads[0].description).toContain('Guarda retirada');

    const second = buildChecklistCapaPayloads({
      checklistId: 'chk1',
      checklistTitle: 'Checklist Amoladora',
      empresa: 'Metalúrgica Sur',
      sectorOrEquipo: 'Taller 2',
      sections,
      existingCapas: first.payloads,
    });
    expect(second.payloads.length).toBe(0);
    expect(second.skippedCount).toBe(1);
  });
});
