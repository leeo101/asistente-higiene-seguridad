import { printOrDownloadJsPdf } from './pdfHelper';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PTSProcedure } from '../data/ptsProcedureData';
import { drawJsPdfSignatures, getSavedProfessionalData } from './jsPdfSignatureHelper';

function formatDateAr(iso?: string): string {
  if (!iso) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function generatePTSDocumentPdf(
  procedure: PTSProcedure,
  companyName: string = 'Establecimiento Industrial',
  companyCuit: string = '30-XXXXXXXX-X'
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // ─── PÁGINA 1: PROCEDIMIENTO DE TRABAJO SEGURO ──────────────────────────
  // Barra superior Industrial Técnico (#0F172A + #F59E0B)
  doc.setFillColor(15, 23, 42);
  doc.rect(14, 8, pageWidth - 28, 3.2, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(14, 11.2, pageWidth - 28, 1, 'F');

  // Encabezado ISO 45001 / ISO 9001
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.35);
  doc.rect(14, 12.2, pageWidth - 28, 23);

  // Cuadrícula del encabezado
  doc.line(60, 12.2, 60, 35.2);
  doc.line(152, 12.2, 152, 35.2);
  doc.line(152, 18, pageWidth - 14, 18);
  doc.line(152, 23.8, pageWidth - 14, 23.8);
  doc.line(152, 29.5, pageWidth - 14, 29.5);

  // Nombre de Empresa
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const companyLines = doc.splitTextToSize(companyName.toUpperCase(), 42);
  doc.text(companyLines, 37, 20.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`CUIT: ${companyCuit}`, 37, 31.5, { align: 'center' });

  // Título Central
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('PROCEDIMIENTO DE TRABAJO SEGURO (PTS)', 106, 19.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(procedure.title.length > 52 ? procedure.title.substring(0, 50) + '...' : procedure.title, 106, 25.5, { align: 'center' });
  doc.setFontSize(6.3);
  doc.setTextColor(71, 85, 105);
  doc.text('SISTEMA DE GESTIÓN DE SEGURIDAD Y SALUD EN EL TRABAJO — ISO 45001 / LEY 19.587', 106, 31.2, { align: 'center' });

  // Control Documental Derecho
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.text(`CÓDIGO: ${procedure.code}`, 154.5, 16);
  doc.setFont('helvetica', 'normal');
  doc.text(`VERSIÓN: ${procedure.version}`, 154.5, 21.8);
  doc.text(`VIGENCIA: ${formatDateAr(procedure.effectiveDate)}`, 154.5, 27.5);
  doc.text(`PRÓX. REV.: ${formatDateAr(procedure.nextReviewDate)}`, 154.5, 33.2);

  let currentY = 40;
  const ensureSpace = (needed: number) => {
    if (currentY + needed > 272) {
      doc.addPage();
      currentY = 18;
    }
  };

  const drawSectionBar = (y: number, label: string) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, pageWidth - 28, 6, 'F');
    doc.setFillColor(245, 158, 11);
    doc.rect(14, y, 2, 6, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(label, 19, y + 4.2);
  };

  // 1. OBJETIVO, ALCANCE Y RESPONSABILIDADES
  drawSectionBar(currentY, '1. OBJETIVO, ALCANCE Y RESPONSABILIDADES');

  currentY += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('Objetivo:', 16, currentY);
  doc.setFont('helvetica', 'normal');
  const objectiveLines = doc.splitTextToSize(procedure.objective || '-', pageWidth - 32);
  doc.text(objectiveLines, 16, currentY + 3.5);
  currentY += 4.5 + objectiveLines.length * 3.5;

  ensureSpace(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Alcance:', 16, currentY);
  doc.setFont('helvetica', 'normal');
  const scopeLines = doc.splitTextToSize(procedure.scope || '-', pageWidth - 32);
  doc.text(scopeLines, 16, currentY + 3.5);
  currentY += 4.5 + scopeLines.length * 3.5;

  if (procedure.responsibilities) {
    const respLines = doc.splitTextToSize(procedure.responsibilities, pageWidth - 32);
    ensureSpace(8 + respLines.length * 3.5);
    doc.setFont('helvetica', 'bold');
    doc.text('Responsabilidades:', 16, currentY);
    doc.setFont('helvetica', 'normal');
    doc.text(respLines, 16, currentY + 3.5);
    currentY += 5.5 + respLines.length * 3.5;
  } else {
    currentY += 1.5;
  }

  // 2. EPP OBLIGATORIO
  ensureSpace(14 + (procedure.requiredPPE?.length || 0) * 4);
  drawSectionBar(currentY, '2. ELEMENTOS DE PROTECCIÓN PERSONAL (EPP) OBLIGATORIOS (RES. SRT 299/11)');

  currentY += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  (procedure.requiredPPE || []).forEach((ppe) => {
    const ppeLines = doc.splitTextToSize(`• ${ppe}`, pageWidth - 36);
    ensureSpace(ppeLines.length * 3.8 + 2);
    doc.text(ppeLines, 18, currentY);
    currentY += ppeLines.length * 3.8;
  });

  currentY += 3;

  // 3. VERIFICACIONES PREVIAS
  const checkLines = doc.splitTextToSize(procedure.preliminaryChecks || '-', pageWidth - 32);
  ensureSpace(12 + checkLines.length * 3.5);
  drawSectionBar(currentY, '3. VERIFICACIONES Y CONDICIONES PREVIAS DE SEGURIDAD');

  currentY += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(checkLines, 16, currentY);
  currentY += checkLines.length * 3.5 + 4;

  // 4. PASO A PASO OPERATIVO SEGURO (Tabla con AutoTable)
  const stepRows = procedure.steps.map((st) => [
    String(st.stepNumber),
    st.activityTitle,
    st.hazardRisk,
    st.controlMeasure
  ]);

  autoTable(doc, {
    startY: currentY,
    head: [['#', 'Etapa Operativa', 'Peligro / Riesgo Asociado', 'Medida Preventiva Obligatoria']],
    body: stepRows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 7.2,
      fontStyle: 'bold',
      halign: 'center'
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 40, fontStyle: 'bold' },
      2: { cellWidth: 50 },
      3: { cellWidth: 84 }
    },
    styles: {
      fontSize: 6.5,
      cellPadding: 2,
      overflow: 'linebreak'
    }
  });

  let afterTableY = (doc as any).lastAutoTable.finalY + 6;

  // Si queda poco espacio, añadir página
  if (afterTableY > 215) {
    doc.addPage();
    afterTableY = 20;
  }

  // 5. PROHIBICIONES EXPRESAS
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  const prohibitionLinesList = (procedure.prohibitions || []).map((p) =>
    doc.splitTextToSize(`- ${p}`, pageWidth - 38)
  );
  const totalProbLines = prohibitionLinesList.reduce((acc, lines) => acc + lines.length, 0);
  const probBoxHeight = Math.max(12, 8 + totalProbLines * 3.8);

  if (afterTableY + probBoxHeight > 272) {
    doc.addPage();
    afterTableY = 20;
  }

  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(239, 68, 68);
  doc.roundedRect(14, afterTableY, pageWidth - 28, probBoxHeight, 1, 1, 'FD');

  doc.setTextColor(185, 28, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('5. PROHIBICIONES EXPRESAS DE SEGURIDAD', 18, afterTableY + 4.5);

  let probY = afterTableY + 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(15, 23, 42);
  prohibitionLinesList.forEach((lines) => {
    doc.text(lines, 18, probY);
    probY += lines.length * 3.8;
  });

  afterTableY = afterTableY + probBoxHeight + 5;

  // 6. ACTUACIÓN ANTE EMERGENCIAS
  const emergLines = doc.splitTextToSize(procedure.emergencyProtocol || '-', pageWidth - 32);
  if (afterTableY + 12 + emergLines.length * 3.6 > 265) {
    doc.addPage();
    afterTableY = 20;
  }

  drawSectionBar(afterTableY, '6. PROTOCOLO DE ACTUACIÓN ANTE EMERGENCIAS Y ACCIDENTES');

  afterTableY += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(emergLines, 16, afterTableY);

  afterTableY += emergLines.length * 3.6 + 8;

  // 7. CUADRO DE FIRMAS DE CONTROL DOCUMENTAL NORMALIZADO
  const proData = getSavedProfessionalData();
  const prepTitle = (procedure.preparedByTitle || proData.profession || 'ELABORÓ (SERVICIO HYS)').toUpperCase();
  const prepName = (procedure.preparedBy || proData.name || 'RESPONSABLE HYS').toUpperCase();
  const prepLic = procedure.preparedByLicense || proData.license || null;
  const prepSig = procedure.preparedBySignature || proData.signature;
  const prepStamp = proData.stamp;

  drawJsPdfSignatures(doc, {
    startY: afterTableY,
    maxY: 245,
    box1: {
      title: prepTitle,
      subtitle: prepName,
      license: prepLic,
      signatureUrl: prepSig,
      stampUrl: prepStamp,
      isProfessional: true
    },
    box2: {
      title: 'REVISÓ (PRODUCCIÓN / PLANTA)',
      subtitle: (procedure.reviewedBy || 'JEFE DE PLANTA').toUpperCase(),
      secondarySubtitle: 'Revisión Técnica de Operaciones',
      signatureUrl: procedure.reviewedBySignature || null,
      isProfessional: false
    },
    box3: {
      title: 'APROBÓ (DIRECCIÓN)',
      subtitle: (procedure.approvedBy || 'GERENCIA DE OPERACIONES').toUpperCase(),
      secondarySubtitle: 'Aprobación y Puesta en Vigencia',
      signatureUrl: procedure.approvedBySignature || null,
      isProfessional: false
    }
  });

  // ─── PÁGINA 2 / ANEXO: PLANILLA DE DIFUSIÓN Y TOMA DE CONOCIMIENTO ──────
  doc.addPage();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 22, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 22, pageWidth, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('REGISTRO DE DIFUSIÓN Y TOMA DE CONOCIMIENTO', 14, 10);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Constancia de notificación del procedimiento: ${procedure.code} (${procedure.version}) — ${procedure.title}`, 14, 16.5);

  const ackRows = procedure.acknowledgements && procedure.acknowledgements.length > 0
    ? procedure.acknowledgements.map((ack, i) => [
        String(i + 1),
        ack.workerName,
        ack.workerDni,
        ack.sector,
        formatDateAr(ack.acknowledgedDate),
        ack.signed ? 'FIRMA REGISTRADA (DIGITAL)' : 'PENDIENTE'
      ])
    : [
        ['1', 'Operario Asignado 1', 'DNI: XX.XXX.XXX', 'Sector Operativo', 'Fecha de difusión', 'Firma física / digital'],
        ['2', 'Operario Asignado 2', 'DNI: XX.XXX.XXX', 'Sector Operativo', 'Fecha de difusión', 'Firma física / digital'],
        ['3', 'Operario Asignado 3', 'DNI: XX.XXX.XXX', 'Sector Operativo', 'Fecha de difusión', 'Firma física / digital']
      ];

  autoTable(doc, {
    startY: 28,
    head: [['#', 'Nombre y Apellido del Trabajador', 'DNI / CUIL', 'Puesto / Sector', 'Fecha Notificación', 'Acuse de Recibo / Firma']],
    body: ackRows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center'
    },
    styles: { fontSize: 7, cellPadding: 2.5 }
  });

  const legalFinalY = (doc as any).lastAutoTable.finalY + 12;
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Declaro haber recibido copia, leído y comprendido en su totalidad las directivas del presente Procedimiento de Trabajo Seguro, comprometiéndome a cumplir estrictamente con las medidas de prevención aquí establecidas conforme al Art. 10 de la Ley N° 19.587.',
    14,
    legalFinalY,
    { maxWidth: pageWidth - 28 }
  );

  // Numeración de páginas en todo el documento
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Procedimiento ${procedure.code} (${procedure.version}) — ${companyName} | Página ${i} de ${totalPages}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 6,
      { align: 'center' }
    );
  }

  void printOrDownloadJsPdf(doc, `Procedimiento_PTS_${procedure.code}_${procedure.title.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`, true);
}
