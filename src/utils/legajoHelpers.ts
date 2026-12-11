export interface LegajoRecord {
  id: string;
  companyId?: string;
  companyName: string;
  cuit: string;
  date?: string;
  updatedAt: number;
  empresa?: any;
  riesgos?: any;
  incendio?: any;
  epp?: any;
  ambiente?: any;
  instalaciones?: any;
  orden?: any;
  firmas?: any;
}

export interface LegajoStatusInfo {
  text: 'Vencido' | 'Completo' | 'En Progreso' | 'Pendiente';
  color: string;
  bg: string;
  expiredStudies: string[];
}

const AMBIENTE_DATE_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'iluminacionFecha', label: 'Iluminación (Res. 84/12)' },
  { key: 'ruidoFecha', label: 'Ruido (Res. 85/12)' },
  { key: 'puestaTierraFecha', label: 'Puesta a Tierra (Res. 900/15)' },
  { key: 'estresTermicoFecha', label: 'Estrés Térmico (Res. 295/03)' },
  { key: 'ventilacionFecha', label: 'Ventilación (Dec. 351/79)' },
  { key: 'contaminantesFecha', label: 'Contaminantes Químicos (Res. 295/03)' },
];

function parseIsoDateSafe(dateStr: unknown): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getExpiredAmbienteStudies(
  legajo: Partial<LegajoRecord>,
  referenceDate: Date = new Date()
): string[] {
  const amb = legajo?.ambiente;
  if (!amb) return [];

  const expired = new Set<string>();
  const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

  const isExpiredDate = (dateStr: unknown) => {
    const d = parseIsoDateSafe(dateStr);
    if (!d) return false;
    return referenceDate.getTime() - d.getTime() > ONE_YEAR_MS;
  };

  AMBIENTE_DATE_FIELDS.forEach(({ key, label }) => {
    if (isExpiredDate(amb[key])) expired.add(label);
  });

  if (Array.isArray(amb.estudios)) {
    amb.estudios.forEach((est: any) => {
      if (isExpiredDate(est?.fecha)) {
        expired.add(String(est?.nombre || est?.id || 'Estudio Ambiental'));
      }
    });
  }

  return Array.from(expired);
}

export function getLegajoCompletionPercent(legajo: Partial<LegajoRecord>): number {
  let filled = 0;
  let total = 0;

  const checkObj = (obj: any) => {
    if (!obj || typeof obj !== 'object') return;
    Object.values(obj).forEach((v: any) => {
      if (Array.isArray(v)) return;
      if (typeof v === 'string') {
        total++;
        if (v.trim()) filled++;
      } else if (typeof v === 'boolean') {
        total++;
        if (v) filled++;
      }
    });
  };

  checkObj(legajo.empresa);
  checkObj(legajo.riesgos);
  checkObj(legajo.incendio);
  checkObj(legajo.epp);
  checkObj(legajo.ambiente);
  checkObj(legajo.instalaciones);
  checkObj(legajo.orden);
  checkObj(legajo.firmas);

  return total === 0 ? 0 : Math.round((filled / total) * 100);
}

export function getLegajoStatusInfo(
  legajo: Partial<LegajoRecord>,
  referenceDate: Date = new Date()
): LegajoStatusInfo {
  const percent = getLegajoCompletionPercent(legajo);
  const expiredStudies = getExpiredAmbienteStudies(legajo, referenceDate);

  if (expiredStudies.length > 0) {
    return { text: 'Vencido', color: '#dc2626', bg: 'rgba(220,38,38,0.1)', expiredStudies };
  }
  if (percent === 100) {
    return { text: 'Completo', color: '#16a34a', bg: 'rgba(22,163,74,0.1)', expiredStudies };
  }
  if (percent >= 50) {
    return { text: 'En Progreso', color: '#d97706', bg: 'rgba(217,119,6,0.1)', expiredStudies };
  }
  return { text: 'Pendiente', color: '#64748b', bg: 'rgba(100,116,139,0.1)', expiredStudies };
}

export function filterLegajosByCompany<T extends Partial<LegajoRecord>>(
  legajos: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(legajos) ? legajos : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();
  return list.filter((l) => {
    if (targetId && l.companyId) return String(l.companyId) === targetId;
    const comp = String(l.companyName || l.empresa?.razonSocial || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function summarizeLegajos(legajos: Partial<LegajoRecord>[], referenceDate: Date = new Date()) {
  let completos = 0;
  let enProgreso = 0;
  let pendientes = 0;
  let vencidos = 0;

  (Array.isArray(legajos) ? legajos : []).forEach((l) => {
    const status = getLegajoStatusInfo(l, referenceDate).text;
    if (status === 'Vencido') vencidos++;
    else if (status === 'Completo') completos++;
    else if (status === 'En Progreso') enProgreso++;
    else pendientes++;
  });

  return {
    total: Array.isArray(legajos) ? legajos.length : 0,
    completos,
    enProgreso,
    pendientes,
    vencidos,
  };
}

export function buildLegajoCapaPayload(
  legajo: Partial<LegajoRecord>,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const expired = getExpiredAmbienteStudies(legajo, referenceDate);
  const percent = getLegajoCompletionPercent(legajo);
  const isExpired = expired.length > 0;
  const slaDays = isExpired ? 7 : 15;
  const due = new Date(referenceDate.getTime() + slaDays * 24 * 60 * 60 * 1000);

  const razon = companyName || legajo.empresa?.razonSocial || legajo.companyName || 'Establecimiento';
  const description = isExpired
    ? `Legajo Técnico Dec. 351/79 de ${razon} con protocolos anuales vencidos: ${expired.join(', ')}. Completitud actual: ${percent}%.`
    : `Regularización de capítulos pendientes en Legajo Técnico Dec. 351/79 de ${razon} (completitud actual: ${percent}%).`;

  return {
    id: `capa-leg-${Date.now()}`,
    title: isExpired
      ? `Renovación Protocolos Vencidos — Legajo ${razon}`
      : `Completar Legajo Técnico Dec. 351/79 — ${razon}`,
    description,
    origin: 'Legajos Técnicos (Dec. 351/79)',
    sourceModule: 'legajos',
    sourceId: String(legajo.id || ''),
    companyName: razon,
    sector: legajo.empresa?.domicilio || 'Establecimiento Principal',
    priority: isExpired ? 'alta' : 'media',
    severity: isExpired ? 'alta' : 'media',
    status: 'abierta',
    responsible: legajo.empresa?.responsableSeguridad || 'Responsable de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

export function buildLegajoCsvRows(legajos: Partial<LegajoRecord>[], referenceDate: Date = new Date()) {
  return (Array.isArray(legajos) ? legajos : []).map((l) => {
    const percent = getLegajoCompletionPercent(l);
    const status = getLegajoStatusInfo(l, referenceDate);
    return {
      empresa: l.empresa?.razonSocial || l.companyName || '',
      cuit: l.empresa?.cuit || l.cuit || '',
      actividad: l.empresa?.actividad || '',
      responsable: l.empresa?.responsableSeguridad || '',
      completitud: `${percent}%`,
      estado: status.text,
      estudiosVencidos: status.expiredStudies.join(' | ') || 'Ninguno',
      actualizado: l.updatedAt ? new Date(l.updatedAt).toLocaleDateString('es-AR') : '',
    };
  });
}
