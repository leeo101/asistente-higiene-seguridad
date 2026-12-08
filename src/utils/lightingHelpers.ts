export interface LightingValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function formatLightingDateAr(dateStr?: string): string {
  if (!dateStr) return '-';
  const trimmed = String(dateStr).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toLocaleDateString('es-AR');
}

export function validateLightingReportInput(
  formData: any,
  results: { calibracionVencida?: boolean; uniformidadConforme?: boolean }
): LightingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!String(formData?.sector || '').trim()) {
    errors.push('Indicá el Sector evaluado antes de guardar el estudio.');
  }

  const meds = Array.isArray(formData?.mediciones) ? formData.mediciones : [];
  if (meds.length === 0) {
    errors.push('Agregá al menos un punto de medición de luxometría.');
  } else {
    const hasPositiveLux = meds.some((m: any) => (parseFloat(m.luxMedido) || 0) > 0);
    if (!hasPositiveLux) {
      errors.push('Ingresá al menos una medición con valor mayor a 0 Lux.');
    }
  }

  if (results?.calibracionVencida) {
    warnings.push('La calibración del luxómetro supera los 24 meses de vigencia (Res. SRT 84/12).');
  }
  if (results?.uniformidadConforme === false) {
    warnings.push('Factor de uniformidad por debajo del mínimo reglamentario (U = Emín / Emed < 0.50).');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function isLightingNonCompliant(item: any): boolean {
  const res = item?.results || {};
  const dict = String(res.dictamenGeneral || '').toUpperCase();
  if (dict.includes('DEFICIENTE') || dict.includes('OBSERVADO') || dict.includes('NO CUMPLE')) {
    return true;
  }
  if (res.cumplePromedio === false) return true;
  if (res.uniformidadConforme === false) return true;
  if (typeof res.factorUniformidad === 'number' && res.factorUniformidad > 0 && res.factorUniformidad < 0.5) {
    return true;
  }
  return false;
}

export function cloneLightingStudyForRemeasure(item: any): any {
  const src = item?.datos || item || {};
  const meds = Array.isArray(src.mediciones)
    ? src.mediciones.map((m: any, idx: number) => ({
        ...m,
        id: `${Date.now()}-${idx + 1}`,
        luxMedido: '' as any,
      }))
    : [
        {
          id: Date.now().toString(),
          codigoPunto: 'P1',
          ubicacion: 'Puesto 1',
          alturaPlanoTrabajoM: 0.8,
          tipoIluminacion: 'Artificial',
          luxMedido: '' as any,
        },
      ];

  return {
    ...src,
    conclusion: '',
    operatorSignature: '',
    supervisorSignature: '',
    mediciones: meds,
  };
}

export function buildLightingCapaPayload(item: any, companyName?: string) {
  const now = new Date();
  const due = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
  const d = item?.datos || item || {};
  const res = item?.results || {};
  const sector = item?.sector || d.sector || 'Sector Evaluado';
  const req = d.luxRequerido || 500;
  const avg = res.promedioLux ?? res.iluminanciaMedia ?? 0;
  const unif = typeof res.factorUniformidad === 'number' ? res.factorUniformidad.toFixed(2) : 'N/D';
  const deficientes = res.puntosNoCumplen ?? res.puntosDeficientes ?? 0;

  return {
    id: `capa-lux-${Date.now()}`,
    title: `Adecuación Lumínica (Res. SRT 84/12) — ${sector}`,
    description: `Desvío lumínico en ${sector} (${d.tipoTarea || 'Tarea visual'}): Emed ${avg} Lux vs mínimo exigido ${req} Lux (Dec. 351/79 Anexo IV). Uniformidad U=${unif} (mín. 0.50). Puntos deficientes: ${deficientes}. Se requiere reposición/limpieza de luminarias o redistribución de artefactos.`,
    origin: 'Iluminación Laboral (Res. SRT 84/12)',
    sourceModule: 'lighting',
    sourceId: String(item?.id || ''),
    companyName: companyName || item?.empresa || d.empresa || '',
    sector,
    priority: deficientes > 0 || avg < req ? 'alta' : 'media',
    severity: avg < req * 0.7 ? 'alta' : 'media',
    status: 'abierta',
    responsible: item?.profesionalResponsable || 'Mantenimiento / Higiene y Seguridad',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}
