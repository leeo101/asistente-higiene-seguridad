export function isEvacuationMap(mapItem: any): boolean {
  return (
    Array.isArray(mapItem?.elements) &&
    mapItem.elements.some(
      (el: any) => el?.type === 'arrow' || (el?.type === 'icon' && el?.iconId === 'YOU_ARE_HERE')
    )
  );
}

export function filterRiskMapsByCompany(
  records: any[],
  activeCompany?: { id?: string; name?: string } | null
): any[] {
  const list = Array.isArray(records) ? records : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((item) => {
    if (!item) return false;
    if (targetId && item.companyId) return String(item.companyId) === targetId;
    const comp = String(item.empresa || item.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function summarizeRiskMaps(records: any[]) {
  const list = Array.isArray(records) ? records : [];
  const total = list.length;
  const sectors = new Set(list.map((h) => String(h?.sector || 'General').trim() || 'General')).size;
  const elements = list.reduce(
    (acc, h) => acc + (Array.isArray(h?.elements) ? h.elements.length : 0),
    0
  );
  const evacuation = list.filter((h) => isEvacuationMap(h)).length;

  return { total, sectors, elements, evacuation };
}

export function buildRiskMapDuplicate(mapItem: any, todayIso: string) {
  return {
    ...mapItem,
    id: `map_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    sector: `${mapItem?.sector || 'Sector'} (Copia)`,
    fecha: todayIso,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function buildRiskMapCsvRows(records: any[]) {
  return (Array.isArray(records) ? records : []).map((m) => {
    const els = Array.isArray(m?.elements) ? m.elements : [];
    const isoCount = els.filter((e: any) => e?.type === 'icon').length;
    return {
      empresa: m?.empresa || '',
      sector: m?.sector || 'General',
      tipo: isEvacuationMap(m) ? 'Plano de Evacuación' : 'Mapa de Riesgos',
      fecha: m?.fecha || (m?.createdAt ? String(m.createdAt).slice(0, 10) : ''),
      elementosTotales: els.length,
      senaleticasIso: isoCount,
    };
  });
}
