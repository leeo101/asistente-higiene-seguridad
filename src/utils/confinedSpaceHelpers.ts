export const CONFINED_ATMOSPHERE_LIMITS = {
  oxygenMin: 19.5,
  oxygenMax: 23.5,
  lelMax: 10,
  h2sMax: 10,
  coMax: 25,
} as const;

export type ConfinedAtmosphereStatus = 'safe' | 'warning' | 'danger';

export interface ConfinedAtmosphereInput {
  oxygen?: number | string | null;
  o2?: number | string | null;
  lel?: number | string | null;
  h2s?: number | string | null;
  co?: number | string | null;
}

export interface ConfinedAtmosphereEvaluation {
  status: ConfinedAtmosphereStatus;
  isSafeToEnter: boolean;
  reasons: string[];
}

function toFiniteNumber(val: unknown): number | null {
  if (val === '' || val === null || val === undefined) return null;
  const n = typeof val === 'number' ? val : parseFloat(String(val));
  return Number.isFinite(n) ? n : null;
}

/**
 * Evalúa una lectura atmosférica según Res. SRT 953/10 y Res. MTEySS 295/03 Anexo IV.
 * Soporta tanto `{ oxygen, lel, h2s, co }` como `{ o2, lel, h2s, co }`.
 */
export function evaluateConfinedAtmosphereSafety(
  reading: ConfinedAtmosphereInput | null | undefined
): ConfinedAtmosphereEvaluation {
  if (!reading || typeof reading !== 'object') {
    return { status: 'safe', isSafeToEnter: true, reasons: [] };
  }

  const o2 = toFiniteNumber(reading.oxygen ?? reading.o2);
  const lel = toFiniteNumber(reading.lel);
  const h2s = toFiniteNumber(reading.h2s);
  const co = toFiniteNumber(reading.co);

  const dangerReasons: string[] = [];
  const warningReasons: string[] = [];

  if (o2 !== null) {
    if (o2 < CONFINED_ATMOSPHERE_LIMITS.oxygenMin) {
      dangerReasons.push(`O₂ bajo (${o2}% < ${CONFINED_ATMOSPHERE_LIMITS.oxygenMin}% — riesgo de hipoxia)`);
    } else if (o2 > CONFINED_ATMOSPHERE_LIMITS.oxygenMax) {
      dangerReasons.push(`O₂ enriquecido (${o2}% > ${CONFINED_ATMOSPHERE_LIMITS.oxygenMax}% — riesgo de incendio)`);
    } else if (o2 < 20.5 || o2 > 21.5) {
      warningReasons.push(`O₂ fuera de valor normal (${o2}%)`);
    }
  }

  if (lel !== null) {
    if (lel > CONFINED_ATMOSPHERE_LIMITS.lelMax) {
      dangerReasons.push(`LEL crítico (${lel}% > ${CONFINED_ATMOSPHERE_LIMITS.lelMax}% — atmósfera explosiva)`);
    } else if (lel > 0) {
      warningReasons.push(`Presencia de gases inflamables (LEL ${lel}%)`);
    }
  }

  if (h2s !== null) {
    if (h2s > CONFINED_ATMOSPHERE_LIMITS.h2sMax) {
      dangerReasons.push(`H₂S tóxico (${h2s} ppm > ${CONFINED_ATMOSPHERE_LIMITS.h2sMax} ppm CMP)`);
    } else if (h2s > 0) {
      warningReasons.push(`Presencia de H₂S (${h2s} ppm)`);
    }
  }

  if (co !== null) {
    if (co > CONFINED_ATMOSPHERE_LIMITS.coMax) {
      dangerReasons.push(`CO tóxico (${co} ppm > ${CONFINED_ATMOSPHERE_LIMITS.coMax} ppm CMP Res. 295/03)`);
    } else if (co > 0) {
      warningReasons.push(`Presencia de CO (${co} ppm)`);
    }
  }

  if (dangerReasons.length > 0) {
    return {
      status: 'danger',
      isSafeToEnter: false,
      reasons: dangerReasons,
    };
  }

  if (warningReasons.length > 0) {
    return {
      status: 'warning',
      isSafeToEnter: true,
      reasons: warningReasons,
    };
  }

  return {
    status: 'safe',
    isSafeToEnter: true,
    reasons: [],
  };
}

export interface PermitAuthorizationCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * Verifica si un permiso de espacio confinado puede ser autorizado a estado `active`.
 * Bloquea el ingreso si la evaluación inicial o la última lectura atmosférica está en peligro.
 */
