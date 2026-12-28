import { printOrDownloadJsPdf } from './pdfHelper';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawJsPdfSignatures } from './jsPdfSignatureHelper';

export interface AlcoholDrugTestRecord {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  type: 'alcoholemia' | 'drogas' | 'ambos';
  result: 'negativo' | 'positivo' | 'negativa';
  reason?: 'aleatorio' | 'pre_ingreso' | 'post_accidente' | 'sospecha' | 'seguimiento';
  reading?: string; // 1ª lectura (ej: 0,00 g/L)
  counterTestTime?: string; // Hora contraprueba (15-20 min)
  counterTestReading?: string; // 2ª lectura confirmación
  drugPanel?: string[]; // THC, COC, AMP, BZO, OPI, MET
  kitLot?: string;
  chainOfCustodyCode?: string;
  deviceId?: string;
  deviceCalibrationExpiry?: string;
  consentSigned?: boolean;
  witnessName?: string;
  operatorName?: string;
  workerSignature?: string;
  witnessSignature?: string;
  evidencePhoto?: string;
  actionTaken?: string;
  notes?: string;
}

export interface AlcoholDrugWorkerRecord {
  id: string;
  companyId?: string;
  fullName: string;
  dni: string;
  sector?: string;
  tests: AlcoholDrugTestRecord[];
}

export interface SgcHeaderInfo {
  code: string;
  revision: string;
  date: string;
}

const REASON_LABELS: Record<string, string> = {
  aleatorio: 'Control Aleatorio (Sorteo)',
  pre_ingreso: 'Pre-ingreso / Inicio de Turno',
  post_accidente: 'Post-Accidente / Incidente',
  sospecha: 'Sospecha Fundada',
  seguimiento: 'Seguimiento / Reincorporación'
};

const TYPE_LABELS: Record<string, string> = {
  ambos: 'Alcoholemia + Sustancias Psicoactivas (P.S.A.)',
  alcoholemia: 'Control de Alcoholemia (Etilómetro)',
  drogas: 'Control de Drogas / P.S.A. (Panel Multiparámetro)'
};

