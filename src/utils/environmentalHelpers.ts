export type EnvironmentalStatus = 'normal' | 'warning' | 'critical';

const AMBIENT_META_KEYS = new Set(['temp', 'humidity', 'pressure']);

const DEFAULT_PARAM_LIMITS: Record<string, { min?: number; max?: number }> = {
  pm25: { max: 25 },
  pm10: { max: 50 },
  co2: { max: 1000 },
  co: { max: 9 },
  no2: { max: 100 },
  so2: { max: 75 },
  o3: { max: 70 },
  ph: { min: 6.5, max: 8.5 },
  turbidity: { max: 5 },
  bod: { max: 50 },
  cod: { max: 150 },
  tss: { max: 30 },
  oil: { max: 10 },
  leq: { max: 65 },
  lmax: { max: 80 },
  nox: { max: 200 },
  sox: { max: 150 },
  particulates: { max: 50 },
};

/**
 * Evalúa el estado de una medición ambiental sin contaminar con parámetros
 * meteorológicos de referencia (temperatura, humedad, presión atmosférica).
 */
export function evaluateEnvironmentalStatus(
  parameters?: Record<string, any>,
  regulatoryLimit?: string,
  fallbackStatus: EnvironmentalStatus = 'normal'
): EnvironmentalStatus {
  const params = parameters && typeof parameters === 'object' ? parameters : {};
  let worst: EnvironmentalStatus = 'normal';
  let evaluatedAny = false;

  const raise = (next: EnvironmentalStatus) => {
    if (next === 'critical') worst = 'critical';
    else if (next === 'warning' && worst === 'normal') worst = 'warning';
  };

  // 1. Evaluar cada parámetro específico contra límites normativos conocidos
  for (const [key, raw] of Object.entries(params)) {
    if (AMBIENT_META_KEYS.has(key)) continue;
    const val = parseFloat(String(raw ?? '').replace(',', '.'));
    if (Number.isNaN(val)) continue;
    const lim = DEFAULT_PARAM_LIMITS[key];
    if (!lim) continue;

    evaluatedAny = true;
    if (lim.min !== undefined && lim.max !== undefined) {
      if (val < lim.min || val > lim.max) raise('critical');
      else if (val < lim.min + 0.3 || val > lim.max - 0.3) raise('warning');
    } else if (lim.max !== undefined && lim.max > 0) {
      if (val > lim.max) raise('critical');
      else if (val >= lim.max * 0.8) raise('warning');
    }
  }

  // 2. Si el usuario ingresó un VLE explícito, aplicarlo cuando hay un único parámetro medido
  //    o cuando ningún parámetro conocido fue evaluado (evita cruzar unidades como ppm vs µg/m³)
  const limitMatch = String(regulatoryLimit || '').match(/[\d]+(?:[.,]\d+)?/);
  if (limitMatch) {
    const limitVal = parseFloat(limitMatch[0].replace(',', '.'));
    if (!Number.isNaN(limitVal) && limitVal > 0) {
      const targetValues = Object.entries(params)
        .filter(([k]) => !AMBIENT_META_KEYS.has(k))
        .map(([, v]) => parseFloat(String(v ?? '').replace(',', '.')))
        .filter((v) => !Number.isNaN(v) && v > 0);

      if (targetValues.length > 0 && (!evaluatedAny || targetValues.length === 1)) {
        evaluatedAny = true;
        const maxVal = Math.max(...targetValues);
        if (maxVal > limitVal) raise('critical');
        else if (maxVal >= limitVal * 0.8) raise('warning');
      }
    }
  }

  return evaluatedAny ? worst : fallbackStatus;
}

export function formatLocalDateAr(dateStr?: string): string {
  if (!dateStr) return 'Sin fecha';
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
    return d.toLocaleDateString('es-AR');
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? s : parsed.toLocaleDateString('es-AR');
}

export function filterEnvByCompany<T extends { companyId?: string; companyName?: string; stationName?: string }>(
  items: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((item) => {
    if (!item) return false;
    if (targetId && item.companyId) return String(item.companyId) === targetId;
    const comp = String(item.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function buildEnvMeasurementCapaPayload(
  measurement: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const due = new Date(referenceDate.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  return {
    id: `capa-env-${Date.now()}`,
    title: `Desvío Ambiental Crítico — ${measurement?.stationName || 'Estación'}`,
    description: `Medición ambiental (${measurement?.monitoringType || 'monitoreo'}) en ${measurement?.location || 'Planta'} superó el límite normativo (VLE: ${measurement?.regulatoryLimit || 'según norma'}). ${measurement?.observations || ''}`.trim(),
    origin: 'Monitoreo Ambiental (ISO 14001)',
    sourceModule: 'environmental_monitor',
    sourceId: String(measurement?.id || ''),
    companyName: companyName || measurement?.companyName || '',
    sector: measurement?.location || 'Gestión Ambiental',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: measurement?.technician || 'Responsable de Medio Ambiente / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}

export function buildEnvIncidentCapaPayload(
  incident: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const due = new Date(referenceDate.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
  const isCritical = incident?.severity === 'Crítico' || incident?.severity === 'Grave';

  return {
    id: `capa-einc-${Date.now()}`,
    title: `[Incidente Ambiental] ${incident?.type || 'Contención'} en ${incident?.location || 'Planta'}`,
    description: `Incidente ambiental tipo ${incident?.type || 'N/D'} (Agente: ${incident?.agent || 'N/D'}, Vol: ${incident?.volume || 'N/D'}). Ubicación: ${incident?.location || 'N/D'}. Acciones inmediatas: ${incident?.immediateActions || 'N/D'}`,
    origin: 'Incidente Ambiental (ISO 14001)',
    sourceModule: 'environmental_incidents',
    sourceId: String(incident?.id || ''),
    companyName: companyName || incident?.companyName || '',
    sector: incident?.area || incident?.location || 'Gestión Ambiental',
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'moderada',
    status: 'abierta',
    responsible: incident?.area || 'Responsable de Gestión Ambiental',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
