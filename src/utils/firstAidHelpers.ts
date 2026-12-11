import type { AEDDevice, FirstAidKit, FirstAidBrigadier } from '../data/firstAidData';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function diffDaysLocal(dateStr?: string, referenceDate: Date = new Date()): number | null {
  const target = parseLocalMidday(dateStr);
  if (!target) return null;
  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  return Math.ceil((target.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));
}

export function evaluateAedStatus(
  aed: Partial<AEDDevice>,
  referenceDate: Date = new Date()
): AEDDevice['status'] {
  if (aed.status === 'fault') return 'fault';

  const adultPadsDays = diffDaysLocal(aed.padsAdultExpiryDate, referenceDate);
  const pedPadsDays = diffDaysLocal(aed.padsPediatricExpiryDate, referenceDate);
  if ((adultPadsDays !== null && adultPadsDays < 0) || (pedPadsDays !== null && pedPadsDays < 0)) {
    return 'pads_expired';
  }

  const batteryDays = diffDaysLocal(aed.batteryExpiryDate, referenceDate);
  const batteryPct = Number(aed.batteryLevelPercent ?? 100);
  if (batteryPct <= 20 || (batteryDays !== null && batteryDays <= 30)) {
    return 'battery_warning';
  }

  return 'operational';
}

export function evaluateBrigadierStatus(
  expiryDate?: string,
  referenceDate: Date = new Date()
): FirstAidBrigadier['status'] {
  const days = diffDaysLocal(expiryDate, referenceDate);
  if (days === null) return 'vigente';
  if (days < 0) return 'vencido';
  if (days <= 30) return 'por_vencer';
  return 'vigente';
}

export interface FirstAidAlertsSummary {
  nonOperationalAeds: number;
  incompleteKits: number;
  expiredBrigadiers: number;
  totalCriticalAlerts: number;
}

export function computeFirstAidAlerts(
  aeds: AEDDevice[],
  kits: FirstAidKit[],
  brigadiers: FirstAidBrigadier[],
  referenceDate: Date = new Date()
): FirstAidAlertsSummary {
  const nonOperationalAeds = (aeds || []).filter(
    (a) => evaluateAedStatus(a, referenceDate) !== 'operational'
  ).length;
  const incompleteKits = (kits || []).filter((k) => k.status !== 'complete').length;
  const expiredBrigadiers = (brigadiers || []).filter(
    (b) => evaluateBrigadierStatus(b.expiryDate, referenceDate) === 'vencido'
  ).length;

  return {
    nonOperationalAeds,
    incompleteKits,
    expiredBrigadiers,
    totalCriticalAlerts: nonOperationalAeds + incompleteKits + expiredBrigadiers,
  };
}

export function buildFirstAidCapaPayload(
  alerts: FirstAidAlertsSummary,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const due = new Date(referenceDate.getTime() + 5 * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  const parts: string[] = [];
  if (alerts.nonOperationalAeds > 0) {
    parts.push(`${alerts.nonOperationalAeds} DEA(s) con parches/batería vencidos o falla (Ley 27.159)`);
  }
  if (alerts.incompleteKits > 0) {
    parts.push(`${alerts.incompleteKits} botiquín(es) con stock incompleto (Dec. 351/79)`);
  }
  if (alerts.expiredBrigadiers > 0) {
    parts.push(`${alerts.expiredBrigadiers} brigadista(s) RCP/DEA con certificación vencida`);
  }

  return {
    id: `capa-fa-${Date.now()}`,
    title: `Regularización Primeros Auxilios / DEA — ${alerts.totalCriticalAlerts} Desvío(s)`,
    description: `Hallazgos críticos en control de Primeros Auxilios y Cardioprotección: ${parts.join('; ')}.`,
    origin: 'Primeros Auxilios, Botiquines y DEA (Ley 27.159)',
    sourceModule: 'first_aid_aed',
    sourceId: 'first_aid_alerts',
    companyName: companyName || '',
    sector: 'Servicio Médico / Brigada RCP',
    priority: 'alta',
    severity: alerts.nonOperationalAeds > 0 ? 'critica' : 'moderada',
    status: 'abierta',
    responsible: 'Servicio de Medicina Laboral / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
