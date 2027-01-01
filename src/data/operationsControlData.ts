export type ExpiryStatus = 'vigente' | 'por_vencer' | 'vencido' | 'pendiente' | 'baja';

const isoDaysFromNow = (days: number): string =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

/**
 * Formatea una fecha a formato argentino estricto DD/MM/AAAA (dos dígitos).
 */
export function formatOpsArgDate(val?: string | number | Date | null, fallback = '—'): string {
  if (!val) return fallback;
  const str = String(val).trim();
  if (!str || str === '-') return fallback;
  if (/a\s*programar/i.test(str)) return 'A programar';
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const arg = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(str);
  if (arg) return `${arg[1].padStart(2, '0')}/${arg[2].padStart(2, '0')}/${arg[3]}`;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/**
 * Devuelve el color trimestral de inspección según el trimestre calendario en curso.
 */
export function getCurrentQuarterInspectionColor(refDate: Date = new Date()): RiggingGearItem['quarterColorCode'] {
  const month = refDate.getMonth(); // 0-11
  if (month < 3) return 'azul';
  if (month < 6) return 'amarillo';
  if (month < 9) return 'verde';
  return 'rojo';
}

export function getDaysRemaining(dateStr?: string): number {
  if (!dateStr) return 9999;
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return 9999;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - now.getTime()) / 86400000);
}

export function addMonthsIso(dateStr?: string, months = 6): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return undefined;
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function computeExpiryStatus(dates: (string | undefined)[], warningDays = 30, forcedDown = false): {
  status: ExpiryStatus;
  minDays: number;
  earliestDate: string;
} {
  if (forcedDown) return { status: 'baja', minDays: -9999, earliestDate: '-' };
  let minDays = 9999;
  let earliestDate = '-';
  for (const dt of dates) {
    if (!dt) continue;
    const days = getDaysRemaining(dt);
    if (days < minDays) {
      minDays = days;
      earliestDate = dt;
    }
  }
  if (minDays === 9999) return { status: 'pendiente', minDays: 0, earliestDate: 'Sin fecha' };
  if (minDays < 0) return { status: 'vencido', minDays, earliestDate };
  if (minDays <= warningDays) return { status: 'por_vencer', minDays, earliestDate };
  return { status: 'vigente', minDays, earliestDate };
}

// ─── 1. CERTIFICACIONES DE HIDROGRÚAS ───────────────────────────────────────
export interface TankHydroCertification {
  id: string;
  companyId?: string;
  assetCategory: 'hidrogrua' | 'tanque_cisterna';
  internalCode: string; // Ej: U-101, HG-01
  plateOrSerial: string; // Dominio del camión (Ej: AA 123 BB)
  mountedUnit?: string; // Montada sobre unidad (Ej: U-101 (AA 123 BB))
  serialNumber?: string; // Serie N° de la hidrogrúa
  brand?: string; // Marca (Ej: Palfinger, Hidrogrubert, Amco Veba)
  model?: string; // Modelo (Ej: PK 26000, N-25000)
  brandModel: string; // Combinado para compatibilidad
  capacitySpec: string; // Ej: 9.100 kg a 2,60 m
  cargoOrService: string; // Ej: Izaje de Tubulares / Cargas Generales
  certifyingEntity: string; // Ej: Bureau Veritas / INTI / TUV
  certificateNumber: string; // Certificado N°
  lastInspectionDate: string; // YYYY-MM-DD
  expiryDate: string; // Vto. Certificación
  hydraulicOrThicknessExpiry?: string;
  reliefValveOrLimitSwitchCheck: boolean;
  groundingAndFlameArresterOk: boolean;
  loadChartInCabin: boolean;
  assignedBaseOrField: string;
  operationalState: 'operativo' | 'fuera_de_servicio';
  notes?: string;
}

