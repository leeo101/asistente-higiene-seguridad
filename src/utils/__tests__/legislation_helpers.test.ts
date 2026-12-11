import { describe, it, expect } from 'vitest';
import {
  normalizeSearchText,
  filterAndSortLegislation,
  buildLegislationCsvRows,
  type LegislationDoc,
} from '../legislationHelpers';

describe('legislationHelpers', () => {
  const sampleDocs: LegislationDoc[] = [
    {
      id: 'res-srt-84-85-12',
      title: 'Resolución SRT 84/12 y 85/12',
      subtitle: 'Protocolo de Iluminación y Ruido',
      description: 'Mediciones ambientales laborales en puestos de trabajo.',
      url: 'https://infoleg.gob.ar/84',
      category: 'Resoluciones SRT',
      level: 'national',
    },
    {
      id: 'dec-911',
      title: 'Decreto 911/96',
      subtitle: 'Higiene y Seguridad en la Construcción',
      description: 'Reglamento específico para obras civiles.',
      url: 'https://infoleg.gob.ar/911',
      category: 'Decreto Reglamentario',
      level: 'national',
    },
    {
      id: 'ba-ley',
      title: 'Ley Provincial PBA',
      subtitle: 'Seguridad Industrial',
      description: 'Normativa de Buenos Aires.',
      url: 'https://gba.gob.ar',
      category: 'Provincial',
      level: 'regional',
      region: 'Buenos Aires',
    },
  ];

  it('normalizes accents and case for search', () => {
    expect(normalizeSearchText('Iluminación & Ergonomía')).toBe('iluminacion & ergonomia');
  });

  it('filters accent-insensitively and prioritizes favorites', () => {
    const res = filterAndSortLegislation(sampleDocs, {
      searchTerm: 'iluminacion',
      selectedLevel: 'all',
    });
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('res-srt-84-85-12');

    const sorted = filterAndSortLegislation(sampleDocs, {
      selectedLevel: 'national',
      favorites: ['dec-911'],
    });
    expect(sorted.map((d) => d.id)).toEqual(['dec-911', 'res-srt-84-85-12']);
  });

  it('supports quick filters for favorites, notes, and app modules', () => {
    const onlyNotes = filterAndSortLegislation(sampleDocs, {
      onlyWithNotes: true,
      notes: { 'dec-911': 'Revisar capítulo excavaciones' },
    });
    expect(onlyNotes).toHaveLength(1);
    expect(onlyNotes[0].id).toBe('dec-911');

    const onlyApp = filterAndSortLegislation(sampleDocs, {
      onlyWithAppModule: true,
      appRoutes: { 'res-srt-84-85-12': { route: '/lighting', label: 'Abrir Iluminación' } },
    });
    expect(onlyApp).toHaveLength(1);
    expect(onlyApp[0].id).toBe('res-srt-84-85-12');
  });

  it('builds CSV rows with jurisdiction, favorite flag, and private notes', () => {
    const rows = buildLegislationCsvRows(
      sampleDocs,
      'Argentina',
      ['dec-911'],
      { 'dec-911': 'Aplicable a obra norte' }
    );
    expect(rows).toHaveLength(3);
    expect(rows[1].favorito).toBe('Sí');
    expect(rows[1].notas).toBe('Aplicable a obra norte');
    expect(rows[2].jurisdiccion).toBe('Buenos Aires');
  });
});
