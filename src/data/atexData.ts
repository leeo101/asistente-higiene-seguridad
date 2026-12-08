export interface ATEXEquipmentItem {
  id: string;
  tag: string;
  description: string;
  exMarking: string; // ej. II 2G Ex d IIC T4 Gb
  protectionMode: 'Ex_d' | 'Ex_e' | 'Ex_ia' | 'Ex_ib' | 'Ex_p' | 'Ex_t' | 'standard_non_ex';
  gasGroup: 'IIA' | 'IIB' | 'IIC' | 'IIIA' | 'IIIB' | 'IIIC';
  tempClass: 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6';
  ipRating: string; // IP65, IP66
  certificateNumber: string;
  complianceStatus: 'compliant' | 'non_compliant' | 'pending_verification';
}

export interface ATEXSafetyControls {
  groundingBonding: boolean;
  gasDetectionSystem: boolean;
  nonSparkingTools: boolean;
  antistaticFootwearRequired: boolean;
  hotWorkPermitMandatory: boolean;
  exConduitSealsVerified?: boolean;
  explosionReliefVenting?: boolean;
  areaSignageAtExPosted?: boolean;
}

export interface ATEXZoneAssessment {
  id: string;
  companyId?: string;
  assessmentNumber: string;
  date: string;
  facilityName: string;
  areaName: string;
  substanceType: 'gas_vapor' | 'combustible_dust' | 'hybrid';
  substanceName: string;
  flashPointC?: number;
  lelPercent?: number;
  ignitionTempC?: number;

  assignedZone: '0' | '1' | '2' | '20' | '21' | '22' | 'unclassified';
  ventilationType: 'natural' | 'forced_mechanical' | 'none';
  ventilationDegree: 'high' | 'medium' | 'low';

  safetyControls: ATEXSafetyControls;

  equipmentList: ATEXEquipmentItem[];
  auditorName: string;
  auditorEnrollment: string;

  // Personal de sector / planta y firmas digitalizadas (estilo ATS)
  operatorName?: string;
  operatorLicense?: string;
  plantResponsible?: string;
  plantResponsibleRole?: string;
  operatorSignature?: string | null;
  plantResponsibleSignature?: string | null;
  auditorSignature?: string | null;
  professionalStamp?: string | null;
  professionalTitle?: string;
  showSignatures?: {
    operator: boolean;
    supervisor: boolean;
    professional: boolean;
  };

  status: 'valid' | 'action_required' | 'under_review';
  notes?: string;
  createdAt: string;
}

export const ATEX_ZONES_GUIDE: Record<
  string,
  {
    label: string;
    shortLabel: string;
    type: 'gas' | 'dust';
    epl: string;
    category: string;
    hours: string;
    desc: string;
    protectionReq: string;
  }