export function canAuthorizeConfinedPermit(permit: any): PermitAuthorizationCheck {
  if (!permit || typeof permit !== 'object') {
    return { allowed: false, reason: 'Permiso inválido.' };
  }

  // Revisar última lectura atmosférica periódica si existe
  if (Array.isArray(permit.atmosphericReadings) && permit.atmosphericReadings.length > 0) {
    const latest = permit.atmosphericReadings[permit.atmosphericReadings.length - 1];
    const latestEval = evaluateConfinedAtmosphereSafety(latest);
    if (!latestEval.isSafeToEnter || latest?.status === 'danger') {
      const detail = latestEval.reasons.length > 0
        ? latestEval.reasons.join('; ')
        : 'Última lectura atmosférica en condición de peligro.';
      return {
        allowed: false,
        reason: `Ingreso bloqueado (Res. SRT 953/10): ${detail}`,
      };
    }
  }

  // Revisar monitoreo inicial de gases (gasMonitoring)
  if (permit.gasMonitoring && typeof permit.gasMonitoring === 'object') {
    const gm = permit.gasMonitoring;
    const hasAnyValue = [gm.o2, gm.oxygen, gm.lel, gm.co, gm.h2s].some(
      (v) => v !== '' && v !== null && v !== undefined
    );
    if (hasAnyValue) {
      const gmEval = evaluateConfinedAtmosphereSafety(gm);
      if (!gmEval.isSafeToEnter) {
        return {
          allowed: false,
          reason: `Ingreso bloqueado por monitoreo inicial (Res. SRT 953/10): ${gmEval.reasons.join('; ')}`,
        };
      }
    }
  }

  if (permit.isSafeToEnter === false) {
    return {
      allowed: false,
      reason: 'Ingreso bloqueado: el permiso figura con atmósfera no apta para el ingreso.',
    };
  }

  return { allowed: true };
}

/**
 * Clona un permiso de espacio confinado para un nuevo turno/jornada.
 * Mantiene datos del recinto, peligros, aislamiento y plan de rescate,
 * pero limpia firmas, vigencia, estado y mediciones de gases para exigir re-medición.
 */
export function cloneConfinedPermitForShift(permit: any, nowIso?: string): any {
  const createdAt = nowIso || new Date().toISOString();
  return {
    ...permit,
    id: '',
    status: 'pending',
    createdAt,
    authorizedAt: undefined,
    validFrom: undefined,
    validUntil: undefined,
    completedAt: undefined,
    atmosphericReadings: [],
    atmosphericStatus: undefined,
    isSafeToEnter: undefined,
    signature: '',
    operatorSignature: '',
    supervisorSignature: '',
    gasMonitoring: {
      o2: '',
      lel: '',
      co: '',
      h2s: '',
      time: '',
      stratum: permit?.gasMonitoring?.stratum || 'general',
    },
    hazards: Array.isArray(permit?.hazards) ? [...permit.hazards] : [],
    equipment: Array.isArray(permit?.equipment)
      ? permit.equipment.map((e: any) => ({ ...e }))
      : undefined,
    team: permit?.team
      ? {
          ...permit.team,
          entrants: Array.isArray(permit.team.entrants) ? [...permit.team.entrants] : [],
        }
      : { entrants: [], attendant: '', supervisor: '', rescue: '' },
  };
}

/**
 * Construye una acción correctiva (CAPA) para `ehs_capa_db` ante atmósfera peligrosa o suspensión.
 */
export function buildConfinedSpaceCapaPayload(
  permit: any,
  reading?: ConfinedAtmosphereInput | null,
  companyName?: string
) {
  const now = new Date();
  const due = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000); // 48h plazo crítico
  const evalRes = reading
    ? evaluateConfinedAtmosphereSafety(reading)
    : permit?.gasMonitoring
      ? evaluateConfinedAtmosphereSafety(permit.gasMonitoring)
      : { status: 'danger' as const, isSafeToEnter: false, reasons: [] as string[] };

  const spaceLabel = permit?.spaceName || 'Recinto Confinado';
  const locationLabel = permit?.location || permit?.sector || 'Planta';
  const detailReasons =
    evalRes.reasons.length > 0
      ? evalRes.reasons.join(' | ')
      : 'Atmósfera fuera de parámetros seguros (Res. SRT 953/10)';

  return {
    id: `capa-cs-${Date.now()}`,
    title: `Atmósfera peligrosa en Espacio Confinado: ${spaceLabel}`,
    description: `Desvío crítico detectado en ${spaceLabel} (${locationLabel}). ${detailReasons}. Se requiere ventilar, verificar enclavamiento LOTO y re-medir gases en estratos (piso, medio y techo) antes de rehabilitar el ingreso.`,
    origin: 'Espacios Confinados (Res. SRT 953/10)',
    sourceModule: 'confined_space',
    sourceId: permit?.id || '',
    companyName: companyName || permit?.companyName || '',
    sector: permit?.sector || permit?.department || locationLabel,
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: permit?.team?.supervisor || 'Responsable de Higiene y Seguridad',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}
