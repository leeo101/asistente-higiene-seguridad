export type ATSStatus = 'active' | 'closed' | 'suspended';

export interface SpecificPermitRecommendation {
  id: 'altura' | 'caliente' | 'confinado' | 'electrico' | 'loto';
  label: string;
  route: string;
}

export interface WeatherStopWorkResult {
  stopWork: boolean;
  reason: string;
  regulation: string;
}

export interface ATSValidationResult {
  canSave: boolean;
  blockingErrors: string[];
  warnings: string[];
}

function buildTextCorpus(tarea?: string, tareas?: { paso?: string; riesgo?: string; control?: string }[]): string {
  const parts = [tarea || ''];
  (tareas || []).forEach((t) => {
    parts.push(t.paso || '', t.riesgo || '', t.control || '');
  });
  return parts
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Detecta qué permisos de trabajo específicos corresponden según la tarea y etapas del ATS.
 */
export function detectRequiredSpecificPermits(
  tarea?: string,
  tareas?: { paso?: string; riesgo?: string; control?: string }[]
): SpecificPermitRecommendation[] {
  const text = buildTextCorpus(tarea, tareas);
  const permits: SpecificPermitRecommendation[] = [];

  if (/(altura|andamio|techo|cubierta|escalera|arnes|hidroelevador|silleta|distinto nivel)/.test(text)) {
    permits.push({ id: 'altura', label: 'Permiso Altura', route: '/working-at-height/new' });
  }
  if (/(soldad|caliente|amolad|oxicorte|corte con disco|chispa|soplete)/.test(text)) {
    permits.push({ id: 'caliente', label: 'Trabajo en Caliente', route: '/hot-work' });
  }
  if (/(confinado|tanque|cisterna|silo|pozo|camara subterranea|atmosfera)/.test(text)) {
    permits.push({ id: 'confinado', label: 'Espacio Confinado', route: '/confined-space' });
  }
  if (/(tension|arc flash|arco electrico|tablero|subestacion|energizad|media tension)/.test(text)) {
    permits.push({ id: 'electrico', label: 'Arco Eléctrico', route: '/arc-flash/new' });
  }
  if (/(loto|bloqueo|etiquetado|energia cero|desenergiz|candado)/.test(text)) {
    permits.push({ id: 'loto', label: 'Bloqueo LOTO', route: '/loto/new' });
  }

  return permits;
}

/**
 * Detecta condiciones climáticas adversas que obligan a Stop Work en tareas críticas (Dec. 911/96).
 */
export function detectWeatherStopWork(
  clima?: string,
  tarea?: string,
  tareas?: { paso?: string; riesgo?: string; control?: string }[]
): WeatherStopWorkResult {
  const c = (clima || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const text = buildTextCorpus(tarea, tareas);

  const isStorm = /(tormenta|electrica|rayo)/.test(c);
  const isStrongWind = /(viento fuerte|rafaga|ventoso)/.test(c);
  const isHeavyRain = /(lluvia intensa|lluvia|aguacero)/.test(c);

  const isHeightOrLifting = /(altura|andamio|techo|grua|izaje|izada|hidroelevador|cubierta)/.test(text);
  const isElectrical = /(electric|tension|tablero|linea aerea|arco)/.test(text);

  if (isStorm && (isHeightOrLifting || isElectrical)) {
    return {
      stopWork: true,
      reason: 'Tormenta eléctrica incompatible con trabajos en altura, izaje o instalaciones eléctricas a la intemperie.',
      regulation: 'Dec. 911/96 Art. 51 y 221 / Res. SRT 3068/14 (Stop Work obligatorio)'
    };
  }

  if (isStrongWind && isHeightOrLifting) {
    return {
      stopWork: true,
      reason: 'Viento fuerte incompatible con trabajos en altura, andamios, cubiertas o maniobras de izaje (> 40-50 km/h).',
      regulation: 'Dec. 911/96 Cap. 6 y 9 (Suspensión obligatoria por ráfagas)'
    };
  }

  if (isHeavyRain && (isHeightOrLifting || isElectrical)) {
    return {
      stopWork: true,
      reason: 'Lluvia intensa genera superficies resbaladizas y riesgo severo de electrocución en altura o tareas eléctricas.',
      regulation: 'Dec. 911/96 Art. 54 / Dec. 351/79 Anexo VI'
    };
  }

  return { stopWork: false, reason: '', regulation: '' };
}

/**
 * Valida reglas mínimas obligatorias y aptitud médica de la cuadrilla antes de guardar un ATS.
 */
export function validateATSBeforeSave(
  formData: {
    empresa?: string;
    tarea?: string;
    clima?: string;
    tareas?: { paso?: string; riesgo?: string; control?: string }[];
    trabajadores?: { nombre?: string; dni?: string }[];
  },
  checkWorkerMedical?: (query: string) => { status?: string; isValid?: boolean; workerName?: string } | null
): ATSValidationResult {
  const blockingErrors: string[] = [];
  const warnings: string[] = [];

  if (!formData.empresa?.trim()) {
    blockingErrors.push('Ingresá el nombre del Cliente / Empresa antes de guardar el ATS.');
  }
  if (!formData.tarea?.trim()) {
    blockingErrors.push('Describí la tarea principal a realizar.');
  }

  const validSteps = (formData.tareas || []).filter((t) => t.paso?.trim() && t.riesgo?.trim());
  if (validSteps.length === 0) {
    blockingErrors.push('Cargá al menos 1 etapa operativa con su paso y riesgo identificado.');
  }

  if (checkWorkerMedical && Array.isArray(formData.trabajadores)) {
    for (const w of formData.trabajadores) {
      const q = (w.dni || w.nombre || '').trim();
      if (q.length < 2) continue;
      const res = checkWorkerMedical(q);
      if (res?.status === 'no_apto') {
        blockingErrors.push(
          `BLOQUEO MÉDICO: ${w.nombre || w.dni} figura NO APTO en Aptitudes Médicas (Res. SRT 37/10). Retiralo de la cuadrilla.`
        );
      } else if (res?.status === 'vencido') {
        warnings.push(
          `Aptitud médica vencida para ${w.nombre || w.dni}. Regularizar examen periódico.`
        );
      }
    }
  }

  const weatherCheck = detectWeatherStopWork(formData.clima, formData.tarea, formData.tareas);
  if (weatherCheck.stopWork) {
    warnings.push(`STOP WORK CLIMÁTICO: ${weatherCheck.reason}`);
  }

  return {
    canSave: blockingErrors.length === 0,
    blockingErrors,
    warnings
  };
}
