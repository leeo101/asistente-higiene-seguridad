import ExcelJS from 'exceljs';
import type { MedicalRecord, MedicalExamType, MedicalFitnessVerdict } from '../types/medical';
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

export async function exportMedicalAptitudesExcel(exams: MedicalRecord[], companyName: string, confidentialMode: boolean) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Asistente HYS';
  const ws = wb.addWorksheet('Aptitudes_Medicas_37_10');

  ws.mergeCells('A1:N1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `PADRÓN DE APTITUDES MÉDICAS LABORALES (RES. S.R.T. N° 37/2010) — ${companyName.toUpperCase()}`;
  titleCell.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 26;

  const headers = [
    'Trabajador',
    'DNI / CUIL',
    'Puesto',
    'Empresa',
    'Tipo Examen',
    'Fecha Examen',
    'Vencimiento',
    'Estado Vigencia',
    'Dictamen Clínico',
    'Habilitaciones Críticas',
    'Estudios Realizados',
    'Restricciones Operativas',
    confidentialMode ? 'Preexistencias (Confidencial)' : 'Preexistencias',
    'Clínica / Médico'
  ];

  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  exams.forEach((e) => {
    const cat = getMedicalStatusCategory(e);
    const days = getMedicalDaysRemaining(e.expirationDate);
    const statusLabel =
      cat === 'no_apto'
        ? 'NO APTO'
        : cat === 'expired'
        ? `VENCIDO (${Math.abs(days || 0)} d)`
        : cat === 'expiring'
        ? `POR VENCER (${days} d)`
        : 'VIGENTE';

    const clearances = [
      e.allowHeight ? 'Altura' : '',
      e.allowConfined ? 'Confinados' : '',
      e.allowMachinery ? 'Clark/Maq' : '',
      e.allowElectrical ? 'Eléctrico' : '',
      e.allowNightShift ? 'Nocturno' : ''
    ]
      .filter(Boolean)
      .join(', ');

    const row = ws.addRow([
      e.workerName,
      e.dni,
      e.jobTitle || '-',
      e.company || companyName,
      OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[e.examType as MedicalExamType] || e.examType,
      e.examDate || '-',
      e.expirationDate || '-',
      statusLabel,
      OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.verdictsMap[e.result as MedicalFitnessVerdict] || e.result,
      clearances || 'Estándar',
      (e.estudiosRealizados || []).join(', ') || '-',
      e.restricciones || '-',
      confidentialMode ? '[CONFIDENCIAL LEY 26.529]' : e.preexistencias || '-',
      [e.clinic, e.doctor].filter(Boolean).join(' / ') || '-'
    ]);

    const stCell = row.getCell(8);
    stCell.font = { bold: true, size: 9 };
    if (cat === 'expired' || cat === 'no_apto') {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFECDD3' } };
      stCell.font = { bold: true, size: 9, color: { argb: 'FF991B1B' } };
    } else if (cat === 'expiring') {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      stCell.font = { bold: true, size: 9, color: { argb: 'FF92400E' } };
    } else {
      stCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      stCell.font = { bold: true, size: 9, color: { argb: 'FF166534' } };
    }
  });

  ws.columns = [
    { width: 26 },
    { width: 15 },
    { width: 20 },
    { width: 22 },
    { width: 24 },
    { width: 13 },
    { width: 13 },
    { width: 18 },
    { width: 24 },
    { width: 24 },
    { width: 28 },
    { width: 24 },
    { width: 24 },
    { width: 24 }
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
