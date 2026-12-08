import JSZip from 'jszip';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { safeGetLocalStorage } from './storageHelper';

export interface DossierSectionConfig {
  id: string;
  folderName: string;
  title: string;
  description: string;
  icon: string;
  enabled: boolean;
  itemCount: number;
}

export interface DossierGenerationProgress {
  currentStep: string;
  percentage: number;
  completed: boolean;
}

export interface DossierGeneratorOptions {
  inspectorName?: string;
  inspectorReg?: string;
  companyFilter?: string;
  snapshot?: DossierSnapshot;
}

export interface DossierSnapshot {
  // Carpeta 01
  rgrl: any[];
  rar: any[];
  audits: any[];
  capas: any[];
  // Carpeta 02
  fireLoad: any[];
  lighting: any[];
  noise: any[];
  grounding: any[];
  ventilation: any[];
  environment: any[];
  ergonomics: any[];
  thermal: any[];
  // Carpeta 03
  extinguishers: any[];
  forklifts: any[];
  checklists: any[];
  fleet: any[];
  // Carpeta 04
  ats: any[];
  workPermits: any[];
  confinedSpace: any[];
  excavations: any[];
  lifting: any[];
  // Carpeta 05
  ppe: any[];
  trainings: any[];
  toolboxTalks: any[];
  medical: any[];
  // Conteos agregados por carpeta
  folderCounts: {
    programas: number;
    mediciones: number;
    equipos: number;
    permisos: number;
    personal: number;
  };
  totalRecords: number;
}

export const DOSSIER_STORAGE_KEYS = {
  rgrl: ['rgrl_surveys_db', 'rgrl_history', 'rgrl_records'],
  rar: ['rar_surveys_db', 'rar_history', 'rar_records'],
  audits: ['ehs_audits_db'],
  capas: ['ehs_capa_db'],
  fireLoad: ['fireload_history'],
  lighting: ['lighting_history'],
  noise: ['noise_assessments_db', 'noise_measurements'],
  grounding: ['grounding_protocols_db', 'grounding_history'],
  ventilation: ['ventilation_studies_db', 'hys_ventilation_studies'],
  environment: ['industrial_environment_db'],
  ergonomics: ['ergonomics_history'],
  thermal: ['thermal_history'],
  extinguishers: ['extinguishers_inventory', 'extintores_inventory', 'extintores_list', 'extinguisher_ai_history', 'extinguisher_checks'],
  forklifts: ['forklift_vehicles_db', 'forklift_checks_db'],
  checklists: ['tool_checklists_history'],
  fleet: ['fleet_inspections_db'],
  ats: ['ats_history'],
  workPermits: ['work_permits_history'],
  confinedSpace: ['confined_space_permits_db'],
  excavations: ['excavation_permits_db'],
  lifting: ['lifting_plans_db'],
  ppe: ['ppe_items', 'ppe_history', 'ppe_deliveries'],
  trainings: ['ehs_trainings_db', 'training_history', 'training_sessions'],
  toolboxTalks: ['ehs_toolbox_talks'],
  medical: ['ehs_medical_db'],
} as const;

function matchesCompanyFilter(item: any, filterKey: string): boolean {
  if (!filterKey) return true;
  if (!item || typeof item !== 'object') return false;
  const text = [
    item.empresa,
    item.companyName,
    item.company,
    item.razonSocial,
    item.facilityName,
    item.establecimiento,
    item.client,
    item.companyInfo?.name,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return !text || text.includes(filterKey);
}

function readMergedKeys(
  keys: readonly string[],
  filterKey: string,
  reader: (key: string) => any[]
): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const key of keys) {
    const arr = reader(key);
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (!matchesCompanyFilter(item, filterKey)) continue;
      const dedupKey = item?.id ? `${key.split('_')[0]}:${item.id}` : JSON.stringify(item).slice(0, 120);
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      out.push(item);
    }
  }
  return out;
}

/**
 * Recolecta todos los registros reales de la plataforma filtrados por empresa activa.
 */