> = {
  '0': {
    label: 'Zona 0 (Gases / Vapores Continuos)',
    shortLabel: 'ZONA 0 — GAS CONTINUO',
    type: 'gas',
    epl: 'EPL Ga',
    category: 'Categoría 1G',
    hours: '> 1.000 h/año',
    desc: 'Presencia continua o por largos períodos de mezcla explosiva gas/aire. Ej.: Interior de tanques de almacenamiento o reactores cerrados.',
    protectionReq: 'Exige equipos de Seguridad Intrínseca Ex ia (Categoría 1G / EPL Ga). Prohibido todo equipo eléctrico estándar.'
  },
  '1': {
    label: 'Zona 1 (Gases / Vapores en Operación Normal)',
    shortLabel: 'ZONA 1 — GAS OPERACIÓN NORMAL',
    type: 'gas',
    epl: 'EPL Gb',
    category: 'Categoría 2G',
    hours: '10 a 1.000 h/año',
    desc: 'Probable formación de atmósfera explosiva durante la operación normal. Ej.: Salas de bombas de solventes, bocas de carga/trasvase.',
    protectionReq: 'Exige equipos antideflagrantes Ex d, seguridad aumentada Ex e o presurizados Ex p (Categoría 2G / EPL Gb o superior).'
  },
  '2': {
    label: 'Zona 2 (Gases / Vapores Ocasionales)',
    shortLabel: 'ZONA 2 — GAS OCASIONAL / FALLA',
    type: 'gas',
    epl: 'EPL Gc',
    category: 'Categoría 3G',
    hours: '< 10 h/año',
    desc: 'Poco probable en operación normal; si ocurre, persiste por corto tiempo (fuga accidental). Ej.: Alrededor de bridas o salas bien ventiladas.',
    protectionReq: 'Permite equipos Ex n / Ex ec (Categoría 3G / EPL Gc) o superiores (2G / 1G).'
  },
  '20': {
    label: 'Zona 20 (Polvos Combustibles Continuos)',
    shortLabel: 'ZONA 20 — POLVO CONTINUO',
    type: 'dust',
    epl: 'EPL Da',
    category: 'Categoría 1D',
    hours: '> 1.000 h/año',
    desc: 'Nube de polvo combustible presente de forma continua o prolongada. Ej.: Interior de silos de cereal, ciclones, filtros de mangas y molinos.',
    protectionReq: 'Exige protección por envolvente estanca al polvo Ex ta (Categoría 1D / EPL Da) e IP6X.'
  },
  '21': {
    label: 'Zona 21 (Polvos en Operación Normal)',
    shortLabel: 'ZONA 21 — POLVO OPERACIÓN NORMAL',
    type: 'dust',
    epl: 'EPL Db',
    category: 'Categoría 2D',
    hours: '10 a 1.000 h/año',
    desc: 'Probable formación de nube de polvo combustible en operación normal. Ej.: Puntos de embolsado, descarga de tolvas y zarandas.',
    protectionReq: 'Exige equipos protegidos contra polvo Ex tb (Categoría 2D / EPL Db) con grado IP65/IP66.'
  },
  '22': {
    label: 'Zona 22 (Polvos Ocasionales / Capas)',
    shortLabel: 'ZONA 22 — POLVO OCASIONAL',
    type: 'dust',
    epl: 'EPL Dc',
    category: 'Categoría 3D',
    hours: '< 10 h/año',
    desc: 'No es probable en operación normal, pero puede ocurrir brevemente por levantamiento de capas de polvo acumulado. Ej.: Depósitos de bolsas.',
    protectionReq: 'Exige equipos Ex tc (Categoría 3D / EPL Dc) con protección mínima IP54/IP65 y plan de limpieza de capas.'
  }
};

export const ATEX_MANDATORY_CONTROLS: {
  key: keyof ATEXSafetyControls;
  label: string;
  law: string;
  desc: string;
}[] = [
  {
    key: 'groundingBonding',
    label: 'Puesta a tierra disipativa e interconexión equipotencial (Bonding)',
    law: 'NFPA 77 / IEC 60079-32-1 / Res. SRT 900/15',
    desc: 'Pinzas y cables de vinculación equipotencial en tambores, bombas, cañerías y camiones cisterna (< 10 Ω).'
  },
  {
    key: 'gasDetectionSystem',
    label: 'Sistema de detección fija/portátil de gases (Explosímetro LEL 10% / 20%)',
    law: 'IEC 60079-29 / Dec. 351/79 Cap. 18',
    desc: 'Enclavamiento de corte y alarma acústico-luminosa calibrada al 10% LEL (pre-alarma) y 20% LEL (corte).'
  },
  {
    key: 'nonSparkingTools',
    label: 'Herramientas manuales antichispa certificadas (Aleación Cu-Be / Bronce-Aluminio)',
    law: 'EN 1127-1 / Dec. 351/79 Art. 165',
    desc: 'Prohibición de herramientas ferrosas que generen chispas mecánicas por impacto o fricción en Zonas 0/1/20/21.'
  },
  {
    key: 'antistaticFootwearRequired',
    label: 'Calzado de seguridad antiestático / disipativo e indumentaria ignífuga',
    law: 'IRAM 3610 / ISO 20345 / NFPA 2112',
    desc: 'Prohibido el uso de fibras sintéticas generadoras de descarga electrostática (ESD) en áreas clasificadas.'
  },
  {
    key: 'hotWorkPermitMandatory',
    label: 'Permiso de Trabajo en Caliente y monitoreo continuo de LEL obligatorio',
    law: 'NFPA 51B / Dec. 351/79 Cap. 18',
    desc: 'Prohibido soldar, amolar o cortar sin desgasificación previa, bloqueo LOTO y medición 0% LEL.'
  },
  {
    key: 'exConduitSealsVerified',
    label: 'Sellos cortafuego (Y / EYS) y prensaestopas Ex d/e verificados',
    law: 'IEC 60079-14 / AEA 90364 / NFPA 70 Art. 500',
    desc: 'Sellado con compuesto certificado a menos de 45 cm de cada envolvente antideflagrante para impedir propagación.'
  },
  {
    key: 'explosionReliefVenting',
    label: 'Paneles de venteo de deflagración / arrestallamas y limpieza de polvos',
    law: 'NFPA 68 / NFPA 652 / IEC 60079-10-2',
    desc: 'Arrestallamas en venteos de tanques de inflamables y control de capas de polvo (< 0.8 mm en superficies).'
  },
  {
    key: 'areaSignageAtExPosted',
    label: 'Señalización perimetral normalizada "EX — ATMÓSFERA EXPLOSIVA" y control de acceso',
    law: 'Directiva 1999/92/CE / IRAM 10005',
    desc: 'Cartelería triangular amarilla EX en todos los ingresos y prohibición de ingreso con celulares o encendedores.'
  }
];

