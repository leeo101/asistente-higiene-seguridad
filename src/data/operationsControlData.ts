export type ExpiryStatus = 'vigente' | 'por_vencer' | 'vencido' | 'baja';

const isoDaysFromNow = (days: number): string =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

export function getDaysRemaining(dateStr?: string): number {
  if (!dateStr) return 9999;
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return 9999;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - now.getTime()) / 86400000);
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
  if (minDays < 0) return { status: 'vencido', minDays, earliestDate };
  if (minDays <= warningDays) return { status: 'por_vencer', minDays, earliestDate };
  return { status: 'vigente', minDays, earliestDate };
}

// ─── 1. CERTIFICACIONES DE TANQUES E HIDROGRÚAS ─────────────────────────────
export interface TankHydroCertification {
  id: string;
  companyId?: string;
  assetCategory: 'hidrogrua' | 'tanque_cisterna';
  internalCode: string; // Ej: HG-01, CIS-04
  plateOrSerial: string; // Dominio del camión / Serie del tanque
  brandModel: string; // Ej: Palfinger PK 33002 / Tanque Montenegro 30 m3
  capacitySpec: string; // Ej: 33 Tn·m / 30.000 L (Petróleo Crudo)
  cargoOrService: string; // Ej: Petróleo, Gasolina, Agua, Izaje de Tubulares
  certifyingEntity: string; // Ej: INTI / Bureau Veritas / TUV / IRAM
  certificateNumber: string;
  lastInspectionDate: string; // YYYY-MM-DD
  expiryDate: string; // Vto. Certificación Anual / END / Prueba de Carga
  hydraulicOrThicknessExpiry?: string; // Vto. Prueba Hidráulica / Espesores Ultrasonido (Tanques) o Cable/Gancho (Hidrogrúa)
  reliefValveOrLimitSwitchCheck: boolean; // Válvulas P&V / Limitador de Momento OK
  groundingAndFlameArresterOk: boolean; // Puesta a tierra estática / Arrestallamas OK
  loadChartInCabin: boolean; // Tabla de carga en español en cabina
  assignedBaseOrField: string; // Ej: Base Añelo / Yacimiento Loma Campana
  operationalState: 'operativo' | 'fuera_de_servicio';
  notes?: string;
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
  assignedUnit: string; // Ej: Hidrogrúa HG-01 (Dom. AF 412 KK)
  condition: 'apto' | 'observado' | 'baja_descarte';
  notes?: string;
}

// ─── 3. CARNETS Y HABILITACIONES DE CHOFER DE HIDROGRÚA / CARGAS ────────────
export interface HydroDriverCredential {
  id: string;
  companyId?: string;
  fullName: string;
  dni: string;
  cuil: string;
  bloodType: string;
  credentialNumber: string; // Ej: HAB-HG-2026-019
  hydroCertEntity: string; // Ej: Bureau Veritas / IAC / Cámara de Izaje
  hydroCertNumber: string;
  hydroExpiryDate: string; // Vto. Carnet Operador de Hidrogrúa
  lintiType: 'cargas_generales' | 'mercancias_peligrosas' | 'ambas';
  lintiExpiryDate: string; // Vto. LINTI / Licencia Nacional
  defensiveDrivingExpiry: string; // Vto. Manejo Defensivo (IAPG / YPF)
  medicalFitExpiry: string; // Vto. Apto Médico (Res. SRT 37/10 + Altura/Grúa)
  h2sOrWellheadCourseExpiry?: string; // Vto. Curso H2S / Ingreso a Yacimiento
  authorizedEquipment: string[]; // Ej: ['Hidrogrúa Articulada hasta 45 Tn·m', 'Cisterna Cargas Líquidas (Petróleo/Gasolina)', 'Carretón Cargas Sólidas / Material Tubular']
  assignedVehiclePlate: string;
  emergencyContact: string;
  suspended?: boolean;
  notes?: string;
}

