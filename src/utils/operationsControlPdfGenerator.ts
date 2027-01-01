import { printOrDownloadJsPdf } from './pdfHelper';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TankHydroCertification,
  CisternPinCertification,
  RiggingGearItem,
  HydroDriverCredential,
  CalibrationEquipmentItem,
  RIGGING_TYPE_LABELS,
  INSTRUMENT_TYPE_LABELS,
  computeExpiryStatus,
  computeCisternStatus,
  formatOpsArgDate,
  buildDriverAuthorizedEquipment,
} from '../data/operationsControlData';
import { drawJsPdfSignatures, getSavedProfessionalData } from './jsPdfSignatureHelper';

const statusText = (s: string) =>
  s === 'vigente'
    ? 'VIGENTE'
    : s === 'por_vencer'
    ? 'POR VENCER (<30d)'
    : s === 'pendiente'
    ? 'PENDIENTE'
    : s === 'baja'
    ? 'BAJA / DESCARTE'
    : 'VENCIDO';

/**
 * 1. Genera el Carnet / Credencial Habilitante de Chofer de Hidrogrúa y Cargas (Frente y Dorso CR80)
 */
export function generateHydroDriverCredentialPdf(
  driver: HydroDriverCredential,
  companyName: string = 'Servicios y Logística H&S',
  companyCuit: string = '30-XXXXXXXX-X'
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [85.6, 54] });

  const { status, earliestDate } = computeExpiryStatus(
    [driver.hydroExpiryDate, driver.lintiExpiryDate, driver.defensiveDrivingExpiry, driver.medicalFitExpiry],
    30,
    !!driver.suspended
  );

  // FRENTE
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, 85.6, 54, 'F');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 85.6, 12.5, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 11.5, 85.6, 1.2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('CREDENCIAL DE OPERADOR DE HIDROGRÚA Y CARGAS', 42.8, 5.2, { align: 'center' });
  doc.setFontSize(5.5);
  doc.setFont('helvetica', 'normal');
  doc.text('ASME B30.22 · LEY 19.587 · LEY 24.449 / RES. ST 195/97', 42.8, 9.2, { align: 'center' });

  // Recuadro foto
  doc.setFillColor(226, 232, 240);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(3.5, 15, 18, 23, 1.5, 1.5, 'FD');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(4.8);
  doc.setFont('helvetica', 'bold');
  doc.text('OPERADOR', 12.5, 26, { align: 'center' });
  doc.text('HABILITADO', 12.5, 29, { align: 'center' });

  // Datos principales
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(driver.fullName.toUpperCase(), 24, 17.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.text(`DNI: ${driver.dni}  |  CUIL: ${driver.cuil}  |  Sangre: ${driver.bloodType || '0 Rh+'}`, 24, 21.3);
  doc.text(`Credencial N°: ${driver.credentialNumber || '-'}  |  Empresa: ${companyName || '-'}`, 24, 24.5, { maxWidth: 58 });
  doc.text(`Cert. Hidrogrúa: ${driver.hydroCertEntity || '-'} (${driver.hydroCertNumber || '-'})`, 24, 27.7, { maxWidth: 58 });
  doc.text(`Unidad Asignada: ${driver.assignedVehiclePlate || '-'}`, 24, 30.8);

  // Semáforo
  const rgb: [number, number, number] =
    status === 'vigente'
      ? [16, 185, 129]
      : status === 'por_vencer' || status === 'pendiente'
      ? [217, 119, 6]
      : [220, 38, 38];
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  doc.roundedRect(24, 32.8, 58, 5.5, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.3);
  doc.text(`ESTADO: ${statusText(status)} · PRÓX. VTO: ${formatOpsArgDate(earliestDate)}`, 53, 36.4, { align: 'center' });

  // Grilla de 4 vencimientos abajo
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(4.6);
  doc.text(
    `Hidrogrúa: ${formatOpsArgDate(driver.hydroExpiryDate)} | LINTI: ${formatOpsArgDate(driver.lintiExpiryDate)} | Man. Def.: ${formatOpsArgDate(driver.defensiveDrivingExpiry)} | Apto Méd.: ${formatOpsArgDate(driver.medicalFitExpiry)}`,
    42.8,
    43,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(4.3);
  doc.setTextColor(100, 116, 139);
  doc.text(`Emergencias: ${driver.emergencyContact || '-'} · Portación obligatoria en camión e ingreso a yacimiento.`, 42.8, 50.5, {
    align: 'center'
  });

  // DORSO
  doc.addPage([85.6, 54], 'landscape');
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, 85.6, 54, 'F');
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 85.6, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.text('ALCANCE DE HABILITACIÓN Y REGLAS CRÍTICAS DE OPERACIÓN', 42.8, 5.2, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(5.2);
  doc.text('Equipos y Cargas Autorizadas:', 4, 12);
  doc.setFont('helvetica', 'normal');
  buildDriverAuthorizedEquipment(driver).slice(0, 3).forEach((eq, i) => {
    doc.text(`• ${eq.slice(0, 62)}`, 5, 15.5 + i * 3.4);
  });

  doc.setFont('helvetica', 'bold');
  doc.text('Reglas de Oro:', 4, 27.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.7);
  doc.text('1. Prohibido izar con viento > 35 km/h o sin extender al 100% los estabilizadores sobre tacos.', 4, 30.8);
  doc.text('2. Verificar eslingas/grilletes certificados, arrestallamas, puesta a tierra y trincado de tubulares.', 4, 33.8);

  const pro = getSavedProfessionalData();
  if (pro.signature) {
    try {
      doc.addImage(pro.signature, 'PNG', 50, 36, 26, 7, undefined, 'FAST');
    } catch {
      /* ignore */
    }
  }
  doc.setDrawColor(148, 163, 184);
  doc.line(6, 44, 38, 44);
  doc.line(47, 44, 79, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.5);
  doc.text('FIRMA DEL CHOFER / OPERADOR', 22, 47, { align: 'center' });
  doc.text((pro.name || 'RESPONSABLE H&S').toUpperCase().slice(0, 28), 63, 47, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(4);
  doc.setTextColor(148, 163, 184);
  doc.text(`${companyName || 'Empresa Cliente'}${companyCuit ? ` · CUIT: ${companyCuit}` : ''} · Plataforma Asistente HYS`, 42.8, 51.5, { align: 'center' });

  void printOrDownloadJsPdf(doc, `Carnet_Hidrogrua_${driver.dni.replace(/[^0-9]/g, '')}.pdf`, true);
}

/**
 * 2. Genera el Reporte Ejecutivo Integral en PDF A4 (Tanques, Hidrogrúas, Elementos de Izaje, Choferes y Calibraciones)
 */
export function generateOperationsControlReportPdf(params: {
  companyName: string;
  sgcHeader?: {
    sgcCode: string;
    sgcProcedure: string;
    sgcRevision: string;
    sgcValidityDate: string;
  };
  tanksAndHydros: TankHydroCertification[];
  cisterns?: CisternPinCertification[];
  riggingGear: RiggingGearItem[];
  drivers: HydroDriverCredential[];
  instruments: CalibrationEquipmentItem[];
}) {
  const { companyName, sgcHeader, tanksAndHydros, cisterns = [], riggingGear, drivers, instruments } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const today = new Date().toLocaleDateString('es-AR');
  const sgcCode = sgcHeader?.sgcCode || 'HHPG-02-01';
  const sgcProcedure = sgcHeader?.sgcProcedure || 'Procedimiento de Gestión 02 — Control de Vencimientos e Izaje';
  const sgcRevision = sgcHeader?.sgcRevision || '00';
  const sgcValidityDate = sgcHeader?.sgcValidityDate || today;

  // Encabezado Industrial Técnico (Slate #0F172A + acento Ámbar #F59E0B)
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 25, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 24, 297, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('TABLERO DE CONTROL TÉCNICO: HIDROGRÚAS, TANQUES, IZAJE Y CALIBRACIONES', 14, 9.5);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Empresa: ${companyName}  |  Transporte de Cargas Líquidas (Petróleo/Gasolina/Agua) y Sólidas (Material Tubular)  |  Fecha: ${today}`,
    14,
    15.5
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(251, 191, 36);
  doc.text(
    `SGC — Código de Registro: ${sgcCode}  |  Procedimiento: ${sgcProcedure}  |  Revisión: Rev. ${sgcRevision}  |  Vigencia: ${sgcValidityDate}`,
    14,
    21
  );

  // Resumen Ejecutivo de Semáforo (Total / Vigentes / Por Vencer / Vencidos)
  const allStatuses = [
    ...tanksAndHydros.map((t) => computeExpiryStatus([t.expiryDate], 30, t.operationalState === 'fuera_de_servicio').status),
    ...cisterns.map((c) => computeCisternStatus(c).status),
    ...drivers.map((d) => computeExpiryStatus([d.hydroExpiryDate], 30, !!d.suspended).status),
    ...instruments.map((ins) => computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService).status),
    ...riggingGear.map((r) => computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte').status)
  ];
  const countValid = allStatuses.filter((s) => s === 'vigente').length;
  const countWarn = allStatuses.filter((s) => s === 'por_vencer').length;
  const countExp = allStatuses.filter((s) => s === 'vencido').length;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 28, 269, 9, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(`RESUMEN DE CUMPLIMIENTO:  TOTAL REGISTROS: ${allStatuses.length}`, 18, 33.8);
  doc.setTextColor(21, 128, 61);
  doc.text(`VIGENTES (>30d): ${countValid}`, 115, 33.8);
  doc.setTextColor(180, 83, 9);
  doc.text(`POR VENCER (<=30d): ${countWarn}`, 175, 33.8);
  doc.setTextColor(185, 28, 28);
  doc.text(`VENCIDOS / BLOQUEO: ${countExp}`, 232, 33.8);

  const statusCellHook = (data: any) => {
    if (data.section === 'body' && data.column.index === data.table.columns.length - 1) {
      const txt = String(data.cell.raw || '').toUpperCase();
      if (txt.includes('VENCIDO')) {
        data.cell.styles.textColor = [185, 28, 28];
        data.cell.styles.fillColor = [254, 242, 242];
        data.cell.styles.fontStyle = 'bold';
      } else if (txt.includes('POR VENCER')) {
        data.cell.styles.textColor = [180, 83, 9];
        data.cell.styles.fillColor = [255, 251, 235];
        data.cell.styles.fontStyle = 'bold';
      } else if (txt.includes('VIGENTE')) {
        data.cell.styles.textColor = [21, 128, 61];
        data.cell.styles.fillColor = [240, 253, 244];
        data.cell.styles.fontStyle = 'bold';
      }
    }
  };

  let y = 42;

  // 1. Hidrogrúas
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('1. HIDROGRÚAS — CONTROL DE CERTIFICACIONES', 14, y);

  autoTable(doc, {
    startY: y + 2,
    head: [['Ítem', 'Montada sobre unidad', 'Serie N°', 'Certificado N°', 'Vto. Certificación', 'Marca', 'Modelo', 'Capacidad', 'Estado']],
    body: tanksAndHydros.map((t, idx) => {
      const st = computeExpiryStatus([t.expiryDate], 30, t.operationalState === 'fuera_de_servicio');
      return [
        String(idx + 1),
        t.mountedUnit || `${t.internalCode} (${t.plateOrSerial})`,
        t.serialNumber || '-',
        t.certificateNumber || '-',
        t.expiryDate || '-',
        t.brand || t.brandModel,
        t.model || '-',
        t.capacitySpec || '-',
        statusText(st.status)
      ];
    }),
    styles: { fontSize: 7.2, cellPadding: 1.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    didParseCell: statusCellHook
  });

  y = (doc as any).lastAutoTable.finalY + 7;

  // 2. Certificación de Cisternas - Control de Pernos - Equipos de Cargas Peligrosas
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('2. CERTIFICACIÓN DE CISTERNAS — CONTROL DE PERNOS — EQUIPOS DE CARGAS PELIGROSAS', 14, y);

  autoTable(doc, {
    startY: y + 2,
    head: [['Tractor', 'TK', 'Visual Int. (2a)', 'Visual Ext. (1a)', 'Estanqueidad (5a)', 'Espesores (4a)', 'Perno/Plato 1era', 'Perno/Plato 2da', 'Estado / Obs.']],
    body: cisterns.map((c) => {
      const st = computeCisternStatus(c);
      const prog = c.operationalState === 'a_programar';
      return [
        c.tractorUnit || '-',
        c.tankCode,
        prog ? 'a programar' : c.internalVisualExpiry || '-',
        prog ? 'a programar' : c.externalVisualExpiry || '-',
        prog ? 'a programar' : c.tightnessTestExpiry || '-',
        prog ? 'a programar' : c.thicknessControlExpiry || '-',
        c.pinPlateNotApplicable ? 'N/A' : prog ? 'a programar' : c.pinPlateFirstDate || '-',
        c.pinPlateNotApplicable ? 'N/A' : c.pinPlateSecondDate || '-',
        `${statusText(st.status)}${c.observations ? ` — ${c.observations}` : ''}`
      ];
    }),
    styles: { fontSize: 7.0, cellPadding: 1.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    didParseCell: statusCellHook
  });

  // Página 2: Operadores + Equipos Calibrados + Izaje
  doc.addPage('a4', 'landscape');
  y = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('3. OPERADORES DE HIDROGRÚAS', 14, y);

  autoTable(doc, {
    startY: y + 2,
    head: [['Ítem', 'Nombre', 'Fecha Evaluación', 'Fecha Vencimiento', 'Sector de Ocupación', 'Empresa que Capacita', 'N° Certificado', 'Estado']],
    body: drivers.map((d, idx) => {
      const st = computeExpiryStatus([d.hydroExpiryDate], 30, !!d.suspended);
      return [
        String(idx + 1),
        d.fullName,
        d.evaluationDate || '-',
        d.hydroExpiryDate || '-',
        d.occupationSector || '-',
        d.hydroCertEntity || '-',
        d.hydroCertNumber || '-',
        statusText(st.status)
      ];
    }),
    styles: { fontSize: 7.2, cellPadding: 1.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    didParseCell: statusCellHook
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('4. CONTROL DE EQUIPOS CALIBRADOS', 14, y);

  autoTable(doc, {
    startY: y + 2,
    head: [['Fecha Calibración', 'Vencimiento', 'Ubicación', 'Tipo de Instrumento', 'N° de ID de Equipo', 'Marca', 'Último Chequeo', 'Observaciones / Estado']],
    body: instruments.map((ins) => {
      const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
      return [
        ins.calibrationDate || '-',
        ins.expiryDate || '-',
        ins.assignedSectorOrUnit || '-',
        INSTRUMENT_TYPE_LABELS[ins.instrumentType] || ins.name,
        ins.internalCode || ins.serialNumber || '-',
        ins.brandModel || '-',
        ins.bumpTestOrCheckDate || '-',
        `${ins.notes || ''} (${statusText(st.status)})`.trim()
      ];
    }),
    styles: { fontSize: 7.2, cellPadding: 1.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    didParseCell: statusCellHook
  });

  if (riggingGear.length > 0) {
    y = (doc as any).lastAutoTable.finalY + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('5. ELEMENTOS DE IZAJE (ESLINGAS, GRILLETES, FAJAS, SOGAS)', 14, y);

    autoTable(doc, {
      startY: y + 2,
      head: [['Tag', 'Elemento', 'Norma / Marca', 'Serie', 'WLL (Tn)', 'Medida', 'Color Trim.', 'Certificado', 'Vencimiento', 'Unidad Asignada', 'Estado']],
      body: riggingGear.map((r) => {
        const st = computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte');
        return [
          r.tagCode,
          RIGGING_TYPE_LABELS[r.elementType] || r.elementType,
          r.brandOrNorm,
          r.serialNumber,
          `${r.wllTons} Tn`,
          r.lengthOrDiameter,
          r.quarterColorCode.toUpperCase(),
          `${r.certifyingEntity} (${r.certificateNumber})`,
          r.expiryDate,
          r.assignedUnit,
          statusText(st.status)
        ];
      }),
      styles: { fontSize: 7.0, cellPadding: 1.8 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      didParseCell: statusCellHook
    });
  }

  y = (doc as any).lastAutoTable.finalY + 10;
  drawJsPdfSignatures(doc, {
    startY: y,
    box1: {
      title: 'JEFE DE OPERACIONES / BASE',
      subtitle: 'Firma y Aclaración'
    },
    box2: {
      title: 'RESPONSABLE DE HIGIENE Y SEGURIDAD',
      isProfessional: true
    }
  });

  // Pie de página corporativo y paginación en todas las hojas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.line(14, 201, 283, 201);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${companyName} · ${sgcCode} Rev.${sgcRevision} · Emitido con Asistente HYS (${today})`, 14, 205);
    doc.text(`Página ${p} de ${totalPages}`, 283, 205, { align: 'right' });
  }

  void printOrDownloadJsPdf(doc, `Tablero_Control_Hidrogruas_Tanques_Izaje_${new Date().toISOString().slice(0, 10)}.pdf`, true);
}