export function collectDossierData(
  companyFilter?: string,
  storageReader?: (key: string) => any[]
): DossierSnapshot {
  const filterKey = String(companyFilter || '').trim().toLowerCase();
  const reader = storageReader || ((k: string) => safeGetLocalStorage<any[]>(k, []));

  const rgrl = readMergedKeys(DOSSIER_STORAGE_KEYS.rgrl, filterKey, reader);
  const rar = readMergedKeys(DOSSIER_STORAGE_KEYS.rar, filterKey, reader);
  const audits = readMergedKeys(DOSSIER_STORAGE_KEYS.audits, filterKey, reader);
  const capas = readMergedKeys(DOSSIER_STORAGE_KEYS.capas, filterKey, reader);

  const fireLoad = readMergedKeys(DOSSIER_STORAGE_KEYS.fireLoad, filterKey, reader);
  const lighting = readMergedKeys(DOSSIER_STORAGE_KEYS.lighting, filterKey, reader);
  const noise = readMergedKeys(DOSSIER_STORAGE_KEYS.noise, filterKey, reader);
  const grounding = readMergedKeys(DOSSIER_STORAGE_KEYS.grounding, filterKey, reader);
  const ventilation = readMergedKeys(DOSSIER_STORAGE_KEYS.ventilation, filterKey, reader);
  const environment = readMergedKeys(DOSSIER_STORAGE_KEYS.environment, filterKey, reader);
  const ergonomics = readMergedKeys(DOSSIER_STORAGE_KEYS.ergonomics, filterKey, reader);
  const thermal = readMergedKeys(DOSSIER_STORAGE_KEYS.thermal, filterKey, reader);

  const extinguishers = readMergedKeys(DOSSIER_STORAGE_KEYS.extinguishers, filterKey, reader);
  const forklifts = readMergedKeys(DOSSIER_STORAGE_KEYS.forklifts, filterKey, reader);
  const checklists = readMergedKeys(DOSSIER_STORAGE_KEYS.checklists, filterKey, reader);
  const fleet = readMergedKeys(DOSSIER_STORAGE_KEYS.fleet, filterKey, reader);

  const ats = readMergedKeys(DOSSIER_STORAGE_KEYS.ats, filterKey, reader);
  const workPermits = readMergedKeys(DOSSIER_STORAGE_KEYS.workPermits, filterKey, reader);
  const confinedSpace = readMergedKeys(DOSSIER_STORAGE_KEYS.confinedSpace, filterKey, reader);
  const excavations = readMergedKeys(DOSSIER_STORAGE_KEYS.excavations, filterKey, reader);
  const lifting = readMergedKeys(DOSSIER_STORAGE_KEYS.lifting, filterKey, reader);

  const ppe = readMergedKeys(DOSSIER_STORAGE_KEYS.ppe, filterKey, reader);
  const trainings = readMergedKeys(DOSSIER_STORAGE_KEYS.trainings, filterKey, reader);
  const toolboxTalks = readMergedKeys(DOSSIER_STORAGE_KEYS.toolboxTalks, filterKey, reader);
  const medical = readMergedKeys(DOSSIER_STORAGE_KEYS.medical, filterKey, reader);

  const folderCounts = {
    programas: rgrl.length + rar.length + audits.length + capas.length,
    mediciones: fireLoad.length + lighting.length + noise.length + grounding.length + ventilation.length + environment.length + ergonomics.length + thermal.length,
    equipos: extinguishers.length + forklifts.length + checklists.length + fleet.length,
    permisos: ats.length + workPermits.length + confinedSpace.length + excavations.length + lifting.length,
    personal: ppe.length + trainings.length + toolboxTalks.length + medical.length,
  };

  const totalRecords =
    folderCounts.programas +
    folderCounts.mediciones +
    folderCounts.equipos +
    folderCounts.permisos +
    folderCounts.personal;

  return {
    rgrl,
    rar,
    audits,
    capas,
    fireLoad,
    lighting,
    noise,
    grounding,
    ventilation,
    environment,
    ergonomics,
    thermal,
    extinguishers,
    forklifts,
    checklists,
    fleet,
    ats,
    workPermits,
    confinedSpace,
    excavations,
    lifting,
    ppe,
    trainings,
    toolboxTalks,
    medical,
    folderCounts,
    totalRecords,
  };
}

