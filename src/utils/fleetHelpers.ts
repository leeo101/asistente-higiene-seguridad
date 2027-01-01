export interface FleetChecklistItemDef {
  id: string;
  category: string;
  label: string;
}

export type FleetInspectionStatus = 'Apto' | 'No Apto' | 'Pendiente';

export interface FleetHistorySummary {
  total: number;
  aptas: number;
  noAptas: number;
  compliancePct: number | null;
}

/**
 * Formatea una fecha a formato argentino estricto DD/MM/AAAA (dos dígitos).
 */
export function formatFleetArgDate(val?: string | number | Date | null, fallback = '—'): string {
  if (!val) return fallback;
  const str = String(val).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const arg = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(str);
  if (arg) return `${arg[1].padStart(2, '0')}/${arg[2].padStart(2, '0')}/${arg[3]}`;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return str || fallback;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/**
 * Genera código correlativo anual real (ej. FLT-2027-001).
 */
export function generateSequentialFleetCode(existing: any[] = []): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const item of existing || []) {
    const ref = String(item?.inspectionCode || item?.id || '');
    const m = /FLT-\d{4}-(\d+)/i.exec(ref);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = Math.max(maxNum + 1, (existing?.length || 0) + 1);
  return `FLT-${year}-${String(next).padStart(3, '0')}`;
}

/**
 * Construye el nombre de archivo descriptivo para el PDF de Flota.
 */
