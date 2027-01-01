export type DischargeDestination = 'cloaca' | 'pluvial' | 'curso_agua_superficial' | 'suelo';

export type NormativeJurisdiction = 'nacional_amba' | 'pba_ada' | 'provincial_custom';

export interface GasParameters {
  particulateMatterMgNm3?: number;
  coPpm?: number;
  noxMgNm3?: number;
  so2MgNm3?: number;
  gasFlowM3H?: number;
  gasTempC?: number;
}

export interface LiquidParameters {
  ph?: number;
  tempC?: number;
  dbo5MgL?: number;
  dqoMgL?: number;
  oilsAndGreaseMgL?: number;
  settleableSolidsMlL?: number;
  dailyFlowM3Day?: number;
}

export interface GasLimitSpec {
  normRef: string;
  pmMax: number;
  coMax: number;
  noxMax: number;
  so2Max: number;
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

export interface EmissionSampleRecord {
  id: string;
  companyId?: string;
  companyName?: string;
  companyCuit?: string;
  reportNumber: string;
  date: string;
  sampleType: 'gas_emission' | 'liquid_effluent';
  pointName: string; // ej. Chimenea Caldera 1 o Cámara de Toma de Efluentes
  laboratoryName: string;
  sampleProtocolNumber: string;
  responsibleAuditor: string;

  // Jurisdicción y límites editables
  normativeJurisdiction?: NormativeJurisdiction;
  customNormativeRef?: string;
  customLiquidLimits?: Partial<Omit<LiquidLimitSpec, 'label' | 'normRef'>>;
  customGasLimits?: Partial<Omit<GasLimitSpec, 'normRef'>>;

  // Si es Emisiones
  gasParameters?: GasParameters;

  // Si es Efluentes
  liquidParameters?: LiquidParameters;

