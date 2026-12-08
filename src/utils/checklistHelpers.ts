export interface ChecklistItemLike {
  code?: string;
  text?: string;
  status?: string | null;
  observation?: string;
  obs?: string;
  [key: string]: any;
}

export interface ChecklistSectionLike {
  id: string;
  title: string;
  items?: ChecklistItemLike[];
  [key: string]: any;
}

export interface ChecklistKpiSummary {
  total: number;
  aprobados: number;
  conDesvios: number;
  promedioConformidad: number;
}

export function isItemFail(item: ChecklistItemLike): boolean {
  const s = String(item?.status || '').toUpperCase();
  const v = String(item?.value || item?.estado || '').toUpperCase();
  return s === 'FAIL' || s === 'NC' || v === 'NO';
}

export function isItemOk(item: ChecklistItemLike): boolean {
  const s = String(item?.status || '').toUpperCase();
  const v = String(item?.value || item?.estado || '').toUpperCase();
  return s === 'OK' || s === 'CUMPLE' || v === 'SI';
}

export function isItemAnswered(item: ChecklistItemLike): boolean {
  const s = String(item?.status || '').toUpperCase();
  return ['OK', 'CUMPLE', 'FAIL', 'NC', 'NA'].includes(s);
}

/**
 * Marca como 'OK' únicamente los ítems pendientes (sin respuesta) de una sección,
 * preservando los ítems ya marcados como OK, FAIL/NC o NA.
 */
export function markPendingItemsOkInSection<T extends ChecklistSectionLike>(
  sections: T[],
  sectionId: string
): { sections: T[]; updatedCount: number } {
  let updatedCount = 0;
  const next = sections.map((sec) => {
    if (sec.id !== sectionId) return sec;
    const nextItems = (sec.items || []).map((it) => {
      if (isItemAnswered(it)) return it;
      updatedCount += 1;
      return { ...it, status: 'OK' };
    });
    return { ...sec, items: nextItems };
  });
  return { sections: next, updatedCount };
}

/**
 * Clona las secciones de un checklist reiniciando estados y observaciones
 * (tanto `observation` como `obs` para compatibilidad retroactiva).
 */
export function resetClonedChecklistSections<T extends ChecklistSectionLike>(
  sections: T[] = []
): T[] {
  return (Array.isArray(sections) ? sections : []).map((sec) => ({
    ...sec,
    items: (sec.items || []).map((it) => ({
      ...it,
      status: null,
      observation: '',
      obs: '',
    })),
  }));
}

/**
 * Calcula KPIs consolidados del historial de checklists.
 */
export function computeChecklistHistoryKpis(
  history: any[] = [],
  resolveDetail?: (item: any) => any
): ChecklistKpiSummary {
  if (!Array.isArray(history) || history.length === 0) {
    return { total: 0, aprobados: 0, conDesvios: 0, promedioConformidad: 0 };
  }

  let aprobados = 0;
  let conDesvios = 0;
  let sumPct = 0;

  for (const item of history) {
    const parsed = resolveDetail ? resolveDetail(item) : item;
    const sections = Array.isArray(parsed?.activeSections) ? parsed.activeSections : [];
    const allItems: ChecklistItemLike[] = sections.flatMap((s: any) => s?.items || []);
    const fails = allItems.filter(isItemFail).length;
    const oks = allItems.filter(isItemOk).length;
    const nas = allItems.filter((it) => String(it?.status || '').toUpperCase() === 'NA').length;
    const eligible = Math.max(0, allItems.length - nas);
    const pct = eligible > 0 ? Math.round((oks / eligible) * 100) : allItems.length > 0 ? 100 : 0;

    sumPct += pct;
    if (fails > 0) {
      conDesvios += 1;
    } else {
      aprobados += 1;
    }
  }

  return {
    total: history.length,
    aprobados,
    conDesvios,
    promedioConformidad: Math.round(sumPct / history.length),
  };
}

