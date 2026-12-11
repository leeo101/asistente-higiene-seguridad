import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  MODULE_NAVIGATION_CATEGORIES,
  filterNavigationCategories,
  findCategoryIdForPath,
  isSidebarRouteActive,
} from '../navigationCatalog';

describe('navigationCatalog & Sidebar route integrity', () => {
  it('every route in MODULE_NAVIGATION_CATEGORIES exists in src/App.tsx (no 404 links)', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.tsx');
    const appSource = fs.readFileSync(appPath, 'utf-8');
    const declaredRoutes = new Set<string>();
    const routeRegex = /<Route\s+path="([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = routeRegex.exec(appSource)) !== null) {
      declaredRoutes.add(match[1]);
    }

    const missingRoutes: string[] = [];
    for (const cat of MODULE_NAVIGATION_CATEGORIES) {
      for (const item of cat.items) {
        if (!declaredRoutes.has(item.to)) {
          missingRoutes.push(`${cat.id}: ${item.label} -> ${item.to}`);
        }
      }
    }

    expect(missingRoutes).toEqual([]);
  });

  it('filters modules and norms ignoring accents and case', () => {
    const resIlum = filterNavigationCategories(MODULE_NAVIGATION_CATEGORIES, 'iluminacion');
    expect(resIlum.flatMap((c) => c.items).some((i) => i.to === '/lighting')).toBe(true);

    const resVent = filterNavigationCategories(MODULE_NAVIGATION_CATEGORIES, 'ventilacion');
    expect(resVent.flatMap((c) => c.items).some((i) => i.to === '/ventilation')).toBe(true);

    const resNorm = filterNavigationCategories(MODULE_NAVIGATION_CATEGORIES, '900/15');
    expect(resNorm.flatMap((c) => c.items).some((i) => i.to === '/grounding')).toBe(true);

    const resNone = filterNavigationCategories(MODULE_NAVIGATION_CATEGORIES, 'modulo-inexistente-xyz');
    expect(resNone).toEqual([]);
  });

  it('matches active routes including subroutes without false prefix matches', () => {
    expect(isSidebarRouteActive('/', '/')).toBe(true);
    expect(isSidebarRouteActive('/hot-work', '/')).toBe(false);
    expect(isSidebarRouteActive('/hot-work/new', '/hot-work')).toBe(true);
    expect(isSidebarRouteActive('/audit-log', '/audit')).toBe(false);

    expect(findCategoryIdForPath(MODULE_NAVIGATION_CATEGORIES, '/hot-work/new')).toBe('high-risk');
    expect(findCategoryIdForPath(MODULE_NAVIGATION_CATEGORIES, '/ventilation')).toBe('srt');
    expect(findCategoryIdForPath(MODULE_NAVIGATION_CATEGORIES, '/unknown')).toBeNull();
  });
});
