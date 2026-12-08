export interface FleetChecklistItemDef {
  id: string;
  category: string;
  label: string;
}

export interface FleetHistorySummary {
  total: number;
  aptas: number;
  noAptas: number;
  compliancePct: number;
}

export function evaluateFleetInspectionStatus(
  checklist: Record<string, string> | undefined,
  activeItems: FleetChecklistItemDef[]
): { status: 'Apto' | 'No Apto'; failedItems: FleetChecklistItemDef[]; okCount: number; failCount: number } {
  const map = checklist || {};
  const failedItems = activeItems.filter((it) => map[it.id] === 'fail');
  const okCount = activeItems.filter((it) => (map[it.id] || 'ok') === 'ok').length;
  return {
    status: failedItems.length > 0 ? 'No Apto' : 'Apto',
    failedItems,
    okCount,
    failCount: failedItems.length,
  };
}

export function summarizeFleetHistory(inspections: any[]): FleetHistorySummary {
  const list = Array.isArray(inspections) ? inspections : [];
  const aptas = list.filter((i) => i.status === 'Apto').length;
  const noAptas = list.length - aptas;
  const compliancePct = list.length > 0 ? Math.round((aptas / list.length) * 100) : 100;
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
    date,
    time,
    status: 'Apto',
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

  const rows = inspections.map((p) =>
    [
      escapeCsvCell(p.date || ''),
      escapeCsvCell(p.time || ''),
      escapeCsvCell(`${p.sgcCode || 'HHPG-01-01'} Rev.${p.sgcRevision ?? '00'}`),
      escapeCsvCell(p.plate || ''),
      escapeCsvCell(p.vehicleType || ''),
      escapeCsvCell(p.brandModel || ''),
      p.mileage ?? '',
      escapeCsvCell(p.driver || ''),
      escapeCsvCell(p.inspector || ''),
      escapeCsvCell(p.cargoMode || 'general'),
      escapeCsvCell(p.cargoSubstance || ''),
      escapeCsvCell([p.originDestination, p.fieldLocation].filter(Boolean).join(' · ')),
      escapeCsvCell(p.optCard || 'si'),
      escapeCsvCell(p.status || 'Apto'),
      escapeCsvCell(p.observations || ''),
    ].join(';')
  );

  return '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
}