export function countChecklistNcItems(sections: ChecklistSectionLike[] = []): number {
  return (Array.isArray(sections) ? sections : []).reduce((acc, sec) => {
    const fails = (sec.items || []).filter(isItemFail).length;
    return acc + fails;
  }, 0);
}

/**
 * Construye registros CAPA (`ehs_capa_db`) a partir de los ítems No Conformes (`FAIL`/`NC`)
 * o del Plan de Acción interno de un checklist, evitando duplicados contra CAPAs existentes.
 */
export function buildChecklistCapaPayloads(params: {
  checklistId: string;
  checklistTitle: string;
  empresa: string;
  sectorOrEquipo: string;
  responsible?: string;
  sections: ChecklistSectionLike[];
  actionPlan?: any[];
  existingCapas?: any[];
}): { payloads: Record<string, any>[]; skippedCount: number } {
  const {
    checklistId,
    checklistTitle,
    empresa,
    sectorOrEquipo,
    responsible,
    sections,
    actionPlan = [],
    existingCapas = [],
  } = params;

  const existingKeys = new Set(
    (Array.isArray(existingCapas) ? existingCapas : []).map((c) =>
      `${String(c?.title || '').toLowerCase().trim()}|${String(c?.company || '').toLowerCase().trim()}`
    )
  );

  const now = new Date();
  const defaultDue = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const payloads: Record<string, any>[] = [];
  let skippedCount = 0;

  const candidates: Array<{ title: string; description: string; responsible: string; dueDate: string; priority: string }> = [];

  // 1. Ítems FAIL/NC de las secciones
  (Array.isArray(sections) ? sections : []).forEach((sec) => {
    (sec.items || []).forEach((it) => {
      if (!isItemFail(it)) return;
      const itemText = String(it.text || 'Punto No Conforme').trim();
      const obsText = String(it.observation || it.obs || '').trim();
      candidates.push({
        title: `NC Checklist (${sec.title || checklistTitle}): ${itemText.slice(0, 90)}`,
        description: `Desvío detectado en "${checklistTitle}" (${sectorOrEquipo || 'General'}). Ítem: ${itemText}.${obsText ? ` Observación: ${obsText}` : ''}`,
        responsible: responsible || 'Responsable de Sector',
        dueDate: defaultDue,
        priority: 'high',
      });
    });
  });

  // 2. Si no hubo ítems FAIL pero sí acciones en actionPlan, escalar actionPlan
  if (candidates.length === 0 && Array.isArray(actionPlan) && actionPlan.length > 0) {
    actionPlan.forEach((act) => {
      if (!act?.action) return;
      const prioRaw = String(act.priority || 'medio').toLowerCase();
      const priority = prioRaw === 'alto' || prioRaw === 'high' ? 'high' : prioRaw === 'bajo' || prioRaw === 'low' ? 'low' : 'medium';
      candidates.push({
        title: `Acción Checklist (${checklistTitle}): ${String(act.action).slice(0, 90)}`,
        description: `${act.action} — Origen: ${checklistTitle} (${sectorOrEquipo || 'General'}).`,
        responsible: act.responsible || responsible || 'Responsable de Sector',
        dueDate: act.dueDate || defaultDue,
        priority,
      });
    });
  }

  candidates.forEach((cand, idx) => {
    const key = `${cand.title.toLowerCase().trim()}|${String(empresa || 'Empresa').toLowerCase().trim()}`;
    if (existingKeys.has(key)) {
      skippedCount += 1;
      return;
    }
    existingKeys.add(key);
    payloads.push({
      id: `CAPA-CHK-${checklistId || Date.now()}-${idx + 1}-${Date.now()}`,
      title: cand.title,
      description: cand.description,
      source: `Checklist: ${checklistTitle || 'Inspección Técnica'}`,
      capaType: 'corrective',
      priority: cand.priority,
      status: 'open',
      company: empresa || 'Empresa',
      sector: sectorOrEquipo || 'General',
      responsible: cand.responsible,
      dueDate: cand.dueDate,
      normativeRef: 'Ley 19.587 / Dec. 351/79 — Inspección de Campo',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });

  return { payloads, skippedCount };
}
