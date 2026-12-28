/**
 * Precarga controlada de los módulos de campo más usados en obra/planta
 * para que Workbox (StaleWhileRevalidate en `static-resources`) los deje
 * guardados en la caché de la PWA y funcionen sin señal de internet.
 */

export interface FieldModuleEntry {
  id: string;
  label: string;
  loader: () => Promise<unknown>;
}

export const FIELD_OFFLINE_MODULES: FieldModuleEntry[] = [
  { id: 'home', label: 'Inicio', loader: () => import('../pages/Home') },
  { id: 'ats', label: 'Análisis de Trabajo Seguro (ATS)', loader: () => import('../pages/ATS') },
  { id: 'work-permit', label: 'Permisos de Trabajo', loader: () => import('../pages/WorkPermit') },
  { id: 'checklist', label: 'Checklists de Inspección', loader: () => import('../pages/ChecklistManager') },
  { id: 'extintores', label: 'Control de Extintores', loader: () => import('../pages/ExtintoresManager') },
  { id: 'stop-cards', label: 'Tarjetas STOP', loader: () => import('../pages/StopCards') },
  { id: 'stop-cards-form', label: 'Nueva Tarjeta STOP', loader: () => import('../pages/StopCardsForm') },
  { id: 'toolbox', label: 'Charla de 5 Minutos', loader: () => import('../pages/ToolboxTalk') },
  { id: 'ppe', label: 'Entrega de EPP (Res. 299/11)', loader: () => import('../pages/PPETracker') },
  { id: 'fire-load', label: 'Carga de Fuego', loader: () => import('../pages/FireLoad') },
  { id: 'lighting', label: 'Iluminación (Res. 84/12)', loader: () => import('../pages/LightingReport') },
  { id: 'noise', label: 'Ruido Laboral (Res. 85/12)', loader: () => import('../pages/NoiseAssessment') },
  { id: 'height', label: 'Trabajo en Altura', loader: () => import('../pages/WorkingAtHeight') },
  { id: 'confined', label: 'Espacios Confinados', loader: () => import('../pages/ConfinedSpace') },
  { id: 'loto', label: 'Bloqueo y Etiquetado (LOTO)', loader: () => import('../pages/LOTOManager') },
];

const OFFLINE_READY_STORAGE_KEY = 'hys_offline_field_ready_v1';

export interface OfflineFieldStatus {
  ready: boolean;
  cachedCount: number;
  totalCount: number;
  updatedAt: string | null;
}

export function getOfflineFieldStatus(): OfflineFieldStatus {
  const totalCount = FIELD_OFFLINE_MODULES.length;
  try {
    const raw = localStorage.getItem(OFFLINE_READY_STORAGE_KEY);
    if (!raw) return { ready: false, cachedCount: 0, totalCount, updatedAt: null };
    const parsed = JSON.parse(raw);
    const cachedCount = Number(parsed?.cachedCount || 0);
    return {
      ready: cachedCount > 0,
      cachedCount,
      totalCount,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { ready: false, cachedCount: 0, totalCount, updatedAt: null };
  }
}

export async function prefetchFieldModules(
  onProgress?: (done: number, total: number, currentLabel: string) => void
): Promise<OfflineFieldStatus> {
  const total = FIELD_OFFLINE_MODULES.length;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Necesitás conexión a internet para descargar los módulos de obra.');
  }

  let done = 0;
  let succeeded = 0;
  const BATCH_SIZE = 3;

  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = FIELD_OFFLINE_MODULES.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (mod) => {
        try {
          await mod.loader();
          succeeded += 1;
        } catch (err) {
          console.warn(`[OfflineField] No se pudo precargar ${mod.id}:`, err);
        } finally {
          done += 1;
          onProgress?.(done, total, mod.label);
        }
      })
    );
  }

  const status: OfflineFieldStatus = {
    ready: succeeded > 0,
    cachedCount: succeeded,
    totalCount: total,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(OFFLINE_READY_STORAGE_KEY, JSON.stringify(status));
  } catch {
    // ignore quota error
  }

  return status;
}