export type ReleaseGrade = 'continuous' | 'primary' | 'secondary';

export const VENTILATION_TYPE_ES: Record<string, string> = {
  natural: 'Natural',
  forced_mechanical: 'Mecánica forzada',
  none: 'Sin ventilación / Confinado'
};

export const VENTILATION_DEGREE_ES: Record<string, string> = {
  high: 'Alto',
  medium: 'Medio',
  low: 'Bajo'
};

export const ATEX_TEMP_CLASS_MAX_C: Record<ATEXEquipmentItem['tempClass'], number> = {
  T1: 450,
  T2: 300,
  T3: 200,
  T4: 135,
  T5: 100,
  T6: 85
};

export interface ATEXSubstancePreset {
  id: string;
  name: string;
  substanceType: 'gas_vapor' | 'combustible_dust' | 'hybrid';
  flashPointC?: number;
  lelPercent?: number;
  ignitionTempC: number;
  gasGroup: ATEXEquipmentItem['gasGroup'];
  recommendedTempClass: ATEXEquipmentItem['tempClass'];
}

export const ATEX_SUBSTANCES_PRESETS: ATEXSubstancePreset[] = [
  { id: 'methane', name: 'Gas Natural (Metano)', substanceType: 'gas_vapor', flashPointC: -188, lelPercent: 4.4, ignitionTempC: 537, gasGroup: 'IIA', recommendedTempClass: 'T1' },
  { id: 'propane', name: 'GLP (Propano / Butano)', substanceType: 'gas_vapor', flashPointC: -104, lelPercent: 1.7, ignitionTempC: 450, gasGroup: 'IIA', recommendedTempClass: 'T2' },
  { id: 'gasoline', name: 'Nafta / Gasolina', substanceType: 'gas_vapor', flashPointC: -43, lelPercent: 1.4, ignitionTempC: 280, gasGroup: 'IIA', recommendedTempClass: 'T3' },
  { id: 'ethanol', name: 'Etanol / Alcohol Etílico', substanceType: 'gas_vapor', flashPointC: 13, lelPercent: 3.1, ignitionTempC: 363, gasGroup: 'IIB', recommendedTempClass: 'T2' },
  { id: 'acetone', name: 'Acetona / Solventes Cetónicos', substanceType: 'gas_vapor', flashPointC: -20, lelPercent: 2.5, ignitionTempC: 465, gasGroup: 'IIA', recommendedTempClass: 'T1' },
  { id: 'toluene', name: 'Tolueno / Xileno (Pinturas)', substanceType: 'gas_vapor', flashPointC: 4, lelPercent: 1.1, ignitionTempC: 480, gasGroup: 'IIA', recommendedTempClass: 'T1' },
  { id: 'hydrogen', name: 'Hidrógeno (H2 — Salas de Baterías)', substanceType: 'gas_vapor', flashPointC: -253, lelPercent: 4.0, ignitionTempC: 500, gasGroup: 'IIC', recommendedTempClass: 'T1' },
  { id: 'acetylene', name: 'Acetileno (C2H2)', substanceType: 'gas_vapor', flashPointC: -18, lelPercent: 2.3, ignitionTempC: 305, gasGroup: 'IIC', recommendedTempClass: 'T2' },
  { id: 'grain_dust', name: 'Polvo de Cereales / Harina (Silos)', substanceType: 'combustible_dust', ignitionTempC: 380, gasGroup: 'IIIB', recommendedTempClass: 'T3' },
  { id: 'wood_dust', name: 'Polvo de Madera / Aserrín', substanceType: 'combustible_dust', ignitionTempC: 320, gasGroup: 'IIIB', recommendedTempClass: 'T3' },
  { id: 'sugar_dust', name: 'Polvo de Azúcar / Almidón', substanceType: 'combustible_dust', ignitionTempC: 350, gasGroup: 'IIIB', recommendedTempClass: 'T3' },
  { id: 'aluminum_dust', name: 'Polvo de Aluminio (Polvo Conductor)', substanceType: 'combustible_dust', ignitionTempC: 400, gasGroup: 'IIIC', recommendedTempClass: 'T3' }
];