// ─── 1B. CERTIFICACIÓN DE CISTERNAS - CONTROL DE PERNOS - CARGAS PELIGROSAS ─
export interface CisternPinCertification {
  id: string;
  companyId?: string;
  tractorUnit: string; // Ej: UP-101 (AA 123 BB)
  tankCode: string; // Ej: TK-01 (AB 456 CD)
  internalVisualExpiry?: string; // Inspección visual interna (cada 2 años)
  externalVisualExpiry?: string; // Inspección visual externa (cada 1 año)
  tightnessTestExpiry?: string; // Prueba de estanqueidad (cada 5 años)
  thicknessControlExpiry?: string; // Control de espesores (cada 4 años)
  pinPlateFirstDate?: string; // Control de Perno y Plato c/6 meses — 1era (Proveedor)
  pinPlateSecondDate?: string; // Control de Perno y Plato c/6 meses — 2da Insp. Interna
  pinPlateNotApplicable?: boolean; // Si aplica N/A en perno y plato
  operationalState: 'operativo' | 'a_programar' | 'solo_agua' | 'fuera_de_servicio';
  observations?: string;
}

export function getCisternPinExpiryDates(c: CisternPinCertification): Array<{ key: string; label: string; date?: string }> {
  const latestPinDate =
    c.pinPlateSecondDate && c.pinPlateFirstDate
      ? c.pinPlateSecondDate > c.pinPlateFirstDate
        ? c.pinPlateSecondDate
        : c.pinPlateFirstDate
      : c.pinPlateSecondDate || c.pinPlateFirstDate;

  const pinPlateExpiry = c.pinPlateNotApplicable ? undefined : addMonthsIso(latestPinDate, 6);

  return [
    { key: 'int_vis', label: 'Inspección Visual Interna (2 años)', date: c.internalVisualExpiry },
    { key: 'ext_vis', label: 'Inspección Visual Externa (1 año)', date: c.externalVisualExpiry },
    { key: 'tightness', label: 'Prueba de Estanqueidad (5 años)', date: c.tightnessTestExpiry },
    { key: 'thickness', label: 'Control de Espesores (4 años)', date: c.thicknessControlExpiry },
    { key: 'pin_plate', label: 'Control de Perno y Plato (6 meses)', date: pinPlateExpiry }
  ];
}

export function computeCisternStatus(c: CisternPinCertification): {
  status: ExpiryStatus;
  minDays: number;
  earliestDate: string;
  earliestLabel: string;
} {
  if (c.operationalState === 'fuera_de_servicio') {
    return { status: 'baja', minDays: -9999, earliestDate: '-', earliestLabel: 'Fuera de servicio' };
  }
  if (c.operationalState === 'a_programar') {
    return { status: 'pendiente', minDays: 0, earliestDate: 'A programar', earliestLabel: 'Certificación pendiente / a programar' };
  }
  const checks = getCisternPinExpiryDates(c);
  let minDays = 9999;
  let earliestDate = '-';
  let earliestLabel = 'Sin fechas cargadas';
  for (const ch of checks) {
    if (!ch.date) continue;
    const days = getDaysRemaining(ch.date);
    if (days < minDays) {
      minDays = days;
      earliestDate = ch.date;
      earliestLabel = ch.label;
    }
  }
  if (minDays === 9999) return { status: 'pendiente', minDays: 0, earliestDate: 'Sin fecha', earliestLabel: 'Sin fechas cargadas' };
  if (minDays < 0) return { status: 'vencido', minDays, earliestDate, earliestLabel };
  if (minDays <= 30) return { status: 'por_vencer', minDays, earliestDate, earliestLabel };
  return { status: 'vigente', minDays, earliestDate, earliestLabel };
}

