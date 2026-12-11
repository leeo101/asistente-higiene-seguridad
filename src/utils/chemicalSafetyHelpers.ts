import { evaluateChemicalAgentExposure } from './srtProtocols';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getChemicalLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatChemicalLocalDate(dateVal?: any): string {
  if (!dateVal) return '-';
  const d = parseLocalMidday(String(dateVal));
  if (!d) return String(dateVal);
  return d.toLocaleDateString('es-AR');
}

export function isHighRiskCarcinogen(carcinogenicidad?: string): boolean {
  const val = String(carcinogenicidad || '').toUpperCase();
  return val.startsWith('A1') || val.startsWith('A2');
}

export function filterChemicalsByCompany<
  T extends { companyId?: string; empresa?: string }
>(chemicals: T[], activeCompany?: { id?: string; name?: string } | null): T[] {
  const list = Array.isArray(chemicals) ? chemicals : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((c) => {
    if (!c) return false;
    if (targetId && c.companyId) return String(c.companyId) === targetId;
    const emp = String(c.empresa || '').trim().toLowerCase();
    return !emp || (targetName ? emp.includes(targetName) : true);
  });
}

export function buildChemicalCapaPayload(item: any, referenceDate: Date = new Date()) {
  const exp = evaluateChemicalAgentExposure({
    cmp: Number(item?.cmp || 0),
    concentracionMedida: Number(item?.concentracionMedida || 0),
    unidadMedicion: item?.unidadMedicion,
    viaDermica: item?.viaDermica,
    carcinogenicidad: item?.carcinogenicidad,
    bei: item?.bei,
  });

  const isCarcinogen = isHighRiskCarcinogen(item?.carcinogenicidad);
  const isCritical = exp.superaCMP || isCarcinogen;
  const due = new Date(referenceDate.getTime() + (isCritical ? 10 : 20) * 24 * 60 * 60 * 1000);
  const dueIso = getChemicalLocalTodayIso(due);

  const reasons: string[] = [];
  if (exp.superaCMP) {
    reasons.push(
      `Supera CMP Res. MTEySS 295/03 (${item?.concentracionMedida} ${item?.unidadMedicion || 'ppm'} vs CMP ${item?.cmp}; IE = ${exp.indiceExposicion})`
    );
  } else if (exp.alcanzaNivelAccion) {
    reasons.push(
      `Alcanza Nivel de Acción (IE = ${exp.indiceExposicion} ≥ 0.50; ${item?.concentracionMedida}/${item?.cmp} ${item?.unidadMedicion || 'ppm'})`
    );
  }
  if (isCarcinogen) {
    reasons.push(`Agente clasificado ${item?.carcinogenicidad} (Res. SRT 81/19 SVE)`);
  }
  if (item?.viaDermica) {
    reasons.push('Notación Vía Dérmica (Skin): reforzar protección cutánea y control biológico');
  }

  const sector = item?.sector || item?.location || 'Sector Operativo';
  const puesto = item?.puesto || 'Puesto expuesto';

  return {
    id: `capa-quimico-${Date.now()}`,
    title: `Control Químico Res. 295/03 — ${item?.name || 'Sustancia'} (${sector})`,
    description: `Desvío higiénico en ${item?.empresa || 'Establecimiento'} (${puesto}, CAS ${
      item?.casNumber || 'S/D'
    }): ${reasons.join('; ') || exp.dictamenExposicion}.`,
    origin: 'Seguridad Química & Contaminantes (Res. 295/03 & SGA 801/15)',
    sourceModule: 'chemical_safety',
    sourceId: String(item?.id || ''),
    companyName: item?.empresa || '',
    sector,
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: item?.profesionalNombre || 'Servicio de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
