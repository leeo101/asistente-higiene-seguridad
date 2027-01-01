import JSZip from 'jszip';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { safeGetLocalStorage } from './storageHelper';

export interface DossierSectionConfig {
  id: string;
  folderName: string;
  title: string;
  description: string;
  icon: string;
  enabled: boolean;
  itemCount: number;
}

export interface DossierGenerationProgress {
  currentStep: string;
  percentage: number;
  completed: boolean;
}

export interface DossierGeneratorOptions {
  inspectorName?: string;
  inspectorReg?: string;
  companyFilter?: string;
  snapshot?: DossierSnapshot;
  includeMedicalSensitive?: boolean;
  includeJsonManifest?: boolean;
}

export type RubroReadinessStatus = 'vigente' | 'observado' | 'sin_registros';

export interface DossierRubroReadiness {
  id: string;
  label: string;
  count: number;
  expiredCount: number;
  status: RubroReadinessStatus;
  route: string;
}

export interface DossierReadinessSummary {
  items: DossierRubroReadiness[];
  vigenteCount: number;
  observadoCount: number;
  sinRegistrosCount: number;
  total: number;
  totalExpired: number;
  medicalExpiredCount: number;
  pct: number;
}

export interface DossierSnapshot {
  // Carpeta 01
  rgrl: any[];
  rar: any[];
  audits: any[];
  capas: any[];
  reports: any[];
  accidents: any[];
  riskMaps: any[];
  legalMatrix: any[];
  emergencyPlans: any[];
  pts: any[];
  constructionPrograms: any[];
  // Carpeta 02
  fireLoad: any[];
  lighting: any[];
  noise: any[];
  grounding: any[];
  ventilation: any[];
  environment: any[];
  ergonomics: any[];
  thermal: any[];
  // Carpeta 03
  extinguishers: any[];
  forklifts: any[];
  checklists: any[];
  fleet: any[];
  racks: any[];
  // Carpeta 04
  ats: any[];
  workPermits: any[];
  confinedSpace: any[];
  excavations: any[];
  lifting: any[];
  loto: any[];
  // Carpeta 05
  ppe: any[];
  trainings: any[];
  toolboxTalks: any[];
  medical: any[];
  psa: any[];
  contractors: any[];
  // Conteos agregados por carpeta
  folderCounts: {
    programas: number;
    mediciones: number;
    equipos: number;
    permisos: number;
    personal: number;
  };
  totalRecords: number;
}

export const DOSSIER_STORAGE_KEYS = {
  rgrl: ['rgrl_surveys_db', 'rgrl_history', 'rgrl_records'],
  rar: ['rar_surveys_db', 'rar_history', 'rar_records'],
  audits: ['ehs_audits_db'],
  capas: ['ehs_capa_db'],
  reports: ['reports_history', 'stop_cards_history'],
  accidents: ['accident_history'],
  riskMaps: ['risk_map_history'],
  legalMatrix: ['legal_matrix_db_default'],
  emergencyPlans: ['ehs_emergency_plans', 'drills_history', 'evacuation_simulator_db'],
  pts: ['hys_pts_procedures_data'],
  constructionPrograms: ['construction_safety_programs_db'],
  fireLoad: ['fireload_history'],
  lighting: ['lighting_history'],
  noise: ['noise_assessments_db', 'noise_measurements'],
  grounding: ['grounding_protocols_db', 'grounding_history'],
  ventilation: ['ventilation_studies_db', 'hys_ventilation_studies'],
  environment: ['industrial_environment_db', 'environmental_measurements_db', 'environmental_incidents_db', 'hazardous_waste_db', 'chemical_safety_db'],
  ergonomics: ['ergonomics_history'],
  thermal: ['thermal_history'],
  extinguishers: ['extinguishers_inventory', 'extintores_inventory', 'extintores_list', 'extinguisher_ai_history', 'extinguisher_checks'],
  forklifts: ['forklift_vehicles_db', 'forklift_checks_db'],
  checklists: ['tool_checklists_history'],
  fleet: ['fleet_inspections_db'],
  racks: ['hys_rack_systems_data', 'hys_rack_inspections_data'],
  ats: ['ats_history'],
  workPermits: ['work_permits_history', 'working_height_permits_db', 'working_at_height_permits_db', 'hot_work_permits_db'],
  confinedSpace: ['confined_space_permits_db'],
  excavations: ['excavation_permits_db'],
  lifting: ['lifting_plans_db'],
  loto: ['loto_procedures_db'],
  ppe: ['ppe_items', 'ppe_history', 'ppe_deliveries'],
  trainings: ['ehs_trainings_db', 'training_history', 'training_sessions'],
  toolboxTalks: ['ehs_toolbox_talks'],
  medical: ['ehs_medical_db'],
  psa: ['alcohol_drug_controls_db', 'psa_controls_db'],
  contractors: ['contractors_matrix_companies'],
} as const;