export function buildFleetPdfFileName(record?: any): string {
  const plateSlug = String(record?.plate || 'Sin_Patente')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Sin_Patente';
  const fecha = formatFleetArgDate(record?.date || new Date(), '').replace(/\//g, '-');
  return `Checklist_Flota_${plateSlug}_${fecha || new Date().toISOString().slice(0, 10)}`;
}

/**
 * Evalúa el estado real de la inspección sin asumir 'ok' por defecto en ítems sin responder.
 * - Si hay alguna falla ('fail') → 'No Apto'
 * - Si hay ítems sin responder (pendientes) → 'Pendiente'
 * - Solo si todos los ítems activos fueron evaluados sin fallas → 'Apto'
 */
export function evaluateFleetInspectionStatus(
  checklist: Record<string, string> | undefined,
  activeItems: FleetChecklistItemDef[]
): {
  status: FleetInspectionStatus;
  failedItems: FleetChecklistItemDef[];
  okCount: number;
  failCount: number;
  naCount: number;
  pendingCount: number;
} {
  const map = checklist || {};
  const failedItems = activeItems.filter((it) => map[it.id] === 'fail');
  const okCount = activeItems.filter((it) => map[it.id] === 'ok').length;
  const naCount = activeItems.filter((it) => map[it.id] === 'na').length;
  const pendingCount = activeItems.filter((it) => {
    const v = map[it.id];
    return v !== 'ok' && v !== 'fail' && v !== 'na';
  }).length;

  let status: FleetInspectionStatus = 'Apto';
  if (failedItems.length > 0) {
    status = 'No Apto';
  } else if (pendingCount > 0 || activeItems.length === 0) {
    status = 'Pendiente';
  }

  return {
    status,
    failedItems,
    okCount,
    failCount: failedItems.length,
    naCount,
    pendingCount,
  };
}

/**
 * Valida datos obligatorios antes de guardar/emitir una inspección vehicular.
 */
export function validateFleetInspectionForEmission(
  form: any,
  activeItems: FleetChecklistItemDef[]
): { valid: boolean; errors: string[]; evalResult: ReturnType<typeof evaluateFleetInspectionStatus> } {
  const errors: string[] = [];
  if (!String(form?.companyName || form?.company || '').trim()) {
    errors.push('Debe seleccionar o indicar la Empresa / Razón Social.');
  }
  if (!String(form?.plate || '').trim()) {
    errors.push('Debe indicar el Dominio / Patente de la unidad.');
  }
  if (!String(form?.driver || '').trim()) {
    errors.push('Debe indicar el Conductor / Chofer asignado.');
  }
  if (form?.mileage === '' || form?.mileage === null || form?.mileage === undefined) {
    errors.push('Debe registrar el kilometraje u horómetro (Km / Hs) de la unidad.');
  }

  const evalResult = evaluateFleetInspectionStatus(form?.checklist, activeItems);
  if (evalResult.pendingCount > 0) {
    errors.push(
      `Quedan ${evalResult.pendingCount} ${evalResult.pendingCount === 1 ? 'ítem pendiente' : 'ítems pendientes'} sin verificar en el checklist.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    evalResult,
  };
}

export function summarizeFleetHistory(inspections: any[]): FleetHistorySummary {
  const list = Array.isArray(inspections) ? inspections : [];
  const aptas = list.filter((i) => i.status === 'Apto').length;
  const noAptas = list.filter((i) => i.status === 'No Apto').length;
  const compliancePct = list.length > 0 ? Math.round((aptas / list.length) * 100) : null;
  return {
    total: list.length,
    aptas,
    noAptas,
    compliancePct,
  };
}

export function cloneFleetInspectionForShift(
  item: any,
  todayIso?: string,
  timeHHMM?: string
): any {
  const date = todayIso || new Date().toISOString().split('T')[0];
  const now = new Date();
  const time =
    timeHHMM ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return {
    ...item,
    id: undefined,
    inspectionCode: undefined,
    date,
    time,
    status: 'Pendiente',
    checklist: {},
    optCard: '',
    observations: '',
    driverSignature: '',
    supervisorSignature: '',
    professionalSignature: '',
    signatures: { driver: '', inspector: '' },
    createdAt: undefined,
  };
}

export function buildFleetCapaPayload(
  item: any,
  checklistItems: FleetChecklistItemDef[],
  companyName?: string
) {
  const now = new Date();
  const due = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const failed = checklistItems.filter((it) => item?.checklist?.[it.id] === 'fail');
  const plate = item?.plate || 'SIN DOMINIO';
  const vehicle = [item?.vehicleType, item?.brandModel].filter(Boolean).join(' · ') || 'Unidad de Flota';
  const detail =
    failed.length > 0
      ? `Fallas detectadas (${failed.length}): ${failed.slice(0, 5).map((f) => f.label).join(' | ')}.`
      : 'Unidad calificada NO APTA en checklist pre-operacional.';

  return {
    id: `capa-fleet-${Date.now()}`,
    title: `Bloqueo Preventivo Flota (${plate}) — ${vehicle}`,
    description: `Inspección pre-operacional ${item?.sgcCode || 'HHPG-01-01'} resultó NO APTA para ${plate} (Conductor: ${item?.driver || 'S/D'}). ${detail} Mantener unidad fuera de servicio hasta subsanación y nueva verificación.`,
    origin: 'Control de Flota (Ley 24.449 / ISO 39001)',
    sourceModule: 'fleet',
    sourceId: String(item?.id || ''),
    companyName: companyName || item?.companyName || '',
    sector: item?.originDestination || item?.fieldLocation || 'Logística / Transporte',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: item?.inspector || item?.driver || 'Responsable de Mantenimiento / H&S',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

function escapeCsvCell(val: unknown): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function formatFleetCsv(inspections: any[]): string {
  const headers = [
    'Fecha',
    'Hora',
    'Codigo SGC',
    'Empresa',
    'Patente',
    'Tipo Unidad',
    'Marca y Modelo',
    'Kilometraje',
    'Conductor',
    'Inspector',
    'Modalidad Carga',
    'Producto / Carga',
    'Yacimiento / Destino',
    'Tarjeta OPT',
    'Estado',
    'Observaciones',
  ];

  const rows = (inspections || []).map((i) =>
    [
      escapeCsvCell(formatFleetArgDate(i.date, '')),
      escapeCsvCell(i.time || ''),
      escapeCsvCell(`${i.sgcCode || 'HHPG-01-01'} Rev.${i.sgcRevision ?? '00'}`),
      escapeCsvCell(i.companyName || i.company || ''),
      escapeCsvCell(i.plate || ''),
      escapeCsvCell(i.vehicleType || ''),
      escapeCsvCell(i.brandModel || ''),
      escapeCsvCell(i.mileage || ''),
      escapeCsvCell(i.driver || ''),
      escapeCsvCell(i.inspector || ''),
      escapeCsvCell(i.cargoMode || 'general'),
      escapeCsvCell(i.cargoSubstance || ''),
      escapeCsvCell([i.originDestination, i.fieldLocation].filter(Boolean).join(' - ')),
      escapeCsvCell(i.optCard === 'si' ? 'Sí' : i.optCard === 'no' ? 'No' : i.optCard === 'na' ? 'N/A' : 'Sin indicar'),
      escapeCsvCell(i.status || 'Pendiente'),
      escapeCsvCell(i.observations || ''),
    ].join(';')
  );

  return '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
}
