import { calculateSiniestralityRates } from './srtProtocols';
import { getLocalTodayIso } from './dateHelper';

export interface AccidentMetricsSummary {
  total: number;
  leve: number;
  moderado: number;
  graveMortal: number;
  totalLostDays: number;
}

export function filterAccidentsByCompany(records: any[], activeCompany?: { id?: string; name?: string } | null): any[] {
  const list = Array.isArray(records) ? records : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();
  return list.filter((item) => {
    if (targetId && item?.companyId && String(item.companyId) === targetId) return true;
    const comp = String(item?.empresa || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function summarizeAccidents(records: any[]): AccidentMetricsSummary {
  const list = Array.isArray(records) ? records : [];
  let leve = 0;
  let moderado = 0;
  let graveMortal = 0;
  let totalLostDays = 0;

  list.forEach((item) => {
    const g = item?.gravedad;
    if (g === 'Leve') leve++;
    else if (g === 'Moderado') moderado++;
    else if (g === 'Grave' || g === 'Mortal') graveMortal++;
    totalLostDays += Math.max(0, Number(item?.diasIltEstimados) || 0);
  });

  return {
    total: list.length,
    leve,
    moderado,
    graveMortal,
    totalLostDays,
  };
}

export function getAccidentRootCause(accident: any): string {
  const porques = Array.isArray(accident?.porques)
    ? accident.porques.map((p: any) => String(p || '').trim()).filter(Boolean)
    : [];
  if (porques.length > 0) return porques[porques.length - 1];
  return String(accident?.causaRaizIdentificada || accident?.problemaCentral || '').trim();
}

export function buildAccidentCapaPayload(
  accident: any,
  companyName?: string,
  professionalName?: string
) {
  const now = new Date();
  const gravedad = String(accident?.gravedad || 'Leve');
  const isCritical = gravedad === 'Mortal' || gravedad === 'Grave';
  const slaDays = isCritical ? 3 : gravedad === 'Moderado' ? 10 : 15;
  const due = new Date(now.getTime() + slaDays * 24 * 60 * 60 * 1000);
  const rootCause = getAccidentRootCause(accident);

  const medidasValidas = Array.isArray(accident?.medidas)
    ? accident.medidas.filter((m: any) => String(m?.accion || '').trim())
    : [];

  const firstResponsible =
    medidasValidas.find((m: any) => String(m?.responsable || '').trim())?.responsable ||
    professionalName ||
    accident?.professionalName ||
    'Responsable de Higiene y Seguridad';

  const earliestDueDate =
    medidasValidas
      .map((m: any) => String(m?.fechaLimite || '').trim())
      .filter(Boolean)
      .sort()[0] || due.toISOString().split('T')[0];

  const correctiveActions = medidasValidas.map((m: any, idx: number) => ({
    id: `act-${Date.now()}-${idx}`,
    description: String(m.accion || '').trim(),
    hierarchy: m.jerarquia || 'ingenieria',
    responsible: String(m.responsable || firstResponsible).trim(),
    dueDate: String(m.fechaLimite || earliestDueDate).trim(),
    status: m.estado || 'pendiente',
  }));

  return {
    id: `CAPA-ACC-${Date.now()}`,
    title: `Investigación Accidente (${gravedad}): ${accident?.victimaNombre || 'Siniestro Laboral'}`,
    description: `Accidente ${gravedad} ocurrido el ${accident?.fecha || getLocalTodayIso()} en ${accident?.ubicacion || 'Establecimiento'}.${accident?.lesion ? ` Lesión: ${accident.lesion}.` : ''}${rootCause ? ` Causa raíz: ${rootCause}.` : ''}`,
    companyName: companyName || accident?.empresa || '',
    sector: accident?.ubicacion || 'Planta / Establecimiento',
    origin: 'Investigación de Accidentes (Res. SRT 475/06)',
    sourceModule: 'accident_investigation',
    sourceId: String(accident?.id || ''),
    capaType: 'corrective',
    source: 'incident',
    priority: isCritical ? 'alta' : gravedad === 'Moderado' ? 'media' : 'baja',
    severity: isCritical ? 'critica' : gravedad === 'Moderado' ? 'media' : 'baja',
    originDate: getLocalTodayIso(),
    dueDate: earliestDueDate,
    responsible: firstResponsible,
    team: [],
    relatedProcess: 'Seguridad Industrial',
    problemStatement: String(accident?.descripcionHecho || accident?.problemaCentral || '').trim(),
    rootCauseMethod: '5why',
    rootCauseAnalysis: rootCause,
    immediateActions: [],
    correctiveActions,
    controlType: medidasValidas[0]?.jerarquia || 'ingenieria',
    effectivenessCriteria: 'Verificación de implementación y no recurrencia del evento en auditoría de seguimiento.',
    status: 'abierta',
    createdAt: now.toISOString(),
    openedAt: now.toISOString(),
    completedAt: '',
    closedAt: '',
    observations: accident?.numeroSiniestro ? `N° Siniestro ART: ${accident.numeroSiniestro}` : '',
  };
}

export function buildAccidentCsvRows(records: any[]) {
  return (Array.isArray(records) ? records : []).map((i) => {
    const hht = Number(i.hhtTotal) || 100000;
    const ilt = Number(i.diasIltEstimados) || 0;
    const dot = Number(i.dotacionExpuesta) || 25;
    const accCount = i.gravedad === 'Leve' && ilt === 0 ? 0 : 1;
    const rates = calculateSiniestralityRates(accCount, ilt, hht, dot);

    return {
      fecha: i.fecha || i.date || '',
      empresa: i.empresa || '',
      cuit: i.cuitEmpresa || '',
      tipo:
        i.tipoAccidente === 'in_itinere'
          ? 'In Itinere'
          : i.tipoAccidente === 'incidente_sin_lesion'
          ? 'Incidente Sin Lesión'
          : 'Accidente de Trabajo',
      victima: i.victimaNombre || '',
      dni: i.victimaDni || '',
      puesto: i.victimaPuesto || '',
      aptoMedico: i.aptoMedicoVigente !== false ? 'Sí' : 'No',
      capacitado: i.capacitadoEnRiesgo !== false ? 'Sí' : 'No',
      sector: i.ubicacion || '',
      gravedad: i.gravedad || 'Leve',
      art: i.artNombre || '',
      siniestro: i.numeroSiniestro || '',
      formaAccidente: i.formaAccidente || i.mecanismoAccidente || '',
      agenteMaterial: i.agenteMaterial || '',
      lesion: i.lesion || '',
      zonaAnatomica: i.parteCuerpoEspecifica || i.parteCuerpo || '',
      diasIlt: ilt,
      indiceFrecuencia: rates.indiceFrecuencia,
      indiceGravedad: rates.indiceGravedad,
      indiceIncidencia: rates.indiceIncidencia,
      causaRaiz: getAccidentRootCause(i),
    };
  });
}
