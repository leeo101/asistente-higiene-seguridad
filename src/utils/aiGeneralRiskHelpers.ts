export type GeneralRiskLevel = 'BAJO' | 'MEDIO' | 'ALTO' | 'CRÍTICO';

export function computeGeneralRiskLevel(analysis?: any, findingsCount?: number): GeneralRiskLevel {
  const detections: any[] = Array.isArray(analysis?.detections) ? analysis.detections : [];
  const count = typeof findingsCount === 'number' ? findingsCount : detections.length;

  const explicit = String(analysis?.riskLevel || analysis?.risk_level || '').trim().toUpperCase();
  if (explicit === 'CRÍTICO' || explicit === 'CRITICO' || explicit === 'CRITICAL') return 'CRÍTICO';
  if (explicit === 'ALTO' || explicit === 'HIGH') return 'ALTO';
  if (explicit === 'MEDIO' || explicit === 'MODERADO' || explicit === 'MEDIUM') return 'MEDIO';

  const hasCriticalDet = detections.some((d) => {
    const sev = String(d?.severity || d?.risk || d?.level || d?.label || '').toLowerCase();
    return (
      sev.includes('crític') ||
      sev.includes('critic') ||
      sev.includes('inminente') ||
      sev.includes('eléctric') ||
      sev.includes('electric') ||
      sev.includes('incendio') ||
      sev.includes('caída') ||
      sev.includes('caida')
    );
  });

  if (count === 0) return 'BAJO';
  if (hasCriticalDet || count >= 4) return 'CRÍTICO';
  if (count >= 2) return 'ALTO';
  return 'MEDIO';
}

export function filterGeneralRiskHistoryByCompany<
  T extends { companyId?: string; company?: string }
>(items: T[], activeCompany?: { id?: string; name?: string } | null): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((item) => {
    if (!item) return false;
    if (targetId && item.companyId) return String(item.companyId) === targetId;
    const comp = String(item.company || '').trim().toLowerCase();
    if (!comp || comp === 'empresa local') return true;
    return targetName ? comp.includes(targetName) : true;
  });
}

export function buildGeneralRiskCapaPayload(item: any, referenceDate: Date = new Date()) {
  const level = item.riskLevel || computeGeneralRiskLevel(item.analysis, item.findingsCount);
  const isUrgent = level === 'CRÍTICO' || level === 'ALTO';
  const due = new Date(referenceDate.getTime() + (isUrgent ? 3 : 10) * 24 * 60 * 60 * 1000);
  const dueIso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;

  const detections: any[] = Array.isArray(item.analysis?.detections) ? item.analysis.detections : [];
  const findingsSummary = detections
    .slice(0, 5)
    .map((d: any) => d?.label || d?.hazard || d?.description || d?.title || 'Condición insegura')
    .join('; ');

  return {
    id: `CAPA-${String(Date.now()).slice(-6)}`,
    title: `Desvío en Inspección Ocular (${level}) — ${item.location || item.company || 'Área inspeccionada'}`,
    description: `Relevamiento ocular de entorno (${item.findingsCount || detections.length} hallazgo/s, nivel ${level}): ${
      findingsSummary || item.analysis?.summary || 'Condiciones inseguras detectadas en relevamiento fotográfico.'
    }`,
    origin: 'Inspección Ocular en Campo (ISO 31000 / Ley 19.587)',
    source: 'inspection',
    sourceModule: 'ai_general_risks',
    sourceId: String(item.id || ''),
    companyName: item.company || '',
    sector: item.location || 'Área General',
    priority: isUrgent ? 'alta' : 'media',
    severity: level === 'CRÍTICO' ? 'critica' : isUrgent ? 'mayor' : 'menor',
    status: 'abierta',
    responsible: '',
    observations: 'Origen: Inspección ocular en campo.',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