// ─── 2. ELEMENTOS DE IZAJE (ESLINGAS, GRILLETES, SOGAS, FAJAS, CADENAS) ─────
export interface RiggingGearItem {
  id: string;
  companyId?: string;
  tagCode: string; // Ej: ESL-001, GRI-014, FAJ-008
  elementType:
    | 'eslinga_cable_acero'
    | 'faja_sintetica_plana'
    | 'eslinga_cadena_g80'
    | 'grillete_lirio_perno'
    | 'gancho_seguro'
    | 'soga_estrobo'
    | 'percha_tubulares';
  brandOrNorm: string; // Ej: ASME B30.9 / B30.26 / IRAM 5221 / Crosby
  serialNumber: string;
  wllTons: number; // Carga Máxima de Trabajo (WLL / CMU en Toneladas)
  lengthOrDiameter: string; // Ej: 6 m x 100 mm / Ø 7/8"
  safetyFactor: string; // Ej: 5:1 o 6:1
  quarterColorCode: 'azul' | 'amarillo' | 'verde' | 'rojo'; // Código de color trimestral de inspección
  certifyingEntity: string;
  certificateNumber: string;
  lastCertificationDate: string;
  expiryDate: string; // Vto. ensayo / certificación anual
  assignedUnit: string; // Ej: Hidrogrúa U-101 (AA 123 BB)
  condition: 'apto' | 'observado' | 'baja_descarte';
  notes?: string;
}

// ─── 3. OPERADORES DE HIDROGRÚAS (CARNETS Y HABILITACIONES) ─────────────────
export interface HydroDriverCredential {
  id: string;
  companyId?: string;
  fullName: string;
  dni: string;
  cuil: string;
  bloodType: string;
  credentialNumber: string; // Ej: HAB-HG-2026-019
  evaluationDate?: string; // Fecha de Evaluación
  occupationSector?: string; // Sector de Ocupación (Ej: Operadora Norte, Yacimiento Sur)
  hydroCertEntity: string; // Empresa que Capacita / Certifica
  hydroCertNumber: string; // N° de Certificado
  hydroExpiryDate: string; // Fecha de Vencimiento
  lintiType: 'cargas_generales' | 'mercancias_peligrosas' | 'ambas';
  lintiExpiryDate: string; // Vto. LINTI / Licencia Nacional
  defensiveDrivingExpiry: string; // Vto. Manejo Defensivo
  medicalFitExpiry: string; // Vto. Apto Médico
  h2sOrWellheadCourseExpiry?: string; // Vto. Curso H2S / Ingreso a Yacimiento
  authorizedEquipment: string[];
  authorizedHydro?: boolean;
  maxCraneCapacityTnm?: string;
  authorizedSolidTubular?: boolean;
  authorizedLiquidHazmat?: boolean;
  assignedVehiclePlate: string;
  emergencyContact: string;
  suspended?: boolean;
  notes?: string;
}

export function buildDriverAuthorizedEquipment(driver: Partial<HydroDriverCredential>): string[] {
  const hasExplicitFlags =
    driver.authorizedHydro !== undefined ||
    driver.authorizedSolidTubular !== undefined ||
    driver.authorizedLiquidHazmat !== undefined;

  if (!hasExplicitFlags) {
    return Array.isArray(driver.authorizedEquipment)
      ? driver.authorizedEquipment.filter((s) => String(s || '').trim().length > 0)
      : [];
  }

  const list: string[] = [];
  if (driver.authorizedHydro) {
    const cap = String(driver.maxCraneCapacityTnm || '').trim();
    list.push(
      cap
        ? `Hidrogrúa Articulada sobre Camión (hasta ${cap} Tn·m)`
        : 'Hidrogrúa Articulada sobre Camión'
    );
  }
  if (driver.authorizedSolidTubular) {
    list.push('Transporte de Cargas Sólidas y Material Tubular');
  }
  if (driver.authorizedLiquidHazmat) {
    list.push('Transporte de Cargas Líquidas / Mercancías Peligrosas');
  }
  return list;
}