// ─── 4. EQUIPOS DE CALIBRACIÓN Y MEDICIÓN ───────────────────────────────────
export interface CalibrationEquipmentItem {
  id: string;
  companyId?: string;
  internalCode: string; // Ej: INST-01
  instrumentType:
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
  brandModel: string;
  serialNumber: string;
  measurementRange: string; // Ej: O2 / LEL / CO / H2S | 0 - 300 bar
  calibrationLab: string; // Ej: INTI / Lab. SAC ISO 17025
  certificateNumber: string;
  calibrationDate: string;
  expiryDate: string;
  bumpTestOrCheckDate?: string; // Verificación intermedia / Bump test
  assignedSectorOrUnit: string;
  outOfService?: boolean;
  notes?: string;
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
  detector_multigas: 'Detector Multigás (O2, LEL, CO, H2S)',
  medidor_espesores_ultrasonido: 'Medidor de Espesores por Ultrasonido',
  manometro_patron: 'Manómetro Patrón (Pruebas Hidráulicas)',
  torquimetro: 'Torquímetro Calibrado',
  anemometro: 'Anemómetro Digital (Viento en Izaje)',
  telurimetro: 'Telurímetro (Puesta a Tierra Res. 900/15)',
  luxometro: 'Luxómetro (Iluminación Res. 84/12)',
  sonometro_decibelimetro: 'Sonómetro Integrador (Ruido Res. 85/12)',
  dinamometro_celda_carga: 'Dinamómetro / Celda de Carga (Izaje)'
};

// ─── DATOS DEMO REALISTAS (CON VENCIMIENTOS VIGENTES Y PRÓXIMOS) ────────────
export const DEFAULT_TANK_HYDRO_CERTS: TankHydroCertification[] = [
  {
    id: 'th-01',
    assetCategory: 'hidrogrua',
    internalCode: 'HG-01',
    plateOrSerial: 'AF 412 KK',
    brandModel: 'Palfinger PK 33002 EH sobre Scania P410',
    capacitySpec: '32.6 Tn·m · Alcance 16.5 m',
    cargoOrService: 'Izaje y Transporte de Material Tubular (Casing / Tubing)',
    certifyingEntity: 'Bureau Veritas Argentina',
    certificateNumber: 'BV-END-2026-4418',
    lastInspectionDate: isoDaysFromNow(-210),
    expiryDate: isoDaysFromNow(155),
    hydraulicOrThicknessExpiry: isoDaysFromNow(155),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Base Operativa Neuquén / Yacimiento',
    operationalState: 'operativo',
    notes: 'Ensayo END por partículas magnéticas en gancho, pernos de articulación y estabilizadores sin fisuras.'
  },
  {
    id: 'th-02',
    assetCategory: 'tanque_cisterna',
    internalCode: 'CIS-01',
    plateOrSerial: 'AE 891 ZP',
    brandModel: 'Semirremolque Cisterna Danes 32.000 L (3 Cisternas)',
    capacitySpec: '32 m³ · ONU 1267 / ONU 1203',
    cargoOrService: 'Transporte de Cargas Líquidas (Petróleo Crudo y Gasolina)',
    certifyingEntity: 'INTI / Organismo Certificador Habilitado',
    certificateNumber: 'CERT-CIS-9921-AR',
    lastInspectionDate: isoDaysFromNow(-345),
    expiryDate: isoDaysFromNow(20), // Por vencer (<30 días) -> Dispara alerta amarilla
    hydraulicOrThicknessExpiry: isoDaysFromNow(20),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Transporte Cargas Líquidas - Ruta / Yacimiento',
    operationalState: 'operativo',
    notes: 'Prueba de estanqueidad, medición de espesores de envolvente y calibración de válvulas de presión y vacío.'
  },
  {
    id: 'th-03',
    assetCategory: 'tanque_cisterna',
    internalCode: 'CIS-02',
    plateOrSerial: 'AD 204 RT',
    brandModel: 'Camión Cisterna Iveco Tector 15.000 L',
    capacitySpec: '15 m³ · Agua Industrial / Potable',
    cargoOrService: 'Transporte de Agua a Locación y Equipos',
    certifyingEntity: 'Cámara de Certificación Patagonia',
    certificateNumber: 'CCP-TK-7710',
    lastInspectionDate: isoDaysFromNow(-180),
    expiryDate: isoDaysFromNow(185),
    hydraulicOrThicknessExpiry: isoDaysFromNow(185),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Locación y Servicios de Pozo',
    operationalState: 'operativo',
    notes: 'Revestimiento interior epoxi sanitario y rompeolas verificados.'
  }
];

