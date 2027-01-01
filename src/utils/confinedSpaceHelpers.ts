export const CONFINED_ATMOSPHERE_LIMITS = {
  oxygenMin: 19.5,
  oxygenMax: 23.5,
  lelMax: 10,
  lelHotWorkMax: 0,
  h2sMax: 10,
  coMax: 25,
} as const;

export type ConfinedAtmosphereStatus = 'pending' | 'safe' | 'warning' | 'danger';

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

export interface StratifiedAtmosphereEvaluation {
  status: ConfinedAtmosphereStatus;
  isSafeToEnter: boolean;
  hasAnyReading: boolean;
  allThreeStrataComplete: boolean;
  reasons: string[];
  perStratum: {
    techo: ConfinedAtmosphereEvaluation;
    medio: ConfinedAtmosphereEvaluation;
    piso: ConfinedAtmosphereEvaluation;
  };
}

function toFiniteNumber(val: unknown): number | null {
  if (val === '' || val === null || val === undefined) return null;
  const n = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function formatPtsecArgDate(val?: string | number | Date | null): string {
  if (!val) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }
  if (typeof val === 'string') {
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const arg = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(val.trim());
    if (arg) return `${arg[1].padStart(2, '0')}/${arg[2].padStart(2, '0')}/${arg[3]}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function formatPtsecArgTime(val?: string | null): string {
  if (!val || !String(val).trim()) return '—';
  const raw = String(val).trim();
  const hm = /^(\d{1,2}):(\d{2})/.exec(raw);
  if (hm) {
    let h = Number(hm[1]);
    const m = hm[2];
    const lower = raw.toLowerCase();
    if (lower.includes('p') && h < 12) h += 12;
    if (lower.includes('a') && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m} hs`;
  }
  return raw;
}

export function generateSequentialPtsecCode(existingPermits: any[] = []): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const p of existingPermits || []) {
    const code = String(p?.permitCode || p?.id || '');
    const m = /(?:PTSEC|EC-\d{4})-(\d+)/i.exec(code);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = Math.max(maxNum + 1, (existingPermits?.length || 0) + 1);
  return `EC-${year}-${String(next).padStart(3, '0')}`;
}

