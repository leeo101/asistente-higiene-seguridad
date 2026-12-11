import type { PPEItem } from '../types/ppe';
import { OFFICIAL_PPE_USEFUL_LIFE, CRITICAL_PPE_TYPES } from '../types/ppe';

export type PPEStatusFilter = 'all' | 'active' | 'expiring' | 'expired' | 'uncertified';

export interface PPEKitPresetItem {
  type: string;
  certStandard: string;
  certNumber: string;
  lifeMonths: number;
  hasARMark?: boolean;
}

export interface PPEKitPreset {
  id: string;
  label: string;
  shortLabel: string;
  normativeHint: string;
  items: PPEKitPresetItem[];
}

export const PPE_KIT_PRESETS: PPEKitPreset[] = [
  {
    id: 'kit_obra',
    label: 'Kit Obra / Construcción',
    shortLabel: 'Obra / Construcción',
    normativeHint: 'Dec. 911/96 · Res. SRT 299/11',
    items: [
      { type: 'Casco de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3620 (Tipo I Clase B/E)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Casco de seguridad'] || 60, hasARMark: true },
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12, hasARMark: true },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 24, hasARMark: true },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Riesgos Mecánicos)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 6, hasARMark: true },
      { type: 'Chaleco reflectivo', certStandard: 'IRAM', certNumber: 'IRAM 3859 (Alta Visibilidad)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Chaleco reflectivo'] || 12, hasARMark: true },
    ],
  },
  {
    id: 'kit_altura',
    label: 'Kit Trabajo en Altura',
    shortLabel: 'Trabajo en Altura',
    normativeHint: 'Res. SRT 61/23 · IRAM 3622',
    items: [
      { type: 'Arnés de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3622-1 (Anticaídas 22 kN)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Arnés de seguridad'] || 60, hasARMark: true },
      { type: 'Casco de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3620 (con Mentonera 4 ptos)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Casco de seguridad'] || 60, hasARMark: true },
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Antideslizante)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12, hasARMark: true },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 24, hasARMark: true },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Agarre Mecánico)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 6, hasARMark: true },
    ],
  },
  {
    id: 'kit_taller',
    label: 'Kit Taller / Soldadura',
    shortLabel: 'Taller / Soldadura',
    normativeHint: 'Dec. 351/79 · NFPA 51B',
    items: [
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12, hasARMark: true },
      { type: 'Careta facial', certStandard: 'IRAM', certNumber: 'IRAM 3630 (Impacto / Soldadura)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Careta facial'] || 24, hasARMark: true },
      { type: 'Delantal de cuero', certStandard: 'IRAM', certNumber: 'IRAM 3608 (Soldador)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Delantal de cuero'] || 12, hasARMark: true },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Descarne / Soldador)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 6, hasARMark: true },
      { type: 'Protector auditivo', certStandard: 'IRAM', certNumber: 'IRAM 4060 / ANSI S3.19 (NRR)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Protector auditivo'] || 12, hasARMark: true },
    ],
  },
  {
    id: 'kit_electrico',
    label: 'Kit Riesgo Eléctrico',
    shortLabel: 'Riesgo Eléctrico',
    normativeHint: 'Res. SRT 3068/14 · IRAM 3604',
    items: [
      { type: 'Casco de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3620 (Clase E Dieléctrico)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Casco de seguridad'] || 60, hasARMark: true },
      { type: 'Guantes dieléctricos', certStandard: 'IRAM', certNumber: 'IRAM 3604 (Clase 0 1000V)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes dieléctricos'] || 6, hasARMark: true },
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Dieléctrico)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12, hasARMark: true },
      { type: 'Ropa ignífuga', certStandard: 'NFPA', certNumber: 'NFPA 70E / 2112 (Arco Eléctrico)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Ropa ignífuga'] || 24, hasARMark: true },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 24, hasARMark: true },
    ],
  },
  {
    id: 'kit_quimico',
    label: 'Kit Químico / Laboratorio',
    shortLabel: 'Químico / Lab.',
    normativeHint: 'Res. SRT 801/15 SGA · Res. 295/03',
    items: [
      { type: 'Mascarilla / Respirador', certStandard: 'NIOSH', certNumber: 'NIOSH / IRAM 3648 (Vapores Org.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Mascarilla / Respirador'] || 6, hasARMark: true },
      { type: 'Traje químico', certStandard: 'EN (Europeo)', certNumber: 'EN 14605 / Tipo 3-4', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Traje químico'] || 12, hasARMark: true },
      { type: 'Careta facial', certStandard: 'IRAM', certNumber: 'IRAM 3630 (Salpicaduras Químicas)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Careta facial'] || 24, hasARMark: true },
      { type: 'Guantes de trabajo', certStandard: 'EN (Europeo)', certNumber: 'EN 374 (Nitrilo / Neopreno)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 6, hasARMark: true },
      { type: 'Botas de goma', certStandard: 'IRAM', certNumber: 'IRAM 3610 (PVC / Nitrilo)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Botas de goma'] || 12, hasARMark: true },
    ],
  },
  {
    id: 'kit_deposito',
    label: 'Kit Depósito / Logística',
    shortLabel: 'Depósito / Logística',
    normativeHint: 'Res. SRT 960/15 · Res. 299/11',
    items: [
      { type: 'Calzado de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3610 (Puntera Acero/Comp.)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Calzado de seguridad'] || 12, hasARMark: true },
      { type: 'Chaleco reflectivo', certStandard: 'IRAM', certNumber: 'IRAM 3859 (Alta Visibilidad)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Chaleco reflectivo'] || 12, hasARMark: true },
      { type: 'Guantes de trabajo', certStandard: 'IRAM', certNumber: 'IRAM 3601 (Riesgos Mecánicos)', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Guantes de trabajo'] || 6, hasARMark: true },
      { type: 'Lentes de seguridad', certStandard: 'IRAM', certNumber: 'IRAM 3630 / ANSI Z87.1', lifeMonths: OFFICIAL_PPE_USEFUL_LIFE['Lentes de seguridad'] || 24, hasARMark: true },
    ],
  },
];

