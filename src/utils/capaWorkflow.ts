import toast from 'react-hot-toast';

export interface CAPAItem {
  id: string;
  title: string;
  description: string;
  sourceModule: 'extingushers' | 'checklists' | 'risk_matrix' | 'accidents' | 'audits' | 'manual';
  severity: 'Baja' | 'Media' | 'Alta' | 'Crítica';
  location: string;
  assignedTo: string;
  dueDate: string;
  status: 'Pendiente' | 'En Proceso' | 'Verificado' | 'Cerrado' | string;
  createdAt: string;
  preventiveAction?: string;
  correctiveAction?: string;
  evidencePhoto?: string;
  // Campos estandarizados compatibles con CAPAManager y CAPAPdf
  capaType?: string;
  source?: string;
  priority?: 'critical' | 'high' | 'medium' | 'low';
  responsible?: string;
  originDate?: string;
  relatedProcess?: string;
  problemStatement?: string;
  actions?: any[];
}

export const CAPA_STATUS_ES: Record<string, string> = {
  draft: 'BORRADOR',
  open: 'ABIERTA',
  analysis: 'EN ANÁLISIS',
  in_progress: 'EN PROGRESO',
  review: 'EN REVISIÓN',
  completed: 'COMPLETADA',
  closed: 'CERRADA'
};

export const CAPA_SOURCE_ES: Record<string, string> = {
  audit: 'Auditoría',
  audits: 'Auditoría',
  incident: 'Incidente / Accidente',
  accidents: 'Incidente / Accidente',
  complaint: 'Queja / Reclamo',
  observation: 'Observación',
  inspection: 'Inspección',
  checklists: 'Checklist / Inspección',
  extingushers: 'Control de Extintores',
  risk_matrix: 'Matriz de Riesgos',
  management: 'Revisión por la Dirección',
  indicator: 'Indicadores EHS',
  manual: 'Registro Manual',
  other: 'Otro'
};

export const CAPA_PRIORITY_ES: Record<string, string> = {
  critical: 'CRÍTICA',
  high: 'ALTA',
  medium: 'MEDIA',
  low: 'BAJA'
};

/**
 * Normaliza cualquier registro CAPA (formato legacy en español o formato estándar CAPAManager)
 * para evitar registros invisibles o campos vacíos.
 */
export function normalizeCapaRecord(raw: any): any {
  if (!raw || typeof raw !== 'object') return raw;

  const statusMap: Record<string, string> = {
    pendiente: 'open',
    abierta: 'open',
    'en proceso': 'in_progress',
    'en progreso': 'in_progress',
    'en análisis': 'analysis',
    verificado: 'completed',
    completada: 'completed',
    cerrado: 'closed',
    cerrada: 'closed'
  };

  const priorityMap: Record<string, 'critical' | 'high' | 'medium' | 'low'> = {
    crítica: 'critical',
    critica: 'critical',
    critical: 'critical',
    alta: 'high',
    high: 'high',
    media: 'medium',
    medium: 'medium',
    baja: 'low',
    low: 'low'
  };

  const sourceMap: Record<string, string> = {
    audits: 'audit',
    accidents: 'incident',
    checklists: 'inspection',
    extingushers: 'inspection',
    risk_matrix: 'observation',
    manual: 'other'
  };

  const rawStatus = String(raw.status || 'open').trim().toLowerCase();
  const normalizedStatus = statusMap[rawStatus] || (CAPA_STATUS_ES[rawStatus] ? rawStatus : 'open');

  const rawPriority = String(raw.priority || raw.severity || 'medium').trim().toLowerCase();
  const normalizedPriority = priorityMap[rawPriority] || 'medium';

  const rawSource = String(raw.source || raw.sourceModule || 'other').trim().toLowerCase();
  const normalizedSource = sourceMap[rawSource] || rawSource;

  const combinedActions: any[] = [];
  if (Array.isArray(raw.actions)) combinedActions.push(...raw.actions);
  if (Array.isArray(raw.correctiveActions)) {
    for (const ca of raw.correctiveActions) {
      if (!ca) continue;
      const desc = typeof ca === 'string' ? ca : ca.description;
      if (desc && !combinedActions.some((a) => a.description === desc)) {
        combinedActions.push(
          typeof ca === 'string'
            ? { id: `act_${combinedActions.length}`, description: ca, status: 'pending' }
            : { ...ca, status: ca.status || (ca.completed ? 'completed' : 'pending') }
        );
      }
    }
  }
  if (combinedActions.length === 0 && raw.correctiveAction) {
    combinedActions.push({
      id: `act_legacy_${raw.id || 1}`,
      description: raw.correctiveAction,
      responsible: raw.responsible || raw.assignedTo || '',
      dueDate: raw.dueDate || '',
      status: normalizedStatus === 'closed' || normalizedStatus === 'completed' ? 'completed' : 'pending'
    });
  }

  return {
    ...raw,
    id: raw.id || `CAPA-${Date.now()}`,
    title: raw.title || raw.problemStatement || 'Acción Correctiva / Preventiva',
    description: raw.description || raw.problemStatement || '',
    status: normalizedStatus,
    priority: normalizedPriority,
    source: normalizedSource,
    capaType: raw.capaType || 'corrective',
    responsible: raw.responsible || raw.assignedTo || '',
    originDate: raw.originDate || (raw.createdAt ? String(raw.createdAt).split('T')[0] : new Date().toISOString().split('T')[0]),
    relatedProcess: raw.relatedProcess || raw.location || '',
    actions: combinedActions
  };
}