export function exportIndividualControlActPdf(params: {
  worker: AlcoholDrugWorkerRecord;
  test: AlcoholDrugTestRecord;
  companyName: string;
  sgcHeader: SgcHeaderInfo;
}) {
  const { worker, test, companyName, sgcHeader } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const emittedAt = new Date().toLocaleDateString('es-AR');

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setFillColor(test.result === 'negativo' ? 16 : 220, test.result === 'negativo' ? 185 : 38, test.result === 'negativo' ? 129 : 38);
  doc.rect(0, 25, 210, 1.8, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('ACTA INDIVIDUAL DE CONTROL DE ALCOHOLEMIA Y DROGAS (P.S.A.)', 14, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `Empresa: ${companyName}  |  Cód: ${sgcHeader.code} Rev. ${sgcHeader.revision}  |  Emitido: ${emittedAt}`,
    14,
    17
  );
  doc.text(
    'Marco Legal: Ley 19.587 · Ley 24.449 / Ley 27.714 (Alcohol Cero) · Confidencialidad Ley 26.529',
    14,
    22
  );

  // Badge resultado
  const resLabel =
    test.result === 'negativo'
      ? 'RESULTADO: NEGATIVO (APTO)'
      : test.result === 'negativa'
      ? 'RESULTADO: NEGATIVA AL CONTROL (REHUSADO)'
      : 'RESULTADO: POSITIVO (ACTIVAR PROTOCOLO P.S.A.)';

  doc.setFillColor(test.result === 'negativo' ? 236 : 254, test.result === 'negativo' ? 253 : 242, test.result === 'negativo' ? 245 : 242);
  doc.setDrawColor(test.result === 'negativo' ? 16 : 220, test.result === 'negativo' ? 185 : 38, test.result === 'negativo' ? 129 : 38);
  doc.roundedRect(14, 31, 182, 10, 2, 2, 'FD');
  doc.setTextColor(test.result === 'negativo' ? 6 : 153, test.result === 'negativo' ? 95 : 27, test.result === 'negativo' ? 70 : 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(resLabel, 105, 37.5, { align: 'center' });

  // Datos principales
  autoTable(doc, {
    startY: 45,
    theme: 'grid',
    head: [['DATOS DEL TRABAJADOR Y DEL PROCEDIMIENTO', 'DETALLE']],
    body: [
      ['Apellido y Nombre', worker.fullName],
      ['DNI', worker.dni],
      ['Sector / Área', worker.sector || 'No especificado'],
      ['Fecha y Hora del Control', `${test.date}${test.time ? ` — ${test.time} hs` : ''}`],
      ['Tipo de Ensayo', TYPE_LABELS[test.type] || test.type],
      ['Motivo del Control', REASON_LABELS[test.reason || 'aleatorio'] || 'Control Aleatorio'],
      ['Consentimiento Informado', test.consentSigned ? 'SÍ — Aceptado voluntariamente por el trabajador' : 'NO REGISTRADO / REHUSADO'],
      ['Operador / Evaluador', test.operatorName || 'Servicio de Higiene y Seguridad / Medicina Laboral'],
      ['Testigo Presencial', test.witnessName || 'Sin testigo consignado']
    ],
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 68 } }
  });

  // Trazabilidad metrológica y resultados
  const yAfterInfo = (doc as any).lastAutoTable.finalY + 5;
  autoTable(doc, {
    startY: yAfterInfo,
    theme: 'grid',
    head: [['TRAZABILIDAD METROLÓGICA, CONTRAPRUEBA Y PANEL P.S.A.', 'VALOR / ESTADO']],
    body: [
      ['1ª Lectura / Resultado Inicial', test.reading || (test.result === 'negativa' ? 'Rehusó realizarse el control' : '0,00 g/L')],
      ['Contraprueba (15–20 min)', test.counterTestReading ? `${test.counterTestReading}${test.counterTestTime ? ` (Hora: ${test.counterTestTime} hs)` : ''}` : 'No requerida / No registrada'],
      ['Equipo / Alcoholímetro', test.deviceId || 'No especificado'],
      ['Venc. Calibración Equipo', test.deviceCalibrationExpiry || 'Verificar certificado vigente'],
      ['Panel de Drogas Evaluado', test.drugPanel && test.drugPanel.length > 0 ? test.drugPanel.join(', ') : 'N/A'],
      ['Lote Kit / Cadena de Custodia', [test.kitLot ? `Lote: ${test.kitLot}` : '', test.chainOfCustodyCode ? `Precinto: ${test.chainOfCustodyCode}` : ''].filter(Boolean).join(' | ') || 'N/A'],
      ['Medida / Actuación Adoptada', test.actionTaken || (test.result === 'negativo' ? 'Habilitado para operar con normalidad.' : 'Retiro preventivo del puesto y derivación a Medicina Laboral / RRHH.')],
      ['Observaciones', test.notes || 'Sin observaciones adicionales.']
    ],
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 68 } }
  });

  let nextY = (doc as any).lastAutoTable.finalY + 6;

  // Foto de evidencia (ticket/display) si existe
  if (test.evidencePhoto && test.evidencePhoto.startsWith('data:image/')) {
    if (nextY > 205) {
      doc.addPage();
      nextY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('EVIDENCIA FOTOGRÁFICA (DISPLAY / TICKET DEL EQUIPO):', 14, nextY);
    try {
      const fmt = test.evidencePhoto.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(test.evidencePhoto, fmt, 14, nextY + 2, 58, 38);
      nextY += 44;
    } catch {
      nextY += 6;
    }
  }

  // Cláusula de confidencialidad
  if (nextY > 235) {
    doc.addPage();
    nextY = 20;
  }
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Documento confidencial amparado por la Ley 26.529 (Derechos del Paciente) y política interna P.S.A. El trabajador certifica haber presenciado la apertura de boquilla/kit estéril y la lectura del resultado.',
    14,
    nextY,
    { maxWidth: 182 }
  );
  nextY += 10;

  // Firmas (Trabajador + Testigo + Profesional)
  const sigY = Math.min(nextY, 245);
  if (test.workerSignature && test.workerSignature.startsWith('data:image/')) {
    try {
      doc.addImage(test.workerSignature, 'PNG', 18, sigY, 48, 16);
    } catch {}
  }
  if (test.witnessSignature && test.witnessSignature.startsWith('data:image/')) {
    try {
      doc.addImage(test.witnessSignature, 'PNG', 82, sigY, 48, 16);
    } catch {}
  }

  doc.setDrawColor(100, 116, 139);
  doc.line(16, sigY + 18, 70, sigY + 18);
  doc.line(80, sigY + 18, 134, sigY + 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('FIRMA DEL TRABAJADOR', 43, sigY + 22, { align: 'center' });
  doc.text('FIRMA DEL TESTIGO', 107, sigY + 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`${worker.fullName} (DNI ${worker.dni})`, 43, sigY + 26, { align: 'center', maxWidth: 54 });
  doc.text(test.witnessName || 'Aclaración y DNI', 107, sigY + 26, { align: 'center', maxWidth: 54 });

  // Firma profesional en la tercera columna si entra, o debajo
  drawJsPdfSignatures(doc, {
    startY: sigY + 32 > 265 ? 20 : sigY + 30,
    box1: { title: 'OPERADOR / EVALUADOR', subtitle: test.operatorName || 'Firma y Aclaración' },
    box2: { title: 'RESPONSABLE DE HIGIENE Y SEGURIDAD', isProfessional: true }
  });

  void printOrDownloadJsPdf(doc, `Acta_PSA_${worker.dni.replace(/\D/g, '')}_${test.date}.pdf`, true);
}