// ─── 4. CONTROL DE EQUIPOS CALIBRADOS ───────────────────────────────────────
export interface CalibrationEquipmentItem {
  id: string;
  companyId?: string;
  internalCode: string; // N° de ID de Equipo (Ej: EQ-26001)
  instrumentType:
    | 'detector_monogas'
    | 'detector_4gases'
    | 'detector_multigas'
    | 'medidor_espesores_ultrasonido'
    | 'manometro_patron'
    | 'torquimetro'
    | 'anemometro'
    | 'telurimetro'
    | 'luxometro'
    | 'sonometro_decibelimetro'
    | 'dinamometro_celda_carga';
  name: string;
  brandModel: string; // Marca / Modelo (Ej: MSA H2S, Marca Demo)
  serialNumber: string;
  measurementRange: string;
  calibrationLab: string;
  certificateNumber: string;
  calibrationDate: string; // Fecha de Calibración
  expiryDate: string; // Fecha de Vencimiento
  bumpTestOrCheckDate?: string; // Último Chequeo
  assignedSectorOrUnit: string; // Ubicación (Ej: Unidad 101)
  outOfService?: boolean;
  notes?: string; // Observaciones (Ej: CALIBRADO)
}

export const RIGGING_TYPE_LABELS: Record<RiggingGearItem['elementType'], string> = {
  eslinga_cable_acero: 'Eslinga de Cable de Acero',
  faja_sintetica_plana: 'Faja / Eslinga Sintética Plana',
  eslinga_cadena_g80: 'Eslinga de Cadena Grado 80/100',
  grillete_lirio_perno: 'Grillete Corazón / Recto con Perno',
  gancho_seguro: 'Gancho con Traba de Seguridad',
  soga_estrobo: 'Soga / Estrobo Certificado',
  percha_tubulares: 'Percha / Balancín para Tubulares'
};

export const INSTRUMENT_TYPE_LABELS: Record<CalibrationEquipmentItem['instrumentType'], string> = {
  detector_monogas: 'Mono gas',
  detector_4gases: '4 gases',
  detector_multigas: 'Detector Multigás (O₂, LEL, CO, H₂S)',
  medidor_espesores_ultrasonido: 'Medidor de Espesores por Ultrasonido',
  manometro_patron: 'Manómetro Patrón (Pruebas Hidráulicas)',
  torquimetro: 'Torquímetro Calibrado',
  anemometro: 'Anemómetro Digital (Viento en Izaje)',
  telurimetro: 'Telurímetro (Puesta a Tierra Res. 900/15)',
  luxometro: 'Luxómetro (Iluminación Res. 84/12)',
  sonometro_decibelimetro: 'Sonómetro Integrador (Ruido Res. 85/12)',
  dinamometro_celda_carga: 'Dinamómetro / Celda de Carga (Izaje)'
};