export function formatArgDate(val?: string | number | Date | null): string {
  if (!val) return '-';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    const argMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(trimmed);
    if (argMatch) return `${argMatch[1].padStart(2, '0')}/${argMatch[2].padStart(2, '0')}/${argMatch[3]}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function buildDossierZipFileName(companyName: string, date: Date = new Date()): string {
  const cleanCompany = String(companyName || 'Empresa')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42) || 'Empresa';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `Dossier_HS_${cleanCompany}_${dd}-${mm}-${yyyy}.zip`;
}

function parseDateSafe(val?: string | number | Date | null): Date | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (isoMatch) {
      return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 23, 59, 59);
    }
    const argMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(trimmed);
    if (argMatch) {
      return new Date(Number(argMatch[3]), Number(argMatch[2]) - 1, Number(argMatch[1]), 23, 59, 59);
    }
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isOlderThanDays(dateVal: any, days: number, now: Date): boolean {
  const d = parseDateSafe(dateVal);
  if (!d) return false;
  const diffMs = now.getTime() - d.getTime();
  return diffMs > days * 24 * 60 * 60 * 1000;
}

function isExpiredDate(dateVal: any, now: Date): boolean {
  const d = parseDateSafe(dateVal);
  if (!d) return false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  return d.getTime() < todayStart.getTime();
}

export function isExtinguisherExpiredOrIncomplete(ext: any, now: Date = new Date()): boolean {
  const vtoCarga = parseDateSafe(ext?.vencimientoRecarga || ext?.vencimientoCarga);
  const vtoPH = parseDateSafe(ext?.vencimientoPH);
  if (!vtoCarga || !vtoPH) return true;
  return isExpiredDate(vtoCarga, now) || isExpiredDate(vtoPH, now);
}

/**
 * Evalúa la vigencia real de los rubros del dossier cruzando vencimientos.
 */
export function evaluateDossierReadiness(
  snapshot: DossierSnapshot,
  now: Date = new Date()
): DossierReadinessSummary {
  const rgrlExpired = snapshot.rgrl.filter((r) =>
    r.vencimiento ? isExpiredDate(r.vencimiento, now) : isOlderThanDays(r.fecha || r.date || r.createdAt, 365, now)
  ).length;
  const rgrlAllExpired = snapshot.rgrl.length > 0 && rgrlExpired === snapshot.rgrl.length ? rgrlExpired : 0;

  const rarExpired = snapshot.rar.filter((r) =>
    r.vencimiento ? isExpiredDate(r.vencimiento, now) : isOlderThanDays(r.fecha || r.date || r.createdAt, 365, now)
  ).length;
  const rarAllExpired = snapshot.rar.length > 0 && rarExpired === snapshot.rar.length ? rarExpired : 0;

  const ppeExpired = snapshot.ppe.filter((p) => {
    if (p.expirationDate || p.vencimiento) {
      return isExpiredDate(p.expirationDate || p.vencimiento, now);
    }
    const base = parseDateSafe(p.purchaseDate || p.date || p.fecha);
    if (!base) return false;
    const months = Number(p.lifeMonths) || 12;
    const exp = new Date(base);
    exp.setMonth(exp.getMonth() + months);
    return isExpiredDate(exp, now);
  }).length;

  const capTotal = snapshot.trainings.length + snapshot.toolboxTalks.length;
  const trainingsExpired = snapshot.trainings.filter((t) =>
    t.expirationDate || t.vencimiento
      ? isExpiredDate(t.expirationDate || t.vencimiento, now)
      : isOlderThanDays(t.date || t.fecha || t.createdAt, 365, now)
  ).length;
  const capExpired =
    snapshot.trainings.length > 0 && trainingsExpired === snapshot.trainings.length ? trainingsExpired : 0;

  const extTotal = snapshot.extinguishers.length + snapshot.fireLoad.length;
  const extExpired = snapshot.extinguishers.filter((e) => isExtinguisherExpiredOrIncomplete(e, now)).length;

  const annualMeds = [
    ...snapshot.lighting,
    ...snapshot.noise,
    ...snapshot.grounding,
    ...snapshot.ventilation
  ];
  const medExpired = annualMeds.filter((m) =>
    m.nextDueDate || m.vencimiento || m.fechaVencimiento
      ? isExpiredDate(m.nextDueDate || m.vencimiento || m.fechaVencimiento, now)
      : isOlderThanDays(m.fecha || m.date || m.createdAt, 365, now)
  ).length;

  const medicalExpiredCount = snapshot.medical.filter((m) =>
    isExpiredDate(m.expirationDate || m.fechaVencimiento || m.vencimiento || m.nextExamDate, now)
  ).length;

  const buildItem = (
    id: string,
    label: string,
    count: number,
    expiredCount: number,
    route: string
  ): DossierRubroReadiness => {
    const status: RubroReadinessStatus =
      count === 0 ? 'sin_registros' : expiredCount > 0 ? 'observado' : 'vigente';
    return { id, label, count, expiredCount, status, route };
  };

  const items: DossierRubroReadiness[] = [
    buildItem('rgrl', 'RGRL (Res. 463/09)', snapshot.rgrl.length, rgrlAllExpired, '/rgrl'),
    buildItem('rar', 'RAR (Res. 37/10)', snapshot.rar.length, rarAllExpired, '/rar'),
    buildItem('epp', 'Entrega EPP (Res. 299/11)', snapshot.ppe.length, ppeExpired, '/ppe-tracker'),
    buildItem('cap', 'Capacitaciones y Charlas', capTotal, capExpired, '/training-management'),
    buildItem('ext', 'Extintores / Carga de Fuego', extTotal, extExpired, '/extintores'),
    buildItem('med', 'Mediciones (PAT / Lux / Ruido)', annualMeds.length, medExpired, '/lighting'),
  ];

  const vigenteCount = items.filter((i) => i.status === 'vigente').length;
  const observadoCount = items.filter((i) => i.status === 'observado').length;
  const sinRegistrosCount = items.filter((i) => i.status === 'sin_registros').length;
  const totalExpired = items.reduce((acc, i) => acc + i.expiredCount, 0);
  const pct = Math.round((vigenteCount / items.length) * 100);

  return {
    items,
    vigenteCount,
    observadoCount,
    sinRegistrosCount,
    total: items.length,
    totalExpired,
    medicalExpiredCount,
    pct,
  };
}

function matchesCompanyFilter(item: any, filterKey: string): boolean {
  if (!filterKey) return true;
  if (!item || typeof item !== 'object') return false;
  const text = [
    item.empresa,
    item.companyName,
    item.company,
    item.razonSocial,
    item.facilityName,
    item.establecimiento,
    item.client,
    item.clientCompanyName,
    item.companyInfo?.name,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return !text || text.includes(filterKey);
}

function readMergedKeys(
  keys: readonly string[],
  filterKey: string,
  reader: (key: string) => any[]
): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const key of keys) {
    const arr = reader(key);
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (!matchesCompanyFilter(item, filterKey)) continue;
      const dedupKey = item?.id ? `${key.split('_')[0]}:${item.id}` : JSON.stringify(item).slice(0, 120);
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      out.push(item);
    }
  }
  return out;
}

/**
 * Recolecta todos los registros reales de la plataforma filtrados por empresa activa.
 */
export function collectDossierData(
  companyFilter?: string,
  storageReader?: (key: string) => any[],
  options?: { includeMedicalSensitive?: boolean }
): DossierSnapshot {
  const filterKey = String(companyFilter || '').trim().toLowerCase();
  const reader = storageReader || ((k: string) => safeGetLocalStorage<any[]>(k, []));
  const includeMedical = options?.includeMedicalSensitive !== false;

  const rgrl = readMergedKeys(DOSSIER_STORAGE_KEYS.rgrl, filterKey, reader);
  const rar = readMergedKeys(DOSSIER_STORAGE_KEYS.rar, filterKey, reader);
  const audits = readMergedKeys(DOSSIER_STORAGE_KEYS.audits, filterKey, reader);
  const capas = readMergedKeys(DOSSIER_STORAGE_KEYS.capas, filterKey, reader);
  const reports = readMergedKeys(DOSSIER_STORAGE_KEYS.reports, filterKey, reader);
  const accidents = readMergedKeys(DOSSIER_STORAGE_KEYS.accidents, filterKey, reader);
  const riskMaps = readMergedKeys(DOSSIER_STORAGE_KEYS.riskMaps, filterKey, reader);
  const legalMatrixKeys: string[] = [...DOSSIER_STORAGE_KEYS.legalMatrix];
  if (!storageReader && typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('legal_matrix_db_') && !legalMatrixKeys.includes(k)) {
        legalMatrixKeys.push(k);
      }
    }
  }
  const legalMatrix = readMergedKeys(legalMatrixKeys, '', reader);
  const emergencyPlans = readMergedKeys(DOSSIER_STORAGE_KEYS.emergencyPlans, filterKey, reader);
  const pts = readMergedKeys(DOSSIER_STORAGE_KEYS.pts, filterKey, reader);
  const constructionPrograms = readMergedKeys(DOSSIER_STORAGE_KEYS.constructionPrograms, filterKey, reader);

  const fireLoad = readMergedKeys(DOSSIER_STORAGE_KEYS.fireLoad, filterKey, reader);
  const lighting = readMergedKeys(DOSSIER_STORAGE_KEYS.lighting, filterKey, reader);
  const noise = readMergedKeys(DOSSIER_STORAGE_KEYS.noise, filterKey, reader);
  const grounding = readMergedKeys(DOSSIER_STORAGE_KEYS.grounding, filterKey, reader);
  const ventilationKeys: string[] = [...DOSSIER_STORAGE_KEYS.ventilation];
  if (!storageReader && typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('ventilation_studies_db_') && !ventilationKeys.includes(k)) {
        ventilationKeys.push(k);
      }
    }
  }
  const ventilation = readMergedKeys(ventilationKeys, filterKey, reader);
  const environment = readMergedKeys(DOSSIER_STORAGE_KEYS.environment, filterKey, reader);
  const ergonomics = readMergedKeys(DOSSIER_STORAGE_KEYS.ergonomics, filterKey, reader);
  const thermal = readMergedKeys(DOSSIER_STORAGE_KEYS.thermal, filterKey, reader);

  const extinguishers = readMergedKeys(DOSSIER_STORAGE_KEYS.extinguishers, filterKey, reader);
  const forklifts = readMergedKeys(DOSSIER_STORAGE_KEYS.forklifts, filterKey, reader);
  const checklists = readMergedKeys(DOSSIER_STORAGE_KEYS.checklists, filterKey, reader);
  const fleet = readMergedKeys(DOSSIER_STORAGE_KEYS.fleet, filterKey, reader);
  const racks = readMergedKeys(DOSSIER_STORAGE_KEYS.racks, filterKey, reader);

  const ats = readMergedKeys(DOSSIER_STORAGE_KEYS.ats, filterKey, reader);
  const workPermits = readMergedKeys(DOSSIER_STORAGE_KEYS.workPermits, filterKey, reader);
  const confinedSpace = readMergedKeys(DOSSIER_STORAGE_KEYS.confinedSpace, filterKey, reader);
  const excavations = readMergedKeys(DOSSIER_STORAGE_KEYS.excavations, filterKey, reader);
  const lifting = readMergedKeys(DOSSIER_STORAGE_KEYS.lifting, filterKey, reader);
  const loto = readMergedKeys(DOSSIER_STORAGE_KEYS.loto, filterKey, reader);

  const ppe = readMergedKeys(DOSSIER_STORAGE_KEYS.ppe, filterKey, reader);
  const trainings = readMergedKeys(DOSSIER_STORAGE_KEYS.trainings, filterKey, reader);
  const toolboxTalks = readMergedKeys(DOSSIER_STORAGE_KEYS.toolboxTalks, filterKey, reader);
  const medical = includeMedical ? readMergedKeys(DOSSIER_STORAGE_KEYS.medical, filterKey, reader) : [];
  const psa = includeMedical ? readMergedKeys(DOSSIER_STORAGE_KEYS.psa, filterKey, reader) : [];
  const contractors = readMergedKeys(DOSSIER_STORAGE_KEYS.contractors, filterKey, reader);

  const folderCounts = {
    programas: rgrl.length + rar.length + audits.length + capas.length + reports.length + accidents.length + riskMaps.length + legalMatrix.length + emergencyPlans.length + pts.length + constructionPrograms.length,
    mediciones: fireLoad.length + lighting.length + noise.length + grounding.length + ventilation.length + environment.length + ergonomics.length + thermal.length,
    equipos: extinguishers.length + forklifts.length + checklists.length + fleet.length + racks.length,
    permisos: ats.length + workPermits.length + confinedSpace.length + excavations.length + lifting.length + loto.length,
    personal: ppe.length + trainings.length + toolboxTalks.length + medical.length + psa.length + contractors.length,
  };

  const totalRecords =
    folderCounts.programas +
    folderCounts.mediciones +
    folderCounts.equipos +
    folderCounts.permisos +
    folderCounts.personal;

  return {
    rgrl,
    rar,
    audits,
    capas,
    reports,
    accidents,
    riskMaps,
    legalMatrix,
    emergencyPlans,
    pts,
    constructionPrograms,
    fireLoad,
    lighting,
    noise,
    grounding,
    ventilation,
    environment,
    ergonomics,
    thermal,
    extinguishers,
    forklifts,
    checklists,
    fleet,
    racks,
    ats,
    workPermits,
    confinedSpace,
    excavations,
    lifting,
    loto,
    ppe,
    trainings,
    toolboxTalks,
    medical,
    psa,
    contractors,
    folderCounts,
    totalRecords,
  };
}

function addSectionHeader(doc: jsPDF, title: string, companyName: string, companyCuit: string, dateArg: string) {
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, 17);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  const cuitPart = companyCuit ? ` | CUIT: ${companyCuit}` : '';
  doc.text(`Empresa: ${companyName}${cuitPart} | Emisión: ${dateArg}`, 14, 23);
}

export async function generateDossierZipArchive(
  companyName: string,
  companyCuit: string,
  companyAddress: string,
  selectedSections: Record<string, boolean>,
  auditType: string = 'Auditoría Integral de Higiene y Seguridad (ART / SRT / ISO 45001)',
  onProgress?: (progress: DossierGenerationProgress) => void,
  options?: DossierGeneratorOptions
): Promise<string> {
  const cleanCompanyName = String(companyName || '').trim();
  if (!cleanCompanyName) {
    throw new Error('Debe seleccionar una empresa específica antes de generar el Dossier ZIP.');
  }

  const zip = new JSZip();
  const now = new Date();
  const dateArg = formatArgDate(now);
  const inspectorName = options?.inspectorName?.trim() || 'Profesional Responsable Habilitado';
  const inspectorReg = options?.inspectorReg?.trim() || 'Matrícula Ley 19.587';
  const includeMedicalSensitive = Boolean(options?.includeMedicalSensitive);
  const includeJsonManifest = Boolean(options?.includeJsonManifest);
  const baseSnapshot =
    options?.snapshot ||
    collectDossierData(options?.companyFilter ?? cleanCompanyName, undefined, { includeMedicalSensitive });

  const snapshot: DossierSnapshot = includeMedicalSensitive
    ? baseSnapshot
    : {
        ...baseSnapshot,
        medical: [],
        psa: [],
        folderCounts: {
          ...baseSnapshot.folderCounts,
          personal:
            baseSnapshot.ppe.length +
            baseSnapshot.trainings.length +
            baseSnapshot.toolboxTalks.length +
            baseSnapshot.contractors.length,
        },
        totalRecords:
          baseSnapshot.folderCounts.programas +
          baseSnapshot.folderCounts.mediciones +
          baseSnapshot.folderCounts.equipos +
          baseSnapshot.folderCounts.permisos +
          (baseSnapshot.ppe.length +
            baseSnapshot.trainings.length +
            baseSnapshot.toolboxTalks.length +
            baseSnapshot.contractors.length),
      };

  const readiness = evaluateDossierReadiness(snapshot, now);
  const docCode = `DOS-${String(now.getTime()).slice(-6)}`;

  const update = (step: string, pct: number) => {
    if (onProgress) {
      onProgress({ currentStep: step, percentage: pct, completed: pct >= 100 });
    }
  };

  update('Iniciando empaquetado del dossier con registros reales...', 5);

  // ─── 00. ÍNDICE Y ACTA DE ENTREGA DEL DOSSIER (CARÁTULA TÉCNICA PDF) ──────
  update('Generando Carátula Técnica y Acta de Entrega...', 15);
  const indexDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = indexDoc.internal.pageSize.getWidth();

  indexDoc.setDrawColor(30, 41, 59);
  indexDoc.setLineWidth(0.6);
  indexDoc.rect(12, 10, pageWidth - 24, 277);

  indexDoc.setFillColor(15, 23, 42);
  indexDoc.rect(14, 12, pageWidth - 28, 30, 'F');

  indexDoc.setTextColor(255, 255, 255);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(13.5);
  indexDoc.text(cleanCompanyName.toUpperCase(), pageWidth / 2, 22, { align: 'center' });

  indexDoc.setFontSize(8.5);
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setTextColor(203, 213, 225);
  const metaLine = [
    companyCuit ? `CUIT: ${companyCuit}` : null,
    companyAddress ? `Domicilio: ${companyAddress}` : null
  ]
    .filter(Boolean)
    .join('  |  ');
  if (metaLine) {
    indexDoc.text(metaLine, pageWidth / 2, 29, { align: 'center' });
  }
  indexDoc.text(`DESTINO: ${auditType.toUpperCase()}`, pageWidth / 2, 36, { align: 'center' });

  let curY = 49;
  indexDoc.setTextColor(15, 23, 42);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(11);
  indexDoc.text('CARÁTULA TÉCNICA, ÍNDICE Y ACTA DE ENTREGA DOCUMENTAL', pageWidth / 2, curY, { align: 'center' });
  curY += 5;
  indexDoc.setFontSize(8);
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setTextColor(71, 85, 105);
  indexDoc.text(
    `Código: ${docCode}  |  Emisión: ${dateArg}  |  Registros consolidados: ${snapshot.totalRecords}  |  Rubros vigentes: ${readiness.vigenteCount}/${readiness.total}`,
    pageWidth / 2,
    curY,
    { align: 'center' }
  );
  curY += 7;

  const folderStatusText = (count: number, expired: number) => {
    if (count === 0) return 'Sin registros';
    if (expired > 0) return `Con vencimientos (${expired})`;
    return 'Vigente';
  };

  const progExpired =
    (readiness.items.find((i) => i.id === 'rgrl')?.expiredCount || 0) +
    (readiness.items.find((i) => i.id === 'rar')?.expiredCount || 0);
  const medExpired = readiness.items.find((i) => i.id === 'med')?.expiredCount || 0;
  const eqExpired = readiness.items.find((i) => i.id === 'ext')?.expiredCount || 0;
  const persExpired =
    (readiness.items.find((i) => i.id === 'epp')?.expiredCount || 0) +
    (readiness.items.find((i) => i.id === 'cap')?.expiredCount || 0) +
    (includeMedicalSensitive ? readiness.medicalExpiredCount : 0);

  const includedItems: string[][] = [];
  if (selectedSections['programas']) {
    includedItems.push([
      '01_Programas_y_Matriz_Legal/',
      'Matriz Legal (Ley 19.587 / ISO 45001), RGRL, RAR, Auditorías, Informes y CAPA',
      `${snapshot.folderCounts.programas} reg.`,
      folderStatusText(snapshot.folderCounts.programas, progExpired),
    ]);
  }
  if (selectedSections['mediciones']) {
    includedItems.push([
      '02_Protocolos_Mediciones_Dec351/',
      'Carga de Fuego (Anexo VII), Iluminación (Res. 84/12), Ruido (Res. 85/12), PAT (Res. 900/15) y Ventilación',
      `${snapshot.folderCounts.mediciones} reg.`,
      folderStatusText(snapshot.folderCounts.mediciones, medExpired),
    ]);
  }
  if (selectedSections['equipos']) {
    includedItems.push([
      '03_Equipos_y_Maquinarias_Criticas/',
      'Inventario de Extintores (IRAM 3517-II), Autoelevadores (Res. 960/15), Racks y Checklists',
      `${snapshot.folderCounts.equipos} reg.`,
      folderStatusText(snapshot.folderCounts.equipos, eqExpired),
    ]);
  }
  if (selectedSections['permisos']) {
    includedItems.push([
      '04_Permisos_Alto_Riesgo_y_ATS/',
      'Análisis de Trabajo Seguro (ATS) y Permisos de Trabajo de Alto Riesgo (PTAR / LOTO / Izaje)',
      `${snapshot.folderCounts.permisos} reg.`,
      folderStatusText(snapshot.folderCounts.permisos, 0),
    ]);
  }
  if (selectedSections['personal']) {
    includedItems.push([
      '05_Personal_Capacitacion_y_EPP/',
      includeMedicalSensitive
        ? "Entregas EPP (Res. 299/11), Capacitaciones (Res. 905/15), Charlas 5', Contratistas + Anexo Confidencial Médico/PSA"
        : "Entregas EPP (Res. 299/11), Capacitaciones (Res. 905/15), Charlas 5' y Contratistas (datos médicos excluidos — Ley 26.529)",
      `${snapshot.folderCounts.personal} reg.`,
      folderStatusText(snapshot.folderCounts.personal, persExpired),
    ]);
  }

  autoTable(indexDoc, {
    startY: curY,
    head: [['Directorio en el Paquete ZIP', 'Contenido y Documentación Adjunta', 'Reg.', 'Vigencia']],
    body: includedItems,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
    },
    styles: { fontSize: 6.8, cellPadding: 2.3 },
    columnStyles: {
      2: { halign: 'center', cellWidth: 16 },
      3: { halign: 'center', cellWidth: 28 },
    },
  });

  curY = (indexDoc as any).lastAutoTable.finalY + 7;

  // Tabla compacta de semáforo de vigencia ART/SRT
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(8.5);
  indexDoc.setTextColor(15, 23, 42);
  indexDoc.text('RESUMEN DE VIGENCIA DOCUMENTAL (ART / SRT)', 14, curY);
  curY += 3;

  autoTable(indexDoc, {
    startY: curY,
    head: [['Rubro Obligatorio', 'Registros', 'Vencimientos', 'Estado']],
    body: readiness.items.map((item) => [
      item.label,
      String(item.count),
      item.expiredCount > 0 ? `${item.expiredCount} vencido(s)` : '0',
      item.status === 'vigente'
        ? 'VIGENTE'
        : item.status === 'observado'
        ? 'OBSERVADO / VENCIDO'
        : 'SIN REGISTROS',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold' },
    styles: { fontSize: 6.7, cellPadding: 2 },
    columnStyles: {
      1: { halign: 'center', cellWidth: 20 },
      2: { halign: 'center', cellWidth: 28 },
      3: { halign: 'center', cellWidth: 36 },
    },
  });

  // Firmas con datos reales del profesional
  const signWidth = 62;
  const signY = 232;

  indexDoc.setDrawColor(100, 116, 139);
  indexDoc.line(22, signY, 22 + signWidth, signY);
  indexDoc.setFontSize(7.5);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setTextColor(15, 23, 42);
  indexDoc.text(inspectorName, 22 + signWidth / 2, signY + 4, { align: 'center' });
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setFontSize(6.5);
  indexDoc.text('Servicio de Higiene y Seguridad', 22 + signWidth / 2, signY + 7.5, { align: 'center' });
  indexDoc.text(inspectorReg, 22 + signWidth / 2, signY + 11, { align: 'center' });

  indexDoc.line(pageWidth - 22 - signWidth, signY, pageWidth - 22, signY);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(7.5);
  indexDoc.text('Dirección / Representante Legal', pageWidth - 22 - signWidth / 2, signY + 4, { align: 'center' });
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setFontSize(6.5);
  indexDoc.text(cleanCompanyName.slice(0, 42), pageWidth - 22 - signWidth / 2, signY + 7.5, { align: 'center' });
  indexDoc.text('Recepción, Toma de Conocimiento y Custodia', pageWidth - 22 - signWidth / 2, signY + 11, { align: 'center' });

  // Pie legal específico de entrega documental y confidencialidad + único QR
  const footerY = 252;
  indexDoc.setDrawColor(203, 213, 225);
  indexDoc.line(16, footerY, pageWidth - 16, footerY);

  let qrDataUrl: string | null = null;
  try {
    const qrPayload = `DOSSIER-HYS|${docCode}|${cleanCompanyName}|${dateArg}|${inspectorReg}`;
    qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 120, margin: 1 });
  } catch {
    qrDataUrl = null;
  }

  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(6.5);
  indexDoc.setTextColor(30, 41, 59);
  indexDoc.text('AVISO LEGAL DE ENTREGA DOCUMENTAL Y CONFIDENCIALIDAD', 16, footerY + 4.5);

  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setFontSize(6);
  indexDoc.setTextColor(71, 85, 105);
  indexDoc.text(
    'El presente dossier consolida exclusivamente los registros documentales de la razón social indicada a la fecha de emisión, conforme a la Ley N° 19.587 (Dec. 351/79 y 911/96), Ley N° 24.557 y resoluciones SRT vigentes. La vigencia de protocolos anuales, recargas y cumplimiento operativo es responsabilidad del empleador. Protección de Datos Personales y confidencialidad médica resguardadas bajo Ley N° 25.326 y Ley N° 26.529.',
    16,
    footerY + 8.5,
    { maxWidth: pageWidth - (qrDataUrl ? 56 : 32) }
  );

  indexDoc.setFontSize(5.8);
  indexDoc.setTextColor(100, 116, 139);
  indexDoc.text(`Trazabilidad ${docCode} · Emisión ${dateArg} · Asistente HYS`, 16, footerY + 26);

  if (qrDataUrl) {
    indexDoc.addImage(qrDataUrl, 'PNG', pageWidth - 36, footerY + 3, 19, 19);
    indexDoc.setFontSize(5);
    indexDoc.text('TRAZABILIDAD QR', pageWidth - 26.5, footerY + 24.5, { align: 'center' });
  }

  zip.file('00_INDICE_Y_ACTA_DEL_DOSSIER.pdf', indexDoc.output('arraybuffer'));

  // ─── 01. PROGRAMAS Y MATRIZ LEGAL ─────────────────────────────────────────
  if (selectedSections['programas']) {
    update('Compilando Matriz Legal, RGRL, RAR, Auditorías y CAPA...', 30);
    const folder1 = zip.folder('01_Programas_y_Matriz_Legal');

    const legalDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(legalDoc, 'MATRIZ DE CUMPLIMIENTO LEGAL, AUDITORÍAS Y CAPA', cleanCompanyName, companyCuit, dateArg);

    const rgrlItem = readiness.items.find((i) => i.id === 'rgrl');
    const rarItem = readiness.items.find((i) => i.id === 'rar');
    const eppItem = readiness.items.find((i) => i.id === 'epp');
    const capItem = readiness.items.find((i) => i.id === 'cap');
    const extItem = readiness.items.find((i) => i.id === 'ext');
    const medItem = readiness.items.find((i) => i.id === 'med');

    const statusLabel = (item?: DossierRubroReadiness) => {
      if (!item || item.count === 0) return 'Pendiente';
      return item.expiredCount > 0 ? `Observado (${item.expiredCount} venc.)` : 'Vigente';
    };

    const legalRows = [
      ['Res. SRT 463/09 (RGRL)', 'Relevamiento General de Riesgos Laborales', statusLabel(rgrlItem), `${snapshot.rgrl.length} relevamiento(s)`],
      ['Res. SRT 37/10 (RAR)', 'Relevamiento de Agentes de Riesgo', statusLabel(rarItem), `${snapshot.rar.length} declaración(es)`],
      ['Res. SRT 299/11 (EPP)', 'Constancia Oficial de Entrega de EPP', statusLabel(eppItem), `${snapshot.ppe.length} entrega(s)`],
      ['Res. SRT 905/15', 'Plan Anual de Capacitación y Actas', statusLabel(capItem), `${snapshot.trainings.length} acta(s) + ${snapshot.toolboxTalks.length} charlas`],
      ['Dec. 351/79 Anexo VII', 'Estudio de Carga de Fuego y Extintores', statusLabel(extItem), `${snapshot.fireLoad.length} estudio(s) / ${snapshot.extinguishers.length} ext.`],
      ['Res. SRT 900/15 (PAT)', 'Protocolo de Puesta a Tierra y Continuidad', statusLabel(medItem), `${snapshot.grounding.length} protocolo(s)`],
      ['Res. SRT 84/12 & 85/12', 'Mediciones de Iluminación y Ruido Laboral', statusLabel(medItem), `${snapshot.lighting.length} lux / ${snapshot.noise.length} ruido`],
      ['Res. SRT 960/15', 'Autoelevadores y Vehículos Industriales', snapshot.forklifts.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.forklifts.length} equipo(s)/chequeo(s)`],
      ['ISO 45001 (10.2)', 'Auditorías Internas y Acciones CAPA', snapshot.audits.length + snapshot.capas.length > 0 ? 'Activo' : 'Sin registros', `${snapshot.audits.length} aud. / ${snapshot.capas.length} CAPA`],
      ['Ley 19.587 / Dec. 351/79', 'Informes Técnicos y Relevamientos Profesionales', snapshot.reports.length > 0 ? 'Con registros' : 'Sin registros', `${snapshot.reports.length} informe(s)`],
      ['Res. SRT 475/06 & 503/14', 'Investigación de Accidentes e Índices de Siniestralidad', snapshot.accidents.length > 0 ? 'Con registros' : 'Sin siniestros', `${snapshot.accidents.length} investigación(es)`],
      ['Dec. 351/79 & ISO 7010', 'Mapas de Riesgos y Planos de Evacuación', snapshot.riskMaps.length > 0 ? 'Con planos' : 'Pendiente', `${snapshot.riskMaps.length} plano(s)`],
      ['ISO 45001 (9.1.2)', 'Matriz de Cumplimiento Legal Evaluada', snapshot.legalMatrix.length > 0 ? `${snapshot.legalMatrix.filter((r: any) => r.status === 'conforme').length}/${snapshot.legalMatrix.filter((r: any) => r.status !== 'no_aplica').length} conformes` : 'Pendiente', `${snapshot.legalMatrix.length} requisito(s)`],
      ['Dec. 351/79 Anexo VII / Ley 5920', 'Planes de Emergencia, Brigadas y Simulacros', snapshot.emergencyPlans.length > 0 ? 'Vigente' : 'Pendiente', `${snapshot.emergencyPlans.length} plan(es)`],
      ['ISO 45001 (7.5 / 8.1)', 'Procedimientos de Trabajo Seguro (PTS) y Difusión', snapshot.pts.length > 0 ? 'Vigente' : 'Pendiente', `${snapshot.pts.length} PTS`],
      ['Dec. 911/96 & Res. SRT 51/97', 'Programas de Seguridad para Obra en Construcción', snapshot.constructionPrograms.length > 0 ? 'Presentado/Aprobado' : 'Sin obras', `${snapshot.constructionPrograms.length} programa(s)`],
    ];

    autoTable(legalDoc, {
      startY: 28,
      head: [['Norma / Requisito', 'Descripción', 'Estado / Vigencia', 'Evidencia en Sistema']],
      body: legalRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2.3 },
    });

    if (snapshot.reports.length > 0) {
      const yRep = (legalDoc as any).lastAutoTable.finalY + 7;
      legalDoc.setFontSize(9);
      legalDoc.setFont('helvetica', 'bold');
      legalDoc.text(`INFORMES TÉCNICOS REGISTRADOS (${snapshot.reports.length})`, 14, yRep);
      autoTable(legalDoc, {
        startY: yRep + 3,
        head: [['Fecha', 'Título del Informe', 'Tipo', 'Empresa / Sede', 'Responsable']],
        body: snapshot.reports.slice(0, 40).map((r) => [
          formatArgDate(r.date || r.createdAt),
          String(r.title || 'Informe Técnico').slice(0, 55),
          String(r.template || 'general').toUpperCase(),
          String(r.company || r.location || '-').slice(0, 35),
          String(r.responsable || r.professionalName || '-').slice(0, 30),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [180, 83, 9], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    if (snapshot.capas.length > 0) {
      const y = (legalDoc as any).lastAutoTable.finalY + 7;
      legalDoc.setFontSize(9);
      legalDoc.setFont('helvetica', 'bold');
      legalDoc.text(`REGISTRO DE ACCIONES CORRECTIVAS Y PREVENTIVAS (CAPA — ${snapshot.capas.length})`, 14, y);
      autoTable(legalDoc, {
        startY: y + 3,
        head: [['Título / Hallazgo', 'Prioridad', 'Estado', 'Responsable', 'Vencimiento']],
        body: snapshot.capas.slice(0, 40).map((c) => [
          String(c.title || c.description || 'CAPA').slice(0, 60),
          String(c.priority || '-').toUpperCase(),
          String(c.status || 'open').toUpperCase(),
          String(c.responsible || '-'),
          formatArgDate(c.dueDate),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [180, 83, 9], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    if (snapshot.accidents.length > 0) {
      const yAcc = (legalDoc as any).lastAutoTable.finalY + 7;
      legalDoc.setFontSize(9);
      legalDoc.setFont('helvetica', 'bold');
      legalDoc.text(`INVESTIGACIÓN DE ACCIDENTES Y SINIESTRALIDAD (${snapshot.accidents.length})`, 14, yAcc);
      autoTable(legalDoc, {
        startY: yAcc + 3,
        head: [['Fecha', 'Trabajador', 'Sector', 'Gravedad', 'Días ILT', 'N° Siniestro ART']],
        body: snapshot.accidents.slice(0, 40).map((a) => [
          formatArgDate(a.fecha || a.date || a.createdAt),
          String(a.victimaNombre || '-').slice(0, 32),
          String(a.ubicacion || '-').slice(0, 28),
          String(a.gravedad || 'Leve').toUpperCase(),
          String(Number(a.diasIltEstimados) || 0),
          String(a.numeroSiniestro || '-').slice(0, 24),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [185, 28, 28], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    folder1?.file('Matriz_Cumplimiento_Legal_y_CAPA.pdf', legalDoc.output('arraybuffer'));
  }

  // ─── 02. PROTOCOLOS DE MEDICIONES DEC. 351/79 ────────────────────────────
  if (selectedSections['mediciones']) {
    update('Compilando Protocolos Oficiales de Medición (Carga de Fuego, Lux, Ruido, PAT)...', 50);
    const folder2 = zip.folder('02_Protocolos_Mediciones_Dec351');

    const medDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(medDoc, 'PROTOCOLOS DE MEDICIÓN Y CARGA DE FUEGO — DEC. 351/79', cleanCompanyName, companyCuit, dateArg);

    const medValidity = (m: any) => {
      const exp = m.nextDueDate || m.vencimiento || m.fechaVencimiento;
      if (exp) return isExpiredDate(exp, now) ? 'VENCIDO' : 'VIGENTE';
      return isOlderThanDays(m.fecha || m.date || m.createdAt, 365, now) ? 'VENCIDO (>1 año)' : 'VIGENTE';
    };

    const medRows: string[][] = [];
    snapshot.fireLoad.forEach((f) => {
      const qf = f.metricas?.cargaFuegoKgM2 ?? f.results?.cargaDeFuego ?? '-';
      const rf = f.metricas?.resistenciaFuegoRequerida ?? f.results?.rfRequerida ?? '-';
      medRows.push(['Carga de Fuego (Anexo VII)', f.sector || 'Sector', formatArgDate(f.fecha || f.createdAt), `Qf: ${qf} kg/m² · RF: ${rf}`, 'VIGENTE']);
    });
    snapshot.lighting.forEach((l) => {
      medRows.push(['Iluminación (Res. 84/12)', l.sector || l.area || 'Planta', formatArgDate(l.fecha || l.date || l.createdAt), `${l.points?.length || l.measurements?.length || 0} punto(s) medido(s)`, medValidity(l)]);
    });
    snapshot.noise.forEach((n) => {
      medRows.push(['Ruido (Res. 85/12)', n.sector || n.puesto || 'Planta', formatArgDate(n.fecha || n.date || n.createdAt), `${n.nsce || n.level || '-'} dBA`, medValidity(n)]);
    });
    snapshot.grounding.forEach((g) => {
      medRows.push(['Puesta a Tierra (Res. 900/15)', g.sector || g.ubicacion || 'Tablero', formatArgDate(g.fecha || g.date || g.createdAt), `${g.patValue || g.resistance || '-'} Ohm`, medValidity(g)]);
    });
    snapshot.ventilation.forEach((v) => {
      medRows.push(['Ventilación (Cap. 11)', v.sector || v.area || 'Local', formatArgDate(v.fecha || v.date || v.createdAt), v.status || 'Evaluado', medValidity(v)]);
    });
    snapshot.environment.forEach((env) => {
      const label = env.sampleType === 'gas_emission' ? 'Emisión Gaseosa (Ley 20.284)' : 'Efluente Líquido (Dec. 674/89)';
      medRows.push([
        label,
        env.pointName || 'Punto de Toma',
        formatArgDate(env.date || env.createdAt),
        env.complianceOverall === 'compliant' ? 'CONFORME' : 'EXCEDIDO',
        medValidity(env),
      ]);
    });
    snapshot.ergonomics.forEach((erg) => {
      medRows.push([
        'Ergonomía (Res. SRT 886/15)',
        `${erg.puesto || 'Puesto'} (${erg.sector || 'Sector'})`,
        formatArgDate(erg.fechaEvaluacion || erg.createdAt),
        String(erg.nivelRiesgoGlobal || erg.riesgo || 'Evaluado'),
        medValidity(erg),
      ]);
    });
    snapshot.thermal.forEach((th) => {
      const puesto = th.trabajador?.puesto || th.puesto || 'Puesto';
      const sector = th.trabajador?.sector || th.sector || 'Sector';
      const tgbh = th.metricas?.tgbhEfectivo ?? th.resultados?.tgbh ?? '-';
      const dict = th.metricas?.dictamenGeneral || (th.resultados?.admisible ? 'CONFORME' : 'SUPERA LMPE');
      medRows.push([
        'Estrés Térmico (Res. 295/03 & SRT 30/23)',
        `${puesto} (${sector})`,
        formatArgDate(th.fecha || th.date),
        `TGBH: ${tgbh}°C · ${dict}`,
        medValidity(th),
      ]);
    });

    autoTable(medDoc, {
      startY: 28,
      head: [['Protocolo / Norma', 'Sector / Punto', 'Fecha', 'Resultado / Resumen', 'Vigencia']],
      body:
        medRows.length > 0
          ? medRows
          : [['Sin mediciones registradas', '—', '—', 'Pendiente de carga en los módulos de medición', 'PENDIENTE']],
      theme: 'grid',
      headStyles: { fillColor: [13, 148, 136], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2.3 },
    });

    folder2?.file('Protocolos_Mediciones_y_Carga_Fuego.pdf', medDoc.output('arraybuffer'));
  }

  // ─── 03. MAQUINARIAS Y EQUIPOS CRÍTICOS ──────────────────────────────────
  if (selectedSections['equipos']) {
    update('Compilando Extintores, Autoelevadores y Checklists...', 70);
    const folder3 = zip.folder('03_Equipos_y_Maquinarias_Criticas');

    const eqDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(eqDoc, 'INVENTARIO DE EXTINTORES, AUTOELEVADORES Y CHECKLISTS', cleanCompanyName, companyCuit, dateArg);

    const extRows = snapshot.extinguishers.slice(0, 60).map((e) => {
      const vCarga = parseDateSafe(e.vencimientoRecarga || e.vencimientoCarga);
      const vPh = parseDateSafe(e.vencimientoPH);
      let estado = 'VIGENTE';
      if (!vCarga || !vPh) estado = 'SIN DATOS';
      else if (isExpiredDate(vCarga, now) || isExpiredDate(vPh, now)) estado = 'VENCIDO';
      return [
        String(e.numero || e.numeroSerie || 'S/N'),
        String(e.tipo || 'ABC'),
        String(e.ubicacion || e.sector || '-'),
        formatArgDate(e.vencimientoRecarga || e.vencimientoCarga),
        formatArgDate(e.vencimientoPH),
        estado,
      ];
    });

    autoTable(eqDoc, {
      startY: 28,
      head: [['N° Ext.', 'Agente', 'Ubicación / Sector', 'Vto. Recarga', 'Vto. PH', 'Vigencia']],
      body:
        extRows.length > 0
          ? extRows
          : [['—', '—', 'Sin extintores cargados en inventario', '—', '—', 'PENDIENTE']],
      theme: 'grid',
      headStyles: { fillColor: [217, 119, 6], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2 },
    });

    if (snapshot.checklists.length > 0 || snapshot.forklifts.length > 0 || snapshot.fleet.length > 0 || snapshot.racks.length > 0) {
      const y = (eqDoc as any).lastAutoTable.finalY + 7;
      eqDoc.setFontSize(9);
      eqDoc.setFont('helvetica', 'bold');
      eqDoc.text(
        `CHECKLISTS Y EQUIPOS (${snapshot.checklists.length} checklists · ${snapshot.forklifts.length} autoelevadores · ${snapshot.racks.length} racks)`,
        14,
        y
      );
      const chkRows = [
        ...snapshot.forklifts.slice(0, 20).map((f) => [
          'Autoelevador (Res. 960/15)',
          String(f.interno || f.codigo || f.model || f.marca || 'Equipo'),
          formatArgDate(f.fecha || f.updatedAt),
          String(f.estado || f.status || 'Activo'),
        ]),
        ...snapshot.checklists.slice(0, 30).map((c) => [
          String(c.title || c.checklistTitle || 'Checklist'),
          String(c.equipo || c.inspectionInfo?.item || 'General'),
          formatArgDate(c.fecha || c.updatedAt),
          String(c.empresa || '-'),
        ]),
        ...snapshot.fleet.slice(0, 30).map((fl) => [
          `Flota (${fl.sgcCode || 'HHPG-01-01'})`,
          String(`${fl.plate || 'S/D'} · ${fl.vehicleType || 'Vehículo'}`).slice(0, 45),
          formatArgDate(fl.date || fl.createdAt),
          `${fl.status || 'Apto'} · ${fl.driver || '-'}`,
        ]),
        ...snapshot.racks.slice(0, 30).map((rk) => [
          rk.overallResult ? 'Inspección Rack (IRAM 38500)' : 'Rack Inventario (IRAM 38500)',
          String(`${rk.rackCode || 'RACK'} · ${rk.warehouseSector || '-'}`).slice(0, 45),
          formatArgDate(rk.inspectionDate || rk.lastInspectionDate || rk.createdAt),
          String(rk.overallResult || rk.currentStatus || 'conforme'),
        ]),
      ];
      autoTable(eqDoc, {
        startY: y + 3,
        head: [['Tipo / Protocolo', 'Equipo / Sector', 'Fecha', 'Referencia / Estado']],
        body: chkRows,
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    folder3?.file('Registro_Extintores_Equipos_y_Checklists.pdf', eqDoc.output('arraybuffer'));
  }

  // ─── 04. PERMISOS DE ALTO RIESGO Y ATS ───────────────────────────────────
  if (selectedSections['permisos']) {
    update('Compilando Permisos de Trabajo de Alto Riesgo y ATS...', 82);
    const folder4 = zip.folder('04_Permisos_Alto_Riesgo_y_ATS');

    const permDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(permDoc, 'REGISTRO DE ATS Y PERMISOS DE TRABAJO DE ALTO RIESGO', cleanCompanyName, companyCuit, dateArg);

    const permRows = [
      ...snapshot.ats.slice(0, 40).map((a) => [
        'ATS',
        String(a.tarea || a.task || a.title || 'Análisis de Trabajo Seguro').slice(0, 55),
        String(a.ubicacion || a.sector || a.area || '-'),
        formatArgDate(a.fecha || a.date || a.createdAt),
        String(a.responsable || a.elaboradoPor || '-'),
      ]),
      ...snapshot.workPermits.slice(0, 40).map((p) => [
        `PTAR (${p.workType || p.tipo || 'Alto Riesgo'})`,
        String(p.description || p.tarea || p.title || 'Permiso de Trabajo').slice(0, 55),
        String(p.location || p.ubicacion || p.sector || '-'),
        formatArgDate(p.date || p.fecha || p.createdAt),
        String(p.status || 'Emitido'),
      ]),
      ...snapshot.confinedSpace.slice(0, 40).map((c) => [
        'PTSEC (Res. 953/10)',
        String(c.spaceName || 'Espacio Confinado').slice(0, 55),
        String(c.location || c.sector || '-'),
        formatArgDate(c.createdAt || c.validFrom),
        `${c.status || 'pending'} · Vigía: ${c.team?.attendant || '-'}`,
      ]),
      ...snapshot.excavations.slice(0, 40).map((ex) => [
        'Excavación (Dec. 911/96)',
        String(`${ex.permitNumber || 'EXC'} · Prof. ${ex.depthMeters || 0}m · Suelo ${ex.soilType || '-'}`).slice(0, 55),
        String(ex.location || ex.projectOrSite || '-'),
        formatArgDate(ex.date || ex.createdAt),
        `${ex.status || 'active'} · ${ex.competentPersonName || '-'}`,
      ]),
      ...snapshot.lifting.slice(0, 40).map((lf) => {
        const load = parseFloat(lf.loadWeight) || 0;
        const cap = parseFloat(lf.equipmentCapacity) || 0;
        const pct = cap > 0 ? `${((load / cap) * 100).toFixed(0)}%` : '-';
        return [
          'Plan de Izaje (ASME B30.5)',
          String(`${lf.equipment || 'Hidrogrúa'} · ${load} kg / ${cap} kg (${pct})`).slice(0, 55),
          String(lf.location || '-'),
          formatArgDate(lf.date || lf.createdAt),
          String(lf.personnel?.supervisor || lf.personnel?.operator || '-'),
        ];
      }),
      ...snapshot.loto.slice(0, 40).map((lo) => [
        'LOTO (OSHA 1910.147)',
        String(`${lo.equipmentName || 'Equipo'}${lo.equipmentTag ? ` (${lo.equipmentTag})` : ''}`).slice(0, 55),
        String(lo.location || lo.sector || '-'),
        formatArgDate(lo.createdAt || lo.updatedAt),
        `${lo.status || 'pending'} · ${lo.supervisor || '-'}`,
      ]),
    ];

    autoTable(permDoc, {
      startY: 28,
      head: [['Documento', 'Tarea / Descripción', 'Ubicación', 'Fecha', 'Responsable / Estado']],
      body:
        permRows.length > 0
          ? permRows
          : [['—', 'Sin ATS ni Permisos de Trabajo registrados para esta empresa', '—', '—', '—']],
      theme: 'grid',
      headStyles: { fillColor: [30, 64, 175], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2 },
    });

    folder4?.file('Registro_ATS_y_Permisos_PTAR.pdf', permDoc.output('arraybuffer'));
  }

  // ─── 05. PERSONAL, CAPACITACIONES Y EPP ──────────────────────────────────
  if (selectedSections['personal']) {
    update('Compilando Constancias de EPP, Capacitaciones y Charlas...', 90);
    const folder5 = zip.folder('05_Personal_Capacitacion_y_EPP');

    const persDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(persDoc, 'PERSONAL: ENTREGAS EPP (RES. 299/11), CAPACITACIONES Y CHARLAS', cleanCompanyName, companyCuit, dateArg);

    const ppeRows = snapshot.ppe.slice(0, 50).map((p) => [
      String(p.responsible || '-'),
      String(p.workerDni || '-'),
      String(p.type || '-'),
      String(p.certStandard || 'IRAM'),
      formatArgDate(p.purchaseDate),
      `${p.lifeMonths || 12} m`,
    ]);

    autoTable(persDoc, {
      startY: 28,
      head: [['Trabajador', 'DNI', 'Elemento (EPP)', 'Cert.', 'Fecha Entrega', 'Vida Útil']],
      body:
        ppeRows.length > 0
          ? ppeRows
          : [['—', '—', 'Sin entregas de EPP registradas (Res. SRT 299/11)', '—', '—', '—']],
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2 },
    });

    const capRows = [
      ...snapshot.trainings.slice(0, 30).map((t) => [
        'Capacitación (Res. 905/15)',
        String(t.topic || t.tema || t.title || '-').slice(0, 50),
        formatArgDate(t.date || t.fecha),
        String(t.instructor || t.expositor || '-'),
        `${Array.isArray(t.attendees) ? t.attendees.length : (t.asistentes?.length || 0)} asist.`,
      ]),
      ...snapshot.toolboxTalks.slice(0, 30).map((tb) => [
        'Charla de 5 Minutos',
        String(tb.tema || '-').slice(0, 50),
        formatArgDate(tb.fecha),
        String(tb.responsable || '-'),
        `${Array.isArray(tb.asistentes) ? tb.asistentes.filter((a: any) => a.nombre).length : 0} asist.`,
      ]),
    ];

    if (capRows.length > 0) {
      const y = (persDoc as any).lastAutoTable.finalY + 7;
      persDoc.setFontSize(9);
      persDoc.setFont('helvetica', 'bold');
      persDoc.text(`CAPACITACIONES Y CHARLAS DE 5 MINUTOS (${capRows.length} registros)`, 14, y);
      autoTable(persDoc, {
        startY: y + 3,
        head: [['Tipo', 'Tema', 'Fecha', 'Expositor', 'Asistentes']],
        body: capRows,
        theme: 'grid',
        headStyles: { fillColor: [79, 70, 229], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    if (snapshot.contractors.length > 0) {
      const y = (persDoc as any).lastAutoTable.finalY + 7;
      persDoc.setFontSize(9);
      persDoc.setFont('helvetica', 'bold');
      persDoc.text(`EMPRESAS CONTRATISTAS REGISTRADAS (${snapshot.contractors.length} registros)`, 14, y);
      autoTable(persDoc, {
        startY: y + 3,
        head: [['Contratista', 'CUIT', 'Venc. ART', 'Seguro Vida', 'F.931 AFIP', 'Prog. Seguridad']],
        body: snapshot.contractors.slice(0, 40).map((c) => [
          String(c.name || '-').slice(0, 35),
          String(c.cuit || '-'),
          formatArgDate(c.artDocDate),
          formatArgDate(c.seguroVidaDate),
          formatArgDate(c.f931Date),
          formatArgDate(c.programaSeguridadDate),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    folder5?.file('Registro_EPP_Capacitaciones_y_Charlas.pdf', persDoc.output('arraybuffer'));

    // Anexo confidencial médico / PSA únicamente cuando el usuario lo habilita explícitamente (Ley 26.529)
    if (includeMedicalSensitive && (snapshot.medical.length > 0 || snapshot.psa.length > 0)) {
      const medConfDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      addSectionHeader(
        medConfDoc,
        'ANEXO CONFIDENCIAL: APTITUDES MÉDICAS (RES. 37/10) Y P.S.A. — LEY 26.529',
        cleanCompanyName,
        companyCuit,
        dateArg
      );
      autoTable(medConfDoc, {
        startY: 28,
        head: [['Trabajador', 'DNI', 'Tipo Examen / Control', 'Dictamen', 'Vencimiento']],
        body: [
          ...snapshot.medical.slice(0, 50).map((m) => [
            String(m.workerName || m.nombre || '-'),
            String(m.dni || m.workerDni || '-'),
            String(m.examType || m.tipoExamen || 'Examen Periódico'),
            String(m.status || m.dictamen || 'Apto'),
            formatArgDate(m.expirationDate || m.fechaVencimiento || m.vencimiento),
          ]),
          ...snapshot.psa.slice(0, 50).map((p) => [
            String(p.workerName || p.nombre || '-'),
            String(p.dni || '-'),
            'Control P.S.A. (Ley 27.714)',
            String(p.result || p.resultado || 'Negativo'),
            formatArgDate(p.date || p.fecha),
          ]),
        ],
        theme: 'grid',
        headStyles: { fillColor: [127, 29, 29], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
      folder5?.file('Anexo_Confidencial_Aptitudes_Medicas_y_PSA_Ley26529.pdf', medConfDoc.output('arraybuffer'));
    }
  }

  // Manifiesto JSON técnico opcional (desactivado por defecto)
  if (includeJsonManifest) {
    zip.file(
      'RESUMEN_DATOS_DOSSIER.json',
      JSON.stringify(
        {
          documentCode: docCode,
          generatedAt: now.toISOString(),
          companyName: cleanCompanyName,
          companyCuit,
          companyAddress,
          inspectorName,
          inspectorReg,
          auditType,
          selectedSections,
          includeMedicalSensitive,
          readiness,
          folderCounts: snapshot.folderCounts,
          totalRecords: snapshot.totalRecords,
        },
        null,
        2
      )
    );
  }

  // Generar el archivo ZIP final
  update('Comprimiendo archivo ZIP...', 96);
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });

  update('Finalizando descarga...', 100);

  const fileName = buildDossierZipFileName(cleanCompanyName, now);
  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return fileName;
}
