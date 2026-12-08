import type { PPEItem } from '../types/ppe';
import { OFFICIAL_PPE_USEFUL_LIFE } from '../types/ppe';

export type PPEStatusFilter = 'all' | 'active' | 'expiring' | 'expired';

export interface PPEKitPreset {
  id: string;
  label: string;
  shortLabel: string;
  items: Array<{
    type: string;
    certStandard: string;
    certNumber: string;
    lifeMonths: number;
  }>;
}

export const PPE_KIT_PRESETS: PPEKitPreset[] = [
  {
    id: 'kit_obra',
    label: 'Kit Obra / Construcción',
    shortLabel: 'Obra / Construcción',
    items: [
      { type: 'Casco de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3620 (Tipo I Clase B/E)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Casco de seguridad'] || 24 },
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12 },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 6 },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Riesgos Mecánicos)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 3 },
      { type: 'Chaleco reflectivo', certStandard: 'IRAM', certNumber: 'IRAM 3859 (Alta Visibilidad)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Chaleco reflectivo'] || 12 },
    ],
  },
  {
    id: 'kit_taller',
    label: 'Kit Taller / Soldadura',
    shortLabel: 'Taller / Soldadura',
    items: [
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12 },
      { type: 'Careta facial', certStandard: 'IRAM', certNumber: 'IRAM 3630 (Impacto)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Careta facial'] || 12 },
      { type: 'Delantal de cuero', certStandard: 'IRAM', certNumber: 'IRAM 3608 (Soldador)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Delantal de cuero'] || 12 },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Riesgos Mecánicos)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 3 },
      { type: 'Protector auditivo', certStandard: 'IRAM', certNumber: 'IRAM 4060 / ANSI S3.19 (NRR)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Protector auditivo'] || 6 },
    ],
  },
  {
    id: 'kit_electrico',
    label: 'Kit Riesgo Eléctrico',
    shortLabel: 'Riesgo Eléctrico',
    items: [
      { type: 'Casco de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3620 (Clase E Dieléctrico)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Casco de seguridad'] || 24 },
      { type: 'Guantes dieléctricos', certStandard: 'IRAM', certNumber: 'IRAM 3604 (Clase 0 1000V)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes dieléctricos'] || 6 },
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Dieléctrico)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12 },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 6 },
    ],
  },
  {
    id: 'kit_deposito',
    label: 'Kit Depósito / Logística',
    shortLabel: 'Depósito / Logística',
    items: [
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12 },
      { type: 'Chaleco reflectivo', certStandard: 'IRAM', certNumber: 'IRAM 3859 (Alta Visibilidad)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Chaleco reflectivo'] || 12 },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Riesgos Mecánicos)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 3 },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 6 },
    ],
  },
];

export interface PPEWorkerSuggestion {
  name: string;
  dni: string;
  puesto: string;
  company?: string;
}

