/**
 * cloudSync.ts
 * Funciones para sincronizar datos entre localStorage y Firestore.
 * Estructura: users/{uid}/{collectionKey} -> document con campo "items"
 */

import { db } from '../firebase';
import { safeJsonParse } from '../utils/storageHelper';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  setDoc,
  updateDoc,
  onSnapshot,
  DocumentSnapshot,
  QuerySnapshot,
  Unsubscribe
} from 'firebase/firestore';

// Tipos
export interface SyncItem {
  id: string | number;
  [key: string]: unknown;
}

export interface SyncDocument {
  updatedAt?: number;
  [key: string]: unknown;
}

export type SyncCallback<T> = (data: T) => void;

// Helpers
const userDocRef = (uid: string, key: string) => doc(db, 'users', uid, 'data', key);

/**
 * Dirty Queue Management (Offline Sync)
 */
const DIRTY_KEYS_STORAGE = 'ehs_dirty_keys';

export function getDirtyKeys(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DIRTY_KEYS_STORAGE) || '[]');
  } catch {
    return [];
  }
}

export function markAsDirty(key: string) {
  try {
    const dirty = new Set(getDirtyKeys());
    dirty.add(key);
    localStorage.setItem(DIRTY_KEYS_STORAGE, JSON.stringify(Array.from(dirty)));
  } catch (e) {
    console.warn('[SyncQueue] No se pudo guardar dirty key:', e);
  }
}

export function removeFromDirty(key: string) {
  try {
    const dirty = new Set(getDirtyKeys());
    dirty.delete(key);
    localStorage.setItem(DIRTY_KEYS_STORAGE, JSON.stringify(Array.from(dirty)));
  } catch (e) {
    console.warn('[SyncQueue] No se pudo remover dirty key:', e);
  }
}

/**
 * Process the Dirty Queue (uploads everything that failed while offline)
 */
export async function processSyncQueue(uid: string): Promise<void> {
  if (!uid) return;
  const dirtyKeys = getDirtyKeys();
  if (dirtyKeys.length === 0) return;

  for (const key of dirtyKeys) {
    const raw = localStorage.getItem(key);
    if (!raw) {
        removeFromDirty(key);
        continue;
    }
    
    try {
      if (SYNC_COLLECTIONS.includes(key)) {
        const items = safeJsonParse<SyncItem[]>(raw, []);
        await saveCollection(uid, key, items);
      } else if (SYNC_DOCUMENTS.includes(key) && key !== 'subscriptionData') {
        const docData = safeJsonParse<SyncDocument>(raw, {});
        await saveDocument(uid, key, docData);
      } else if (SYNC_VALUES.includes(key)) {
        await saveValue(uid, key, raw);
      }
      removeFromDirty(key);
    } catch (e) {
      console.warn(`[SyncQueue] Fallo al sincronizar pendiente ${key}`, e);
    }
  }
}

/**
 * Escucha cambios en tiempo real en un documento de usuario.
 */
export function listenToCollection<T = SyncItem>(
  uid: string,
  key: string,
  callback: SyncCallback<T[]>
): Unsubscribe {
  if (!uid) return () => {};
  
  return onSnapshot(userDocRef(uid, key), (snap: DocumentSnapshot) => {
    try {
      if (snap.exists()) {
        const data = snap.data() as { items?: T[] };
        callback(data.items || []);
      } else {
        callback([]);
      }
    } catch (err) {
      console.warn(`[cloudSync] Error en callback de listenToCollection(${key}):`, err);
    }
  });
}

/**
 * Escucha cambios en tiempo real en un documento simple.
 */
export function listenToDocument<T = SyncDocument>(
  uid: string,
  key: string,
  callback: SyncCallback<T | null>
): Unsubscribe {
  if (!uid) return () => {};
  
  return onSnapshot(userDocRef(uid, key), (snap: DocumentSnapshot) => {
    try {
      if (snap.exists()) {
        const data = snap.data() as T & { updatedAt?: number };
        const { updatedAt, ...rest } = data;
        callback(rest as T);
      } else {
        callback(null);
      }
    } catch (err) {
      console.warn(`[cloudSync] Error en callback de listenToDocument(${key}):`, err);
    }
  });
}

