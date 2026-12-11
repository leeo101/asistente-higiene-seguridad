function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getStopCardLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatStopCardLocalDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parseLocalMidday(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString('es-AR');
}

export function stopCardNeedsCapa(card: any): boolean {
  const type = String(card?.type || '').trim().toLowerCase();
  if (!type) return false;
  return type !== 'acto seguro';
}

export function filterStopCardsByCompany<
  T extends { companyId?: string; companyName?: string }
>(cards: T[], activeCompany?: { id?: string; name?: string } | null): T[] {
  const list = Array.isArray(cards) ? cards : [];
  if (!activeCompany?.id) return list;
  const targetId = String(activeCompany.id).trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((c) => {
    if (!c) return false;
    if (c.companyId) return String(c.companyId) === targetId;
    const cn = String(c.companyName || '').trim().toLowerCase();
    return !cn || (targetName ? cn.includes(targetName) : true);
  });
}

export function buildStopCardCapaPayload(
  card: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const type = String(card?.type || 'Observación STOP');
  const isNearMiss = type.toLowerCase().includes('casi accidente');
  const isUnsafeAct = type.toLowerCase().includes('acto inseguro');
  const plazoDias = isNearMiss ? 3 : isUnsafeAct ? 7 : 10;
  const due = new Date(referenceDate.getTime() + plazoDias * 24 * 60 * 60 * 1000);
  const dueIso = getStopCardLocalTodayIso(due);

  const actionText = card?.actionTaken || card?.action || '';
  const observerText = card?.observer || card?.reportedBy || 'Observador STOP';

  return {
    id: `capa-stop-${Date.now()}`,
    title: `Tarjeta STOP (${type}) — ${card?.location || 'Sector'}`,
    description: `Hallazgo reportado el ${formatStopCardLocalDate(card?.date)} por ${observerText} en ${
      card?.location || 'Planta'
    }: ${card?.description || 'Sin descripción'}.${
      actionText ? ` Acción inmediata tomada: ${actionText}.` : ''
    }`,
    origin: 'Tarjetas STOP (Observaciones Preventivas)',
    sourceModule: 'stop_cards',
    sourceId: String(card?.id || ''),
    companyName: card?.companyName || companyName || '',
    sector: card?.location || 'Sector Operativo',
    priority: isNearMiss ? 'alta' : 'media',
    severity: isNearMiss ? 'critica' : isUnsafeAct ? 'mayor' : 'menor',
    status: 'abierta',
    responsible: observerText,
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
