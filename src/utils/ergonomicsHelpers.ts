export type ErgonomicsRiskTier = 'nivel3' | 'nivel2' | 'nivel1';

export interface ErgonomicsKpiSummary {
  total: number;
  nivel3: number;
  nivel2: number;
  nivel1: number;
}

export function getErgonomicsRiskTier(item: any): ErgonomicsRiskTier {
  const risk = String(item?.nivelRiesgoGlobal || item?.riesgo || '').toLowerCase();
  if (risk.includes('nivel 3') || risk.includes('no aceptable') || risk === 'alto') {
    return 'nivel3';
  }
  if (risk.includes('nivel 2') || risk.includes('moderado') || risk === 'medio') {
    return 'nivel2';
  }
  return 'nivel1';
}

export function computeErgonomicsKpis(history: any[] = []): ErgonomicsKpiSummary {
  const list = Array.isArray(history) ? history : [];
  let nivel3 = 0;
  let nivel2 = 0;
  let nivel1 = 0;

  for (const item of list) {
    const tier = getErgonomicsRiskTier(item);
    if (tier === 'nivel3') nivel3 += 1;
    else if (tier === 'nivel2') nivel2 += 1;
    else nivel1 += 1;
  }

  return {
    total: list.length,
    nivel3,
    nivel2,
    nivel1,
  };
}

export function cloneErgonomicsForNewPosition<T extends Record<string, any>>(
  study: T,
  todayIso: string = new Date().toISOString().slice(0, 10)
): Record<string, any> {
  return {
    ...study,
    id: undefined,
    fechaEvaluacion: todayIso,
    puesto: study.puesto ? `${study.puesto} (Nuevo Puesto)` : '',
    planilla1: study.planilla1 ? { ...study.planilla1 } : {},
    calculoLevantamiento: study.calculoLevantamiento ? { ...study.calculoLevantamiento } : undefined,
    medidasAccion: [],
    conclusiones: '',
    recomendaciones: '',
    operatorSignature: '',
    supervisorSignature: '',
    createdAt: undefined,
    updatedAt: undefined,
  };
}

export function buildErgonomicsCapaPayloads(
  study: any,
  existingCapas: any[] = []
): { payloads: Record<string, any>[]; skippedCount: number } {
  const existingKeys = new Set(
    (Array.isArray(existingCapas) ? existingCapas : []).map((c) =>
      `${String(c?.title || '').toLowerCase().trim()}|${String(c?.company || '').toLowerCase().trim()}`
    )
  );

  const tier = getErgonomicsRiskTier(study);
  const empresa = study?.empresa || 'Empresa';
  const puesto = study?.puesto || 'Puesto de Trabajo';
  const sector = study?.sector || 'General';
  const now = new Date();
  const defaultDue = new Date(
    now.getTime() + (tier === 'nivel3' ? 15 : 30) * 24 * 60 * 60 * 1000
  )
    .toISOString()
    .slice(0, 10);

  const candidates: Array<{
    title: string;
    description: string;
    responsible: string;
    priority: 'high' | 'medium';
    dueDate: string;
  }> = [];

  const medidas = Array.isArray(study?.medidasAccion) ? study.medidasAccion : [];
  if (medidas.length > 0) {
    medidas.forEach((med: any) => {
      const text = String(med?.medidaPropuesta || '').trim();
      if (!text) return;
      candidates.push({
        title: `Ergonomía (${puesto}): ${String(med?.factorRiesgo || 'Medida Planilla 3').slice(0, 65)}`,
        description: `${text} (Tipo: ${med?.tipoMedida || 'Ingeniería / Org.'} · Plazo ref: ${med?.plazo || '30 días'} · Sector: ${sector}).`,
        responsible: med?.responsable || 'Servicio HyS / Operaciones',
        priority: tier === 'nivel3' ? 'high' : 'medium',
        dueDate: defaultDue,
      });
    });
  } else if (tier === 'nivel3' || tier === 'nivel2') {
    const riskLabel = study?.nivelRiesgoGlobal || (tier === 'nivel3' ? 'Nivel 3 (No Aceptable)' : 'Nivel 2 (Moderado)');
    candidates.push({
      title: `Adecuación Ergonómica Res. 886/15 — ${puesto}`,
      description: `Puesto "${puesto}" (${sector}) evaluado con ${riskLabel}. Implementar controles de ingeniería, rotación/pausas activas y seguimiento según Planilla 3 de la Res. SRT 886/15.`,
      responsible: study?.profesionalNombre || 'Servicio HyS / Operaciones',
      priority: tier === 'nivel3' ? 'high' : 'medium',
      dueDate: defaultDue,
    });
  }

  const payloads: Record<string, any>[] = [];
  let skippedCount = 0;

  candidates.forEach((cand, idx) => {
    const key = `${cand.title.toLowerCase().trim()}|${empresa.toLowerCase().trim()}`;
    if (existingKeys.has(key)) {
      skippedCount += 1;
      return;
    }
    existingKeys.add(key);
    payloads.push({
      id: `CAPA-ERGO-${study?.id || Date.now()}-${idx + 1}-${Date.now()}`,
      title: cand.title,
      description: cand.description,
      source: 'Protocolo de Ergonomía (Res. SRT 886/15)',
      capaType: 'corrective',
      priority: cand.priority,
      status: 'open',
      company: empresa,
      sector: `${sector} — ${puesto}`,
      responsible: cand.responsible,
      dueDate: cand.dueDate,
      normativeRef: 'Res. SRT 886/15 — Planillas 1, 2 y 3',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });

  return { payloads, skippedCount };
}