function addSectionHeader(doc: jsPDF, title: string, companyName: string, companyCuit: string, dateStr: string) {
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Empresa: ${companyName} | CUIT: ${companyCuit} | Emisión: ${dateStr}`, 14, 24);
}

function shortDate(val?: string): string {
  if (!val) return '-';
  return String(val).slice(0, 10);
}

export async function generateDossierZipArchive(
  companyName: string = 'Establecimiento Industrial S.A.',
  companyCuit: string = '30-71234567-8',
  companyAddress: string = 'Parque Industrial, Buenos Aires',
  selectedSections: Record<string, boolean>,
  auditType: string = 'Auditoría Integral de Higiene y Seguridad (ART / SRT / ISO 45001)',
  onProgress?: (progress: DossierGenerationProgress) => void,
  options?: DossierGeneratorOptions
): Promise<void> {
  const zip = new JSZip();
  const dateStr = new Date().toISOString().split('T')[0];
  const inspectorName = options?.inspectorName?.trim() || 'Profesional Responsable Habilitado';
  const inspectorReg = options?.inspectorReg?.trim() || 'Matrícula Ley 19.587';
  const snapshot = options?.snapshot || collectDossierData(options?.companyFilter ?? companyName);

  const update = (step: string, pct: number) => {
    if (onProgress) {
      onProgress({ currentStep: step, percentage: pct, completed: pct >= 100 });
    }
  };

  update('Iniciando empaquetado del dossier con registros reales...', 5);

  // ─── 00. ÍNDICE Y ACTA GENERAL DEL DOSSIER (PDF PRINCIPAL) ────────────────
  update('Generando Acta Resumen e Índice General...', 15);
  const indexDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = indexDoc.internal.pageSize.getWidth();

  indexDoc.setDrawColor(30, 41, 59);
  indexDoc.setLineWidth(0.8);
  indexDoc.rect(12, 10, pageWidth - 24, 275);

  indexDoc.setFillColor(15, 23, 42);
  indexDoc.rect(14, 12, pageWidth - 28, 32, 'F');

  indexDoc.setTextColor(255, 255, 255);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(14);
  indexDoc.text(companyName.toUpperCase(), pageWidth / 2, 24, { align: 'center' });

  indexDoc.setFontSize(9);
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setTextColor(203, 213, 225);
  indexDoc.text(`CUIT: ${companyCuit} | Ubicación: ${companyAddress}`, pageWidth / 2, 31, { align: 'center' });
  indexDoc.text(`DESTINO: ${auditType.toUpperCase()}`, pageWidth / 2, 38, { align: 'center' });

  let curY = 52;
  indexDoc.setTextColor(15, 23, 42);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(11);
  indexDoc.text('DOSSIER INTEGRAL DE HIGIENE, SEGURIDAD Y MEDIO AMBIENTE', pageWidth / 2, curY, { align: 'center' });
  curY += 5;
  indexDoc.setFontSize(8);
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setTextColor(71, 85, 105);
  indexDoc.text(`Emisión oficial generada el: ${dateStr} | Registros reales consolidados: ${snapshot.totalRecords}`, pageWidth / 2, curY, { align: 'center' });
  curY += 8;

  const includedItems: string[][] = [];
  if (selectedSections['programas']) {
    includedItems.push([
      '01_Programas_y_Matriz_Legal/',
      'Matriz Legal ISO 45001 & Ley 19.587, RGRL, RAR, Auditorías y Acciones CAPA',
      `${snapshot.folderCounts.programas} reg.`,
    ]);
  }
  if (selectedSections['mediciones']) {
    includedItems.push([
      '02_Protocolos_Mediciones_Dec351/',
      'Carga de Fuego, Iluminación (Res. 84), Ruido (Res. 85), PAT (Res. 900) y Ventilación',
      `${snapshot.folderCounts.mediciones} reg.`,
    ]);
  }
  if (selectedSections['equipos']) {
    includedItems.push([
      '03_Equipos_y_Maquinarias_Criticas/',
      'Inventario de Extintores, Autoelevadores (Res. 960/15) y Checklists de Equipos',
      `${snapshot.folderCounts.equipos} reg.`,
    ]);
  }
  if (selectedSections['permisos']) {
    includedItems.push([
      '04_Permisos_Alto_Riesgo_y_ATS/',
      'Análisis de Trabajo Seguro (ATS) y Permisos de Trabajo de Alto Riesgo (PTAR)',
      `${snapshot.folderCounts.permisos} reg.`,
    ]);
  }
  if (selectedSections['personal']) {
    includedItems.push([
      '05_Personal_Capacitacion_y_EPP/',
      'Entregas EPP (Res. 299/11), Capacitaciones (Res. 905/15), Charlas 5\' y Aptitudes Médicas',
      `${snapshot.folderCounts.personal} reg.`,
    ]);
  }

  autoTable(indexDoc, {
    startY: curY,
    head: [['Directorio en el Paquete ZIP', 'Contenido y Documentación Adjunta', 'Registros']],
    body: includedItems,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
    },
    styles: { fontSize: 7, cellPadding: 2.5 },
    columnStyles: { 2: { halign: 'center', cellWidth: 22 } },
  });

  curY = (indexDoc as any).lastAutoTable.finalY + 8;

  indexDoc.setFontSize(7);
  indexDoc.setTextColor(51, 65, 85);
  indexDoc.text(
    'El presente dossier reúne los registros documentales y peritajes reglamentarios exigidos por la Ley Nacional N° 19.587, sus Decretos Reglamentarios 351/79 y 911/96, Resoluciones SRT y normas técnicas IRAM / ISO de aplicación. Todos los cuadros de este paquete fueron compilados directamente desde los registros operativos vigentes del establecimiento.',
    16,
    curY,
    { maxWidth: pageWidth - 32 }
  );

  // Firmas con datos reales del profesional
  const signWidth = 62;
  const signY = 245;

  indexDoc.setDrawColor(100, 116, 139);
  indexDoc.line(22, signY, 22 + signWidth, signY);
  indexDoc.setFontSize(7.5);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setTextColor(15, 23, 42);
  indexDoc.text(inspectorName, 22 + signWidth / 2, signY + 4, { align: 'center' });
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setFontSize(6.5);
  indexDoc.text('Servicio de Higiene y Seguridad', 22 + signWidth / 2, signY + 8, { align: 'center' });
  indexDoc.text(inspectorReg, 22 + signWidth / 2, signY + 11.5, { align: 'center' });

  indexDoc.line(pageWidth - 22 - signWidth, signY, pageWidth - 22, signY);
  indexDoc.setFont('helvetica', 'bold');
  indexDoc.setFontSize(7.5);
  indexDoc.text('Dirección / Representante Legal', pageWidth - 22 - signWidth / 2, signY + 4, { align: 'center' });
  indexDoc.setFont('helvetica', 'normal');
  indexDoc.setFontSize(6.5);
  indexDoc.text(companyName, pageWidth - 22 - signWidth / 2, signY + 8, { align: 'center' });
  indexDoc.text('Toma de Conocimiento y Custodia', pageWidth - 22 - signWidth / 2, signY + 11.5, { align: 'center' });

  zip.file('00_INDICE_Y_ACTA_DEL_DOSSIER.pdf', indexDoc.output('arraybuffer'));

  // ─── 01. PROGRAMAS Y MATRIZ LEGAL ─────────────────────────────────────────
  if (selectedSections['programas']) {
    update('Compilando Matriz Legal, RGRL, RAR, Auditorías y CAPA...', 30);
    const folder1 = zip.folder('01_Programas_y_Matriz_Legal');

    const legalDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(legalDoc, 'MATRIZ DE CUMPLIMIENTO LEGAL, AUDITORÍAS Y CAPA', companyName, companyCuit, dateStr);

    const legalRows = [
      ['Res. SRT 463/09 (RGRL)', 'Relevamiento General de Riesgos Laborales', snapshot.rgrl.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.rgrl.length} relevamiento(s)`],
      ['Res. SRT 37/10 (RAR)', 'Relevamiento de Agentes de Riesgo', snapshot.rar.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.rar.length} declaración(es)`],
      ['Res. SRT 299/11 (EPP)', 'Constancia Oficial de Entrega de EPP', snapshot.ppe.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.ppe.length} entrega(s)`],
      ['Res. SRT 905/15', 'Plan Anual de Capacitación y Actas', snapshot.trainings.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.trainings.length} acta(s) + ${snapshot.toolboxTalks.length} charlas`],
      ['Dec. 351/79 Anexo VII', 'Estudio de Carga de Fuego y Extintores', snapshot.fireLoad.length > 0 || snapshot.extinguishers.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.fireLoad.length} estudio(s) / ${snapshot.extinguishers.length} ext.`],
      ['Res. SRT 900/15 (PAT)', 'Protocolo de Puesta a Tierra y Continuidad', snapshot.grounding.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.grounding.length} protocolo(s)`],
      ['Res. SRT 84/12 & 85/12', 'Mediciones de Iluminación y Ruido Laboral', snapshot.lighting.length + snapshot.noise.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.lighting.length} lux / ${snapshot.noise.length} ruido`],
      ['Res. SRT 960/15', 'Autoelevadores y Vehículos Industriales', snapshot.forklifts.length > 0 ? 'Con registros' : 'Pendiente', `${snapshot.forklifts.length} equipo(s)/chequeo(s)`],
      ['ISO 45001 (10.2)', 'Auditorías Internas y Acciones CAPA', snapshot.audits.length + snapshot.capas.length > 0 ? 'Activo' : 'Sin registros', `${snapshot.audits.length} aud. / ${snapshot.capas.length} CAPA`],
    ];

    autoTable(legalDoc, {
      startY: 30,
      head: [['Norma / Requisito', 'Descripción', 'Estado Real', 'Evidencia en Sistema']],
      body: legalRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2.5 },
    });

    if (snapshot.capas.length > 0) {
      const y = (legalDoc as any).lastAutoTable.finalY + 8;
      legalDoc.setFontSize(9);
      legalDoc.setFont('helvetica', 'bold');
      legalDoc.text(`REGISTRO DE ACCIONES CORRECTIVAS Y PREVENTIVAS (CAPA — ${snapshot.capas.length})`, 14, y);
      autoTable(legalDoc, {
        startY: y + 3,
        head: [['Título / Hallazgo', 'Prioridad', 'Estado', 'Responsable', 'Vencimiento']],
        body: snapshot.capas.slice(0, 40).map((c) => [
          String(c.title || c.description || 'CAPA').slice(0, 60),
          String(c.priority || '-').toUpperCase(),
          String(c.status || 'open').toUpperCase(),
          String(c.responsible || '-'),
          shortDate(c.dueDate),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [180, 83, 9], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    folder1?.file('Matriz_Cumplimiento_Legal_y_CAPA.pdf', legalDoc.output('arraybuffer'));
  }

  // ─── 02. PROTOCOLOS DE MEDICIONES DEC. 351/79 ────────────────────────────
  if (selectedSections['mediciones']) {
    update('Compilando Protocolos Oficiales de Medición (Carga de Fuego, Lux, Ruido, PAT)...', 50);
    const folder2 = zip.folder('02_Protocolos_Mediciones_Dec351');

    const medDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(medDoc, 'PROTOCOLOS DE MEDICIÓN Y CARGA DE FUEGO — DEC. 351/79', companyName, companyCuit, dateStr);

    const medRows: string[][] = [];
    snapshot.fireLoad.forEach((f) => {
      const qf = f.metricas?.cargaFuegoKgM2 ?? f.results?.cargaDeFuego ?? '-';
      const rf = f.metricas?.resistenciaFuegoRequerida ?? f.results?.rfRequerida ?? '-';
      medRows.push(['Carga de Fuego (Anexo VII)', f.sector || 'Sector', shortDate(f.fecha || f.createdAt), `Qf: ${qf} kg/m² · RF: ${rf}`]);
    });
    snapshot.lighting.forEach((l) => {
      medRows.push(['Iluminación (Res. 84/12)', l.sector || l.area || 'Planta', shortDate(l.fecha || l.date || l.createdAt), `${l.points?.length || l.measurements?.length || 0} punto(s) medido(s)`]);
    });
    snapshot.noise.forEach((n) => {
      medRows.push(['Ruido (Res. 85/12)', n.sector || n.puesto || 'Planta', shortDate(n.fecha || n.date || n.createdAt), `${n.nsce || n.level || '-'} dBA`]);
    });
    snapshot.grounding.forEach((g) => {
      medRows.push(['Puesta a Tierra (Res. 900/15)', g.sector || g.ubicacion || 'Tablero', shortDate(g.fecha || g.date || g.createdAt), `${g.patValue || g.resistance || '-'} Ohm`]);
    });
    snapshot.ventilation.forEach((v) => {
      medRows.push(['Ventilación (Cap. 11)', v.sector || v.area || 'Local', shortDate(v.fecha || v.date || v.createdAt), v.status || 'Evaluado']);
    });
    snapshot.environment.forEach((env) => {
      const label = env.sampleType === 'gas_emission' ? 'Emisión Gaseosa (Ley 20.284)' : 'Efluente Líquido (Dec. 674/89)';
      medRows.push([
        label,
        env.pointName || 'Punto de Toma',
        shortDate(env.date || env.createdAt),
        env.complianceOverall === 'compliant' ? 'CONFORME' : 'EXCEDIDO',
      ]);
    });
    snapshot.ergonomics.forEach((erg) => {
      medRows.push([
        'Ergonomía (Res. SRT 886/15)',
        `${erg.puesto || 'Puesto'} (${erg.sector || 'Sector'})`,
        shortDate(erg.fechaEvaluacion || erg.createdAt),
        String(erg.nivelRiesgoGlobal || erg.riesgo || 'Evaluado'),
      ]);
    });
    snapshot.thermal.forEach((th) => {
      const puesto = th.trabajador?.puesto || th.puesto || 'Puesto';
      const sector = th.trabajador?.sector || th.sector || 'Sector';
      const tgbh = th.metricas?.tgbhEfectivo ?? th.resultados?.tgbh ?? '-';
      const dict = th.metricas?.dictamenGeneral || (th.resultados?.admisible ? 'CONFORME' : 'SUPERA LMPE');
      medRows.push([
        'Estrés Térmico (Res. 295/03 & SRT 30/23)',
        `${puesto} (${sector})`,
        shortDate(th.fecha || th.date),
        `TGBH: ${tgbh}°C · ${dict}`,
      ]);
    });

    autoTable(medDoc, {
      startY: 30,
      head: [['Protocolo / Norma', 'Sector / Punto', 'Fecha', 'Resultado / Resumen']],
      body:
        medRows.length > 0
          ? medRows
          : [['Sin mediciones registradas', '—', '—', 'Pendiente de carga en los módulos de medición']],
      theme: 'grid',
      headStyles: { fillColor: [13, 148, 136], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2.5 },
    });

    folder2?.file('Protocolos_Mediciones_y_Carga_Fuego.pdf', medDoc.output('arraybuffer'));
  }

  // ─── 03. MAQUINARIAS Y EQUIPOS CRÍTICOS ──────────────────────────────────
  if (selectedSections['equipos']) {
    update('Compilando Extintores, Autoelevadores y Checklists...', 70);
    const folder3 = zip.folder('03_Equipos_y_Maquinarias_Criticas');

    const eqDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(eqDoc, 'INVENTARIO DE EXTINTORES, AUTOELEVADORES Y CHECKLISTS', companyName, companyCuit, dateStr);

    const extRows = snapshot.extinguishers.slice(0, 60).map((e) => [
      String(e.numero || e.numeroSerie || 'S/N'),
      String(e.tipo || 'ABC'),
      String(e.ubicacion || e.sector || '-'),
      shortDate(e.vencimientoRecarga),
      shortDate(e.vencimientoPH),
      String(e.estadoFisico || 'Operativo'),
    ]);

    autoTable(eqDoc, {
      startY: 30,
      head: [['N° Ext.', 'Agente', 'Ubicación / Sector', 'Vto. Recarga', 'Vto. PH', 'Estado']],
      body:
        extRows.length > 0
          ? extRows
          : [['—', '—', 'Sin extintores cargados en inventario', '—', '—', 'Pendiente']],
      theme: 'grid',
      headStyles: { fillColor: [217, 119, 6], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2 },
    });

    if (snapshot.checklists.length > 0 || snapshot.forklifts.length > 0) {
      const y = (eqDoc as any).lastAutoTable.finalY + 8;
      eqDoc.setFontSize(9);
      eqDoc.setFont('helvetica', 'bold');
      eqDoc.text(`CHECKLISTS Y EQUIPOS (${snapshot.checklists.length} checklists · ${snapshot.forklifts.length} autoelevadores)`, 14, y);
      const chkRows = [
        ...snapshot.forklifts.slice(0, 20).map((f) => [
          'Autoelevador (Res. 960/15)',
          String(f.interno || f.codigo || f.model || f.marca || 'Equipo'),
          shortDate(f.fecha || f.updatedAt),
          String(f.estado || f.status || 'Activo'),
        ]),
        ...snapshot.checklists.slice(0, 30).map((c) => [
          String(c.title || c.checklistTitle || 'Checklist'),
          String(c.equipo || c.inspectionInfo?.item || 'General'),
          shortDate(c.fecha || c.updatedAt),
          String(c.empresa || '-'),
        ]),
        ...snapshot.fleet.slice(0, 30).map((fl) => [
          `Flota (${fl.sgcCode || 'HHPG-01-01'})`,
          String(`${fl.plate || 'S/D'} · ${fl.vehicleType || 'Vehículo'}`).slice(0, 45),
          shortDate(fl.date || fl.createdAt),
          `${fl.status || 'Apto'} · ${fl.driver || '-'}`,
        ]),
      ];
      autoTable(eqDoc, {
        startY: y + 3,
        head: [['Tipo / Protocolo', 'Equipo / Sector', 'Fecha', 'Referencia / Estado']],
        body: chkRows,
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    folder3?.file('Registro_Extintores_Equipos_y_Checklists.pdf', eqDoc.output('arraybuffer'));
  }

  // ─── 04. PERMISOS DE ALTO RIESGO Y ATS ───────────────────────────────────
  if (selectedSections['permisos']) {
    update('Compilando Permisos de Trabajo de Alto Riesgo y ATS...', 82);
    const folder4 = zip.folder('04_Permisos_Alto_Riesgo_y_ATS');

    const permDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(permDoc, 'REGISTRO DE ATS Y PERMISOS DE TRABAJO DE ALTO RIESGO', companyName, companyCuit, dateStr);

    const permRows = [
      ...snapshot.ats.slice(0, 40).map((a) => [
        'ATS',
        String(a.tarea || a.task || a.title || 'Análisis de Trabajo Seguro').slice(0, 55),
        String(a.ubicacion || a.sector || a.area || '-'),
        shortDate(a.fecha || a.date || a.createdAt),
        String(a.responsable || a.elaboradoPor || '-'),
      ]),
      ...snapshot.workPermits.slice(0, 40).map((p) => [
        `PTAR (${p.workType || p.tipo || 'Alto Riesgo'})`,
        String(p.description || p.tarea || p.title || 'Permiso de Trabajo').slice(0, 55),
        String(p.location || p.ubicacion || p.sector || '-'),
        shortDate(p.date || p.fecha || p.createdAt),
        String(p.status || 'Emitido'),
      ]),
      ...snapshot.confinedSpace.slice(0, 40).map((c) => [
        'PTSEC (Res. 953/10)',
        String(c.spaceName || 'Espacio Confinado').slice(0, 55),
        String(c.location || c.sector || '-'),
        shortDate(c.createdAt || c.validFrom),
        `${c.status || 'pending'} • Vigía: ${c.team?.attendant || '-'}`,
      ]),
      ...snapshot.excavations.slice(0, 40).map((ex) => [
        'Excavación (Dec. 911/96)',
        String(`${ex.permitNumber || 'EXC'} • Prof. ${ex.depthMeters || 0}m • Suelo ${ex.soilType || '-'}`).slice(0, 55),
        String(ex.location || ex.projectOrSite || '-'),
        shortDate(ex.date || ex.createdAt),
        `${ex.status || 'active'} • ${ex.competentPersonName || '-'}`,
      ]),
      ...snapshot.lifting.slice(0, 40).map((lf) => {
        const load = parseFloat(lf.loadWeight) || 0;
        const cap = parseFloat(lf.equipmentCapacity) || 0;
        const pct = cap > 0 ? `${((load / cap) * 100).toFixed(0)}%` : '-';
        return [
          'Plan de Izaje (ASME B30.5)',
          String(`${lf.equipment || 'Hidrogrúa'} • ${load} kg / ${cap} kg (${pct})`).slice(0, 55),
          String(lf.location || '-'),
          shortDate(lf.date || lf.createdAt),
          String(lf.personnel?.supervisor || lf.personnel?.operator || '-'),
        ];
      }),
    ];

    autoTable(permDoc, {
      startY: 30,
      head: [['Documento', 'Tarea / Descripción', 'Ubicación', 'Fecha', 'Responsable / Estado']],
      body:
        permRows.length > 0
          ? permRows
          : [['—', 'Sin ATS ni Permisos de Trabajo registrados para esta empresa', '—', '—', '—']],
      theme: 'grid',
      headStyles: { fillColor: [30, 64, 175], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2 },
    });

    folder4?.file('Registro_ATS_y_Permisos_PTAR.pdf', permDoc.output('arraybuffer'));
  }

  // ─── 05. PERSONAL, CAPACITACIONES Y EPP ──────────────────────────────────
  if (selectedSections['personal']) {
    update('Compilando Constancias de EPP, Capacitaciones y Charlas...', 90);
    const folder5 = zip.folder('05_Personal_Capacitacion_y_EPP');

    const persDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    addSectionHeader(persDoc, 'PERSONAL: ENTREGAS EPP (RES. 299/11), CAPACITACIONES Y CHARLAS', companyName, companyCuit, dateStr);

    const ppeRows = snapshot.ppe.slice(0, 50).map((p) => [
      String(p.responsible || '-'),
      String(p.workerDni || '-'),
      String(p.type || '-'),
      String(p.certStandard || 'IRAM'),
      shortDate(p.purchaseDate),
      `${p.lifeMonths || 12} m`,
    ]);

    autoTable(persDoc, {
      startY: 30,
      head: [['Trabajador', 'DNI', 'Elemento (EPP)', 'Cert.', 'Fecha Entrega', 'Vida Útil']],
      body:
        ppeRows.length > 0
          ? ppeRows
          : [['—', '—', 'Sin entregas de EPP registradas (Res. SRT 299/11)', '—', '—', '—']],
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105], fontSize: 7, fontStyle: 'bold' },
      styles: { fontSize: 6.5, cellPadding: 2 },
    });

    const capRows = [
      ...snapshot.trainings.slice(0, 30).map((t) => [
        'Capacitación (Res. 905/15)',
        String(t.topic || t.tema || t.title || '-').slice(0, 50),
        shortDate(t.date || t.fecha),
        String(t.instructor || t.expositor || '-'),
        `${Array.isArray(t.attendees) ? t.attendees.length : (t.asistentes?.length || 0)} asist.`,
      ]),
      ...snapshot.toolboxTalks.slice(0, 30).map((tb) => [
        'Charla de 5 Minutos',
        String(tb.tema || '-').slice(0, 50),
        shortDate(tb.fecha),
        String(tb.responsable || '-'),
        `${Array.isArray(tb.asistentes) ? tb.asistentes.filter((a: any) => a.nombre).length : 0} asist.`,
      ]),
    ];

    if (capRows.length > 0) {
      const y = (persDoc as any).lastAutoTable.finalY + 8;
      persDoc.setFontSize(9);
      persDoc.setFont('helvetica', 'bold');
      persDoc.text(`CAPACITACIONES Y CHARLAS DE 5 MINUTOS (${capRows.length} registros)`, 14, y);
      autoTable(persDoc, {
        startY: y + 3,
        head: [['Tipo', 'Tema', 'Fecha', 'Expositor', 'Asistentes']],
        body: capRows,
        theme: 'grid',
        headStyles: { fillColor: [79, 70, 229], fontSize: 7, fontStyle: 'bold' },
        styles: { fontSize: 6.5, cellPadding: 2 },
      });
    }

    folder5?.file('Registro_EPP_Capacitaciones_y_Charlas.pdf', persDoc.output('arraybuffer'));
  }

  // Manifiesto JSON de respaldo y trazabilidad
  zip.file(
    'RESUMEN_DATOS_DOSSIER.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        companyName,
        companyCuit,
        companyAddress,
        inspectorName,
        inspectorReg,
        auditType,
        selectedSections,
        folderCounts: snapshot.folderCounts,
        totalRecords: snapshot.totalRecords,
      },
      null,
      2
    )
  );

  // Generar el archivo ZIP final
  update('Comprimiendo archivo ZIP...', 96);
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });

  update('Finalizando descarga...', 100);

  const fileName = `Dossier_Inspeccion_HyS_${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_${dateStr}.zip`;
  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
