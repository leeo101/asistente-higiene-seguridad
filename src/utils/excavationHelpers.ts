import { ExcavationPermitData } from '../data/excavationData';

export const SHORING_TYPE_LABELS: Record<string, string> = {
  trench_box: 'Caja Metálica Blindada (Trench Box)',
  timber_shoring: 'Entibado de Madera Continuo',
  sheet_piling: 'Tablestacado Metálico Hincado',
  hydraulic: 'Entibado Hidráulico de Aluminio',
  sloped_only: 'Talud Inclinado Reglamentario',
  none: 'Sin Entibado (< 1.20 m)',
};

export const EXCAVATION_STATUS_LABELS: Record<string, string> = {
  active: 'ACTIVO',
  completed: 'FINALIZADO',
  suspended: 'SUSPENDIDO',
};

export const EXCAVATION_CHECKLIST_META: { key: keyof ExcavationPermitData['checklist']; label: string; law: string; critical: boolean }[] = [
  { key: 'utilitiesLocated', label: 'Interferencias subterráneas sondeadas (Gas, Luz, Agua)', law: 'Dec. 911/96 Art. 140', critical: true },
  { key: 'soilClassificationVerified', label: 'Clasificación de suelo y talud verificados', law: 'Res. SRT 550/11 Art. 3', critical: true },
  { key: 'spoilDistance1m', label: 'Acopio de tierra a más de 1.00 m del borde', law: 'Dec. 911/96 Art. 143', critical: false },
  { key: 'safeAccessLadders7m', label: 'Escaleras de egreso cada 7.50 m', law: 'Dec. 911/96 Art. 147', critical: false },
  { key: 'machineryDistanceSafe', label: 'Distancia segura de maquinaria pesada', law: 'Res. SRT 550/11 Art. 5', critical: false },
  { key: 'perimeterBarricades', label: 'Vallado perimetral rígido y señalización', law: 'Dec. 911/96 Art. 145', critical: true },
  { key: 'waterControlInstalled', label: 'Control de agua y drenajes disponibles', law: 'Dec. 911/96 Art. 148', critical: false },
  { key: 'atmosphereTested', label: 'Monitoreo de atmósfera en zanjas profundas', law: 'Dec. 911/96 Art. 150', critical: false },
];

export function getShoringLabel(shoringType?: string): string {
  if (!shoringType) return SHORING_TYPE_LABELS.none;
  return SHORING_TYPE_LABELS[shoringType] || shoringType;
}

/**
 * Formatea una fecha YYYY-MM-DD a formato argentino DD/MM/YYYY sin desfase horario UTC.
 */
export function formatExcavationDateAr(dateStr?: string): string {
  if (!dateStr) return new Date().toLocaleDateString('es-AR');
  const trimmed = String(dateStr).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toLocaleDateString('es-AR');
}

export interface ExcavationValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Valida las condiciones obligatorias de seguridad antes de habilitar un permiso de excavación.
 * Bloquea excavaciones > 1.20 m sin protección (Dec. 911/96 Art. 142) y exige sondeo de interferencias (Art. 140).
 */