/**
 * Escucha cambios en tiempo real en un valor simple guardado con saveValue.
 */
export function listenToValue<T = string | boolean>(
  uid: string,
  key: string,
  callback: SyncCallback<T | null>
): Unsubscribe {
  if (!uid) return () => {};
  
  return onSnapshot(userDocRef(uid, key), (snap: DocumentSnapshot) => {
    try {
      if (snap.exists()) {
        const data = snap.data() as { value?: T };
        callback(data.value ?? null);
      } else {
        callback(null);
      }
    } catch (err) {
      console.warn(`[cloudSync] Error en callback de listenToValue(${key}):`, err);
    }
  });
}

/**
 * Guarda un valor simple (string o bool) envuelto en un objeto.
 */
export async function saveValue<T = string | boolean>(
  uid: string,
  key: string,
  value: T
): Promise<void> {
  if (!uid) return;
  
  try {
    await setDoc(
      userDocRef(uid, key),
      { value, updatedAt: Date.now() },
      { merge: true }
    );
  } catch (error) {
    console.warn(`[Sync] Error saving value ${key}:`, (error as Error).message);
  }
}

/**
 * Carga un valor simple desde Firestore (complemento de saveValue).
 */
export async function getValue<T = string | boolean>(
  uid: string,
  key: string
): Promise<T | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(userDocRef(uid, key));
    if (snap.exists()) {
      const data = snap.data() as { value?: T };
      return data.value ?? null;
    }
  } catch (error) {
    console.warn(`[Sync] Error loading value ${key}:`, (error as Error).message);
  }
  return null;
}

/**
 * Guarda un array de items a Firestore para el usuario.
 */
export async function saveCollection<T = SyncItem>(
  uid: string,
  key: string,
  items: T[]
): Promise<void> {
  if (!uid) return;
  await setDoc(
    userDocRef(uid, key),
    { items, updatedAt: Date.now() },
    { merge: true }
  );
}

/**
 * Carga un array de items desde Firestore.
 * Retorna array vacío si no existe.
 */
export async function loadCollection<T = SyncItem>(
  uid: string,
  key: string
): Promise<T[]> {
  if (!uid) return [];
  
  try {
    const snap = await getDoc(userDocRef(uid, key));
    if (snap.exists()) {
      const data = snap.data() as { items?: T[] };
      return data.items || [];
    }
  } catch (error) {
    console.warn(`[Sync] Error loading ${key}:`, (error as Error).message);
  }
  
  return [];
}

/**
 * Guarda un objeto simple (no array) en Firestore.
 */
export async function saveDocument<T = SyncDocument>(
  uid: string,
  key: string,
  data: T
): Promise<void> {
  if (!uid || key === 'subscriptionData') return;
  await setDoc(
    userDocRef(uid, key),
    { ...data, updatedAt: Date.now() },
    { merge: true }
  );
}

/**
 * Carga un objeto simple desde Firestore.
 */
export async function loadDocument<T = SyncDocument>(
  uid: string,
  key: string
): Promise<T | null> {
  if (!uid) return null;
  
  try {
    const snap = await getDoc(userDocRef(uid, key));
    if (snap.exists()) {
      const data = snap.data() as T & { updatedAt?: number };
      const { updatedAt, ...rest } = data;
      return rest as T;
    }
  } catch (error) {
    console.warn(`[Sync] Error loading doc ${key}:`, (error as Error).message);
  }
  
  return null;
}

