import { safeGetLocalStorage } from './storageHelper';

export interface AttachableDoc {
  id: string;
  cat: string;
  title: string;
  subtitle: string;
  typeLabel: string;
  date: string;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function bumpContactToTop<T extends { uid: string }>(
  contacts: T[],
  uid: string,
  updater: (contact: T) => T
): T[] {
  const idx = contacts.findIndex((c) => c.uid === uid);
  if (idx === -1) return contacts;
  const updated = updater(contacts[idx]);
  return [updated, ...contacts.filter((_, i) => i !== idx)];
}

export function collectAttachableDocuments(
  reader?: (key: string) => any[]
): AttachableDoc[] {
  const read = reader || ((k: string) => safeGetLocalStorage<any[]>(k, []));
  const safeArr = (k: string) => {
    const v = read(k);
    return Array.isArray(v) ? v : [];
  };

  const constructionPrograms = safeArr('construction_safety_programs_db').map((item: any, idx: number) => ({
    id: String(item.id || `obra-${idx}`),
    cat: 'construction',
    title: `Programa de Seguridad — ${item.contractorName || 'Obra'}`,
    subtitle: `${item.siteAddress || 'Obra'} • ${item.programNumber || 'Res. 51/97'}`,
    typeLabel: 'Programa Obra SRT',
    date: item.startDate || 'Reciente',
  }));

  const ats = safeArr('ats_history').map((item: any, idx: number) => ({
    id: String(item.id || `ats-${idx}`),
    cat: 'ats',
    title: item.empresa || 'Análisis de Trabajo Seguro',
    subtitle: `${item.obra || 'Obra General'} • ${item.tarea || 'ATS'}`,
    typeLabel: 'ATS',
    date: item.fecha || 'Reciente',
  }));

  const fireload = safeArr('fireload_history').map((item: any, idx: number) => ({
    id: String(item.id || `fire-${idx}`),
    cat: 'fireload',
    title: item.empresa || 'Estudio de Carga de Fuego',
    subtitle: item.sector || 'Sector General',
    typeLabel: 'Carga de Fuego',
    date: item.createdAt || 'Reciente',
  }));

  const checklists = safeArr('tool_checklists_history').map((item: any, idx: number) => ({
    id: String(item.id || `chk-${idx}`),
    cat: 'checklist',
    title: item.equipo || 'Checklist de Inspección',
    subtitle: item.empresa || 'Empresa',
    typeLabel: 'Checklist',
    date: item.fecha || 'Reciente',
  }));

  const medicals = safeArr('ehs_medical_db').map((item: any, idx: number) => ({
    id: String(item.id || `med-${idx}`),
    cat: 'medical',
    title: `Aptitud Médica — ${item.workerName || 'Trabajador'}`,
    subtitle: `DNI: ${item.dni || '-'} • ${item.result || 'Evaluado'}`,
    typeLabel: 'Aptitud Médica',
    date: item.examDate || 'Reciente',
  }));

  const reports = safeArr('reports_history').map((item: any, idx: number) => ({
    id: String(item.id || `rep-${idx}`),
    cat: 'report',
    title: item.title || item.titulo || `Informe Técnico — ${item.empresa || 'Planta'}`,
    subtitle: `${item.empresa || item.companyName || 'Establecimiento'} • ${item.type || 'Informe HyS'}`,
    typeLabel: 'Informe Técnico',
    date: item.date || item.fecha || 'Reciente',
  }));

  const workPermits = safeArr('work_permits_history').map((item: any, idx: number) => ({
    id: String(item.id || `ptar-${idx}`),
    cat: 'workpermit',
    title: `Permiso de Trabajo — ${item.workType || item.tipo || 'Alto Riesgo'}`,
    subtitle: `${item.location || item.sector || 'Planta'} • ${item.empresa || item.companyName || ''}`.trim(),
    typeLabel: 'Permiso PTAR',
    date: item.date || item.fecha || 'Reciente',
  }));

  const accidents = safeArr('accident_history').map((item: any, idx: number) => ({
    id: String(item.id || `acc-${idx}`),
    cat: 'accident',
    title: `Investigación Accidente — ${item.injuredName || item.workerName || 'Caso'}`,
    subtitle: `${item.location || item.sector || 'Sector'} • ${item.severity || 'Registrado'}`,
    typeLabel: 'Accidente SRT',
    date: item.date || item.fecha || 'Reciente',
  }));

  const lighting = safeArr('lighting_history').map((item: any, idx: number) => ({
    id: String(item.id || `lux-${idx}`),
    cat: 'lighting',
    title: `Protocolo Iluminación — ${item.empresa || item.companyName || 'Planta'}`,
    subtitle: item.sector || 'Res. SRT 84/12',
    typeLabel: 'Iluminación Res. 84/12',
    date: item.fecha || item.date || 'Reciente',
  }));

  const riskMaps = safeArr('risk_map_history').map((item: any, idx: number) => ({
    id: String(item.id || `rmap-${idx}`),
    cat: 'riskmap',
    title: item.title || item.name || 'Mapa de Riesgos',
    subtitle: item.empresa || item.companyName || 'Plano de Planta',
    typeLabel: 'Mapa de Riesgos',
    date: item.date || item.createdAt || 'Reciente',
  }));

  return [
    ...constructionPrograms,
    ...reports,
    ...ats,
    ...workPermits,
    ...fireload,
    ...lighting,
    ...riskMaps,
    ...accidents,
    ...checklists,
    ...medicals,
  ];
}

export function buildChatTranscript(
  colleague: { name: string; email?: string; profession?: string; license?: string },
  messages: Array<{
    senderName?: string;
    text?: string;
    timestamp?: number;
    attachment?: { title?: string; typeLabel?: string; publicUrl?: string };
  }>,
  currentUserName = 'Profesional HyS',
  referenceDate: Date = new Date()
): string {
  const header = [
    '============================================================',
    'ACTA DE INTERCAMBIO TÉCNICO — MENSAJERÍA PRO (ASISTENTE HYS)',
    '============================================================',
    `Fecha de exportación: ${referenceDate.toLocaleString('es-AR')}`,
    `Profesional emisor: ${currentUserName}`,
    `Colega destinatario: ${colleague.name}${colleague.license ? ` (${colleague.license})` : ''}`,
    `Especialidad: ${colleague.profession || 'Higiene y Seguridad'}`,
    `Correo: ${colleague.email || 'No especificado'}`,
    `Total de mensajes: ${messages.length}`,
    '------------------------------------------------------------',
    '',
  ];

  const body = messages.map((m) => {
    const dt = m.timestamp ? new Date(m.timestamp).toLocaleString('es-AR') : '-';
    const lines = [`[${dt}] ${m.senderName || 'Usuario'}: ${m.text || ''}`];
    if (m.attachment) {
      lines.push(
        `   ↳ Adjunto [${m.attachment.typeLabel || 'PDF'}]: ${m.attachment.title || 'Documento'} (${m.attachment.publicUrl || ''})`
      );
    }
    return lines.join('\n');
  });

  return [...header, ...body, '', '============================================================'].join('\n');
}
