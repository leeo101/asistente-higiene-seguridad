export interface HeatPoint {
  id: string;
  x: number;
  y: number;
  severity: 'baja' | 'media' | 'alta';
  description: string;
}

export interface HeatmapData {
  id: string;
  companyId?: string;
  companyName?: string;
  title: string;
  image: string;
  points: HeatPoint[];
  createdAt: string;
  updatedAt?: string;
}

export interface HeatPointsSummary {
  total: number;
  alta: number;
  media: number;
  baja: number;
}

export function filterHeatmapsByCompany(
  maps: HeatmapData[],
  activeCompany?: { id?: string; name?: string } | null
): HeatmapData[] {
  const list = Array.isArray(maps) ? maps : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((m) => {
    if (targetId && m.companyId) return String(m.companyId) === targetId;
    const comp = String(m.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function summarizeHeatPoints(points: HeatPoint[]): HeatPointsSummary {
  const list = Array.isArray(points) ? points : [];
  let alta = 0;
  let media = 0;
  let baja = 0;

  list.forEach((p) => {
    if (p?.severity === 'alta') alta++;
    else if (p?.severity === 'media') media++;
    else baja++;
  });

  return { total: list.length, alta, media, baja };
}

export function buildHeatmapCapaPayload(
  mapTitle: string,
  point: HeatPoint,
  pointIndex: number,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const isHigh = point.severity === 'alta';
  const slaDays = isHigh ? 3 : point.severity === 'media' ? 10 : 15;
  const due = new Date(referenceDate.getTime() + slaDays * 24 * 60 * 60 * 1000);

  return {
    id: `capa-hm-${Date.now()}-${pointIndex}`,
    title: `Foco #${pointIndex} (${point.severity.toUpperCase()}) — ${mapTitle || 'Mapa de Calor'}`,
    description: `Foco #${pointIndex} detectado en plano "${mapTitle || 'Mapa de Calor'}" (Coordenadas X: ${point.x.toFixed(1)}%, Y: ${point.y.toFixed(1)}%). Detalle: ${point.description || 'Sin descripción'}.`,
    origin: 'Mapa de Calor de Incidentes',
    sourceModule: 'incident_heatmap',
    sourceId: point.id,
    companyName: companyName || '',
    sector: mapTitle || 'Planta / Sector Mapeado',
    priority: isHigh ? 'alta' : point.severity === 'media' ? 'media' : 'baja',
    severity: isHigh ? 'critica' : point.severity === 'media' ? 'media' : 'baja',
    status: 'abierta',
    responsible: 'Responsable de Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

export function buildHeatmapCsvRows(mapTitle: string, points: HeatPoint[], companyName = '') {
  return (Array.isArray(points) ? points : []).map((p, idx) => ({
    numero: idx + 1,
    mapa: mapTitle || 'Mapa de Calor',
    empresa: companyName,
    severidad: p.severity === 'alta' ? 'Alta (Crítica)' : p.severity === 'media' ? 'Media (Moderada)' : 'Baja (Leve)',
    coordX: `${p.x.toFixed(1)}%`,
    coordY: `${p.y.toFixed(1)}%`,
    descripcion: p.description || '',
  }));
}
