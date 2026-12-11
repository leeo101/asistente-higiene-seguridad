export interface KPIEntry {
  id: string;
  companyId?: string;
  companyName?: string;
  period: string; // "2026-05"
  label: string; // "May 2026"
  horasTrabajadas: number;
  numeroDeTrabajadores: number;
  accidentesConBaja: number;
  accidentesSinBaja: number;
  diasPerdidos: number;
  enfermedadesProfesionales: number;
  createdAt: string;
}

export interface KPIMetrics {
  indiceFrecuencia: number; // IF total = (total acc * 1.000.000) / HHT
  indiceGravedad: number; // IG = (dias perdidos * 1.000) / HHT (SRT / OIT)
  indiceFrecuenciaAusentismo: number; // IFCA = (acc con baja * 1.000.000) / HHT (SRT)
  tasaIncidencia: number; // II = (acc con baja * 1.000) / trabajadores (‰ SRT)
  diasSinAccidentes: number;
}

export const PERIOD_LABELS: Record<string, string> = {
  '01': 'Ene', '02': 'Feb', '03': 'Mar', '04': 'Abr',
  '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Ago',
  '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dic',
};

export function getPeriodLabel(period: string): string {
  const [year, month] = String(period || '').split('-');
  return `${PERIOD_LABELS[month] || month || ''} ${year || ''}`.trim();
}

export function calcKpiMetrics(entry: Pick<KPIEntry, 'horasTrabajadas' | 'numeroDeTrabajadores' | 'accidentesConBaja' | 'accidentesSinBaja' | 'diasPerdidos'>): KPIMetrics {
  const millon = 1_000_000;
  const mil = 1_000;
  const horas = Math.max(0, Number(entry.horasTrabajadas) || 0);
  const trabajadores = Math.max(0, Number(entry.numeroDeTrabajadores) || 0);
  const conBaja = Math.max(0, Number(entry.accidentesConBaja) || 0);
  const sinBaja = Math.max(0, Number(entry.accidentesSinBaja) || 0);
  const total = conBaja + sinBaja;
  const dias = Math.max(0, Number(entry.diasPerdidos) || 0);

  return {
    indiceFrecuencia: horas > 0 ? parseFloat(((total * millon) / horas).toFixed(2)) : 0,
    indiceGravedad: horas > 0 ? parseFloat(((dias * mil) / horas).toFixed(2)) : 0,
    indiceFrecuenciaAusentismo: horas > 0 ? parseFloat(((conBaja * millon) / horas).toFixed(2)) : 0,
    tasaIncidencia: trabajadores > 0 ? parseFloat(((conBaja * mil) / trabajadores).toFixed(2)) : 0,
    diasSinAccidentes: 0,
  };
}

