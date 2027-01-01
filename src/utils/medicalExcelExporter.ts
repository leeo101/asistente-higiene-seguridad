import ExcelJS from 'exceljs';
import { normalizeClearanceState, type MedicalRecord, type MedicalExamType, type MedicalFitnessVerdict } from '../types/medical';
import { OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA } from './srtProtocols';

export function getMedicalDaysRemaining(expirationDate?: string): number | null {
  if (!expirationDate) return null;
  const exp = new Date(expirationDate + 'T23:59:59');
  if (isNaN(exp.getTime())) return null;
  return Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function getMedicalStatusCategory(record: MedicalRecord): 'no_apto' | 'expired' | 'expiring' | 'preexistencia' | 'valid' {
  if (record.result === 'no_apto' || record.result === 'no_apto_temporario') return 'no_apto';
  const days = getMedicalDaysRemaining(record.expirationDate);
  if (days !== null && days < 0) return 'expired';
  if (days !== null && days <= 30) return 'expiring';
  if (
    record.result === 'apto_con_preexistencias' ||
    (record.result as any) === 'preexistencias' ||
    record.result === 'apto_con_restricciones'
  ) {
    return 'preexistencia';
  }
  return 'valid';
}

/**
 * Cruza el DNI del trabajador contra las declaraciones RAR cargadas (Res. SRT 37/10)
 * para sugerir estudios periódicos ESOP obligatorios según agentes de riesgo declarados.
 */
export function detectRarSuggestedStudiesForDni(dni: string): { agents: string[]; studies: string[] } {
  const cleanDni = dni.replace(/\D/g, '');
  if (cleanDni.length < 6) return { agents: [], studies: [] };

  try {
    const raw = localStorage.getItem('rar_surveys_db');
    if (!raw) return { agents: [], studies: [] };
    const surveys = JSON.parse(raw);
    if (!Array.isArray(surveys)) return { agents: [], studies: [] };

    const agentsSet = new Set<string>();
    const studiesSet = new Set<string>();

    surveys.forEach((s: any) => {
      const payroll = s.nomina || s.workers || [];
      payroll.forEach((w: any) => {
        const wDni = String(w.cuil || w.dni || '').replace(/\D/g, '');
        if (!wDni || !wDni.includes(cleanDni)) return;
        const workerAgents: string[] = Array.isArray(w.agentes)
          ? w.agentes.map((a: any) => (typeof a === 'string' ? a : `${a.codigo || ''} ${a.nombre || ''}`))
          : [];
        workerAgents.forEach((ag) => {
          const lower = ag.toLowerCase();
          agentsSet.add(ag.trim());
          if (lower.includes('ruido') || lower.includes('80001')) studiesSet.add('Audiometría Tonal');
          if (lower.includes('polvo') || lower.includes('sílice') || lower.includes('humo') || lower.includes('soldadura')) {
            studiesSet.add('Espirometría');
            studiesSet.add('Rx Tórax');
          }
          if (lower.includes('carga') || lower.includes('ergonom') || lower.includes('postura')) {
            studiesSet.add('Rx Columna Lumbosacra');
          }
          if (lower.includes('plomo') || lower.includes('benceno') || lower.includes('solvente') || lower.includes('químic')) {
            studiesSet.add('Laboratorio Completo');
          }
          if (lower.includes('vibraci') || lower.includes('calor') || lower.includes('térmic')) {
            studiesSet.add('Electrocardiograma (ECG)');
          }
        });
      });
    });

    return { agents: Array.from(agentsSet), studies: Array.from(studiesSet) };
  } catch {
    return { agents: [], studies: [] };
  }
}

function formatDateAr(iso?: string): string {
  if (!iso) return '—';
  const str = String(iso).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return iso;
}

export async function exportMedicalAptitudesExcel(exams: MedicalRecord[], companyName: string, confidentialMode: boolean) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Asistente HYS';
  wb.created = new Date();

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };
  const darkHeaderBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF334155' } },
    bottom: { style: 'thin', color: { argb: 'FF334155' } },
    left: { style: 'thin', color: { argb: 'FF334155' } },
    right: { style: 'thin', color: { argb: 'FF334155' } },
  };

  // ═══ HOJA 1: PADRÓN COMPLETO RES. SRT 37/10 ═══
  const ws = wb.addWorksheet('Padron_Res_37_10', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 },
    },
    views: [{ state: 'frozen', xSplit: 2, ySplit: 5 }],
  });

  const emittedStr = new Date().toLocaleDateString('es-AR');

  // Fila 1: Banner Industrial Técnico
  ws.mergeCells('A1:P1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `PADRÓN DE APTITUDES MÉDICAS LABORALES (RES. S.R.T. N° 37/2010) — ${companyName.toUpperCase()}`;
  titleCell.font = { name: 'Calibri', bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  titleCell.border = { bottom: { style: 'thick', color: { argb: 'FFF59E0B' } } };
  ws.getRow(1).height = 28;

  // Fila 2: Marco legal + Emisión + Confidencialidad
  ws.mergeCells('A2:L2');
  const subCell = ws.getCell('A2');
  subCell.value = `Ley 19.587 · Res. S.R.T. 37/10 (Exámenes Preocupacionales, Periódicos y Egreso) · Secreto Médico Ley 26.529`;
  subCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  subCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  ws.mergeCells('M2:P2');
  const metaCell = ws.getCell('M2');
  metaCell.value = `Emisión: ${emittedStr}  |  ${confidentialMode ? 'MODO CONFIDENCIAL ACTIVO' : 'VISTA MÉDICA COMPLETA'}`;
  metaCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
  metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  metaCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 20;

  // Calcular KPIs
  let countValid = 0;
  let countExpiring = 0;
  let countPreex = 0;
  let countExpired = 0;
  let countNoApto = 0;
  exams.forEach((e) => {
    const c = getMedicalStatusCategory(e);
    if (c === 'valid') countValid++;
    else if (c === 'expiring') countExpiring++;
    else if (c === 'preexistencia') countPreex++;
    else if (c === 'expired') countExpired++;
    else if (c === 'no_apto') countNoApto++;
  });
  const totalCount = exams.length;
  const compliantPct = totalCount > 0 ? Math.round(((countValid + countPreex) / totalCount) * 100) : 0;

  // Fila 3: Strip KPIs
  const kpiBlocks = [
    { range: 'A3:C3', text: `TOTAL NÓMINA: ${totalCount}`, bg: 'FFF1F5F9', fg: 'FF0F172A' },
    { range: 'D3:F3', text: `VIGENTES APTOS: ${countValid}`, bg: 'FFDCFCE7', fg: 'FF166534' },
    { range: 'G3:I3', text: `POR VENCER (≤30d): ${countExpiring}`, bg: 'FFFEF3C7', fg: 'FF92400E' },
    { range: 'J3:L3', text: `OBSERVACIÓN / RESTRICCIÓN: ${countPreex}`, bg: 'FFEFF6FF', fg: 'FF1D4ED8' },
    { range: 'M3:N3', text: `VENCIDOS / NO APTOS: ${countExpired + countNoApto}`, bg: countExpired + countNoApto > 0 ? 'FFFEE2E2' : 'FFF1F5F9', fg: countExpired + countNoApto > 0 ? 'FFB91C1C' : 'FF475569' },
    { range: 'O3:P3', text: `CUMPLIMIENTO: ${compliantPct}%`, bg: 'FFFEF3C7', fg: 'FF92400E' },
  ];
  kpiBlocks.forEach((kb) => {
    ws.mergeCells(kb.range);
    const cell = ws.getCell(kb.range.split(':')[0]);
    cell.value = kb.text;
    cell.font = { name: 'Calibri', bold: true, size: 9, color: { argb: kb.fg } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: kb.bg } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = thinBorder;
  });
  ws.getRow(3).height = 22;
  ws.getRow(4).height = 6;

  // Fila 5: Encabezados
  const headers = [
    'Trabajador',
    'DNI / CUIL',
    'Puesto / Tarea',
    'Empresa',
    'A.R.T.',
    'Tipo Examen',
    'Fecha Examen',
    'Vencimiento',
    'Días Rest.',
    'Estado Vigencia',
    'Dictamen Clínico',
    'Habilitaciones Críticas',
    'Estudios Realizados',
    'Restricciones Operativas',
    confidentialMode ? 'Preexistencias (Confidencial)' : 'Preexistencias',
    'Clínica / Médico'
  ];

  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = darkHeaderBorder;
  });

  exams.forEach((e, idx) => {
    const cat = getMedicalStatusCategory(e);
    const days = getMedicalDaysRemaining(e.expirationDate);
    const statusLabel =
      cat === 'no_apto'
        ? 'NO APTO'
        : cat === 'expired'
        ? `VENCIDO (${Math.abs(days || 0)} d)`
        : cat === 'expiring'
        ? `POR VENCER (${days} d)`
        : cat === 'preexistencia'
        ? 'VIGENTE C/ OBS.'
        : 'VIGENTE';

    const clearances = [
      normalizeClearanceState(e.allowHeight, e.result) === 'si' ? 'Altura (>2m)' : '',
      normalizeClearanceState(e.allowConfined, e.result) === 'si' ? 'Esp. Confinados' : '',
      normalizeClearanceState(e.allowMachinery, e.result) === 'si' ? 'Autoelevador/Maq.' : '',
      normalizeClearanceState(e.allowElectrical, e.result) === 'si' ? 'Riesgo Eléctrico' : '',
      normalizeClearanceState(e.allowNightShift, e.result) === 'si' ? 'Turno Nocturno' : ''
    ]
      .filter(Boolean)
      .join(', ');

    const row = ws.addRow([
      e.workerName,
      e.dni,
      e.jobTitle || '—',
      e.company || companyName,
      e.artNombre || '—',
      OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[e.examType as MedicalExamType] || e.examType,
      formatDateAr(e.examDate),
      formatDateAr(e.expirationDate),
      days !== null ? days : '—',
      statusLabel,
      OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.verdictsMap[e.result as MedicalFitnessVerdict] || e.result,
      clearances || 'Estándar',
      (e.estudiosRealizados || []).join(', ') || '—',
      e.restricciones || '—',
      confidentialMode ? '[CONFIDENCIAL LEY 26.529]' : e.preexistencias || '—',
      [e.clinic, e.doctor, e.doctorLicense ? `Mat. ${e.doctorLicense}` : ''].filter(Boolean).join(' · ') || '—'
    ]);

    row.height = 22;
    const rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

    row.eachCell((cell, colNum) => {
      const isMono = colNum === 2 || colNum === 7 || colNum === 8 || colNum === 9;
      const isLeft = colNum === 1 || colNum === 3 || colNum === 4 || colNum === 12 || colNum === 13 || colNum === 14 || colNum === 15 || colNum === 16;
      cell.font = {
        name: isMono ? 'Consolas' : 'Calibri',
        bold: colNum === 1 || colNum === 9,
        size: 8.5,
        color: { argb: 'FF0F172A' }
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.alignment = { horizontal: isLeft ? 'left' : 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    });

    const stCell = row.getCell(10);
    if (cat === 'expired' || cat === 'no_apto') {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      stCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FFB91C1C' } };
    } else if (cat === 'expiring') {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      stCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF92400E' } };
    } else if (cat === 'preexistencia') {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      stCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF1D4ED8' } };
    } else {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      stCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF166534' } };
    }

    if (days !== null && days < 0) {
      row.getCell(9).font = { name: 'Consolas', bold: true, size: 8.5, color: { argb: 'FFDC2626' } };
    } else if (days !== null && days <= 30) {
      row.getCell(9).font = { name: 'Consolas', bold: true, size: 8.5, color: { argb: 'FFD97706' } };
    }
  });

  ws.autoFilter = { from: 'A5', to: 'P5' };

  // Bloque de firmas al pie
  const sigRowNum = ws.rowCount + 2;
  ws.mergeCells(`A${sigRowNum}:F${sigRowNum}`);
  ws.getCell(`A${sigRowNum}`).value = '____________________________________\nServicio de Medicina Laboral';
  ws.mergeCells(`K${sigRowNum}:P${sigRowNum}`);
  ws.getCell(`K${sigRowNum}`).value = '____________________________________\nResponsable de Higiene y Seguridad';
  ws.getRow(sigRowNum).height = 34;
  ['A', 'K'].forEach((c) => {
    const cell = ws.getCell(`${c}${sigRowNum}`);
    cell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
  });

  ws.columns = [
    { width: 25 }, { width: 14 }, { width: 19 }, { width: 20 },
    { width: 16 }, { width: 22 }, { width: 12 }, { width: 12 },
    { width: 10 }, { width: 18 }, { width: 23 }, { width: 24 },
    { width: 26 }, { width: 22 }, { width: 23 }, { width: 26 }
  ];

  // ═══ HOJA 2: ALERTAS DE VENCIMIENTO Y RESUMEN POR TIPO ═══
  const wsAlerts = wb.addWorksheet('Alertas_y_Resumen', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  wsAlerts.mergeCells('A1:H1');
  const alTitle = wsAlerts.getCell('A1');
  alTitle.value = `ALERTAS DE VENCIMIENTO Y NO APTOS (ACCIÓN REQUERIDA) — ${companyName.toUpperCase()}`;
  alTitle.font = { name: 'Calibri', bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  alTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  alTitle.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  alTitle.border = { bottom: { style: 'thick', color: { argb: 'FFF59E0B' } } };
  wsAlerts.getRow(1).height = 26;

  const alHdr = wsAlerts.addRow([
    'Prioridad', 'Trabajador', 'DNI / CUIL', 'Puesto', 'Tipo Examen', 'Vencimiento', 'Días Rest.', 'Acción Sugerida'
  ]);
  alHdr.height = 21;
  alHdr.eachCell((cell) => {
    cell.font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = darkHeaderBorder;
  });

  const priorityExams = exams
    .map((e) => ({ e, cat: getMedicalStatusCategory(e), days: getMedicalDaysRemaining(e.expirationDate) }))
    .filter((x) => x.cat === 'no_apto' || x.cat === 'expired' || x.cat === 'expiring')
    .sort((a, b) => (a.days ?? -9999) - (b.days ?? -9999));

  if (priorityExams.length === 0) {
    const okRow = wsAlerts.addRow(['SIN ALERTAS', 'Todo el personal evaluado posee aptitud vigente.', '', '', '', '', '', 'Mantener cronograma anual Res. SRT 37/10']);
    wsAlerts.mergeCells(`B${okRow.number}:G${okRow.number}`);
    okRow.height = 22;
    okRow.eachCell((c) => {
      c.font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FF166534' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      c.border = thinBorder;
    });
  } else {
    priorityExams.forEach(({ e, cat, days }, i) => {
      const prio = cat === 'no_apto' ? 'CRÍTICO — NO APTO' : cat === 'expired' ? 'ALTA — VENCIDO' : 'MEDIA — POR VENCER';
      const action =
        cat === 'no_apto'
          ? 'Bloquear asignación a tareas de riesgo / derivar a Medicina Laboral'
          : cat === 'expired'
          ? 'Programar examen periódico Res. 37/10 de inmediato con ART'
          : 'Gestionar turno de renovación antes del vencimiento';
      const r = wsAlerts.addRow([
        prio,
        e.workerName,
        e.dni,
        e.jobTitle || '—',
        OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[e.examType as MedicalExamType] || e.examType,
        formatDateAr(e.expirationDate),
        days !== null ? days : '—',
        action
      ]);
      r.height = 20;
      const bg = i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      r.eachCell((c, col) => {
        c.font = { name: col === 3 || col === 6 || col === 7 ? 'Consolas' : 'Calibri', size: 8.5, color: { argb: 'FF0F172A' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        c.alignment = { horizontal: col === 2 || col === 4 || col === 8 ? 'left' : 'center', vertical: 'middle', wrapText: true };
        c.border = thinBorder;
      });
      const pCell = r.getCell(1);
      pCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cat === 'expiring' ? 'FFFEF3C7' : 'FFFEE2E2' } };
      pCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: cat === 'expiring' ? 'FF92400E' : 'FFB91C1C' } };
    });
  }

  wsAlerts.autoFilter = { from: 'A2', to: 'H2' };
  wsAlerts.columns = [
    { width: 22 }, { width: 26 }, { width: 14 }, { width: 20 },
    { width: 22 }, { width: 13 }, { width: 11 }, { width: 38 }
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Aptitudes_Medicas_Res_37_10_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