// ─── DATOS FICTICIOS DE EJEMPLO (PARA VALIDAR SEMÁFOROS Y NOTIFICACIONES) ────
export const DEFAULT_TANK_HYDRO_CERTS: TankHydroCertification[] = [
  {
    id: 'hg-01',
    assetCategory: 'hidrogrua',
    internalCode: 'U-101',
    plateOrSerial: 'AA 101 BB',
    mountedUnit: 'U-101 (AA 101 BB)',
    serialNumber: 'SN-40112',
    brand: 'Palfinger',
    model: 'PK 26000',
    brandModel: 'Palfinger PK 26000',
    capacitySpec: '10.000 kg a 2,00 m',
    cargoOrService: 'Izaje y Transporte de Material Tubular',
    certifyingEntity: 'Organismo Certificador Demo',
    certificateNumber: 'CERT-HG-2026-001',
    lastInspectionDate: isoDaysFromNow(-120),
    expiryDate: isoDaysFromNow(245),
    hydraulicOrThicknessExpiry: isoDaysFromNow(245),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Base Operativa Norte',
    operationalState: 'operativo',
    notes: 'Dato ficticio de ejemplo. Certificación anual vigente.'
  },
  {
    id: 'hg-02',
    assetCategory: 'hidrogrua',
    internalCode: 'U-104',
    plateOrSerial: 'AB 204 CD',
    mountedUnit: 'U-104 (AB 204 CD)',
    serialNumber: 'SN-51209',
    brand: 'Hidrogrubert',
    model: 'N-25000',
    brandModel: 'Hidrogrubert N-25000',
    capacitySpec: '8.600 kg a 2,90 m',
    cargoOrService: 'Montaje y Carga General en Locación',
    certifyingEntity: 'Ente Inspector Ejemplo',
    certificateNumber: 'CERT-HG-2026-002',
    lastInspectionDate: isoDaysFromNow(-345),
    expiryDate: isoDaysFromNow(20), // Próxima a vencer (<30 días)
    hydraulicOrThicknessExpiry: isoDaysFromNow(20),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Base Operativa Sur',
    operationalState: 'operativo',
    notes: 'Dato ficticio de ejemplo. Programar renovación próxima.'
  },
  {
    id: 'hg-03',
    assetCategory: 'hidrogrua',
    internalCode: 'U-108',
    plateOrSerial: 'AC 308 EF',
    mountedUnit: 'U-108 (AC 308 EF)',
    serialNumber: 'SN-33910',
    brand: 'Amco Veba',
    model: '825 3S',
    brandModel: 'Amco Veba 825 3S',
    capacitySpec: '9.100 kg a 2,60 m',
    cargoOrService: 'Servicios Auxiliares de Izaje',
    certifyingEntity: 'Bureau Demo S.A.',
    certificateNumber: 'CERT-HG-2025-089',
    lastInspectionDate: isoDaysFromNow(-380),
    expiryDate: isoDaysFromNow(-15), // Vencida -> Alerta roja
    hydraulicOrThicknessExpiry: isoDaysFromNow(-15),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Taller Central',
    operationalState: 'operativo',
    notes: 'Dato ficticio de ejemplo. Certificación vencida para prueba de alerta.'
  },
  {
    id: 'hg-04',
    assetCategory: 'hidrogrua',
    internalCode: 'U-112',
    plateOrSerial: 'AD 412 GH',
    mountedUnit: 'U-112 (AD 412 GH)',
    serialNumber: 'SN-60445',
    brand: 'Hidrogrubert',
    model: 'N-5000',
    brandModel: 'Hidrogrubert N-5000',
    capacitySpec: '2.500 kg a 2,00 m',
    cargoOrService: 'Apoyo Logístico y Repuestos',
    certifyingEntity: 'Organismo Certificador Demo',
    certificateNumber: 'CERT-HG-2026-014',
    lastInspectionDate: isoDaysFromNow(-60),
    expiryDate: isoDaysFromNow(305),
    hydraulicOrThicknessExpiry: isoDaysFromNow(305),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Base Operativa Norte',
    operationalState: 'operativo',
    notes: 'Dato ficticio de ejemplo. Equipo operativo.'
  }
];

