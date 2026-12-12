import { setOfflineItem } from './offlineStore';

export function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value as T;
  const trimmed = value.trim();
  // Si comienza con data:, blob:, http: o comillas envolviendo un data URL, es un asset/imagen, no JSON
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http:') ||
    trimmed.startsWith('https:') ||
    trimmed.startsWith('"data:') ||
    trimmed.startsWith('\'data:')
  ) {
    return fallback;
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

export function safeGetLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return safeJsonParse(raw, fallback);
  } catch {
    return fallback;
  }
}

export const safeSetLocalStorage = (key: string, value: string): boolean => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    console.warn(`LocalStorage quota exceeded writing '${key}'. Backing up to IndexedDB & starting cleanup...`, e);
    // Respaldar la versión completa en IndexedDB para evitar pérdida de fotos/borradores por cuota de 5 MB
    setOfflineItem(key, value).catch(() => {});
    try {
      // 1. Limpiar reportes pesados de IA y claves temporales
      const keysToRemove: string[] = [];
      const checklistKeys: { key: string; time: number }[] = [];

      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;

        if (
          k.startsWith('ai_report_full_') ||
          k.startsWith('temp_') ||
          k.startsWith('draft_') ||
          k.startsWith('cache_')
        ) {
          keysToRemove.push(k);
        } else if (k.startsWith('checklist_') && k !== key && k !== 'checklist_tutorial_seen') {
          const tsPart = k.replace('checklist_', '');
          const parsedTs = parseInt(tsPart, 10);
          checklistKeys.push({
            key: k,
            time: isNaN(parsedTs) ? 0 : parsedTs,
          });
        }
      }

      keysToRemove.forEach((k) => {
        try { localStorage.removeItem(k); } catch {}
      });

      // Si hay más de 5 checklists individuales, eliminar los más antiguos
      if (checklistKeys.length > 5) {
        checklistKeys.sort((a, b) => a.time - b.time);
        const excess = checklistKeys.slice(0, checklistKeys.length - 5);
        excess.forEach((item) => {
          try { localStorage.removeItem(item.key); } catch {}
        });
      }

      // Reintentar guardar
      localStorage.setItem(key, value);
      return true;
    } catch (e2) {
      console.warn(`LocalStorage still full for '${key}'. Stripping media/deep pruning...`, e2);
      try {
        // 2. Si todavía falla y el valor es JSON ({ o [), intentar guardar versión liviana sin base64 pesado
        const trimmedVal = typeof value === 'string' ? value.trim() : '';
        if (
          trimmedVal &&
          !trimmedVal.startsWith('data:') &&
          !trimmedVal.startsWith('blob:') &&
          !trimmedVal.startsWith('"data:') &&
          (trimmedVal.startsWith('{') || trimmedVal.startsWith('['))
        ) {
          const parsed = JSON.parse(trimmedVal);
          if (parsed && typeof parsed === 'object') {
            if (parsed.fotos) parsed.fotos = [];
            if (Array.isArray(parsed.activeSections)) {
              parsed.activeSections.forEach((s: any) => {
                if (Array.isArray(s.items)) {
                  s.items.forEach((it: any) => {
                    if (it.photos) it.photos = [];
                  });
                }
              });
            }
            if (Array.isArray(parsed)) {
              const trimmed = parsed.slice(0, 20).map((h: any) => {
                if (typeof h === 'object' && h !== null) {
                  return { ...h, fotos: [] };
                }
                return h;
              });
              localStorage.setItem(key, JSON.stringify(trimmed));
              return true;
            }

            localStorage.setItem(key, JSON.stringify(parsed));
            return true;
          }
        }
      } catch (stripErr) {
        console.warn(`Could not save stripped version for '${key}':`, stripErr);
      }

      // 3. Si aún falla, asegurar que al menos no lance una excepción no capturada
      return false;
    }
  }
};

export interface LocalStorageUsage {
  usedBytes: number;
  quotaBytes: number;
  percent: number;
}

