import type { HazardousWasteRecord } from '../data/hazardousWasteData';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getWasteLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CONTAINER_TYPE_LABELS: Record<HazardousWasteRecord['containerType'], string> = {
  drum_200l: 'Tambor 200L',
  ibc_1000l: 'IBC 1.000L',
  bag_bigbag: 'Big Bag',
  bin_container: 'Batea / Volquete',
  other: 'Bidones / Cajas',
};

export function formatContainerTypeLabel(type?: string): string {
  if (!type) return 'Contenedor';
  return (CONTAINER_TYPE_LABELS as Record<string, string>)[type] || type;
}

/**
 * Normaliza códigos heredados (ej. "R3" -> "H3") al Anexo II de la Ley 24.051 (H1-H13).
 */
export function normalizeHazardCode(code?: string): string {
  const raw = String(code || '').trim().toUpperCase();
  if (!raw) return 'H3';
  if (raw.startsWith('R')) return `H${raw.slice(1)}`;
  return raw;
}

export interface WasteStorageCompliance {
  daysStored: number | null;
  storageExceeded: boolean; // > 365 días (límite legal Ley 24.051 / Dec. 831/93)
  storageNearLimit: boolean; // 300 a 365 días
  missingManifest: boolean; // in_transit o disposed sin manifiesto
  missingDisposalCert: boolean; // disposed sin certificado de disposición final
  needsCapa: boolean;
}

export function evaluateWasteCompliance(
  record: HazardousWasteRecord,
  referenceDate: Date = new Date()
): WasteStorageCompliance {
  const entry = parseLocalMidday(record.entryDate);
  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );

  let daysStored: number | null = null;
  if (record.status === 'stored' && entry) {
    daysStored = Math.max(
      0,
      Math.round((refMid.getTime() - entry.getTime()) / (1000 * 60 * 60 * 24))
    );
  }

  const storageExceeded = daysStored !== null && daysStored > 365;
  const storageNearLimit = daysStored !== null && daysStored >= 300 && daysStored <= 365;
  const missingManifest =
    (record.status === 'in_transit' || record.status === 'disposed') &&
    !String(record.manifestNumber || '').trim();
  const missingDisposalCert =
    record.status === 'disposed' &&
    !String(record.disposalCertificateNumber || '').trim();

  return {
    daysStored,
    storageExceeded,
    storageNearLimit,
    missingManifest,
    missingDisposalCert,
    needsCapa: storageExceeded || missingManifest || missingDisposalCert,
  };
}

export function buildHazardousWasteCapaPayload(
  record: HazardousWasteRecord,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const compliance = evaluateWasteCompliance(record, referenceDate);
  const due = new Date(referenceDate.getTime() + 10 * 24 * 60 * 60 * 1000);
  const dueIso = getWasteLocalTodayIso(due);

  const reasons: string[] = [];
  if (compliance.storageExceeded) {
    reasons.push(
      `Acopio transitorio excedido (${compliance.daysStored} días desde ${record.entryDate}; límite legal Ley 24.051: 365 días)`
    );
  }
  if (compliance.missingManifest) {
    reasons.push('Partida despachada/tratada sin N° de Manifiesto de Transporte registrado');
  }
  if (compliance.missingDisposalCert) {
    reasons.push('Partida marcada como dispuesta sin Certificado Ambiental de Disposición Final');
  }

  return {
    id: `capa-residuo-${Date.now()}`,
    title: `Regularización Residuo Peligroso ${record.currentY} — ${record.generatorArea || 'Depósito'}`,
    description: `Desvío legal Ley 24.051 en partida ${record.currentY} (${record.description}, ${record.quantityKg} kg): ${
      reasons.join('; ') || 'Incumplimiento de trazabilidad ambiental'
    }.`,
    origin: 'Gestión de Residuos Peligrosos (Ley 24.051 / 11.720)',
    sourceModule: 'hazardous_waste',
    sourceId: String(record.id || ''),
    companyName: companyName || '',
    sector: record.storageLocation || record.generatorArea || 'Depósito de Residuos Peligrosos',
    priority: compliance.storageExceeded ? 'alta' : 'media',
    severity: compliance.storageExceeded ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: 'Responsable Ambiental / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