export function buildPtsecPdfFileName(permit?: any): string {
  const clean = (s: string, fallback: string) =>
    String(s || fallback)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || fallback;
  const code = clean(permit?.permitCode || (permit?.id ? `EC-${String(permit.id).slice(-6)}` : 'PTSEC-001'), 'PTSEC-001');
  const recinto = clean(permit?.spaceName, 'Recinto');
  const fecha = formatPtsecArgDate(permit?.createdAt || new Date()).replace(/\//g, '-');
  return `PTSEC_${code}_${recinto}_${fecha}.pdf`;
}

/**
 * Evalúa una lectura atmosférica según Res. SRT 953/10 y Res. MTEySS 295/03 Anexo IV.
 * Soporta tanto `{ oxygen, lel, h2s, co }` como `{ o2, lel, h2s, co }`.
 * Si no se ingresó ningún valor, devuelve `pending` (NUNCA safe por defecto).
 */
export function evaluateConfinedAtmosphereSafety(
  reading: ConfinedAtmosphereInput | null | undefined,
  options?: { hotWorkInside?: boolean }
): ConfinedAtmosphereEvaluation {
  if (!reading || typeof reading !== 'object') {
    return { status: 'pending', isSafeToEnter: false, reasons: ['Pendiente de medición atmosférica'] };
  }

  const o2 = toFiniteNumber(reading.oxygen ?? reading.o2);
  const lel = toFiniteNumber(reading.lel);
  const h2s = toFiniteNumber(reading.h2s);
  const co = toFiniteNumber(reading.co);

  if (o2 === null && lel === null && h2s === null && co === null) {
    return { status: 'pending', isSafeToEnter: false, reasons: ['Pendiente de medición atmosférica'] };
  }

  const dangerReasons: string[] = [];
  const warningReasons: string[] = [];
  const hotWork = Boolean(options?.hotWorkInside);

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
    if (hotWork && lel > CONFINED_ATMOSPHERE_LIMITS.lelHotWorkMax) {
      dangerReasons.push(`LEL no admisible para trabajo en caliente (${lel}% > 0% LEL)`);
    } else if (lel > CONFINED_ATMOSPHERE_LIMITS.lelMax) {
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

function isStratumComplete(s?: ConfinedAtmosphereInput | null): boolean {
  if (!s) return false;
  return (
    toFiniteNumber(s.o2 ?? s.oxygen) !== null &&
    toFiniteNumber(s.lel) !== null &&
    toFiniteNumber(s.co) !== null &&
    toFiniteNumber(s.h2s) !== null
  );
}

/**
 * Evalúa la atmósfera en los 3 estratos obligatorios (Techo, Medio, Piso) según Res. SRT 953/10 e IRAM 3625.
 * Mantiene compatibilidad con registros antiguos que solo tengan `gasMonitoring` simple.
 */
export function evaluateStratifiedAtmosphere(
  permit: any
): StratifiedAtmosphereEvaluation {
  const hotWorkInside = Boolean(permit?.hotWorkInside);
  const strata = permit?.gasStrata;

  if (strata && typeof strata === 'object') {
    const techoEval = evaluateConfinedAtmosphereSafety(strata.techo, { hotWorkInside });
    const medioEval = evaluateConfinedAtmosphereSafety(strata.medio, { hotWorkInside });
    const pisoEval = evaluateConfinedAtmosphereSafety(strata.piso, { hotWorkInside });

    const hasAnyReading =
      techoEval.status !== 'pending' ||
      medioEval.status !== 'pending' ||
      pisoEval.status !== 'pending';
    const allThreeStrataComplete =
      isStratumComplete(strata.techo) &&
      isStratumComplete(strata.medio) &&
      isStratumComplete(strata.piso);

    const reasons: string[] = [];
    if (techoEval.status === 'danger' || techoEval.status === 'warning') {
      techoEval.reasons.forEach((r) => reasons.push(`[Techo] ${r}`));
    }
    if (medioEval.status === 'danger' || medioEval.status === 'warning') {
      medioEval.reasons.forEach((r) => reasons.push(`[Centro] ${r}`));
    }
    if (pisoEval.status === 'danger' || pisoEval.status === 'warning') {
      pisoEval.reasons.forEach((r) => reasons.push(`[Fondo] ${r}`));
    }

    if (!hasAnyReading) {
      return {
        status: 'pending',
        isSafeToEnter: false,
        hasAnyReading: false,
        allThreeStrataComplete: false,
        reasons: ['Pendiente de medición atmosférica en los 3 estratos (Techo, Centro y Fondo)'],
        perStratum: { techo: techoEval, medio: medioEval, piso: pisoEval },
      };
    }

    if (techoEval.status === 'danger' || medioEval.status === 'danger' || pisoEval.status === 'danger') {
      return {
        status: 'danger',
        isSafeToEnter: false,
        hasAnyReading: true,
        allThreeStrataComplete,
        reasons,
        perStratum: { techo: techoEval, medio: medioEval, piso: pisoEval },
      };
    }

    if (!allThreeStrataComplete) {
      return {
        status: 'pending',
        isSafeToEnter: false,
        hasAnyReading: true,
        allThreeStrataComplete: false,
        reasons: ['Falta completar la lectura de O₂, LEL, CO y H₂S en los 3 estratos obligatorios'],
        perStratum: { techo: techoEval, medio: medioEval, piso: pisoEval },
      };
    }

    if (techoEval.status === 'warning' || medioEval.status === 'warning' || pisoEval.status === 'warning') {
      return {
        status: 'warning',
        isSafeToEnter: true,
        hasAnyReading: true,
        allThreeStrataComplete: true,
        reasons,
        perStratum: { techo: techoEval, medio: medioEval, piso: pisoEval },
      };
    }

    return {
      status: 'safe',
      isSafeToEnter: true,
      hasAnyReading: true,
      allThreeStrataComplete: true,
      reasons: [],
      perStratum: { techo: techoEval, medio: medioEval, piso: pisoEval },
    };
  }

  // Retrocompatibilidad con permisos viejos que solo tienen gasMonitoring simple
  const single = evaluateConfinedAtmosphereSafety(permit?.gasMonitoring, { hotWorkInside });
  const complete = isStratumComplete(permit?.gasMonitoring);
  return {
    status: single.status,
    isSafeToEnter: single.isSafeToEnter && complete,
    hasAnyReading: single.status !== 'pending',
    allThreeStrataComplete: complete,
    reasons: single.reasons,
    perStratum: { techo: single, medio: single, piso: single },
  };
}

/**
 * Valida todos los requisitos obligatorios para emitir/habilitar un PTSEC (Res. SRT 953/10).
 */
export function validateConfinedPermitForEmission(permit: any): string[] {
  const missing: string[] = [];
  if (!String(permit?.companyName || '').trim()) missing.push('Empresa / Razón Social');
  if (!String(permit?.spaceName || '').trim()) missing.push('Nombre del Recinto Confinado');
  if (!String(permit?.location || permit?.sector || '').trim()) missing.push('Ubicación / Sector');

  const atm = evaluateStratifiedAtmosphere(permit);
  if (!atm.allThreeStrataComplete) {
    missing.push('Medición atmosférica completa en los 3 estratos (Techo, Centro y Fondo)');
  }
  if (!permit?.instrument?.bumpTestVerified) {
    missing.push('Bump Test / Prueba funcional del detector multigás');
  }
  if (!Array.isArray(permit?.team?.entrants) || permit.team.entrants.length === 0) {
    missing.push('Al menos 1 Entrante Autorizado');
  }
  if (!String(permit?.team?.attendant || '').trim()) {
    missing.push('Vigía Exterior Permanente (Standby)');
  }
  if (!String(permit?.team?.supervisor || '').trim()) {
    missing.push('Supervisor de Entrada Habilitante');
  }
  return missing;
}

export interface PermitAuthorizationCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * Verifica si un permiso de espacio confinado puede ser autorizado a estado `active`.
 * Bloquea el ingreso si la evaluación inicial o la última lectura atmosférica está en peligro o pendiente.
 */
export function canAuthorizeConfinedPermit(permit: any): PermitAuthorizationCheck {
  if (!permit || typeof permit !== 'object') {
    return { allowed: false, reason: 'Permiso inválido.' };
  }

  // Revisar última lectura atmosférica periódica si existe
  if (Array.isArray(permit.atmosphericReadings) && permit.atmosphericReadings.length > 0) {
    const latest = permit.atmosphericReadings[permit.atmosphericReadings.length - 1];
    const latestEval = evaluateConfinedAtmosphereSafety(latest, { hotWorkInside: permit.hotWorkInside });
    if (!latestEval.isSafeToEnter || latest?.status === 'danger') {
      const detail =
        latestEval.reasons.length > 0
          ? latestEval.reasons.join('; ')
          : 'Última lectura atmosférica en condición de peligro.';
      return {
        allowed: false,
        reason: `Ingreso bloqueado (Res. SRT 953/10): ${detail}`,
      };
    }
  }

  // Revisar monitoreo estratificado si existe
  if (permit.gasStrata && typeof permit.gasStrata === 'object') {
    const stratified = evaluateStratifiedAtmosphere(permit);
    if (!stratified.isSafeToEnter) {
      return {
        allowed: false,
        reason: `Ingreso bloqueado (Res. SRT 953/10): ${stratified.reasons.join('; ')}`,
      };
    }
  } else if (permit.gasMonitoring && typeof permit.gasMonitoring === 'object') {
    const gm = permit.gasMonitoring;
    const hasAnyValue = [gm.o2, gm.oxygen, gm.lel, gm.co, gm.h2s].some(
      (v) => v !== '' && v !== null && v !== undefined
    );
    if (hasAnyValue) {
      const gmEval = evaluateConfinedAtmosphereSafety(gm, { hotWorkInside: permit.hotWorkInside });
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
 * Mantiene datos del recinto, peligros y equipo, pero limpia firmas, vigencia, estado,
 * checklists de verificación en campo y mediciones de gases para exigir re-verificación.
 */
export function cloneConfinedPermitForShift(permit: any, nowIso?: string): any {
  const createdAt = nowIso || new Date().toISOString();
  const emptyStratum = { o2: '', lel: '', co: '', h2s: '', time: '' };
  return {
    ...permit,
    id: '',
    permitCode: '',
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
    gasStrata: {
      techo: { ...emptyStratum },
      medio: { ...emptyStratum },
      piso: { ...emptyStratum },
    },
    isolation: {
      valvesClosedAndLocked: false,
      blindFlangesInstalled: false,
      electricalLockoutApplied: false,
      linesPurgedAndCleaned: false,
      mechanicalDrivesDeenergized: false,
    },
    ventilation: {
      natural: false,
      forced: false,
      extractive: false,
      continuous: false,
    },
    rescue: {
      tripodAndWinchAvailable: false,
      fullBodyHarnessClassAorE: false,
      retractableLifeline: false,
      standbySCBAAvailable: false,
      directCommunicationTested: false,
    },
    instrument: {
      ...(permit?.instrument || {}),
      bumpTestVerified: false,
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
    ? evaluateConfinedAtmosphereSafety(reading, { hotWorkInside: permit?.hotWorkInside })
    : permit?.gasStrata
    ? evaluateStratifiedAtmosphere(permit)
    : permit?.gasMonitoring
    ? evaluateConfinedAtmosphereSafety(permit.gasMonitoring, { hotWorkInside: permit?.hotWorkInside })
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