  complianceOverall: 'compliant' | 'exceeded_limits';
  dischargeDestination?: DischargeDestination;
  auditorSignature?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export const NORMATIVE_JURISDICTION_OPTIONS: Record<
  NormativeJurisdiction,
  {
    label: string;
    liquidNormPrefix: string;
    gasNormRef: string;
  }
> = {
  nacional_amba: {
    label: 'Nacional / AMBA (Dec. 674/89 · Ley 20.284)',
    liquidNormPrefix: 'Dec. PEN N° 674/89 y Dec. 776/92',
    gasNormRef: 'Ley Nacional N° 20.284 · Ley General del Ambiente N° 25.675',
  },
  pba_ada: {
    label: 'Prov. Buenos Aires (Res. ADA 336/03 · Dec. 1074/18)',
    liquidNormPrefix: 'Res. ADA N° 336/03 (Prov. de Buenos Aires)',
    gasNormRef: 'Dec. PBA N° 1074/18 · Ley 5.965 · Ley Nacional N° 20.284',
  },
  provincial_custom: {
    label: 'Normativa Provincial / Municipal (Personalizado)',
    liquidNormPrefix: 'Normativa Provincial / Municipal de Efluentes Líquidos',
    gasNormRef: 'Normativa Provincial / Municipal de Emisiones Gaseosas · Ley 20.284',
  },
};

export const LIQUID_LIMITS_BY_DESTINATION: Record<DischargeDestination, LiquidLimitSpec> = {
  cloaca: {
    label: 'Colectora Cloacal',
    normRef: 'Dec. 674/89 (Colectora Cloacal)',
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
    normRef: 'Dec. 674/89 (Cuerpo Superficial)',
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
    normRef: 'Dec. 674/89 (Conducto Pluvial)',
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
    normRef: 'Normativa de Absorción por Suelo',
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
  destination?: DischargeDestination | string,
  jurisdiction: NormativeJurisdiction = 'nacional_amba',
  customNormativeRef?: string,
  customLimits?: Partial<Omit<LiquidLimitSpec, 'label' | 'normRef'>>
): LiquidLimitSpec {
  const base =
    destination && destination in LIQUID_LIMITS_BY_DESTINATION
      ? LIQUID_LIMITS_BY_DESTINATION[destination as DischargeDestination]
      : LIQUID_LIMITS_BY_DESTINATION.cloaca;

  const jInfo = NORMATIVE_JURISDICTION_OPTIONS[jurisdiction] || NORMATIVE_JURISDICTION_OPTIONS.nacional_amba;
  const resolvedNorm =
    jurisdiction === 'provincial_custom' && customNormativeRef?.trim()
      ? `${customNormativeRef.trim()} (${base.label})`
      : `${jInfo.liquidNormPrefix} (${base.label})`;

  return {
    ...base,
    normRef: resolvedNorm,
    phMin: isFiniteNum(customLimits?.phMin) ? customLimits!.phMin! : base.phMin,
    phMax: isFiniteNum(customLimits?.phMax) ? customLimits!.phMax! : base.phMax,
    tempMax: isFiniteNum(customLimits?.tempMax) ? customLimits!.tempMax! : base.tempMax,
    dbo5Max: isFiniteNum(customLimits?.dbo5Max) ? customLimits!.dbo5Max! : base.dbo5Max,
    dqoMax: isFiniteNum(customLimits?.dqoMax) ? customLimits!.dqoMax! : base.dqoMax,
    oilsMax: isFiniteNum(customLimits?.oilsMax) ? customLimits!.oilsMax! : base.oilsMax,
    settleableMax: isFiniteNum(customLimits?.settleableMax) ? customLimits!.settleableMax! : base.settleableMax,
  };
}

export function getGasLimitsForJurisdiction(
  jurisdiction: NormativeJurisdiction = 'nacional_amba',
  customNormativeRef?: string,
  customLimits?: Partial<Omit<GasLimitSpec, 'normRef'>>
): GasLimitSpec {
  const jInfo = NORMATIVE_JURISDICTION_OPTIONS[jurisdiction] || NORMATIVE_JURISDICTION_OPTIONS.nacional_amba;
  const resolvedNorm =
    jurisdiction === 'provincial_custom' && customNormativeRef?.trim()
      ? customNormativeRef.trim()
      : jInfo.gasNormRef;

  return {
    normRef: resolvedNorm,
    pmMax: isFiniteNum(customLimits?.pmMax) ? customLimits!.pmMax! : LEGAL_LIMITS.gas.pmMax,
    coMax: isFiniteNum(customLimits?.coMax) ? customLimits!.coMax! : LEGAL_LIMITS.gas.coMax,
    noxMax: isFiniteNum(customLimits?.noxMax) ? customLimits!.noxMax! : LEGAL_LIMITS.gas.noxMax,
    so2Max: isFiniteNum(customLimits?.so2Max) ? customLimits!.so2Max! : LEGAL_LIMITS.gas.so2Max,
  };
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

export interface ExceededParameterDetail {
  name: string;
  value: string;
  limit: string;
}

export interface EnvironmentEvaluationResult {
  status: 'pending' | 'compliant' | 'exceeded_limits';
  hasMeasuredParams: boolean;
  isCompliant: boolean;
  exceededParams: ExceededParameterDetail[];
  liquidLimits: LiquidLimitSpec;
  gasLimits: GasLimitSpec;
  resolvedNormRef: string;
}

export function evaluateIndustrialEnvironmentSample(params: {
  sampleType: 'gas_emission' | 'liquid_effluent';
  dischargeDestination?: DischargeDestination;
  normativeJurisdiction?: NormativeJurisdiction;
  customNormativeRef?: string;
  customLiquidLimits?: Partial<Omit<LiquidLimitSpec, 'label' | 'normRef'>>;
  customGasLimits?: Partial<Omit<GasLimitSpec, 'normRef'>>;
  gasParameters?: EmissionSampleRecord['gasParameters'];
  liquidParameters?: EmissionSampleRecord['liquidParameters'];
}): EnvironmentEvaluationResult {
  const jurisdiction = params.normativeJurisdiction || 'nacional_amba';
  const liquidLimits = getLiquidLimitsForDestination(
    params.dischargeDestination,
    jurisdiction,
    params.customNormativeRef,
    params.customLiquidLimits
  );
  const gasLimits = getGasLimitsForJurisdiction(
    jurisdiction,
    params.customNormativeRef,
    params.customGasLimits
  );
  const exceededParams: ExceededParameterDetail[] = [];
  let measuredCount = 0;

  if (params.sampleType === 'gas_emission' && params.gasParameters) {
    const g = params.gasParameters;
    if (isFiniteNum(g.particulateMatterMgNm3)) {
      measuredCount++;
      if (g.particulateMatterMgNm3 > gasLimits.pmMax) {
        exceededParams.push({
          name: 'Material Particulado (MP)',
          value: `${g.particulateMatterMgNm3} mg/Nm³`,
          limit: `Máx. ${gasLimits.pmMax} mg/Nm³`,
        });
      }
    }
    if (isFiniteNum(g.coPpm)) {
      measuredCount++;
      if (g.coPpm > gasLimits.coMax) {
        exceededParams.push({
          name: 'Monóxido de Carbono (CO)',
          value: `${g.coPpm} ppm`,
          limit: `Máx. ${gasLimits.coMax} ppm`,
        });
      }
    }
    if (isFiniteNum(g.noxMgNm3)) {
      measuredCount++;
      if (g.noxMgNm3 > gasLimits.noxMax) {
        exceededParams.push({
          name: 'Óxidos de Nitrógeno (NOx)',
          value: `${g.noxMgNm3} mg/Nm³`,
          limit: `Máx. ${gasLimits.noxMax} mg/Nm³`,
        });
      }
    }
    if (isFiniteNum(g.so2MgNm3)) {
      measuredCount++;
      if (g.so2MgNm3 > gasLimits.so2Max) {
        exceededParams.push({
          name: 'Dióxido de Azufre (SO2)',
          value: `${g.so2MgNm3} mg/Nm³`,
          limit: `Máx. ${gasLimits.so2Max} mg/Nm³`,
        });
      }
    }
    if (isFiniteNum(g.gasFlowM3H)) measuredCount++;
    if (isFiniteNum(g.gasTempC)) measuredCount++;
  } else if (params.sampleType === 'liquid_effluent' && params.liquidParameters) {
    const l = params.liquidParameters;
    if (isFiniteNum(l.ph)) {
      measuredCount++;
      if (l.ph < liquidLimits.phMin || l.ph > liquidLimits.phMax) {
        exceededParams.push({
          name: 'pH',
          value: `${l.ph}`,
          limit: `${liquidLimits.phMin} – ${liquidLimits.phMax}`,
        });
      }
    }
    if (isFiniteNum(l.tempC)) {
      measuredCount++;
      if (l.tempC > liquidLimits.tempMax) {
        exceededParams.push({
          name: 'Temperatura',
          value: `${l.tempC} °C`,
          limit: `Máx. ${liquidLimits.tempMax} °C`,
        });
      }
    }
    if (isFiniteNum(l.dbo5MgL)) {
      measuredCount++;
      if (l.dbo5MgL > liquidLimits.dbo5Max) {
        exceededParams.push({
          name: 'DBO5',
          value: `${l.dbo5MgL} mg/L`,
          limit: `Máx. ${liquidLimits.dbo5Max} mg/L`,
        });
      }
    }
    if (isFiniteNum(l.dqoMgL)) {
      measuredCount++;
      if (l.dqoMgL > liquidLimits.dqoMax) {
        exceededParams.push({
          name: 'DQO',
          value: `${l.dqoMgL} mg/L`,
          limit: `Máx. ${liquidLimits.dqoMax} mg/L`,
        });
      }
    }
    if (isFiniteNum(l.oilsAndGreaseMgL)) {
      measuredCount++;
      if (l.oilsAndGreaseMgL > liquidLimits.oilsMax) {
        exceededParams.push({
          name: 'Grasas y Aceites',
          value: `${l.oilsAndGreaseMgL} mg/L`,
          limit: `Máx. ${liquidLimits.oilsMax} mg/L`,
        });
      }
    }
    if (isFiniteNum(l.settleableSolidsMlL)) {
      measuredCount++;
      if (l.settleableSolidsMlL > liquidLimits.settleableMax) {
        exceededParams.push({
          name: 'Sólidos Sedimentables 2h',
          value: `${l.settleableSolidsMlL} ml/L`,
          limit: `Máx. ${liquidLimits.settleableMax} ml/L`,
        });
      }
    }
    if (isFiniteNum(l.dailyFlowM3Day)) measuredCount++;
  }

  const hasMeasuredParams = measuredCount > 0;
  const status: 'pending' | 'compliant' | 'exceeded_limits' = !hasMeasuredParams
    ? 'pending'
    : exceededParams.length === 0
    ? 'compliant'
    : 'exceeded_limits';

  return {
    status,
    hasMeasuredParams,
    isCompliant: status === 'compliant',
    exceededParams,
    liquidLimits,
    gasLimits,
    resolvedNormRef: params.sampleType === 'gas_emission' ? gasLimits.normRef : liquidLimits.normRef,
  };
}

export function buildEnvironmentalCapaPayload(
  record: Partial<EmissionSampleRecord>,
  companyName?: string
): Record<string, any> | null {
  const evalRes = evaluateIndustrialEnvironmentSample({
    sampleType: record.sampleType || 'liquid_effluent',
    dischargeDestination: record.dischargeDestination,
    normativeJurisdiction: record.normativeJurisdiction,
    customNormativeRef: record.customNormativeRef,
    customLiquidLimits: record.customLiquidLimits,
    customGasLimits: record.customGasLimits,
    gasParameters: record.gasParameters,
    liquidParameters: record.liquidParameters,
  });

  if (evalRes.status !== 'exceeded_limits') return null;

  const now = new Date();
  const dueDate = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const typeLabel =
    record.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido';
  const detailText = evalRes.exceededParams
    .map((p) => `${p.name}: ${p.value} (Límite ${p.limit})`)
    .join('; ');

  return {
    id: `CAPA-AMB-${String(Date.now()).slice(-6)}`,
    title: `Desvío Ambiental (${typeLabel}) — ${record.pointName || record.reportNumber || 'Punto de Toma'}`,
    description: `Protocolo ${record.reportNumber || 'S/N'} (${record.date || dueDate}) superó límites normativos${
      record.sampleType === 'liquid_effluent' ? ` para ${evalRes.liquidLimits.label}` : ''
    }: ${detailText}. Requiere ajuste de planta de tratamiento / mitigación y contra-muestra de verificación.`,
    source: 'Efluentes y Emisiones Industriales (Ley 25.675)',
    capaType: 'corrective',
    priority: 'high',
    status: 'open',
    company: companyName || record.companyName || '',
    sector: record.pointName || 'Planta de Tratamiento / Chimenea',
    responsible: record.responsibleAuditor || '',
    dueDate,
    normativeRef: evalRes.resolvedNormRef,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
