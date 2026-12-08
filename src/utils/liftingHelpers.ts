export const LIFTING_MAX_WIND_KMH = 32;
export const LIFTING_CRITICAL_RATIO_PCT = 75;
export const LIFTING_OVERLOAD_RATIO_PCT = 100;

export interface LiftingSafetyEvaluation {
  loadWeight: number;
  equipmentCapacity: number;
  loadPercentage: number;
  windSpeed: number;
  isOverload: boolean;
  isCritical: boolean;
  isWindUnsafe: boolean;
  missingChecks: string[];
  validToSave: boolean;
  errors: string[];
  warnings: string[];
}

const CHECKLIST_LABELS: Record<string, string> = {
  groundStable: 'Terreno firme y nivelado',
  areaIsolated: 'Área delimitada y señalizada',
  weatherGood: 'Condiciones climáticas favorables',
  powerLinesClear: 'Distancia segura a líneas eléctricas',
  elementsInspected: 'Elementos de izaje inspeccionados',
};

export function formatLiftingDateAr(dateStr?: string): string {
  if (!dateStr) return '—';
  const trimmed = String(dateStr).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toLocaleDateString('es-AR');
}

export function evaluateLiftingPlanSafety(plan: any): LiftingSafetyEvaluation {
  const loadWeight = parseFloat(plan?.loadWeight) || 0;
  const equipmentCapacity = parseFloat(plan?.equipmentCapacity) || 0;
  const windSpeed = parseFloat(plan?.windSpeed) || 0;
  const loadPercentage =
    equipmentCapacity > 0 ? Number(((loadWeight / equipmentCapacity) * 100).toFixed(1)) : 0;

  const isOverload = equipmentCapacity > 0 && loadPercentage > LIFTING_OVERLOAD_RATIO_PCT;
  const isCritical = loadPercentage >= LIFTING_CRITICAL_RATIO_PCT;
  const isWindUnsafe = windSpeed > LIFTING_MAX_WIND_KMH;

  const chk = plan?.checklist || {};
  const missingChecks = Object.entries(CHECKLIST_LABELS)
    .filter(([key]) => !chk[key])
    .map(([, label]) => label);

  const errors: string[] = [];
  const warnings: string[] = [];

  if (!String(plan?.location || '').trim()) {
    errors.push('Complete la Ubicación / Sector de la maniobra.');
  }
  if (loadWeight <= 0 || equipmentCapacity <= 0) {
    errors.push('Complete el Peso Total a Izar y la Capacidad Bruta del equipo (> 0 kg).');
  }
  if (isOverload) {
    errors.push(
      `¡Bloqueo ASME B30.5! Sobrecarga detectada (${loadPercentage}% > 100% de capacidad del equipo).`
    );
  }
  if (isWindUnsafe) {
    errors.push(
      `¡Bloqueo de seguridad! Velocidad de viento (${windSpeed} km/h) supera el límite reglamentario de ${LIFTING_MAX_WIND_KMH} km/h.`
    );
  }

  if (isCritical && !isOverload) {
    warnings.push(
      `Izaje Crítico (${loadPercentage}% ≥ 75%): requiere supervisión senior y verificación estricta de aparejos.`
    );
  }
  if (missingChecks.length > 0) {
    warnings.push(`Controles pre-maniobra pendientes (${missingChecks.length}): ${missingChecks.slice(0, 3).join(', ')}.`);
  }

  return {
    loadWeight,
    equipmentCapacity,
    loadPercentage,
    windSpeed,
    isOverload,
    isCritical,
    isWindUnsafe,
    missingChecks,
    validToSave: errors.length === 0,
    errors,
    warnings,
  };
}

export function cloneLiftingPlanForShift(plan: any, todayIso?: string): any {
  const date = todayIso || new Date().toISOString().split('T')[0];
  return {
    ...plan,
    id: undefined,
    date,
    time: '',
    status: 'active',
    operatorSignature: '',
    supervisorSignature: '',
    professionalSignature: '',
    signatures: { operator: '', supervisor: '' },
    createdAt: undefined,
  };
}

export function buildLiftingCapaPayload(plan: any, companyName?: string) {
  const evalRes = evaluateLiftingPlanSafety(plan);
  const now = new Date();
  const due = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const loc = plan?.location || 'Sector de Maniobra';
  const eq = plan?.equipment || 'Hidrogrúa / Grúa';

  const reasons: string[] = [];
  if (evalRes.isCritical) reasons.push(`Capacidad utilizada ${evalRes.loadPercentage}% (Izaje Crítico)`);
  if (evalRes.isWindUnsafe) reasons.push(`Viento ${evalRes.windSpeed} km/h (> 32 km/h)`);
  if (evalRes.missingChecks.length > 0) reasons.push(`Pendientes: ${evalRes.missingChecks.join(', ')}`);

  return {
    id: `capa-lift-${Date.now()}`,
    title: `Plan de Izaje Crítico (${eq}) — ${loc}`,
    description: `Maniobra de izaje en ${loc} con ${eq} (${evalRes.loadWeight} kg / ${evalRes.equipmentCapacity} kg). ${reasons.join(' | ') || 'Requiere seguimiento de controles ASME B30.5 / OSHA 1926.1400'}.`,
    origin: 'Hidrogrúas e Izaje (ASME B30.5 / Dec. 911/96)',
    sourceModule: 'lifting',
    sourceId: String(plan?.id || ''),
    companyName: companyName || plan?.companyName || '',
    sector: loc,
    priority: 'alta',
    severity: evalRes.isOverload || evalRes.isWindUnsafe ? 'critica' : 'alta',
    status: 'abierta',
    responsible: plan?.personnel?.supervisor || plan?.personnel?.operator || 'Supervisor de Izaje / H&S',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}