// Mapeo de categorías para QR público (con claves principales y alternativas)
export const CATEGORY_KEYS_MAP: Record<string, string[]> = {
  'ats': ['ats_history'],
  'camera': ['ai_camera_history'],
  'permit': ['work_permits_history'],
  'checklist': ['tool_checklists_history', 'checklists_history'],
  'fireload': ['fireload_history'],
  'matrix': ['risk_matrix_history'],
  'lighting': ['lighting_history'],
  'accident': ['accident_history'],
  'training': ['training_history', 'training_sessions_db'],
  'extinguisher': ['extintores_inventory', 'extinguishers_inventory', 'extinguisher_ai_history', 'extintores_history'],
  'extintor': ['extintores_inventory', 'extinguishers_inventory', 'extintores_history', 'extinguisher_ai_history'],
  'thermal': ['thermal_history'],
  'drill': ['drills_history', 'ehs_drills_db'],
  'stopcard': ['stop_cards_history'],
  'riskassessment': ['risk_assessment_history', 'risk_assessments_history'],
  'worker': ['workers_data'],
  'pasaporte': ['workers_data'],
  'legajo': ['workers_data'],
  'lifting': ['lifting_plans_db'],
  'loto': ['loto_procedures_db', 'loto_active_db'],
  'riskmap': ['risk_map_history'],
  'audit': ['ehs_audits_db'],
  'capa': ['ehs_capa_db'],
  'medical': ['ehs_medical_db'],
  'ergonomics': ['ergonomics_history'],
  'noise': ['noise_assessments_db'],
  'chemical': ['chemical_safety_db'],
  'confined': ['confined_space_permits_db', 'confined_space_permits'],
  'height': ['working_height_permits_db', 'working_at_height_permits'],
};

/**
 * Enriquecer un documento con atribución profesional pública mínima antes de compartirlo por QR.
 * SEGURIDAD: Nunca incluir PII privada (DNI, domicilio, teléfono, email) ni imágenes reutilizables de firma/sello.
 */
function enrichWithLocalProfile(item: Record<string, unknown>, category?: string): Record<string, unknown> {
  const enriched: Record<string, unknown> = { ...item };
  // Eliminar cualquier rastro previo de datos sensibles antes de publicar en colección pública
  delete enriched._sharedSignatureStampData;
  delete enriched.professionalSignature;
  delete enriched.professionalStamp;

  try {
    const lsPersonal = localStorage.getItem('personalData');
    const lsLogo = localStorage.getItem('companyLogo');

    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      const publicName = pd.name || pd.fullName || '';
      const publicLicense = pd.license || pd.matricula || '';
      const publicProfession = pd.profession || pd.title || '';

      if (!enriched.professionalName && publicName) {
        enriched.professionalName = publicName;
      }
      if (!enriched.professionalLicense && publicLicense) {
        enriched.professionalLicense = publicLicense;
      }
      // Solo atribución pública mínima (sin DNI, email, teléfono ni domicilio)
      enriched._sharedPersonalData = {
        name: publicName,
        fullName: publicName,
        license: publicLicense,
        matricula: publicLicense,
        profession: publicProfession
      };
    }
    if (lsLogo && !enriched._sharedCompanyLogo) {
      enriched._sharedCompanyLogo = lsLogo;
    }

    // Si es un matafuego, adjuntar la última inspección registrada en extintores_history si aún no la tiene
    if (category === 'extintor' || category === 'extinguisher') {
      const histRaw = localStorage.getItem('extintores_history');
      if (histRaw) {
        const hist = JSON.parse(histRaw);
        if (Array.isArray(hist)) {
          const matching = hist.filter(
            (h: any) => String(h.extintorId) === String(item.id) || String(h.id) === String(item.id)
          );
          if (matching.length > 0 && !enriched.lastInspectionData) {
            enriched.lastInspectionData = matching[matching.length - 1];
          }
        }
      }
    }
  } catch {
    /* ignore */
  }
  return enriched;
}

/**
 * Publica un documento específico en la colección pública `public_verifications`
 * para que cualquier persona que escanee el código QR pueda verlo sin iniciar sesión.
 */
