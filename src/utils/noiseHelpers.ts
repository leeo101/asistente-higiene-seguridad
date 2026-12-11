function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getNoiseLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatNoiseLocalDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parseLocalMidday(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString('es-AR');
}

export function getEffectiveNoiseLevel(item: any): number {
  const lex8h = parseFloat(item?.levels?.lex8h);
  if (!Number.isNaN(lex8h) && lex8h > 0) return lex8h;
  const lavg = parseFloat(item?.levels?.lavg ?? item?.levels?.laeq ?? 0);
  return Number.isNaN(lavg) ? 0 : lavg;
}

export function isNoiseProtocolInvalid(item: any): boolean {
  const dict = String(item?.dictamen || item?.evalMetrics?.dictamenGeneral || '').toUpperCase();
  return (
    dict.includes('INVÁLIDA') ||
    dict.includes('INVALIDA') ||
    Boolean(item?.evalMetrics?.calibracionLaboratorioVencida) ||
    Boolean(item?.evalMetrics?.derivaCalibracionInSituExcedida) ||
    Boolean(item?.evalMetrics?.ruidoFondoInvalido)
  );
}

export function isNoiseProtocolCritical(item: any): boolean {
  return getEffectiveNoiseLevel(item) > 85 || Boolean(item?.evalMetrics?.limiteExcedido);
}

export function countUniqueExposedWorkers(measurements: any[]): number {
  const keys = new Set<string>();
  (Array.isArray(measurements) ? measurements : []).forEach((m) => {
    if (!m) return;
    const rawKey =
      m.workerId ||
      m.trabajadorCuil ||
      m.workerName ||
      m.trabajadorNombre ||
      '';
    const normalized = String(rawKey).trim().toLowerCase();
    if (normalized) keys.add(normalized);
  });
  return keys.size;
}

export function filterNoiseByCompany<T extends { companyId?: string; empresa?: string; razonSocial?: string }>(
  measurements: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(measurements) ? measurements : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((m) => {
    if (!m) return false;
    if (targetId && m.companyId) return String(m.companyId) === targetId;
    const comp = String(m.empresa || m.razonSocial || '').trim().toLowerCase();
    return !comp || (targetName ? comp.includes(targetName) : true);
  });
}

export function buildNoiseCapaPayload(item: any, referenceDate: Date = new Date()) {
  const level = getEffectiveNoiseLevel(item);
  const invalid = isNoiseProtocolInvalid(item);
  const critical = isNoiseProtocolCritical(item);
  const due = new Date(referenceDate.getTime() + (critical ? 15 : 20) * 24 * 60 * 60 * 1000);
  const dueIso = getNoiseLocalTodayIso(due);

  const reasons: string[] = [];
  if (critical) {
    reasons.push(
      `Supera LMPE Res. SRT 85/12 / Res. 295/03 (LEX,8h = ${level} dBA > 85 dBA; Dosis ${item?.levels?.dose ?? item?.evalMetrics?.dosisDiariaPercent ?? '-'}%)`
    );
  }
  if (item?.evalMetrics?.calibracionLaboratorioVencida) {
    reasons.push('Calibración de laboratorio del sonómetro/dosímetro vencida (> 12 meses)');
  }
  if (item?.evalMetrics?.derivaCalibracionInSituExcedida) {
    reasons.push('Deriva de calibración in-situ excedida (> ±1.0 dB)');
  }
  if (item?.evalMetrics?.ruidoFondoInvalido) {
    reasons.push('Diferencia respecto al ruido de fondo insuficiente (< 3 dB)');
  }
  if (invalid && reasons.length === 0) {
    reasons.push('Protocolo de ruido observado / inválido según Res. SRT 85/12');
  }

  const sector = item?.sector || item?.location || 'Sector Operativo';
  const puesto = item?.puestoTrabajo || item?.task || item?.tarea || 'Puesto de trabajo';

  return {
    id: `capa-ruido-${Date.now()}`,
    title: `Control de Ruido Res. SRT 85/12 (${level} dBA) — ${sector} / ${puesto}`,
    description: `Desvío acústico en ${item?.empresa || item?.razonSocial || 'Establecimiento'} (${puesto}, trabajador: ${
      item?.workerName || item?.trabajadorNombre || 'S/D'
    }): ${reasons.join('; ')}. Implementar controles de ingeniería, señalización y Programa de Conservación Auditiva.`,
    origin: 'Evaluación de Ruido (Res. SRT 85/12)',
    sourceModule: 'noise_assessment',
    sourceId: String(item?.id || ''),
    companyName: item?.empresa || item?.razonSocial || '',
    sector,
    priority: critical ? 'alta' : 'media',
    severity: critical ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: item?.technician || 'Servicio de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
