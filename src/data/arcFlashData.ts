export type ArcEnclosureType = 'vcb' | 'voa' | 'substation';
export type DielectricGloveClass = '00' | '0' | '1' | '2' | '3' | '4';

export interface ArcFlashPermitData {
  id: string;
  companyId?: string;
  permitNumber: string;
  date: string;
  startTime: string;
  endTime: string;
  panelOrEquipmentTag: string;
  substationOrLocation: string;
  nominalVoltageV: number; // Ej. 380 V, 13200 V
  enclosureType?: ArcEnclosureType; // VCB (tablero cerrado), VOA (aire libre), substation (celda MT)
  isLiveWork: boolean; // Trabajo con tensión o proximidad

  // Parámetros Arc Flash y Fronteras de Choque
  shortCircuitKa: number; // Corriente de cortocircuito (kA)
  clearingTimeSeconds: number; // Tiempo de apertura relé/fusible
  workingDistanceCm: number; // Distancia de trabajo típica (45 - 60 cm)
  calculatedIncidentEnergyCalCm2: number; // cal/cm2
  arcFlashBoundaryMeters: number; // Frontera de arco (m)
  limitedApproachMeters?: number; // Límite Aproximación Limitada (LAL) NFPA 70E
  restrictedApproachMeters?: number; // Límite Aproximación Restringida (LAR) NFPA 70E
  applicableRegulation?: string; // Res. SRT 3068/14 (BT) o Res. SRT 592/04 & AEA 95705 (MT/AT)
  ppeCategory: 1 | 2 | 3 | 4 | 'prohibited';

  // Verificaciones Res. SRT 3068/14 / 592/04
  checklist: {
    justificationLiveWorkDocumented: boolean;
    electricallySafeWorkConditionEvaluated: boolean;
    insulatedTools1000vInspected: boolean;
    dielectricGlovesClassVerified: boolean;
    voltageDetectorCalibrated: boolean;
    arcFlashSuitCertified: boolean;
    rescueHookAvailable: boolean; // Pértiga de salvamento
    trainedPersonnelCertified: boolean;
  };

  gloveClass: DielectricGloveClass;
  gloveLastTestDate: string;
  leadElectrician: string;
  safetySupervisor: string;
  electricianLicense?: string;
  supervisorLicense?: string;
  plantManager?: string;
  plantManagerSector?: string;
  electricianSignature?: string | null;
  supervisorSignature?: string | null;
  plantManagerSignature?: string | null;
  professionalStamp?: string | null;
  professionalTitle?: string;
  showSignatures?: {
    operator: boolean;
    supervisor: boolean;
    professional: boolean;
  };
  status: 'active' | 'completed' | 'suspended';
  notes?: string;
  createdAt: string;
}

export const GLOVE_CLASS_MAX_VOLTAGE: Record<DielectricGloveClass, number> = {
  '00': 500,
  '0': 1000,
  '1': 7500,
  '2': 17000,
  '3': 26500,
  '4': 36000
};

export interface GloveValidationResult {
  isClassValid: boolean;
  maxVoltageForClass: number;
  requiredMinClass: DielectricGloveClass;
  isTestExpired: boolean;
  daysSinceTest: number | null;
  errors: string[];
}

/**
 * Valida la clase de guante dieléctrico frente a la tensión nominal (IRAM 3604 / ASTM D120)
 * y controla la vigencia semestral obligatoria del ensayo dieléctrico (180 días).
 */
export function validateDielectricGlove(
  gloveClass: DielectricGloveClass,
  nominalVoltageV: number,
  lastTestDate?: string,
  referenceDate?: string
): GloveValidationResult {
  const maxVoltageForClass = GLOVE_CLASS_MAX_VOLTAGE[gloveClass] ?? 1000;
  const voltage = Math.max(0, Number(nominalVoltageV) || 0);

  let requiredMinClass: DielectricGloveClass = '00';
  if (voltage <= 500) requiredMinClass = '00';
  else if (voltage <= 1000) requiredMinClass = '0';
  else if (voltage <= 7500) requiredMinClass = '1';
  else if (voltage <= 17000) requiredMinClass = '2';
  else if (voltage <= 26500) requiredMinClass = '3';
  else requiredMinClass = '4';

  const isClassValid = voltage <= maxVoltageForClass;
  let daysSinceTest: number | null = null;
  let isTestExpired = false;

  if (lastTestDate) {
    const d = new Date(lastTestDate.slice(0, 10) + 'T12:00:00Z');
    const refMs = referenceDate
      ? new Date(referenceDate.slice(0, 10) + 'T12:00:00Z').getTime()
      : Date.now();
    if (!isNaN(d.getTime()) && !isNaN(refMs)) {
      daysSinceTest = Math.floor((refMs - d.getTime()) / (1000 * 60 * 60 * 24));
      isTestExpired = daysSinceTest > 180;
    }
  }

  const errors: string[] = [];
  if (!isClassValid) {
    errors.push(
      `Guante Clase ${gloveClass} (máx. ${maxVoltageForClass} V) INSUFICIENTE para ${voltage} V. Se exige mínimo Clase ${requiredMinClass} (IRAM 3604 / ASTM D120).`
    );
  }
  if (isTestExpired) {
    errors.push(
      `Ensayo dieléctrico vencido (${daysSinceTest} días). La norma IRAM 3604 / ASTM F496 exige re-ensayo cada 6 meses (≤ 180 días).`
    );
  }

  return {
    isClassValid,
    maxVoltageForClass,
    requiredMinClass,
    isTestExpired,
    daysSinceTest,
    errors
  };
}