export const DEFAULT_RIGGING_GEAR: RiggingGearItem[] = [
  {
    id: 'rig-01',
    tagCode: 'FAJ-001',
    elementType: 'faja_sintetica_plana',
    brandOrNorm: 'Eslingar · ASME B30.9 / IRAM 5378 (Color Amarillo)',
    serialNumber: 'SN-FAJ-88412',
    wllTons: 3.0,
    lengthOrDiameter: '6 m x 75 mm (Doble Capa)',
    safetyFactor: '7:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'Centro de Ensayos de Izaje',
    certificateNumber: 'CEI-2026-1091',
    lastCertificationDate: isoDaysFromNow(-120),
    expiryDate: isoDaysFromNow(245),
    assignedUnit: 'Hidrogrúa HG-01 (AF 412 KK)',
    condition: 'apto',
    notes: 'Con fundas protectoras anticorte para estrobado de paquetes de cañería tubular.'
  },
  {
    id: 'rig-02',
    tagCode: 'GRI-014',
    elementType: 'grillete_lirio_perno',
    brandOrNorm: 'Crosby G-2130 · ASME B30.26 (Perno Tuerca y Chaveta)',
    serialNumber: 'CR-78-4410',
    wllTons: 6.5,
    lengthOrDiameter: 'Ø 7/8" (22 mm)',
    safetyFactor: '6:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'Bureau Veritas',
    certificateNumber: 'BV-RIG-3319',
    lastCertificationDate: isoDaysFromNow(-350),
    expiryDate: isoDaysFromNow(15), // Por vencer
    assignedUnit: 'Hidrogrúa HG-01 (AF 412 KK)',
    condition: 'apto',
    notes: 'Chaveta de seguridad colocada y rosca sin deformación.'
  },
  {
    id: 'rig-03',
    tagCode: 'ESL-007',
    elementType: 'eslinga_cable_acero',
    brandOrNorm: 'IPH · Alma de Acero 6x19 IWRC · IRAM 5221',
    serialNumber: 'IPH-CA-5520',
    wllTons: 5.2,
    lengthOrDiameter: '4.5 m · Ø 3/4" con Guardacabos',
    safetyFactor: '5:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'IPH Ensayos Certificados',
    certificateNumber: 'IPH-CERT-9012',
    lastCertificationDate: isoDaysFromNow(-90),
    expiryDate: isoDaysFromNow(275),
    assignedUnit: 'Carretón Tubulares CT-02',
    condition: 'apto',
    notes: 'Sin alambres cortados ni aplastamiento de casquillo.'
  },
  {
    id: 'rig-04',
    tagCode: 'SOG-003',
    elementType: 'soga_estrobo',
    brandOrNorm: 'Cuerda Poliéster Alta Tenacidad (Viento Guía de Carga)',
    serialNumber: 'VG-2026-03',
    wllTons: 0.8,
    lengthOrDiameter: '15 m · Ø 16 mm con Mosquetón',
    safetyFactor: '5:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'Inspección Interna HyS',
    certificateNumber: 'HYS-VG-003',
    lastCertificationDate: isoDaysFromNow(-60),
    expiryDate: isoDaysFromNow(120),
    assignedUnit: 'Hidrogrúa HG-01 (AF 412 KK)',
    condition: 'apto',
    notes: 'Soga guía (viento) obligatoria para orientar tubulares sin contacto manual directo.'
  }
];