export function validateExcavationPermit(input: {
  depthMeters: number;
  shoringType?: string;
  checklist?: Partial<ExcavationPermitData['checklist']>;
}): ExcavationValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const depth = Number(input.depthMeters) || 0;
  if (depth <= 0) {
    errors.push('La profundidad de excavación debe ser mayor a 0 metros.');
  }

  if (depth > 1.2 && (!input.shoringType || input.shoringType === 'none')) {
    errors.push('¡Bloqueo normativo! Excavaciones > 1,20 m requieren entibado o talud reglamentario (Dec. 911/96 Art. 142).');
  }

  if (!input.checklist?.utilitiesLocated) {
    errors.push('¡Bloqueo normativo! Debe verificar el sondeo de interferencias subterráneas (gas/electricidad - Dec. 911/96 Art. 140).');
  }

  const missingCritical = EXCAVATION_CHECKLIST_META.filter(
    (item) => item.critical && item.key !== 'utilitiesLocated' && !input.checklist?.[item.key]
  );
  if (missingCritical.length > 0) {
    warnings.push(`Controles críticos pendientes: ${missingCritical.map((m) => m.label).join('; ')}.`);
  }

  if (depth > 1.2 && !input.checklist?.atmosphereTested) {
    warnings.push('Zanja profunda (> 1,20 m) sin monitoreo de atmósfera registrado (Dec. 911/96 Art. 150).');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function getMissingExcavationControls(permit: ExcavationPermitData): string[] {
  const chk = permit.checklist || ({} as ExcavationPermitData['checklist']);
  return EXCAVATION_CHECKLIST_META.filter((m) => !chk[m.key]).map((m) => `${m.label} (${m.law})`);
}

export function hasExcavationSafetyAlert(permit: ExcavationPermitData): boolean {
  if (permit.status === 'suspended') return true;
  if (permit.depthMeters > 1.2 && (!permit.shoringType || permit.shoringType === 'none')) return true;
  const chk = permit.checklist || ({} as ExcavationPermitData['checklist']);
  return EXCAVATION_CHECKLIST_META.some((m) => m.critical && !chk[m.key]);
}

export function cloneExcavationPermitForNextDay(
  permit: ExcavationPermitData,
  todayIso?: string
): Partial<ExcavationPermitData> {
  const date = todayIso || new Date().toISOString().split('T')[0];
  return {
    ...permit,
    id: undefined,
    permitNumber: `EXC-${Date.now().toString().slice(-6)}`,
    date,
    status: 'active',
    operatorSignature: undefined,
    supervisorSignature: undefined,
    competentPersonSignature: undefined,
    checklist: {
      soilClassificationVerified: false,
      utilitiesLocated: Boolean(permit.checklist?.utilitiesLocated),
      spoilDistance1m: false,
      safeAccessLadders7m: false,
      machineryDistanceSafe: false,
      perimeterBarricades: false,
      atmosphereTested: false,
      waterControlInstalled: false,
    },
    createdAt: new Date().toISOString(),
  };
}

export function buildExcavationCapaPayload(
  permit: ExcavationPermitData,
  companyName?: string
) {
  const now = new Date();
  const due = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const missing = getMissingExcavationControls(permit);
  const reason =
    permit.status === 'suspended'
      ? `Permiso ${permit.permitNumber} SUSPENDIDO en ${permit.location}.`
      : `Incumplimientos críticos detectados en permiso ${permit.permitNumber} (${permit.location}, prof. ${permit.depthMeters}m).`;

  const detail =
    missing.length > 0
      ? ` Controles pendientes: ${missing.slice(0, 4).join(' | ')}.`
      : ' Verificar estabilidad de taludes, entibado y drenajes antes de reanudar tareas.';

  return {
    id: `capa-exc-${Date.now()}`,
    title: `Excavación Segura (${permit.permitNumber}) — ${permit.location}`,
    description: `${reason}${detail}`,
    origin: 'Excavaciones y Zanjas (Dec. 911/96 & Res. SRT 550/11)',
    sourceModule: 'excavations',
    sourceId: permit.id,
    companyName: companyName || permit.companyName || permit.projectOrSite || '',
    sector: permit.location || 'Frente de Obra',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: permit.supervisorName || permit.competentPersonName || 'Responsable de Higiene y Seguridad',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

function escapeCsv(val: unknown): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function formatExcavationCsv(permits: ExcavationPermitData[]): string {
  const headers = [
    'Nro Permiso',
    'Fecha',
    'Ubicacion',
    'Obra / Proyecto',
    'Profundidad (m)',
    'Ancho (m)',
    'Longitud (m)',
    'Tipo Suelo',
    'Entibado Requerido',
    'Tipo Entibado',
    'Persona Competente',
    'Supervisor',
    'Estado',
  ];

  const rows = permits.map((p) =>
    [
      escapeCsv(p.permitNumber),
      escapeCsv(p.date),
      escapeCsv(p.location),
      escapeCsv(p.projectOrSite),
      p.depthMeters,
      p.widthMeters,
      p.lengthMeters,
      escapeCsv(`Tipo ${p.soilType}`),
      p.depthMeters > 1.2 ? 'SI' : 'NO',
      escapeCsv(getShoringLabel(p.shoringType)),
      escapeCsv(p.competentPersonName),
      escapeCsv(p.supervisorName),
      escapeCsv(EXCAVATION_STATUS_LABELS[p.status] || p.status || 'ACTIVO'),
    ].join(';')
  );

  return '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
}