export function exportRandomDrawActPdf(params: {
  selectedWorkers: AlcoholDrugWorkerRecord[];
  totalEligible: number;
  seed: string;
  timestamp: string;
  prioritizeMissingQ: boolean;
  cuatrimestre: number;
  companyName: string;
  sgcHeader: SgcHeaderInfo;
}) {
  const { selectedWorkers, totalEligible, seed, timestamp, prioritizeMissingQ, cuatrimestre, companyName, sgcHeader } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setFillColor(59, 130, 246);
  doc.rect(0, 23, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('ACTA DE SORTEO ALEATORIO — CONTROL DE ALCOHOLEMIA Y P.S.A.', 14, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Empresa: ${companyName}  |  Cód: ${sgcHeader.code} Rev. ${sgcHeader.revision}  |  Fecha/Hora: ${timestamp}`, 14, 16.5);
  doc.text(`Semilla de auditoría: ${seed}  |  Universo elegible: ${totalEligible} trabajadores`, 14, 21);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.text(
    `Criterio de selección: Sorteo aleatorio imparcial (${prioritizeMissingQ ? `priorizando personal sin control en el ${cuatrimestre}° cuatrimestre` : 'nómina completa activa'}).`,
    14,
    31
  );

  autoTable(doc, {
    startY: 36,
    head: [['#', 'Apellido y Nombre', 'DNI', 'Sector', 'Estado Control']],
    body: selectedWorkers.map((w, i) => [
      String(i + 1),
      w.fullName,
      w.dni,
      w.sector || '-',
      'Pendiente de realización'
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' }
  });

  const y = (doc as any).lastAutoTable.finalY + 12;
  drawJsPdfSignatures(doc, {
    startY: y,
    box1: { title: 'TESTIGO / REPRESENTANTE GREMIAL / RRHH', subtitle: 'Firma y Aclaración' },
    box2: { title: 'RESPONSABLE DE HIGIENE Y SEGURIDAD', isProfessional: true }
  });

  void printOrDownloadJsPdf(doc, `Acta_Sorteo_PSA_${new Date().toISOString().slice(0, 10)}.pdf`, true);
}