/**
 * Determina si una CAPA está vencida respecto a la fecha de referencia.
 */
export function isCapaOverdue(
  capa: { dueDate?: string; status?: string },
  referenceDate: Date = new Date()
): { overdue: boolean; daysOverdue: number } {
  if (!capa?.dueDate) return { overdue: false, daysOverdue: 0 };
  const st = String(capa.status || '').toLowerCase();
  if (st === 'closed' || st === 'completed' || st === 'cerrado' || st === 'cerrada') {
    return { overdue: false, daysOverdue: 0 };
  }

  const due = new Date(`${String(capa.dueDate).split('T')[0]}T23:59:59`);
  if (Number.isNaN(due.getTime())) return { overdue: false, daysOverdue: 0 };

  const diffMs = referenceDate.getTime() - due.getTime();
  if (diffMs <= 0) return { overdue: false, daysOverdue: 0 };

  return {
    overdue: true,
    daysOverdue: Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
  };
}

/**
 * Crea una Acción Correctiva/Preventiva (CAPA) a partir de un hallazgo o falla en una inspección
 */
export function createCAPAFromFinding(params: {
  title: string;
  description: string;
  sourceModule: CAPAItem['sourceModule'];
  severity?: CAPAItem['severity'];
  location?: string;
  assignedTo?: string;
  dueDateDays?: number;
  preventiveAction?: string;
  correctiveAction?: string;
  evidencePhoto?: string;
}): CAPAItem {
  const {
    title,
    description,
    sourceModule,
    severity = 'Alta',
    location = 'Planta Principal',
    assignedTo = 'Responsable de Seguridad',
    dueDateDays = 15,
    preventiveAction,
    correctiveAction,
    evidencePhoto
  } = params;

  const nowIso = new Date().toISOString();
  const dueDate = new Date(Date.now() + dueDateDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const priorityMap: Record<CAPAItem['severity'], 'critical' | 'high' | 'medium' | 'low'> = {
    Crítica: 'critical',
    Alta: 'high',
    Media: 'medium',
    Baja: 'low'
  };

  const sourceMap: Record<CAPAItem['sourceModule'], string> = {
    extingushers: 'inspection',
    checklists: 'inspection',
    risk_matrix: 'observation',
    accidents: 'incident',
    audits: 'audit',
    manual: 'other'
  };

  const corrText = correctiveAction || 'Reemplazar o reparar inmediatamente el equipo o condición no conforme.';
  const prevText = preventiveAction || 'Revisar procedimiento operativo y capacitar al personal del área.';

  const newCAPA: CAPAItem = {
    id: `CAPA-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`,
    title,
    description,
    sourceModule,
    severity,
    location,
    assignedTo,
    dueDate,
    status: 'Pendiente',
    createdAt: nowIso,
    preventiveAction: prevText,
    correctiveAction: corrText,
    evidencePhoto,
    capaType: 'corrective',
    source: sourceMap[sourceModule] || 'inspection',
    priority: priorityMap[severity] || 'high',
    responsible: assignedTo,
    originDate: nowIso.split('T')[0],
    relatedProcess: location,
    problemStatement: description,
    actions: [
      {
        id: `ACT-${Date.now()}`,
        description: corrText,
        responsible: assignedTo,
        dueDate,
        status: 'pending'
      }
    ]
  };

  try {
    const existingStr = localStorage.getItem('ehs_capa_db') || '[]';
    const existing: any[] = JSON.parse(existingStr);
    const updated = [newCAPA, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    toast.success(`Acción Correctiva ${newCAPA.id} generada automáticamente`);
  } catch (err) {
    console.error('[CAPA WORKFLOW] Error guardando CAPA:', err);
  }

  return newCAPA;
}

/**
 * Obtiene todas las CAPAs pendientes de resolución
 */
export function getPendingCAPAs(): CAPAItem[] {
  try {
    const existingStr = localStorage.getItem('ehs_capa_db') || '[]';
    const existing: any[] = JSON.parse(existingStr);
    return existing
      .map(normalizeCapaRecord)
      .filter((c) => ['open', 'analysis', 'in_progress', 'review', 'draft'].includes(c.status));
  } catch {
    return [];
  }
}