/**
 * Determina la clase térmica mínima requerida (T1-T6) según la temperatura de autoignición (IEC 60079-0).
 */
export function getRequiredTempClass(ignitionTempC?: number): ATEXEquipmentItem['tempClass'] {
  if (ignitionTempC === undefined || Number.isNaN(ignitionTempC)) return 'T4';
  if (ignitionTempC > 450) return 'T1';
  if (ignitionTempC > 300) return 'T2';
  if (ignitionTempC > 200) return 'T3';
  if (ignitionTempC > 135) return 'T4';
  if (ignitionTempC > 100) return 'T5';
  return 'T6';
}

/**
 * Asistente de zonificación basado en IEC 60079-10-1 (gases) e IEC 60079-10-2 (polvos).
 */
export function suggestATEXZone(
  substanceType: 'gas_vapor' | 'combustible_dust' | 'hybrid',
  releaseGrade: ReleaseGrade,
  ventilationDegree: 'high' | 'medium' | 'low'
): { zone: '0' | '1' | '2' | '20' | '21' | '22'; rationale: string } {
  const isDust = substanceType === 'combustible_dust';

  if (releaseGrade === 'continuous') {
    if (ventilationDegree === 'high') {
      return {
        zone: isDust ? '21' : '1',
        rationale: 'Escape continuo con ventilación de grado ALTO: reduce persistencia a Zona 1 / 21 (verificar disponibilidad continua).'
      };
    }
    return {
      zone: isDust ? '20' : '0',
      rationale: 'Escape continuo con ventilación media o baja: presencia permanente de atmósfera explosiva (Zona 0 / 20).'
    };
  }

  if (releaseGrade === 'primary') {
    if (ventilationDegree === 'high') {
      return {
        zone: isDust ? '22' : '2',
        rationale: 'Escape primario (operación normal) con dilución de grado ALTO: clasifica como Zona 2 / 22.'
      };
    }
    if (ventilationDegree === 'low') {
      return {
        zone: isDust ? '20' : '0',
        rationale: 'Escape primario con ventilación BAJA / confinada: acumulación persistente equivalente a Zona 0 / 20.'
      };
    }
    return {
      zone: isDust ? '21' : '1',
      rationale: 'Escape primario con ventilación de grado MEDIO: probable en operación normal (Zona 1 / 21).'
    };
  }

  // secondary (falla / fuga ocasional)
  if (ventilationDegree === 'low') {
    return {
      zone: isDust ? '21' : '1',
      rationale: 'Escape secundario (fuga accidental) con ventilación BAJA: la nube persiste, elevando el riesgo a Zona 1 / 21.'
    };
  }
  return {
    zone: isDust ? '22' : '2',
    rationale: 'Escape secundario con ventilación media o alta: poco probable y de corta duración (Zona 2 / 22).'
  };
}