export const DEFAULT_HYDRO_DRIVERS: HydroDriverCredential[] = [
  {
    id: 'hd-01',
    fullName: 'Salazar Víctor Hugo',
    dni: '31.782.410',
    cuil: '20-31782410-4',
    bloodType: '0 Rh+',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-001`,
    hydroCertEntity: 'Bureau Veritas / Instituto de Izaje',
    hydroCertNumber: 'BV-OP-HG-5821',
    hydroExpiryDate: isoDaysFromNow(190),
    lintiType: 'ambas',
    lintiExpiryDate: isoDaysFromNow(240),
    defensiveDrivingExpiry: isoDaysFromNow(180),
    medicalFitExpiry: isoDaysFromNow(210),
    h2sOrWellheadCourseExpiry: isoDaysFromNow(200),
    authorizedEquipment: [
      'Hidrogrúa Articulada sobre Camión (hasta 45 Tn·m)',
      'Transporte de Cargas Sólidas y Material Tubular',
      'Transporte de Cargas Líquidas (Petróleo, Gasolina, Agua)'
    ],
    assignedVehiclePlate: 'AF 412 KK (Hidrogrúa HG-01)',
    emergencyContact: 'Esposa (Laura): 299-458-9911',
    notes: 'Operador senior certificado según ASME B30.22 y Res. ST 195/97 (Mercancías Peligrosas).'
  },
  {
    id: 'hd-02',
    fullName: 'Peralta Damián Ezequiel',
    dni: '35.109.882',
    cuil: '20-35109882-9',
    bloodType: 'A Rh+',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-002`,
    hydroCertEntity: 'Cámara Argentina de Izaje y Grúas',
    hydroCertNumber: 'CAIG-2025-994',
    hydroExpiryDate: isoDaysFromNow(14), // Próximo a vencer (<30 días)
    lintiType: 'mercancias_peligrosas',
    lintiExpiryDate: isoDaysFromNow(150),
    defensiveDrivingExpiry: isoDaysFromNow(90),
    medicalFitExpiry: isoDaysFromNow(110),
    h2sOrWellheadCourseExpiry: isoDaysFromNow(120),
    authorizedEquipment: [
      'Cisterna Cargas Líquidas (Petróleo / Combustibles / Agua)',
      'Hidrogrúa Articulada hasta 25 Tn·m'
    ],
    assignedVehiclePlate: 'AE 891 ZP (Cisterna CIS-01)',
    emergencyContact: 'Hermano (Lucas): 299-512-3344',
    notes: 'Programar renovación anual de carnet de operador de hidrogrúa.'
  }
];

export const DEFAULT_CALIBRATION_EQUIPMENT: CalibrationEquipmentItem[] = [
  {
    id: 'cal-01',
    internalCode: 'INST-MG-01',
    instrumentType: 'detector_multigas',
    name: 'Detector Portátil Multigás 4 Gases (O2, LEL, CO, H2S)',
    brandModel: 'MSA Altair 4XR',
    serialNumber: 'MSA-4XR-99281',
    measurementRange: 'LEL 0-100% | O2 0-30% | CO 0-1999 ppm | H2S 0-200 ppm',
    calibrationLab: 'MSA Certificado / Lab. ISO 17025',
    certificateNumber: 'CAL-MSA-2026-441',
    calibrationDate: isoDaysFromNow(-150),
    expiryDate: isoDaysFromNow(30), // Por vencer
    bumpTestOrCheckDate: isoDaysFromNow(-3),
    assignedSectorOrUnit: 'Inspección de Cisternas de Petróleo / Gasolina',
    notes: 'Obligatorio para control de atmósfera explosiva antes de inspección o mantenimiento de tanques.'
  },
  {
    id: 'cal-02',
    internalCode: 'INST-ESP-01',
    instrumentType: 'medidor_espesores_ultrasonido',
    name: 'Medidor de Espesores de Pared por Ultrasonido',
    brandModel: 'Olympus 38DL PLUS',
    serialNumber: 'OLY-38DL-11402',
    measurementRange: '0.50 a 300.0 mm (Acero al Carbono / Inox)',
    calibrationLab: 'INTI - Instituto Nacional de Tecnología Industrial',
    certificateNumber: 'INTI-END-88120',
    calibrationDate: isoDaysFromNow(-120),
    expiryDate: isoDaysFromNow(245),
    bumpTestOrCheckDate: isoDaysFromNow(-7),
    assignedSectorOrUnit: 'Control de Tanques Cisterna y Cañerías',
    notes: 'Incluye bloque patrón escalonado certificado.'
  },
  {
    id: 'cal-03',
    internalCode: 'INST-AN-01',
    instrumentType: 'anemometro',
    name: 'Anemómetro Digital Portátil para Maniobras de Izaje',
    brandModel: 'Testo 410-2',
    serialNumber: 'TST-410-66310',
    measurementRange: '0.4 a 20 m/s (1.4 a 72 km/h)',
    calibrationLab: 'Laboratorio Acreditado SAC / INTI',
    certificateNumber: 'SAC-AN-2026-309',
    calibrationDate: isoDaysFromNow(-90),
    expiryDate: isoDaysFromNow(275),
    assignedSectorOrUnit: 'Hidrogrúa HG-01 (Suspensión de izaje > 35 km/h)',
    notes: 'Lectura obligatoria previa a cada maniobra de izaje de tubulares.'
  }
];