export const DEFAULT_CISTERN_PIN_CERTS: CisternPinCertification[] = [
  {
    id: 'cis-01',
    tractorUnit: 'UP-101 (AA 111 AA)',
    tankCode: 'TK-01 (AB 222 BB)',
    internalVisualExpiry: isoDaysFromNow(410),
    externalVisualExpiry: isoDaysFromNow(180),
    tightnessTestExpiry: isoDaysFromNow(980),
    thicknessControlExpiry: isoDaysFromNow(720),
    pinPlateFirstDate: isoDaysFromNow(-70),
    pinPlateSecondDate: '',
    pinPlateNotApplicable: false,
    operationalState: 'operativo',
    observations: 'Dato ficticio. Certificación vigente en todos los ítems.'
  },
  {
    id: 'cis-02',
    tractorUnit: 'UP-102 (AC 333 CC)',
    tankCode: 'TK-02 (AD 444 DD)',
    internalVisualExpiry: isoDaysFromNow(220),
    externalVisualExpiry: isoDaysFromNow(18), // Próximo a vencer (<30d)
    tightnessTestExpiry: isoDaysFromNow(650),
    thicknessControlExpiry: isoDaysFromNow(400),
    pinPlateFirstDate: isoDaysFromNow(-165), // Control de perno y plato vence en ~15 días
    pinPlateSecondDate: '',
    pinPlateNotApplicable: false,
    operationalState: 'operativo',
    observations: 'Dato ficticio. Próximo vencimiento de inspección externa y perno/plato.'
  },
  {
    id: 'cis-03',
    tractorUnit: 'UP-103 (AE 555 EE)',
    tankCode: 'TK-03 (AF 666 FF)',
    internalVisualExpiry: '',
    externalVisualExpiry: '',
    tightnessTestExpiry: '',
    thicknessControlExpiry: '',
    pinPlateFirstDate: '',
    pinPlateSecondDate: '',
    pinPlateNotApplicable: false,
    operationalState: 'a_programar',
    observations: 'A programar — pendiente de ingreso a organismo certificador.'
  },
  {
    id: 'cis-04',
    tractorUnit: 'UP-104 (AG 777 GG)',
    tankCode: 'TK-04 (AH 888 HH)',
    internalVisualExpiry: isoDaysFromNow(-12), // Vencido
    externalVisualExpiry: isoDaysFromNow(-40), // Vencido
    tightnessTestExpiry: isoDaysFromNow(200),
    thicknessControlExpiry: isoDaysFromNow(180),
    pinPlateFirstDate: isoDaysFromNow(-210), // >6 meses -> Vencido
    pinPlateSecondDate: '',
    pinPlateNotApplicable: false,
    operationalState: 'operativo',
    observations: 'Realizar urgente certificación (dato ficticio de alerta).'
  },
  {
    id: 'cis-05',
    tractorUnit: 'UP-105 (AI 999 II)',
    tankCode: 'TK-05 (AJ 105 JJ)',
    internalVisualExpiry: isoDaysFromNow(300),
    externalVisualExpiry: isoDaysFromNow(240),
    tightnessTestExpiry: isoDaysFromNow(1100),
    thicknessControlExpiry: isoDaysFromNow(900),
    pinPlateFirstDate: '',
    pinPlateSecondDate: '',
    pinPlateNotApplicable: true,
    operationalState: 'solo_agua',
    observations: 'Queda para agua — control de perno y plato N/A.'
  }
];

export const DEFAULT_RIGGING_GEAR: RiggingGearItem[] = [
  {
    id: 'rig-01',
    tagCode: 'FAJ-001',
    elementType: 'faja_sintetica_plana',
    brandOrNorm: 'ASME B30.9 / IRAM 5378 (Color Amarillo)',
    serialNumber: 'SN-FAJ-10001',
    wllTons: 3.0,
    lengthOrDiameter: '6 m x 75 mm (Doble Capa)',
    safetyFactor: '7:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'Centro de Ensayos Demo',
    certificateNumber: 'CEI-2026-001',
    lastCertificationDate: isoDaysFromNow(-120),
    expiryDate: isoDaysFromNow(245),
    assignedUnit: 'Hidrogrúa U-101 (AA 101 BB)',
    condition: 'apto',
    notes: 'Dato ficticio de ejemplo.'
  },
  {
    id: 'rig-02',
    tagCode: 'GRI-002',
    elementType: 'grillete_lirio_perno',
    brandOrNorm: 'ASME B30.26 (Perno Tuerca y Chaveta)',
    serialNumber: 'SN-GRI-10002',
    wllTons: 6.5,
    lengthOrDiameter: 'Ø 7/8" (22 mm)',
    safetyFactor: '6:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'Bureau Demo S.A.',
    certificateNumber: 'BV-RIG-002',
    lastCertificationDate: isoDaysFromNow(-350),
    expiryDate: isoDaysFromNow(15), // Por vencer
    assignedUnit: 'Hidrogrúa U-104 (AB 204 CD)',
    condition: 'apto',
    notes: 'Dato ficticio de ejemplo.'
  }
];