/**
 * Fronteras de Choque Eléctrico según NFPA 70E Tabla 130.4(E)(a) (Conductores fijos expuestos)
 */
export function calculateShockBoundaries(voltageV: number): {
  limitedApproachMeters: number;
  restrictedApproachMeters: number;
} {
  const v = Math.max(0, Number(voltageV) || 0);
  if (v <= 50) return { limitedApproachMeters: 0, restrictedApproachMeters: 0 };
  if (v <= 750) return { limitedApproachMeters: 1.0, restrictedApproachMeters: 0.3 };
  if (v <= 15000) return { limitedApproachMeters: 1.5, restrictedApproachMeters: 0.7 };
  if (v <= 36000) return { limitedApproachMeters: 1.8, restrictedApproachMeters: 0.8 };
  return { limitedApproachMeters: 2.5, restrictedApproachMeters: 1.0 };
}

export function calculateArcFlash(
  voltageV: number,
  kA: number,
  clearingSeconds: number,
  distanceCm: number,
  enclosureType: ArcEnclosureType = 'vcb'
) {
  // Distancia de trabajo geométricamente consistente (mínimo 30 cm / 12 in)
  const effectiveDistCm = Math.max(30, Number(distanceCm) || 45);
  const distInches = effectiveDistCm / 2.54;
  const effectiveDistM = effectiveDistCm / 100;

  // Factor por tensión y configuración de envolvente/electrodos (IEEE 1584-2018)
  const voltageFactor = voltageV <= 1000 ? 1.0 : 1.25;
  const enclosureFactor =
    enclosureType === 'voa' ? 0.72 : enclosureType === 'substation' ? 1.35 : 1.0;

  const incidentEnergy = Math.max(
    0.1,
    Number(
      (
        voltageFactor *
        enclosureFactor *
        0.7 *
        Math.max(0.1, kA) *
        Math.max(0.01, clearingSeconds) *
        Math.pow(18 / distInches, 2)
      ).toFixed(2)
    )
  );

  // Arc Flash Boundary (distancia donde la energía incidente cae a 1.2 cal/cm²)
  const boundaryMeters = Number((Math.sqrt(incidentEnergy / 1.2) * effectiveDistM).toFixed(2));
  const { limitedApproachMeters, restrictedApproachMeters } = calculateShockBoundaries(voltageV);
  const applicableRegulation =
    voltageV <= 1000
      ? 'Res. SRT 3068/14 (Baja Tensión ≤ 1 kV) & NFPA 70E'
      : 'Res. SRT 592/04 & AEA 95705 (Media/Alta Tensión > 1 kV) & NFPA 70E';

  let category: 1 | 2 | 3 | 4 | 'prohibited' = 1;
  if (incidentEnergy <= 4) category = 1;
  else if (incidentEnergy <= 8) category = 2;
  else if (incidentEnergy <= 25) category = 3;
  else if (incidentEnergy <= 40) category = 4;
  else category = 'prohibited';

  return {
    incidentEnergy,
    boundaryMeters,
    limitedApproachMeters,
    restrictedApproachMeters,
    applicableRegulation,
    category
  };
}

export const PPE_CATEGORY_DESCRIPTIONS = {
  1: { minCal: 4, desc: 'Camisa y pantalón ignífugos (AR), careta facial con mentonera y gafas de seguridad.', bg: 'bg-emerald-100 text-emerald-800' },
  2: { minCal: 8, desc: 'Ropa resistente al arco mín. 8 cal/cm², careta arco facial completa con balaclava (pasamontañas ignífugo).', bg: 'bg-blue-100 text-blue-800' },
  3: { minCal: 25, desc: 'Traje completo para arco eléctrico con capucha/escafandra cerrada mín. 25 cal/cm².', bg: 'bg-amber-100 text-amber-800' },
  4: { minCal: 40, desc: 'Traje multicapa pesado para arco mín. 40 cal/cm² con escafandra panorámica y guantes dieléctricos.', bg: 'bg-rose-100 text-rose-800' },
  prohibited: { minCal: 999, desc: '¡PELIGRO EXTREMO! Energía > 40 cal/cm². Prohibido el trabajo con tensión. Se debe desenergizar obligatoriamente (LOTO).', bg: 'bg-red-600 text-white font-bold' }
};