export async function publishPublicVerification(
  uid: string,
  category: string,
  docId: string | number,
  explicitData?: Record<string, unknown>
): Promise<boolean> {
  if (!category || !docId) return false;

  let foundItem: Record<string, unknown> | null = explicitData ? { ...explicitData } : null;

  if (!foundItem && typeof window !== 'undefined') {
    // Caso especial Checklists: los ítems completos (activeSections, observaciones, firmas) viven en checklist_data_{docId}
    if (category === 'checklist') {
      try {
        const fullRaw = localStorage.getItem(`checklist_data_${docId}`);
        if (fullRaw) {
          const fullParsed = JSON.parse(fullRaw);
          if (fullParsed && typeof fullParsed === 'object') {
            foundItem = { ...fullParsed, id: fullParsed.id || String(docId) };
          }
        }
      } catch {
        /* ignore */
      }
    }

    const candidateKeys = CATEGORY_KEYS_MAP[category] || [category];
    for (const key of candidateKeys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const match = parsed.find(
            (i: any) =>
              String(i.id) === String(docId) ||
              String(i.numero) === String(docId) ||
              String(i.dni) === String(docId)
          );
          if (match) {
            foundItem = foundItem ? { ...match, ...foundItem } : { ...match };
            // Intentar también sincronizar la colección del usuario en segundo plano
            if (uid && uid !== 'guest' && uid !== 'pub') {
              saveCollection(uid, key, parsed).catch(() => {});
            }
            break;
          }
        }
      } catch {
        /* ignore */
      }
    }
  }

  if (!foundItem) return false;

  const payload = {
    ...enrichWithLocalProfile(foundItem, category),
    _publicUid: uid || 'guest',
    _publicCategory: category,
    _publicDocId: String(docId),
    updatedAt: Date.now()
  };

  try {
    const safeUid = uid || 'guest';
    const primaryDocId = `${safeUid}_${category}_${docId}`.replace(/[/\\?#]/g, '_');
    const fallbackDocId = `${category}_${docId}`.replace(/[/\\?#]/g, '_');

    try {
      await setDoc(doc(db, 'public_verifications', primaryDocId), payload, { merge: true });
      await setDoc(doc(db, 'public_verifications', fallbackDocId), payload, { merge: true });
      return true;
    } catch (sizeErr) {
      // Si falla por exceder el límite de 1 MB de Firestore (ej: fotos pesadas), reintentar recortando fotos pesadas
      const litePayload: Record<string, unknown> = { ...payload };
      if (Array.isArray(litePayload.fotos)) {
        litePayload.fotos = (litePayload.fotos as any[]).slice(0, 2);
      }
      if (typeof litePayload.backgroundImage === 'string' && (litePayload.backgroundImage as string).length > 350000) {
        delete litePayload.backgroundImage;
      }
      await setDoc(doc(db, 'public_verifications', primaryDocId), litePayload, { merge: true });
      await setDoc(doc(db, 'public_verifications', fallbackDocId), litePayload, { merge: true });
      console.warn('[cloudSync] Publicado en modo liviano por tamaño:', (sizeErr as Error).message);
      return true;
    }
  } catch (err) {
    console.warn('[cloudSync] No se pudo publicar en public_verifications:', (err as Error).message);
    return false;
  }
}

/**
 * Publica un snapshot visual HTML de cualquier documento (#pdf-content) para compartir por QR desde ShareModal.
 */
export async function publishPublicHtmlSnapshot(
  uid: string,
  snapshotId: string,
  title: string,
  htmlContent: string,
  isLandscape = false
): Promise<boolean> {
  if (!snapshotId || !htmlContent) return false;
  try {
    const safeUid = uid || 'guest';
    const docKey = `${safeUid}_snapshot_${snapshotId}`.replace(/[/\\?#]/g, '_');
    const payload = enrichWithLocalProfile({
      id: snapshotId,
      title,
      htmlSnapshot: htmlContent,
      isLandscape,
      _publicUid: safeUid,
      _publicCategory: 'snapshot',
      _publicDocId: snapshotId,
      updatedAt: Date.now()
    });
    await setDoc(doc(db, 'public_verifications', docKey), payload, { merge: true });
    await setDoc(doc(db, 'public_verifications', `snapshot_${snapshotId}`.replace(/[/\\?#]/g, '_')), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('[cloudSync] Error al guardar snapshot HTML público:', (err as Error).message);
    return false;
  }
}

/**
 * Busca un documento específico en `public_verifications` o dentro de las colecciones del usuario en Firestore.
 * Utilizado por el visor público de QR (sin necesidad de login).
 */
export async function fetchPublicDoc(
  uid: string,
  category: string,
  docId: string | number
): Promise<SyncItem | null> {
  if (!category || !docId) return null;

  const safeUid = uid || 'guest';

  // 1. Intentar leer desde public_verifications (funciona siempre sin login y contiene datos enriquecidos)
  const verificationKeys = [
    `${safeUid}_${category}_${docId}`.replace(/[/\\?#]/g, '_'),
    `${category}_${docId}`.replace(/[/\\?#]/g, '_'),
    String(docId).replace(/[/\\?#]/g, '_')
  ];

  for (const vKey of verificationKeys) {
    try {
      const vSnap = await getDoc(doc(db, 'public_verifications', vKey));
      if (vSnap.exists()) {
        const vData = vSnap.data() as SyncItem;
        return vData;
      }
    } catch {
      /* continue to next candidate */
    }
  }

  // 2. Si el usuario que escanea está en el mismo navegador (o tiene caché local), verificar localStorage
  if (typeof window !== 'undefined') {
    const localKeys = CATEGORY_KEYS_MAP[category] || [category];
    for (const lKey of localKeys) {
      try {
        const raw = localStorage.getItem(lKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const match = parsed.find(
              (i: any) =>
                String(i.id) === String(docId) ||
                String(i.numero) === String(docId) ||
                String(i.dni) === String(docId)
            );
            if (match) return enrichWithLocalProfile(match, category) as SyncItem;
          }
        }
      } catch {
        /* ignore */
      }
    }
  }

  // 3. Buscar en las colecciones sincronizadas del usuario en Firestore (users/{uid}/data/{key})
  if (uid && uid !== 'guest' && uid !== 'pub') {
    const candidateKeys = CATEGORY_KEYS_MAP[category] || [category];
    for (const firestoreKey of candidateKeys) {
      try {
        const snap = await getDoc(userDocRef(uid, firestoreKey));
        if (snap.exists()) {
          const data = snap.data() as { items?: SyncItem[] };
          const items = data.items || [];
          const found = items.find(
            (i: any) =>
              String(i.id) === String(docId) ||
              String(i.numero) === String(docId) ||
              String(i.dni) === String(docId)
          );
          if (found) {
            // Adjuntar también personalData y signatureStampData del autor desde Firestore
            try {
              const [personalSnap, stampSnap] = await Promise.all([
                getDoc(userDocRef(uid, 'personalData')),
                getDoc(userDocRef(uid, 'signatureStampData'))
              ]);
              const enriched: Record<string, unknown> = { ...found };
              if (personalSnap.exists()) {
                const pd = personalSnap.data();
                enriched._sharedPersonalData = pd;
                if (!enriched.professionalName && (pd.name || pd.fullName)) {
                  enriched.professionalName = pd.name || pd.fullName;
                }
                if (!enriched.professionalLicense && (pd.license || pd.matricula)) {
                  enriched.professionalLicense = pd.license || pd.matricula;
                }
              }
              if (stampSnap.exists()) {
                const sd = stampSnap.data();
                enriched._sharedSignatureStampData = sd;
                if (!enriched.professionalSignature && sd.signature) {
                  enriched.professionalSignature = sd.signature;
                }
                if (!enriched.professionalStamp && sd.stamp) {
                  enriched.professionalStamp = sd.stamp;
                }
              }
              // Si es un extintor, buscar también su última inspección en extintores_history
              if ((category === 'extintor' || category === 'extinguisher') && !enriched.lastInspectionData) {
                try {
                  const histSnap = await getDoc(userDocRef(uid, 'extintores_history'));
                  if (histSnap.exists()) {
                    const histItems = (histSnap.data() as { items?: any[] }).items || [];
                    const matching = histItems.filter(
                      (h: any) => String(h.extintorId) === String(found.id) || String(h.id) === String(found.id)
                    );
                    if (matching.length > 0) {
                      enriched.lastInspectionData = matching[matching.length - 1];
                    }
                  }
                } catch {
                  /* ignore */
                }
              }
              return enriched as SyncItem;
            } catch {
              return found;
            }
          }
        }
      } catch (error) {
        console.warn(
          `[Sync] Error fetching public doc ${category}/${docId} in ${firestoreKey}:`,
          (error as Error).message
        );
      }
    }
  }

  return null;
}

/**
 * Obtiene el logo de un usuario para el visor público.
 */
export async function fetchPublicLogo(
  uid: string
): Promise<{ logo: string | null; show: boolean } | null> {
  if (!uid) return null;
  
  try {
    const logoSnap = await getDoc(userDocRef(uid, 'companyLogo'));
    const showSnap = await getDoc(userDocRef(uid, 'showCompanyLogo'));

    return {
      logo: logoSnap.exists() ? (logoSnap.data().value as string) : null,
      show: showSnap.exists() ? (showSnap.data().value as boolean) : true
    };
  } catch (error) {
    console.error(
      `[Sync] Error fetching public logo for ${uid}:`,
      (error as Error).message
    );
  }
  
  return null;
}

// ─── Colecciones a sincronizar ──────────────────────────────────────
export const SYNC_COLLECTIONS: string[] = [
  'inspections_history',
  'ats_history',
  'fireload_history',
  'risk_matrix_history',
  'reports_history',
  'tool_checklists_history',
  'ai_advisor_history',
  'lighting_history',
  'work_permits_history',
  'ai_camera_history',
  'ergonomics_history',
  'risk_assessments_history',
  'risk_assessment_history',
  'checklists_history',
  'ppe_items',
  'chemical_safety_db',
  'noise_assessments_db',
  'loto_procedures_db',
  'loto_active_db',
  'confined_space_permits',
  'confined_space_permits_db',
  'confined_space_active_db',
  'working_at_height_permits',
  'working_height_permits_db',
  'working_height_active_db',
  'ehs_audits_db',
  'ehs_medical_db',
  'ehs_toolbox_talks',
  'ehs_capa_db',
  'environmental_measurements_db',
  'environmental_stations_db',
  'environmental_incidents_db',
  'risk_map_history',
  'contractors_data',
  'workers_data',
  'extinguishers_inventory',
  'extintores_inventory',
  'extintores_history',
  'accident_history',
  'drills_history',
  'ehs_audit_findings_db',
  'ehs_drills_db',
  'evacuation_simulator_db',
  'fleet_inspections_db',
  'lifting_plans_db',
  'noise_workers_db',
  'safety_calendar_events',
  'stop_cards_history',
  'training_history',
  'training_sessions_db',
  'thermal_history',
  'legislation_favorites',
  'legislation_notes',
  'extinguisher_checks',
  'extinguisher_ai_history',
  'ops_tanks_hydros_db',
  'ops_rigging_gear_db',
  'ops_hydro_drivers_db',
  'ops_calibration_eq_db',
  'ops_cistern_pins_db',
  'ehs_alcohol_drug_db',
  'ehs_emergency_plans',
  'ai_general_camera_history'
];


export const SYNC_DOCUMENTS: string[] = [
  'personalData',
  'signatureStampData',
  'subscriptionData',
  'ehs_corporate_branding',
];

export const SYNC_VALUES: string[] = [
  'companyLogo',
  'showCompanyLogo',
  'primaryColor',
  'secondaryColor',
];

/**
 * Aplica un documento individual descargado de users/{uid}/data/{key} al localStorage.
 * Retorna true si hubo un cambio real respecto al valor local actual.
 */
function applyCloudDocToLocal(
  key: string,
  rawData: Record<string, unknown>,
  dirtyKeys: string[],
  fromCache: boolean
): boolean {
  if (!rawData || typeof rawData !== 'object') return false;

  // Caso especial: firma y sello (fusiona nube + local para no perder trazos válidos)
  if (key === 'signatureStampData') {
    const localRaw = localStorage.getItem('signatureStampData');
    const localParsed = localRaw ? safeJsonParse<any>(localRaw, null) : null;
    const cloudSig =
      typeof rawData.signature === 'string' && rawData.signature.length > 3500
        ? rawData.signature
        : null;
    const localSig =
      typeof localParsed?.signature === 'string' && localParsed.signature.length > 3500
        ? localParsed.signature
        : null;
    const cloudStamp =
      typeof rawData.stamp === 'string' &&
      rawData.stamp.length > 150 &&
      rawData.stamp.length !== 3058
        ? rawData.stamp
        : null;
    const localStamp =
      typeof localParsed?.stamp === 'string' &&
      localParsed.stamp.length > 150 &&
      localParsed.stamp.length !== 3058
        ? localParsed.stamp
        : null;
    const merged = {
      signature: cloudSig || localSig || null,
      stamp: cloudStamp || localStamp || null
    };
    const nextStr = JSON.stringify(merged);
    if (localRaw !== nextStr) {
      try {
        localStorage.setItem(key, nextStr);
        if (merged.signature) {
          localStorage.setItem('capturedSignature', merged.signature);
        }
        removeFromDirty('signatureStampData');
        window.dispatchEvent(new Event('signatureStampUpdated'));
        return true;
      } catch (e) {
        console.warn(`[cloudSync] Fallo setItem en ${key}:`, e);
      }
    }
    return false;
  }

  if (dirtyKeys.includes(key)) return false;

  // 1. Colección (documento con campo `items: [...]`)
  if (Array.isArray(rawData.items)) {
    const items = rawData.items;
    const localRaw = localStorage.getItem(key);
    const localArr = safeJsonParse<unknown[]>(localRaw, []);
    // Nunca pisar datos locales existentes con un array vacío proveniente solo de caché offline
    if (fromCache && items.length === 0 && localArr.length > 0) return false;
    const nextStr = JSON.stringify(items);
    if (localRaw !== nextStr) {
      try {
        localStorage.setItem(key, nextStr);
        return true;
      } catch (e) {
        console.warn(`[cloudSync] Fallo setItem colección ${key}:`, e);
      }
    }
    return false;
  }

  // 2. Valor simple (SYNC_VALUES o documento con `{ value, updatedAt }`)
  if (SYNC_VALUES.includes(key) || ('value' in rawData && Object.keys(rawData).filter(k => k !== 'updatedAt').length === 1)) {
    let val = rawData.value;
    if (val === null || val === undefined) return false;
    if (typeof val === 'object' && val !== null && 'value' in (val as Record<string, unknown>)) {
      val = (val as Record<string, unknown>).value;
    }
    const strVal = String(val);
    if (localStorage.getItem(key) !== strVal) {
      try {
        localStorage.setItem(key, strVal);
        return true;
      } catch (e) {
        console.warn(`[cloudSync] Fallo setItem valor ${key}:`, e);
      }
    }
    return false;
  }

  // 3. Documento objeto (personalData, subscriptionData, ehs_corporate_branding, etc.)
  const { updatedAt: _u, ...rest } = rawData;
  if (Object.keys(rest).length === 0) return false;
  const nextStr = JSON.stringify(rest);
  if (localStorage.getItem(key) !== nextStr) {
    try {
      localStorage.setItem(key, nextStr);
      return true;
    } catch (e) {
      console.warn(`[cloudSync] Fallo setItem doc ${key}:`, e);
    }
  }
  return false;
}

/**
 * Al iniciar sesión: descarga TODOS los documentos de users/{uid}/data en UNA sola consulta
 * (rápido, sin perder colecciones nuevas y priorizando documentos livianos antes de fotos pesadas).
 */
export async function pullAllFromCloud(uid: string): Promise<number> {
  if (!uid) return 0;
  const dirtyKeys = getDirtyKeys();

  try {
    const colRef = collection(db, 'users', uid, 'data');
    // Forzar lectura directa del servidor para no quedar atrapado en caché IndexedDB vacía
    const snap = await getDocsFromServer(colRef).catch(() => getDocs(colRef));

    // Ordenar por tamaño ascendente para que datos críticos (ATS, coordenadas, perfil, reportes)
    // siempre entren en localStorage incluso si alguna colección con fotos roza la cuota de 5 MB.
    const entries = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      let size = 0;
      try {
        size = JSON.stringify(data).length;
      } catch {
        size = 0;
      }
      return { key: d.id, data, size };
    });
    entries.sort((a, b) => a.size - b.size);

    for (const entry of entries) {
      applyCloudDocToLocal(entry.key, entry.data, dirtyKeys, snap.metadata.fromCache);
    }
    return snap.size;
  } catch (error) {
    console.warn('[cloudSync] Error en pullAllFromCloud (getDocs):', (error as Error).message);
    throw error;
  }
}

/**
 * Listener unificado en tiempo real sobre toda la subcolección users/{uid}/data.
 * Reemplaza 68 listeners individuales por 1 sola suscripción eficiente y segura.
 */
export function listenToAllUserData(
  uid: string,
  onChanged: () => void
): Unsubscribe {
  if (!uid) return () => {};

  const colRef = collection(db, 'users', uid, 'data');
  return onSnapshot(
    colRef,
    (snap: QuerySnapshot) => {
      // Ignorar snapshots vacíos que vienen de caché offline sin haber recibido respuesta del servidor
      if (snap.metadata.fromCache && snap.empty) return;

      const dirtyKeys = getDirtyKeys();
      let changed = false;

      const entries = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        let size = 0;
        try {
          size = JSON.stringify(data).length;
        } catch {
          size = 0;
        }
        return { key: d.id, data, size };
      });
      entries.sort((a, b) => a.size - b.size);

      for (const entry of entries) {
        if (applyCloudDocToLocal(entry.key, entry.data, dirtyKeys, snap.metadata.fromCache)) {
          changed = true;
        }
      }

      if (changed) {
        onChanged();
      }
    },
    (err) => {
      console.warn('[cloudSync] Error en listenToAllUserData:', err.message);
    }
  );
}

/**
 * Sube TODO desde localStorage → Firestore (Force Sync / Backup).
 */
export async function pushAllToCloud(uid: string): Promise<void> {
  if (!uid) return;
  
  for (const key of SYNC_COLLECTIONS) {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const items = safeJsonParse<SyncItem[]>(raw, []);
        if (items.length > 0) {
          await saveCollection(uid, key, items);
        }
      } catch {
        // ignore
      }
    }
  }
  
  for (const key of SYNC_DOCUMENTS) {
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const docData = safeJsonParse<SyncDocument>(raw, {});
        if (Object.keys(docData).length > 0) {
          await saveDocument(uid, key, docData);
        }
      } catch {
        // ignore
      }
    }
  }

  for (const key of SYNC_VALUES) {
    const raw = localStorage.getItem(key);
    if (raw !== null && raw !== undefined) {
      try {
        await saveValue(uid, key, raw);
      } catch {
        // ignore
      }
    }
  }
}