export const DEFAULT_HYDRO_DRIVERS: HydroDriverCredential[] = [
  {
    id: 'hd-01',
    fullName: 'Gómez Carlos Alberto',
    dni: '30.111.222',
    cuil: '20-30111222-3',
    bloodType: '0 Rh+',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-001`,
    evaluationDate: isoDaysFromNow(-180),
    occupationSector: 'Operadora Norte',
    hydroCertEntity: 'Instituto de Izaje Demo',
    hydroCertNumber: 'CERT-OP-1001',
    hydroExpiryDate: isoDaysFromNow(550),
    lintiType: 'ambas',
    lintiExpiryDate: isoDaysFromNow(240),
    defensiveDrivingExpiry: isoDaysFromNow(180),
    medicalFitExpiry: isoDaysFromNow(210),
    h2sOrWellheadCourseExpiry: isoDaysFromNow(200),
    authorizedEquipment: [
      'Hidrogrúa Articulada sobre Camión (hasta 45 Tn·m)',
      'Transporte de Cargas Sólidas y Material Tubular'
    ],
    assignedVehiclePlate: 'U-101 (AA 101 BB)',
    emergencyContact: 'Contacto Demo: 299-000-1111',
    notes: 'Dato ficticio de ejemplo. Operador vigente.'
  },
  {
    id: 'hd-02',
    fullName: 'Ramírez Lucas Matías',
    dni: '33.222.333',
    cuil: '20-33222333-4',
    bloodType: 'A Rh+',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-002`,
    evaluationDate: isoDaysFromNow(-710),
    occupationSector: 'Yacimiento Sur',
    hydroCertEntity: 'Centro Certificador Demo',
    hydroCertNumber: 'CERT-OP-1002',
    hydroExpiryDate: isoDaysFromNow(16), // Próximo a vencer (<30d)
    lintiType: 'mercancias_peligrosas',
    lintiExpiryDate: isoDaysFromNow(150),
    defensiveDrivingExpiry: isoDaysFromNow(90),
    medicalFitExpiry: isoDaysFromNow(110),
    h2sOrWellheadCourseExpiry: isoDaysFromNow(120),
    authorizedEquipment: [
      'Hidrogrúa Articulada hasta 25 Tn·m',
      'Cisterna Cargas Peligrosas'
    ],
    assignedVehiclePlate: 'U-104 (AB 204 CD)',
    emergencyContact: 'Contacto Demo: 299-000-2222',
    notes: 'Dato ficticio de ejemplo. Próximo a vencer.'
  },
  {
    id: 'hd-03',
    fullName: 'Benítez Jorge Fabián',
    dni: '29.444.555',
    cuil: '20-29444555-8',
    bloodType: 'B Rh+',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-003`,
    evaluationDate: isoDaysFromNow(-745),
    occupationSector: 'Planta Central',
    hydroCertEntity: 'Instituto de Izaje Demo',
    hydroCertNumber: 'CERT-OP-1003',
    hydroExpiryDate: isoDaysFromNow(-10), // Vencido -> Alerta roja
    lintiType: 'cargas_generales',
    lintiExpiryDate: isoDaysFromNow(190),
    defensiveDrivingExpiry: isoDaysFromNow(140),
    medicalFitExpiry: isoDaysFromNow(160),
    h2sOrWellheadCourseExpiry: isoDaysFromNow(150),
    authorizedEquipment: ['Hidrogrúa Articulada sobre Camión'],
    assignedVehiclePlate: 'U-108 (AC 308 EF)',
    emergencyContact: 'Contacto Demo: 299-000-3333',
    notes: 'Dato ficticio de ejemplo. Certificado vencido para prueba de notificación.'
  },
  {
    id: 'hd-04',
    fullName: 'Sosa Martín Ezequiel',
    dni: '36.555.666',
    cuil: '20-36555666-1',
    bloodType: '0 Rh-',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-004`,
    evaluationDate: isoDaysFromNow(-90),
    occupationSector: 'Operadora Este',
    hydroCertEntity: 'Centro Certificador Demo',
    hydroCertNumber: 'CERT-OP-1004',
    hydroExpiryDate: isoDaysFromNow(640),
    lintiType: 'ambas',
    lintiExpiryDate: isoDaysFromNow(300),
    defensiveDrivingExpiry: isoDaysFromNow(250),
    medicalFitExpiry: isoDaysFromNow(280),
    h2sOrWellheadCourseExpiry: isoDaysFromNow(260),
    authorizedEquipment: ['Hidrogrúa Articulada sobre Camión', 'Cargas Peligrosas'],
    assignedVehiclePlate: 'U-112 (AD 412 GH)',
    emergencyContact: 'Contacto Demo: 299-000-4444',
    notes: 'Dato ficticio de ejemplo. Operador vigente.'
  }
];