export function getPPEDaysRemaining(
  purchaseDate?: string,
  lifeMonths?: number | string,
  now: Date = new Date()
): number | null {
  if (!purchaseDate || !lifeMonths) return null;
  const expiry = new Date(purchaseDate);
  if (Number.isNaN(expiry.getTime())) return null;
  expiry.setMonth(expiry.getMonth() + Number(lifeMonths));
  return Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function getPPEItemStatus(
  item: Pick<PPEItem, 'purchaseDate' | 'lifeMonths'>,
  now: Date = new Date()
): 'active' | 'expiring' | 'expired' {
  const days = getPPEDaysRemaining(item.purchaseDate, item.lifeMonths, now);
  if (days === null) return 'active';
  if (days < 0) return 'expired';
  if (days <= 30) return 'expiring';
  return 'active';
}

export function filterPPEItems(
  items: PPEItem[],
  params: { search?: string; status?: PPEStatusFilter; now?: Date }
): PPEItem[] {
  const q = String(params.search || '').toLowerCase().trim();
  const status = params.status || 'all';
  const now = params.now || new Date();

  return (Array.isArray(items) ? items : []).filter((item) => {
    if (status !== 'all') {
      const st = getPPEItemStatus(item, now);
      if (st !== status) return false;
    }
    if (!q) return true;
    const hay = [
      item.type,
      item.responsible,
      item.workerDni,
      item.puesto,
      item.company,
      item.brand,
      item.model,
      item.certStandard,
      item.certNumber,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

/**
 * Unifica sugerencias de trabajadores desde entregas previas de EPP (`ppe_items`),
 * Aptitudes Médicas (`ehs_medical_db`) y Nómina de Trabajadores (`ehs_workers_roster`).
 */
export function mergePPEWorkerSuggestions(
  ppeItems: PPEItem[] = [],
  medicalList: any[] = [],
  rosterList: any[] = []
): PPEWorkerSuggestion[] {
  const map = new Map<string, PPEWorkerSuggestion>();

  const upsert = (name: string, dni?: string, puesto?: string, company?: string) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const prev = map.get(key);
    if (!prev) {
      map.set(key, {
        name: cleanName,
        dni: String(dni || '').trim(),
        puesto: String(puesto || '').trim(),
        company: String(company || '').trim() || undefined,
      });
    } else {
      map.set(key, {
        name: prev.name,
        dni: prev.dni || String(dni || '').trim(),
        puesto: prev.puesto || String(puesto || '').trim(),
        company: prev.company || String(company || '').trim() || undefined,
      });
    }
  };

  if (Array.isArray(ppeItems)) {
    ppeItems.forEach((i) => upsert(i.responsible, i.workerDni, i.puesto, i.company));
  }
  if (Array.isArray(medicalList)) {
    medicalList.forEach((m) =>
      upsert(
        m?.nombre || m?.workerName || m?.fullName || m?.name,
        m?.dni || m?.cuil,
        m?.puesto || m?.sector || m?.area,
        m?.empresa || m?.company
      )
    );
  }
  if (Array.isArray(rosterList)) {
    rosterList.forEach((r) =>
      upsert(
        r?.nombre || r?.fullName || r?.name,
        r?.dni || r?.cuil,
        r?.puesto || r?.sector || r?.cargo,
        r?.empresa || r?.company
      )
    );
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function buildPPERenewalDraft(
  item: PPEItem,
  todayIso: string = new Date().toISOString().slice(0, 10)
): Record<string, any> {
  return {
    id: '',
    type: item.type,
    custom: '',
    responsible: item.responsible || '',
    workerDni: item.workerDni || '',
    puesto: item.puesto || '',
    company: item.company || '',
    deliveryReason: 'Reposición por Vencimiento',
    size: item.size || '',
    brand: item.brand || '',
    model: item.model || '',
    quantity: String(item.quantity || '1'),
    purchaseDate: todayIso,
    lifeMonths: String(item.lifeMonths || OFFICIAL_PPE_USEFUL_LIFE[item.type] || 12),
    certStandard: item.certStandard || 'IRAM',
    certNumber: item.certNumber || '',
    trained: item.trained ?? true,
    notes: `Reposición de entrega anterior (${item.purchaseDate || 'S/F'}).`,
    signature: null,
    addedAt: '',
  };
}

export function buildPPEKitItems(params: {
  kit: PPEKitPreset;
  responsible: string;
  workerDni?: string;
  puesto?: string;
  company?: string;
  purchaseDate: string;
  deliveryReason?: string;
  trained?: boolean;
  signature?: string | null;
}): PPEItem[] {
  const baseTs = Date.now();
  return params.kit.items.map((kitItem, idx) => ({
    id: baseTs + idx,
    type: kitItem.type,
    responsible: params.responsible.trim(),
    workerDni: (params.workerDni || '').trim(),
    puesto: (params.puesto || '').trim(),
    company: (params.company || '').trim(),
    deliveryReason: params.deliveryReason || 'Dotación Inicial / Ingreso',
    size: '',
    brand: '',
    model: '',
    quantity: '1',
    purchaseDate: params.purchaseDate,
    lifeMonths: kitItem.lifeMonths,
    certStandard: kitItem.certStandard,
    certNumber: kitItem.certNumber,
    trained: params.trained ?? true,
    notes: `Cargado con ${params.kit.label}`,
    signature: params.signature || null,
    addedAt: new Date().toISOString(),
  }));
}

export function buildExpiredPPECapaPayload(params: {
  expiredItems: PPEItem[];
  company?: string;
  responsible?: string;
}): Record<string, any> | null {
  if (!Array.isArray(params.expiredItems) || params.expiredItems.length === 0) return null;
  const now = new Date();
  const dueDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const summaryLines = params.expiredItems
    .slice(0, 8)
    .map((i) => `${i.type} (${i.responsible || 'Trabajador'})`)
    .join(', ');
  const extra = params.expiredItems.length > 8 ? ` y ${params.expiredItems.length - 8} más` : '';

  return {
    id: `CAPA-EPP-${Date.now()}`,
    title: `Reposición Urgente de ${params.expiredItems.length} EPP Vencido(s) — Res. SRT 299/11`,
    description: `Se detectaron ${params.expiredItems.length} elemento(s) de protección personal con vida útil vencida que requieren recambio inmediato y registro en Constancia Res. SRT 299/11: ${summaryLines}${extra}.`,
    source: 'Control y Entrega de EPP (Res. SRT 299/11)',
    capaType: 'corrective',
    priority: 'high',
    status: 'open',
    company: params.company || params.expiredItems[0]?.company || 'Empresa',
    sector: 'Dotación de Personal / Pañol EPP',
    responsible: params.responsible || 'Responsable de H&S / Compras',
    dueDate,
    normativeRef: 'Res. SRT 299/11 — Res. SIyC 18/25',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
