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

export const WEATHER_CONDITION_LABELS: Record<string, string> = {
  seco: 'Seco / Estable',
  humedo: 'Terreno húmedo',
  lluvia_24h: 'Lluvia en las últimas 24 hs — Requiere reinspección geotécnica',
};

export const EXCAVATION_CHECKLIST_META: { key: keyof ExcavationPermitData['checklist']; label: string; law: string; critical: boolean }[] = [
  { key: 'utilitiesLocated', label: 'Interferencias subterráneas sondeadas (Gas, Luz, Agua, Telecomunicaciones)', law: 'Dec. 911/96 Cap. 8 (Art. 141 y ss.)', critical: true },
  { key: 'soilClassificationVerified', label: 'Clasificación de suelo y ángulo de reposo verificado en terreno', law: 'Res. SRT 550/11 (Anexos I y II)', critical: true },
  { key: 'spoilDistance1m', label: 'Acopio de tierra extraída a más de 1.00 m del borde superior', law: 'Dec. 911/96 Cap. 8 Art. 143', critical: false },
  { key: 'safeAccessLadders7m', label: 'Escaleras reglamentarias de egreso cada 7.50 m (sobresalen 1.00 m)', law: 'Dec. 911/96 Cap. 8 Art. 147', critical: false },
  { key: 'machineryDistanceSafe', label: 'Distancia de seguridad para tránsito y radio de maquinaria pesada', law: 'Res. SRT 550/11 (Anexos I y II)', critical: false },
  { key: 'perimeterBarricades', label: 'Vallado perimetral rígido (1.00 m de altura) y señalización', law: 'Dec. 911/96 Cap. 8 Art. 145', critical: true },
  { key: 'waterControlInstalled', label: 'Control de agua, napas freáticas y drenajes o bombas disponibles', law: 'Dec. 911/96 Cap. 8 Art. 148', critical: false },
  { key: 'atmosphereTested', label: 'Monitoreo de atmósfera peligrosa en zanjas profundas (> 1.20 m)', law: 'Dec. 911/96 Art. 150 · Res. SRT 503/14', critical: false },
];

export function getShoringLabel(shoringType?: string): string {
  if (!shoringType) return 'Sin especificar';
  return SHORING_TYPE_LABELS[shoringType] || shoringType;
}

/**
 * Formatea una fecha YYYY-MM-DD a formato argentino estricto DD/MM/AAAA sin desfase horario UTC.
 */
export function formatExcavationDateAr(dateStr?: string): string {
  if (!dateStr) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }
  const trimmed = String(dateStr).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const argMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(trimmed);
  if (argMatch) {
    return `${argMatch[1].padStart(2, '0')}/${argMatch[2].padStart(2, '0')}/${argMatch[3]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${parsed.getFullYear()}`;
}

export function buildExcavationPdfFileName(permit?: Partial<ExcavationPermitData> | null): string {
  const code = String(permit?.permitNumber || permit?.id || 'EXC')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const fecha = formatExcavationDateAr(permit?.date).replace(/\//g, '-');
  return `Permiso_Excavacion_${code}_${fecha}`;
}

export interface ExcavationValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Determina si el permiso cumple con los requisitos críticos para habilitar ingreso a la excavación.
 */
export function isExcavationAuthorized(permit?: Partial<ExcavationPermitData> | null): boolean {
  if (!permit) return false;
  if (permit.status === 'suspended') return false;
  const depth = Number(permit.depthMeters) || 0;
  if (depth <= 0) return false;
  if (depth > 1.2 && (!permit.shoringType || permit.shoringType === 'none')) return false;
  const chk = permit.checklist || ({} as Partial<ExcavationPermitData['checklist']>);
  return EXCAVATION_CHECKLIST_META.every((item) => !item.critical || Boolean(chk[item.key]));
}

/**
 * Valida las condiciones obligatorias de seguridad antes de habilitar un permiso de excavación.
 * Bloquea excavaciones > 1.20 m sin protección (Dec. 911/96 Cap. 8 Art. 142 · Res. SRT 503/14)
 * y exige verificación de todos los controles críticos (Dec. 911/96 Cap. 8 Art. 141 y ss.).
 */
export function validateExcavationPermit(input: {
  companyName?: string;
  projectOrSite?: string;
  location?: string;
  soilType?: string;
  supervisorName?: string;
  depthMeters: number;
  shoringType?: string;
  weatherCondition?: string;
  checklist?: Partial<ExcavationPermitData['checklist']>;
}): ExcavationValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (input.companyName !== undefined && !input.companyName.trim()) {
    errors.push('Debe indicar la Empresa / Razón Social.');
  }
  if (input.projectOrSite !== undefined && !input.projectOrSite.trim()) {
    errors.push('Debe indicar el nombre de la Obra / Proyecto.');
  }
  if (input.location !== undefined && !input.location.trim()) {
    errors.push('Debe indicar la Ubicación Exacta de la zanja o pozo.');
  }
  if (input.soilType !== undefined && !input.soilType.trim()) {
    errors.push('Debe seleccionar la Clasificación Geotécnica del Tipo de Suelo (A, B o C).');
  }
  if (input.supervisorName !== undefined && !input.supervisorName.trim()) {
    errors.push('Debe indicar el nombre del Supervisor / Capataz de Obra.');
  }

  const depth = Number(input.depthMeters) || 0;
  if (depth <= 0) {
    errors.push('La profundidad de excavación debe ser mayor a 0 metros.');
  }

  if (depth > 1.2 && (!input.shoringType || input.shoringType === 'none')) {
    errors.push('¡Bloqueo normativo! Excavaciones > 1,20 m requieren entibado o talud reglamentario (Dec. 911/96 Cap. 8 Art. 142 · Res. SRT 503/14).');
  }

  if (!input.checklist?.utilitiesLocated) {
    errors.push('¡Bloqueo normativo! Debe verificar el sondeo de interferencias subterráneas (gas/electricidad — Dec. 911/96 Cap. 8 Art. 141 y ss.).');
  }

  const missingCritical = EXCAVATION_CHECKLIST_META.filter(
    (item) => item.critical && item.key !== 'utilitiesLocated' && !input.checklist?.[item.key]
  );
  if (missingCritical.length > 0) {
    errors.push(`Controles críticos sin cumplir (NO HABILITADO): ${missingCritical.map((m) => m.label).join('; ')}.`);
  }

  if (input.weatherCondition === 'lluvia_24h') {
    warnings.push('Se registró lluvia en las últimas 24 hs: requiere reinspección geotécnica de bordes y drenaje antes del ingreso.');
  }

  if (depth > 1.2 && !input.checklist?.atmosphereTested) {
    warnings.push('Zanja profunda (> 1,20 m) sin monitoreo de atmósfera registrado (Dec. 911/96 Art. 150 · Res. SRT 503/14).');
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
    origin: 'Excavaciones y Zanjas (Dec. 911/96 Cap. 8 · Res. SRT 550/11 · Res. SRT 503/14)',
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