export const DEFAULT_CALIBRATION_EQUIPMENT: CalibrationEquipmentItem[] = [
  {
    id: 'cal-01',
    internalCode: 'EQ-26001',
    instrumentType: 'detector_monogas',
    name: 'Detector Portátil Mono Gas H2S',
    brandModel: 'MSA H2S (Demo)',
    serialNumber: 'EQ-26001',
    measurementRange: 'H2S 0-100 ppm',
    calibrationLab: 'Laboratorio Calibrador Demo',
    certificateNumber: 'CAL-2026-001',
    calibrationDate: isoDaysFromNow(-90),
    expiryDate: isoDaysFromNow(90),
    bumpTestOrCheckDate: isoDaysFromNow(-10),
    assignedSectorOrUnit: 'Unidad 101',
    notes: 'CALIBRADO'
  },
  {
    id: 'cal-02',
    internalCode: 'EQ-26002',
    instrumentType: 'detector_monogas',
    name: 'Detector Portátil Mono Gas H2S',
    brandModel: 'Marca Demo H2S',
    serialNumber: 'EQ-26002',
    measurementRange: 'H2S 0-100 ppm',
    calibrationLab: 'Laboratorio Calibrador Demo',
    certificateNumber: 'CAL-2026-002',
    calibrationDate: isoDaysFromNow(-165),
    expiryDate: isoDaysFromNow(15), // Por vencer
    bumpTestOrCheckDate: isoDaysFromNow(-20),
    assignedSectorOrUnit: 'Unidad 104',
    notes: 'CALIBRADO — Próximo a vencer'
  },
  {
    id: 'cal-03',
    internalCode: 'EQ-26003',
    instrumentType: 'detector_4gases',
    name: 'Detector Portátil 4 Gases (O2, LEL, CO, H2S)',
    brandModel: 'Multigás Demo 4X',
    serialNumber: 'EQ-26003',
    measurementRange: 'LEL 0-100% | O2 0-30% | CO 0-1000 ppm | H2S 0-100 ppm',
    calibrationLab: 'Laboratorio Calibrador Demo',
    certificateNumber: 'CAL-2026-003',
    calibrationDate: isoDaysFromNow(-200),
    expiryDate: isoDaysFromNow(-20), // Vencido -> Alerta roja
    bumpTestOrCheckDate: isoDaysFromNow(-45),
    assignedSectorOrUnit: 'Unidad 108',
    notes: 'VENCIDO — Enviar a calibración (dato ficticio)'
  },
  {
    id: 'cal-04',
    internalCode: 'EQ-26004',
    instrumentType: 'detector_monogas',
    name: 'Detector Portátil Mono Gas H2S',
    brandModel: 'MSA H2S (Demo)',
    serialNumber: 'EQ-26004',
    measurementRange: 'H2S 0-100 ppm',
    calibrationLab: 'Laboratorio Calibrador Demo',
    certificateNumber: 'CAL-2026-004',
    calibrationDate: isoDaysFromNow(-30),
    expiryDate: isoDaysFromNow(150),
    bumpTestOrCheckDate: isoDaysFromNow(-5),
    assignedSectorOrUnit: 'Unidad 112',
    notes: 'CALIBRADO'
  }
];