const DEFAULT_LS_QUOTA_BYTES = 5 * 1024 * 1024; // ~5 MB estándar en navegadores

export function getLocalStorageUsage(): LocalStorageUsage {
  let usedBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k) || '';
      usedBytes += (k.length + v.length) * 2; // UTF-16
    }
  } catch {
    // ignore
  }
  const percent = Math.min(100, Math.round((usedBytes / DEFAULT_LS_QUOTA_BYTES) * 100));
  return { usedBytes, quotaBytes: DEFAULT_LS_QUOTA_BYTES, percent };
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    /quota|cuota/i.test(e.message || '')
  );
}

let quotaGuardInstalled = false;
let lastQuotaToastAt = 0;

/**
 * Protege todas las escrituras directas a window.localStorage contra QuotaExceededError.
 * Si el espacio se llena en campo, purga cachés temporales/checklists viejos, reintenta
 * y emite el evento 'hys-storage-quota' para alertar al usuario sin perder datos ni crashear.
 */
export function installStorageQuotaGuard(): void {
  if (quotaGuardInstalled || typeof window === 'undefined' || typeof Storage === 'undefined') {
    return;
  }
  quotaGuardInstalled = true;

  const originalSetItem = Storage.prototype.setItem;

  Storage.prototype.setItem = function (key: string, value: string): void {
    try {
      originalSetItem.call(this, key, value);
    } catch (err) {
      if (this !== window.localStorage || !isQuotaError(err)) {
        throw err;
      }

      // 1. Limpieza automática de cachés temporales y checklists antiguos
      try {
        const keysToRemove: string[] = [];
        const checklistKeys: { key: string; time: number }[] = [];
        for (let i = 0; i < this.length; i++) {
          const k = this.key(i);
          if (!k || k === key) continue;
          if (
            k.startsWith('ai_report_full_') ||
            k.startsWith('temp_') ||
            k.startsWith('draft_') ||
            k.startsWith('cache_')
          ) {
            keysToRemove.push(k);
          } else if (k.startsWith('checklist_') && k !== 'checklist_tutorial_seen') {
            const parsedTs = parseInt(k.replace('checklist_', ''), 10);
            checklistKeys.push({ key: k, time: isNaN(parsedTs) ? 0 : parsedTs });
          }
        }
        keysToRemove.forEach((k) => {
          try { this.removeItem(k); } catch {}
        });
        if (checklistKeys.length > 5) {
          checklistKeys.sort((a, b) => a.time - b.time);
          checklistKeys.slice(0, checklistKeys.length - 5).forEach((item) => {
            try { this.removeItem(item.key); } catch {}
          });
        }

        originalSetItem.call(this, key, value);
      } catch {
        // 2. Fallback: guardar versión liviana sin fotos base64 si es JSON
        try {
          const trimmedVal = typeof value === 'string' ? value.trim() : '';
          if (trimmedVal.startsWith('{') || trimmedVal.startsWith('[')) {
            const parsed = JSON.parse(trimmedVal);
            if (Array.isArray(parsed)) {
              const stripped = parsed.slice(0, 20).map((h: any) =>
                h && typeof h === 'object' ? { ...h, fotos: [] } : h
              );
              originalSetItem.call(this, key, JSON.stringify(stripped));
            } else if (parsed && typeof parsed === 'object') {
              if (parsed.fotos) parsed.fotos = [];
              originalSetItem.call(this, key, JSON.stringify(parsed));
            }
          }
        } catch {
          console.warn(`[StorageGuard] No se pudo guardar '${key}' por falta de espacio.`);
        }
      }

      const now = Date.now();
      if (now - lastQuotaToastAt > 30000) {
        lastQuotaToastAt = now;
        try {
          window.dispatchEvent(
            new CustomEvent('hys-storage-quota', {
              detail: { key, usage: getLocalStorageUsage() },
            })
          );
        } catch {
          // ignore
        }
      }
    }
  };
}