export interface PPEWorkerSuggestion {
  name: string;
  dni: string;
  puesto: string;
  company?: string;
}

export interface PPEWorkerDossier {
  workerKey: string;
  workerName: string;
  workerDni: string;
  puesto: string;
  company: string;
  items: PPEItem[];
  vigentes: number;
  porVencer: number;
  vencidos: number;
  sinCertCritica: number;
  coveragePercent: number;
  dictamen: 'CONFORME' | 'OBSERVADO' | 'NO CONFORME';
  latestSignature: string | null;
  lastDeliveryDate: string;
}

export interface PPEBatchLineInput {
  type: string;
  custom?: string;
  brand?: string;
  model?: string;
  size?: string;
  quantity?: string | number;
  lifeMonths?: string | number;
  certStandard?: string;
  certNumber?: string;
  hasARMark?: boolean;
  batchNumber?: string;
  manufactureDate?: string;
  notes?: string;
}

export function getPPELocalTodayIso(ref: Date = new Date()): string {
  const y = ref.getFullYear();
  const m = String(ref.getMonth() + 1).padStart(2, '0');
  const d = String(ref.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parsePPELocalDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatPPEDateAr(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parsePPELocalDate(dateStr);
  if (!d) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function normalizePPESearch(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isPPECriticalType(type?: string): boolean {
  const clean = String(type || '').toLowerCase();
  return CRITICAL_PPE_TYPES.some((ct) => clean.includes(ct.toLowerCase()));
}

export function isPPECertificationMissing(item: Pick<PPEItem, 'type' | 'certStandard' | 'certNumber' | 'hasARMark'>): boolean {
  if (!isPPECriticalType(item.type)) return false;
  const hasCert = Boolean(
    (item.certStandard && item.certStandard.trim()) &&
    ((item.certNumber && item.certNumber.trim()) || item.hasARMark)
  );
  return !hasCert;
}

export function getPPEExpiryIso(purchaseDate?: string, lifeMonths?: number | string): string | null {
  if (!purchaseDate || !lifeMonths) return null;
  const months = Number(lifeMonths);
  if (!months || months <= 0) return null;
  const start = parsePPELocalDate(purchaseDate);
  if (!start) return null;
  const expiry = new Date(start.getFullYear(), start.getMonth() + months, start.getDate(), 12, 0, 0);
  return getPPELocalTodayIso(expiry);
}

export function getPPEDaysRemaining(
  purchaseDate?: string,
  lifeMonths?: number | string,
  now: Date = new Date()
): number | null {
  const expiryIso = getPPEExpiryIso(purchaseDate, lifeMonths);
  if (!expiryIso) return null;
  const expiry = parsePPELocalDate(expiryIso);
  if (!expiry) return null;
  const refMid = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  return Math.round((expiry.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));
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

export function filterPPEByCompany(
  items: PPEItem[],
  activeCompany?: { id?: string; name?: string } | null
): PPEItem[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany?.name && !activeCompany?.id) return list;
  const targetName = normalizePPESearch(activeCompany.name || '');
  return list.filter((item) => {
    if (item.companyId && activeCompany.id) {
      return item.companyId === activeCompany.id;
    }
    const itemCompany = normalizePPESearch(item.company || '');
    if (!itemCompany) return true; // Keep legacy unassigned records visible
    return !targetName || itemCompany.includes(targetName) || targetName.includes(itemCompany);
  });
}

export function filterPPEItems(
  items: PPEItem[],
  params: { search?: string; status?: PPEStatusFilter; now?: Date }
): PPEItem[] {
  const q = normalizePPESearch(params.search || '');
  const status = params.status || 'all';
  const now = params.now || new Date();

  return (Array.isArray(items) ? items : []).filter((item) => {
    if (status === 'uncertified') {
      if (!isPPECertificationMissing(item)) return false;
    } else if (status !== 'all') {
      const st = getPPEItemStatus(item, now);
      if (st !== status) return false;
    }
    if (!q) return true;
    const hay = normalizePPESearch(
      [
        item.type,
        item.responsible,
        item.workerDni,
        item.puesto,
        item.company,
        item.brand,
        item.model,
        item.size,
        item.batchNumber,
        item.certStandard,
        item.certNumber,
      ]
        .filter(Boolean)
        .join(' ')
    );
    return hay.includes(q);
  });
}

export function groupPPEByWorker(items: PPEItem[], now: Date = new Date()): PPEWorkerDossier[] {
  const map = new Map<string, PPEItem[]>();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const name = String(item.responsible || 'Sin asignar').trim() || 'Sin asignar';
    const key = normalizePPESearch(name);
    const list = map.get(key) || [];
    list.push(item);
    map.set(key, list);
  });

  const dossiers: PPEWorkerDossier[] = [];
  map.forEach((workerItems, workerKey) => {
    const sorted = [...workerItems].sort((a, b) =>
      String(b.purchaseDate || '').localeCompare(String(a.purchaseDate || ''))
    );
    const first = sorted[0];
    let vigentes = 0;
    let porVencer = 0;
    let vencidos = 0;
    let sinCertCritica = 0;

    sorted.forEach((it) => {
      const st = getPPEItemStatus(it, now);
      if (st === 'expired') vencidos++;
      else if (st === 'expiring') porVencer++;
      else vigentes++;
      if (isPPECertificationMissing(it)) sinCertCritica++;
    });

    const total = sorted.length;
    const coveragePercent = total > 0 ? Math.round(((vigentes + porVencer) / total) * 100) : 100;
    const dictamen: PPEWorkerDossier['dictamen'] =
      vencidos > 0 || sinCertCritica > 0
        ? 'NO CONFORME'
        : porVencer > 0
        ? 'OBSERVADO'
        : 'CONFORME';

    const latestSignature = sorted.find((i) => i.signature)?.signature || null;
    const workerDni = sorted.find((i) => i.workerDni)?.workerDni || '';
    const puesto = sorted.find((i) => i.puesto)?.puesto || '';
    const company = sorted.find((i) => i.company)?.company || '';

    dossiers.push({
      workerKey,
      workerName: first.responsible || 'Sin asignar',
      workerDni,
      puesto,
      company,
      items: sorted,
      vigentes,
      porVencer,
      vencidos,
      sinCertCritica,
      coveragePercent,
      dictamen,
      latestSignature,
      lastDeliveryDate: first.purchaseDate || '',
    });
  });

  return dossiers.sort((a, b) => {
    const rank = { 'NO CONFORME': 0, OBSERVADO: 1, CONFORME: 2 };
    if (rank[a.dictamen] !== rank[b.dictamen]) return rank[a.dictamen] - rank[b.dictamen];
    return a.workerName.localeCompare(b.workerName, 'es');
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
  todayIso: string = getPPELocalTodayIso()
): Record<string, any> {
  return {
    id: '',
    type: item.type,
    custom: '',
    responsible: item.responsible || '',
    workerDni: item.workerDni || '',
    puesto: item.puesto || '',
    company: item.company || '',
    companyId: item.companyId || '',
    deliveryReason: 'Reposición por Vencimiento',
    size: item.size || '',
    brand: item.brand || '',
    model: item.model || '',
    quantity: String(item.quantity || '1'),
    purchaseDate: todayIso,
    lifeMonths: String(item.lifeMonths || OFFICIAL_PPE_USEFUL_LIFE[item.type] || 12),
    certStandard: item.certStandard || 'IRAM',
    certNumber: item.certNumber || '',
    hasARMark: item.hasARMark ?? true,
    batchNumber: '',
    manufactureDate: '',
    trained: item.trained ?? true,
    notes: `Reposición de entrega anterior (${formatPPEDateAr(item.purchaseDate)}).`,
    signature: null,
    addedAt: '',
  };
}

export function buildPPEBatchItems(params: {
  lines: PPEBatchLineInput[];
  responsible: string;
  workerDni?: string;
  puesto?: string;
  company?: string;
  companyId?: string;
  purchaseDate: string;
  deliveryReason?: string;
  trained?: boolean;
  signature?: string | null;
}): PPEItem[] {
  const baseTs = Date.now();
  return params.lines.map((line, idx) => {
    const resolvedType = line.type === 'Otro' ? (line.custom || 'Otro').trim() : line.type;
    return {
      id: baseTs + idx,
      type: resolvedType,
      responsible: params.responsible.trim(),
      workerDni: (params.workerDni || '').trim(),
      puesto: (params.puesto || '').trim(),
      company: (params.company || '').trim(),
      companyId: params.companyId || undefined,
      deliveryReason: params.deliveryReason || 'Dotación Inicial / Ingreso',
      size: (line.size || '').trim(),
      brand: (line.brand || '').trim(),
      model: (line.model || '').trim(),
      quantity: String(line.quantity || '1'),
      purchaseDate: params.purchaseDate,
      lifeMonths: Number(line.lifeMonths) || OFFICIAL_PPE_USEFUL_LIFE[resolvedType] || 12,
      certStandard: (line.certStandard || 'IRAM').trim(),
      certNumber: (line.certNumber || '').trim(),
      hasARMark: line.hasARMark ?? true,
      batchNumber: (line.batchNumber || '').trim() || undefined,
      manufactureDate: (line.manufactureDate || '').trim() || undefined,
      trained: params.trained ?? true,
      notes: (line.notes || '').trim(),
      signature: params.signature || null,
      addedAt: new Date().toISOString(),
    };
  });
}

export function buildPPEKitItems(params: {
  kit: PPEKitPreset;
  responsible: string;
  workerDni?: string;
  puesto?: string;
  company?: string;
  companyId?: string;
  purchaseDate: string;
  deliveryReason?: string;
  trained?: boolean;
  signature?: string | null;
}): PPEItem[] {
  return buildPPEBatchItems({
    lines: params.kit.items.map((ki) => ({
      type: ki.type,
      certStandard: ki.certStandard,
      certNumber: ki.certNumber,
      lifeMonths: ki.lifeMonths,
      hasARMark: ki.hasARMark ?? true,
      notes: `Cargado con ${params.kit.label}`,
    })),
    responsible: params.responsible,
    workerDni: params.workerDni,
    puesto: params.puesto,
    company: params.company,
    companyId: params.companyId,
    purchaseDate: params.purchaseDate,
    deliveryReason: params.deliveryReason,
    trained: params.trained,
    signature: params.signature,
  });
}

export function buildExpiredPPECapaPayload(params: {
  expiredItems: PPEItem[];
  company?: string;
  responsible?: string;
}): Record<string, any> | null {
  if (!Array.isArray(params.expiredItems) || params.expiredItems.length === 0) return null;
  const now = new Date();
  const dueDate = getPPELocalTodayIso(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  const summaryLines = params.expiredItems
    .slice(0, 8)
    .map((i) => `${i.type} (${i.responsible || 'Trabajador'})`)
    .join(', ');
  const extra = params.expiredItems.length > 8 ? ` y ${params.expiredItems.length - 8} más` : '';

  return {
    id: `CAPA-EPP-${Date.now()}`,
    title: `Reposición Urgente de ${params.expiredItems.length} EPP Vencido(s) — Res. SRT 299/11`,
    description: `Se detectaron ${params.expiredItems.length} elemento(s) de protección personal con vida útil vencida o sin certificación obligatoria que requieren recambio inmediato y registro en Constancia Res. SRT 299/11: ${summaryLines}${extra}.`,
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
