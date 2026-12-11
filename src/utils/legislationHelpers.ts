export interface LegislationDoc {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  url: string;
  category?: string;
  level?: 'national' | 'regional' | 'municipal' | string;
  region?: string;
  municipality?: string;
}

export interface LegislationFilterOptions {
  searchTerm?: string;
  selectedLevel?: string; // 'all' | 'national' | 'regional' | 'municipal'
  selectedRegion?: string;
  selectedMunicipality?: string;
  onlyFavorites?: boolean;
  onlyWithNotes?: boolean;
  onlyWithAppModule?: boolean;
  favorites?: string[];
  notes?: Record<string, string>;
  appRoutes?: Record<string, { route: string; label: string }>;
}

export function normalizeSearchText(text?: string): string {
  if (!text) return '';
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterAndSortLegislation(
  docs: LegislationDoc[],
  options: LegislationFilterOptions
): LegislationDoc[] {
  const list = Array.isArray(docs) ? docs : [];
  const query = normalizeSearchText(options.searchTerm);
  const favSet = new Set(options.favorites || []);
  const notes = options.notes || {};
  const appRoutes = options.appRoutes || {};

  const filtered = list.filter((doc) => {
    if (query) {
      const haystack = normalizeSearchText(
        [doc.title, doc.subtitle, doc.description, doc.category, doc.region, doc.municipality]
          .filter(Boolean)
          .join(' ')
      );
      if (!haystack.includes(query)) return false;
    }

    if (options.selectedLevel === 'national' && doc.level !== 'national') return false;
    if (options.selectedLevel === 'regional') {
      if (doc.level !== 'regional') return false;
      if (options.selectedRegion && doc.region && doc.region !== options.selectedRegion) return false;
    }
    if (options.selectedLevel === 'municipal') {
      if (doc.level !== 'municipal') return false;
      if (options.selectedRegion && doc.region && doc.region !== options.selectedRegion) return false;
      if (options.selectedMunicipality && doc.municipality && doc.municipality !== options.selectedMunicipality) {
        return false;
      }
    }

    if (options.onlyFavorites && !favSet.has(doc.id)) return false;
    if (options.onlyWithNotes && !String(notes[doc.id] || '').trim()) return false;
    if (options.onlyWithAppModule && !appRoutes[doc.id]) return false;

    return true;
  });

  return [...filtered].sort((a, b) => {
    const aFav = favSet.has(a.id);
    const bFav = favSet.has(b.id);
    if (aFav && !bFav) return -1;
    if (!aFav && bFav) return 1;
    return 0;
  });
}

export function buildLegislationCsvRows(
  docs: LegislationDoc[],
  countryName: string,
  favorites: string[] = [],
  notes: Record<string, string> = {}
) {
  const favSet = new Set(favorites);
  return (Array.isArray(docs) ? docs : []).map((doc) => ({
    pais: countryName,
    norma: doc.title || '',
    subtitulo: doc.subtitle || '',
    categoria: doc.category || '',
    ambito: doc.level === 'national' ? 'Nacional' : doc.level === 'regional' ? 'Provincial / Regional' : doc.level === 'municipal' ? 'Municipal' : 'General',
    jurisdiccion: [doc.region, doc.municipality].filter(Boolean).join(' - ') || 'Nacional',
    favorito: favSet.has(doc.id) ? 'Sí' : 'No',
    notas: String(notes[doc.id] || '').trim(),
    enlace: doc.url || '',
  }));
}
