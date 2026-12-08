export type DischargeDestination = 'cloaca' | 'pluvial' | 'curso_agua_superficial' | 'suelo';

export interface EmissionSampleRecord {
  id: string;
  companyId?: string;
  companyName?: string;
  reportNumber: string;
  date: string;
  sampleType: 'gas_emission' | 'liquid_effluent';
  pointName: string; // ej. Chimenea Caldera 1 o Cámara de Toma de Efluentes
  laboratoryName: string;
  sampleProtocolNumber: string;
  responsibleAuditor: string;

  // Si es Emisiones
  gasParameters?: {
    particulateMatterMgNm3: number; // Lim: 150 mg/Nm3
    coPpm: number; // Lim: 500 ppm
    noxMgNm3: number; // Lim: 300 mg/Nm3
    so2MgNm3: number; // Lim: 500 mg/Nm3
    gasFlowM3H: number;
    gasTempC: number;
  };

  // Si es Efluentes
  liquidParameters?: {
    ph: number;
    tempC: number;
    dbo5MgL: number;
    dqoMgL: number;
    oilsAndGreaseMgL: number;
    settleableSolidsMlL: number;
    dailyFlowM3Day: number;
  };

  complianceOverall: 'compliant' | 'exceeded_limits';
  dischargeDestination?: DischargeDestination;
  auditorSignature?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface LiquidLimitSpec {
  label: string;
  normRef: string;
  phMin: number;
  phMax: number;
  tempMax: number;
  dbo5Max: number;
  dqoMax: number;
  oilsMax: number;
  settleableMax: number;
}

export const LIQUID_LIMITS_BY_DESTINATION: Record<DischargeDestination, LiquidLimitSpec> = {
  cloaca: {
    label: 'Colectora Cloacal',
    normRef: 'Dec. 674/89 · Res. ADA 336/03 (Colectora Cloacal)',
    phMin: 5.5,
    phMax: 10.0,
    tempMax: 45,
    dbo5Max: 200,
    dqoMax: 500,
    oilsMax: 100,
    settleableMax: 1.0,
  },
  curso_agua_superficial: {
    label: 'Curso de Agua Superficial',
    normRef: 'Dec. 674/89 · Res. ADA 336/03 (Cuerpo Superficial)',
    phMin: 6.5,
    phMax: 8.5,
    tempMax: 35,
    dbo5Max: 50,
    dqoMax: 250,
    oilsMax: 50,
    settleableMax: 1.0,
  },
  pluvial: {
    label: 'Conducto Pluvial',
    normRef: 'Dec. 674/89 · Res. ADA 336/03 (Conducto Pluvial)',
    phMin: 6.5,
    phMax: 8.5,
    tempMax: 35,
    dbo5Max: 50,
    dqoMax: 250,
    oilsMax: 50,
    settleableMax: 1.0,
  },
  suelo: {
    label: 'Absorción al Suelo / Riego Controlado',
    normRef: 'Res. ADA 336/03 (Absorción por Suelo)',
    phMin: 6.5,
    phMax: 8.5,
    tempMax: 35,
    dbo5Max: 100,
    dqoMax: 300,
    oilsMax: 50,
    settleableMax: 1.0,
  },
};

export const DISCHARGE_DESTINATION_LABELS: Record<DischargeDestination, string> = {
  cloaca: 'Colectora Cloacal',
  curso_agua_superficial: 'Curso de Agua Superficial',
  pluvial: 'Conducto Pluvial',
  suelo: 'Absorción al Suelo',
};

export const LEGAL_LIMITS = {
  gas: {
    pmMax: 150, // mg/Nm3
    coMax: 500, // ppm
    noxMax: 300, // mg/Nm3
    so2Max: 500, // mg/Nm3
  },
  liquid: {
    phMin: 6.5,
    phMax: 8.5,
    tempMax: 35,
    dbo5Max: 200,
    dqoMax: 500,
    oilsMax: 50,
    settleableMax: 1.0,
  },
};

export function getLiquidLimitsForDestination(
  destination?: DischargeDestination | string
): LiquidLimitSpec {
  if (destination && destination in LIQUID_LIMITS_BY_DESTINATION) {
    return LIQUID_LIMITS_BY_DESTINATION[destination as DischargeDestination];
  }
  return LIQUID_LIMITS_BY_DESTINATION.cloaca;
}

export interface ExceededParameterDetail {
  name: string;
  value: string;
  limit: string;
}

export interface EnvironmentEvaluationResult {
  isCompliant: boolean;
  exceededParams: ExceededParameterDetail[];
  liquidLimits: LiquidLimitSpec;
}

export function evaluateIndustrialEnvironmentSample(params: {
  sampleType: 'gas_emission' | 'liquid_effluent';
  dischargeDestination?: DischargeDestination;
  gasParameters?: EmissionSampleRecord['gasParameters'];
  liquidParameters?: EmissionSampleRecord['liquidParameters'];
}): EnvironmentEvaluationResult {
  const liquidLimits = getLiquidLimitsForDestination(params.dischargeDestination);
  const exceededParams: ExceededParameterDetail[] = [];

  if (params.sampleType === 'gas_emission' && params.gasParameters) {
    const g = params.gasParameters;
    if (g.particulateMatterMgNm3 > LEGAL_LIMITS.gas.pmMax) {
      exceededParams.push({
        name: 'Material Particulado (MP)',
        value: `${g.particulateMatterMgNm3} mg/Nm³`,
        limit: `≤ ${LEGAL_LIMITS.gas.pmMax} mg/Nm³`,
      });
    }
    if (g.coPpm > LEGAL_LIMITS.gas.coMax) {
      exceededParams.push({
        name: 'Monóxido de Carbono (CO)',
        value: `${g.coPpm} ppm`,
        limit: `≤ ${LEGAL_LIMITS.gas.coMax} ppm`,
      });
    }
    if (g.noxMgNm3 > LEGAL_LIMITS.gas.noxMax) {
      exceededParams.push({
        name: 'Óxidos de Nitrógeno (NOx)',
        value: `${g.noxMgNm3} mg/Nm³`,
        limit: `≤ ${LEGAL_LIMITS.gas.noxMax} mg/Nm³`,
      });
    }
    if (g.so2MgNm3 > LEGAL_LIMITS.gas.so2Max) {
      exceededParams.push({
        name: 'Dióxido de Azufre (SO2)',
        value: `${g.so2MgNm3} mg/Nm³`,
        limit: `≤ ${LEGAL_LIMITS.gas.so2Max} mg/Nm³`,
      });
    }
  } else if (params.sampleType === 'liquid_effluent' && params.liquidParameters) {
    const l = params.liquidParameters;
    if (l.ph < liquidLimits.phMin || l.ph > liquidLimits.phMax) {
      exceededParams.push({
        name: 'pH',
        value: `${l.ph}`,
        limit: `${liquidLimits.phMin} – ${liquidLimits.phMax}`,
      });
    }
    if (l.tempC > liquidLimits.tempMax) {
      exceededParams.push({
        name: 'Temperatura',
        value: `${l.tempC} °C`,
        limit: `≤ ${liquidLimits.tempMax} °C`,
      });
    }
    if (l.dbo5MgL > liquidLimits.dbo5Max) {
      exceededParams.push({
        name: 'DBO5',
        value: `${l.dbo5MgL} mg/L`,
        limit: `≤ ${liquidLimits.dbo5Max} mg/L`,
      });
    }
    if (l.dqoMgL > liquidLimits.dqoMax) {
      exceededParams.push({
        name: 'DQO',
        value: `${l.dqoMgL} mg/L`,
        limit: `≤ ${liquidLimits.dqoMax} mg/L`,
      });
    }
    if (l.oilsAndGreaseMgL > liquidLimits.oilsMax) {
      exceededParams.push({
        name: 'Grasas y Aceites',
        value: `${l.oilsAndGreaseMgL} mg/L`,
        limit: `≤ ${liquidLimits.oilsMax} mg/L`,
      });
    }
    if (l.settleableSolidsMlL > liquidLimits.settleableMax) {
      exceededParams.push({
        name: 'Sólidos Sedimentables 2h',
        value: `${l.settleableSolidsMlL} ml/L`,
        limit: `≤ ${liquidLimits.settleableMax} ml/L`,
      });
    }
  }

  return {
    isCompliant: exceededParams.length === 0,
    exceededParams,
    liquidLimits,
  };
}

export function buildEnvironmentalCapaPayload(
  record: Partial<EmissionSampleRecord>,
  companyName?: string
): Record<string, any> | null {
  const evalRes = evaluateIndustrialEnvironmentSample({
    sampleType: record.sampleType || 'liquid_effluent',
    dischargeDestination: record.dischargeDestination,
    gasParameters: record.gasParameters,
    liquidParameters: record.liquidParameters,
  });

  if (evalRes.isCompliant) return null;

  const now = new Date();
  const dueDate = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const typeLabel =
    record.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido';
  const detailText = evalRes.exceededParams
    .map((p) => `${p.name}: ${p.value} (Límite ${p.limit})`)
    .join('; ');

  return {
    id: `CAPA-AMB-${Date.now()}`,
    title: `Desvío Ambiental (${typeLabel}) — ${record.pointName || record.reportNumber || 'Punto de Toma'}`,
    description: `Protocolo ${record.reportNumber || 'S/N'} (${record.date || dueDate}) superó límites normativos${
      record.sampleType === 'liquid_effluent' ? ` para ${evalRes.liquidLimits.label}` : ''
    }: ${detailText}. Requiere ajuste de planta de tratamiento / mitigación y contra-muestra de verificación.`,
    source: 'Efluentes y Emisiones Industriales (Ley 25.675)',
    capaType: 'corrective',
    priority: 'high',
    status: 'open',
    company: companyName || record.companyName || 'Empresa',
    sector: record.pointName || 'Planta de Tratamiento / Chimenea',
    responsible: record.responsibleAuditor || 'Responsable Ambiental / H&S',
    dueDate,
    normativeRef:
      record.sampleType === 'gas_emission'
        ? 'Ley 20.284 — Ley General del Ambiente 25.675'
        : evalRes.liquidLimits.normRef,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