export interface ATEXEquipmentValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Valida la compatibilidad de un equipo eléctrico Ex con la Zona asignada y temperatura de autoignición (IEC 60079-14).
 */
export function validateATEXEquipment(
  equipment: ATEXEquipmentItem,
  assignedZone: ATEXZoneAssessment['assignedZone'],
  ignitionTempC?: number
): ATEXEquipmentValidationResult {
  const errors: string[] = [];
  if (assignedZone === 'unclassified') {
    return { valid: true, errors };
  }

  const isDustZone = ['20', '21', '22'].includes(String(assignedZone));
  const isDustGroup = equipment.gasGroup.startsWith('III');

  if (equipment.protectionMode === 'standard_non_ex') {
    errors.push(`Equipo NO Ex prohibido en Zona ${assignedZone} (riesgo crítico de ignición).`);
  }

  if (assignedZone === '0' && equipment.protectionMode !== 'Ex_ia') {
    errors.push('Zona 0 (EPL Ga) exige obligatoriamente Seguridad Intrínseca Ex ia (Categoría 1G).');
  }

  if (assignedZone === '20' && !['Ex_t', 'Ex_ia'].includes(equipment.protectionMode)) {
    errors.push('Zona 20 (EPL Da) exige envolvente estanca Ex ta o seguridad intrínseca Ex ia.');
  }

  if (isDustZone && !isDustGroup) {
    errors.push(`Grupo ${equipment.gasGroup} corresponde a Gases; para Zona ${assignedZone} (Polvos) se requiere Grupo IIIA/IIIB/IIIC.`);
  }

  if (!isDustZone && isDustGroup) {
    errors.push(`Grupo ${equipment.gasGroup} corresponde a Polvos; para Zona ${assignedZone} (Gases) se requiere Grupo IIA/IIB/IIC.`);
  }

  if (!isDustZone && equipment.protectionMode === 'Ex_t') {
    errors.push(`Modo Ex t es exclusivo para polvos combustibles; no es válido para Zona ${assignedZone} de gases.`);
  }

  if (ignitionTempC !== undefined && !Number.isNaN(ignitionTempC) && ignitionTempC > 0) {
    const maxSurfaceTemp = ATEX_TEMP_CLASS_MAX_C[equipment.tempClass];
    if (maxSurfaceTemp >= ignitionTempC) {
      const reqClass = getRequiredTempClass(ignitionTempC);
      errors.push(
        `Clase ${equipment.tempClass} (máx. ${maxSurfaceTemp}°C) iguala o supera la autoignición (${ignitionTempC}°C). Se requiere ${reqClass} o superior.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Evalúa el estado global del estudio ATEX según conformidad técnica de equipos y controles obligatorios.
 */
export function evaluateATEXAssessmentStatus(
  equipmentList: ATEXEquipmentItem[],
  safetyControls: ATEXSafetyControls,
  assignedZone: ATEXZoneAssessment['assignedZone'],
  ignitionTempC?: number
): { status: 'valid' | 'action_required'; nonCompliantCount: number; missingControlsCount: number } {
  const nonCompliantCount = equipmentList.filter((eq) => {
    const check = validateATEXEquipment(eq, assignedZone, ignitionTempC);
    return !check.valid || eq.complianceStatus === 'non_compliant';
  }).length;

  const missingControlsCount = ATEX_MANDATORY_CONTROLS.filter((c) => !safetyControls[c.key]).length;
  const status: 'valid' | 'action_required' =
    nonCompliantCount > 0 || missingControlsCount > 0 ? 'action_required' : 'valid';

  return { status, nonCompliantCount, missingControlsCount };
}