export function filterKpisByCompany(
  entries: KPIEntry[],
  activeCompany?: { id?: string; name?: string } | null
): KPIEntry[] {
  const list = Array.isArray(entries) ? entries : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();
  return list.filter((e) => {
    if (targetId && e.companyId) return String(e.companyId) === targetId;
    const comp = String(e.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

function extractYearMonth(rawDate: unknown): string | null {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  const isoMatch = /^(\d{4})-(\d{2})/.exec(str);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parseSafeTimestamp(rawDate: unknown): number | null {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12, 0, 0).getTime();
  }
  const ts = new Date(str).getTime();
  return Number.isNaN(ts) ? null : ts;
}

export function summarizeAccidentsForPeriod(
  accidents: any[],
  period: string,
  activeCompany?: { id?: string; name?: string } | null
): { total: number; accidentesConBaja: number; accidentesSinBaja: number; diasPerdidos: number } {
  const list = Array.isArray(accidents) ? accidents : [];
  const targetId = String(activeCompany?.id || '').trim();
  const targetName = String(activeCompany?.name || '').trim().toLowerCase();

  const matching = list.filter((a) => {
    const ym = extractYearMonth(a?.fecha || a?.date || a?.createdAt);
    if (ym !== period) return false;
    if (!activeCompany) return true;
    if (targetId && a?.companyId) return String(a.companyId) === targetId;
    const comp = String(a?.empresa || a?.company || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });

  let accidentesConBaja = 0;
  let accidentesSinBaja = 0;
  let diasPerdidos = 0;

  matching.forEach((a) => {
    const dias = Math.max(
      0,
      Number(a?.diasIltEstimados ?? a?.diasBaja ?? a?.diasPerdidos ?? a?.lostDays ?? 0) || 0
    );
    const hasBaja =
      dias > 0 ||
      Boolean(a?.hasLostDays) ||
      a?.type === 'con_baja' ||
      a?.gravedad === 'Moderado' ||
      a?.gravedad === 'Grave' ||
      a?.gravedad === 'Mortal';

    if (hasBaja) {
      accidentesConBaja++;
      diasPerdidos += dias;
    } else {
      accidentesSinBaja++;
    }
  });

  return {
    total: matching.length,
    accidentesConBaja,
    accidentesSinBaja,
    diasPerdidos,
  };
}

export function calculateDaysSinceLastAccident(
  accidents: any[],
  activeCompany?: { id?: string; name?: string } | null,
  referenceDate: Date = new Date()
): number {
  const list = Array.isArray(accidents) ? accidents : [];
  const targetId = String(activeCompany?.id || '').trim();
  const targetName = String(activeCompany?.name || '').trim().toLowerCase();

  const filtered = activeCompany
    ? list.filter((a) => {
        if (targetId && a?.companyId) return String(a.companyId) === targetId;
        const comp = String(a?.empresa || a?.company || '').trim().toLowerCase();
        return !comp || (targetName && comp.includes(targetName));
      })
    : list;

  const timestamps = filtered
    .map((a) => parseSafeTimestamp(a?.fecha || a?.date || a?.createdAt))
    .filter((t): t is number => t !== null);

  if (timestamps.length === 0) return 365;
  const lastTs = Math.max(...timestamps);
  const diffDays = Math.floor((referenceDate.getTime() - lastTs) / 86_400_000);
  return Math.max(0, diffDays);
}

export function calculateAccumulatedKpis(entries: KPIEntry[]) {
  const list = Array.isArray(entries) ? entries : [];
  if (list.length === 0) {
    return {
      periods: 0,
      totalHoras: 0,
      avgTrabajadores: 0,
      totalConBaja: 0,
      totalSinBaja: 0,
      totalDiasPerdidos: 0,
      metrics: calcKpiMetrics({
        horasTrabajadas: 0,
        numeroDeTrabajadores: 0,
        accidentesConBaja: 0,
        accidentesSinBaja: 0,
        diasPerdidos: 0,
      }),
    };
  }

  const totalHoras = list.reduce((s, e) => s + (Number(e.horasTrabajadas) || 0), 0);
  const avgTrabajadores = Math.round(
    list.reduce((s, e) => s + (Number(e.numeroDeTrabajadores) || 0), 0) / list.length
  );
  const totalConBaja = list.reduce((s, e) => s + (Number(e.accidentesConBaja) || 0), 0);
  const totalSinBaja = list.reduce((s, e) => s + (Number(e.accidentesSinBaja) || 0), 0);
  const totalDiasPerdidos = list.reduce((s, e) => s + (Number(e.diasPerdidos) || 0), 0);

  return {
    periods: list.length,
    totalHoras,
    avgTrabajadores,
    totalConBaja,
    totalSinBaja,
    totalDiasPerdidos,
    metrics: calcKpiMetrics({
      horasTrabajadas: totalHoras,
      numeroDeTrabajadores: avgTrabajadores,
      accidentesConBaja: totalConBaja,
      accidentesSinBaja: totalSinBaja,
      diasPerdidos: totalDiasPerdidos,
    }),
  };
}

export function buildKpiCsvRows(entries: KPIEntry[]) {
  return (Array.isArray(entries) ? entries : []).map((e) => {
    const m = calcKpiMetrics(e);
    return {
      periodo: e.label || getPeriodLabel(e.period),
      empresa: e.companyName || '',
      horasTrabajadas: e.horasTrabajadas,
      trabajadores: e.numeroDeTrabajadores,
      conBaja: e.accidentesConBaja,
      sinBaja: e.accidentesSinBaja,
      diasPerdidos: e.diasPerdidos,
      enfProfesionales: e.enfermedadesProfesionales || 0,
      ifTotal: m.indiceFrecuencia,
      ifca: m.indiceFrecuenciaAusentismo,
      ig: m.indiceGravedad,
      incidencia: m.tasaIncidencia,
    };
  });
}
