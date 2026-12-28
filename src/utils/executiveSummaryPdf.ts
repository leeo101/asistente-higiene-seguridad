import { printOrDownloadJsPdf } from './pdfHelper';
import { safeGetLocalStorage } from './storageHelper';
import { captureSignatureEvidence, drawPDFSecurityFooter, generatePDFSecuritySeal } from './pdfSecurity';

export interface ExecutiveCompanyInfo {
  id?: string;
  name?: string;
  cuit?: string;
  address?: string;
}

interface PillarStatus {
  label: string;
  norm: string;
  metric: string;
  detail: string;
  status: 'ok' | 'warn' | 'critical';
}

function daysUntil(dateStr?: string | number | null, addMonths = 0): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  if (addMonths > 0) d.setMonth(d.getMonth() + addMonths);
  return Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function matchesCompany(item: any, company?: ExecutiveCompanyInfo | null): boolean {
  if (!company?.name && !company?.id) return true;
  if (!item || typeof item !== 'object') return false;
  if (company.id && item.companyId && String(item.companyId) === String(company.id)) return true;
  const itemComp = String(item.empresa || item.company || item.razonSocial || item.cliente || '').toLowerCase().trim();
  if (!itemComp) return true; // Registros sin empresa explícita se incluyen en vista general
  return itemComp.includes(String(company.name || '').toLowerCase().trim());
}

/**
 * Genera en 1 clic un Resumen Ejecutivo Mensual en PDF de 1 página A4 con semáforo de cumplimiento,
 * listo para enviar a gerencia o dueños de la empresa cliente.
 * Carga jsPDF de forma dinámica para no sumar peso al bundle inicial.
 */
export async function generateExecutiveMonthlyPdf(company?: ExecutiveCompanyInfo | null): Promise<void> {
  // Respetar el gate global de impresión/PDF para usuarios no-PRO
  if (typeof document !== 'undefined' && document.body.classList.contains('not-pro-user')) {
    window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'print' } }));
    return;
  }

  const [{ jsPDF }] = await Promise.all([import('jspdf')]);

  const personalData = safeGetLocalStorage<any>('personalData', {});
  const extinguishers = safeGetLocalStorage<any[]>('extinguishers_inventory', []).filter((x) => matchesCompany(x, company));
  const medicals = safeGetLocalStorage<any[]>('ehs_medical_db', []).filter((x) => matchesCompany(x, company));
  const ppeItems = safeGetLocalStorage<any[]>('ppe_items', []).filter((x) => matchesCompany(x, company));
  const trainings = safeGetLocalStorage<any[]>('training_history', []).filter((x) => matchesCompany(x, company));
  const capas = safeGetLocalStorage<any[]>('ehs_capa_db', []).filter((x) => matchesCompany(x, company));
  const atsList = safeGetLocalStorage<any[]>('ats_history', []).filter((x) => matchesCompany(x, company));
  const permits = safeGetLocalStorage<any[]>('work_permits_history', []).filter((x) => matchesCompany(x, company));
  const checklists = safeGetLocalStorage<any[]>('tool_checklists_history', []).filter((x) => matchesCompany(x, company));
  const accidents = safeGetLocalStorage<any[]>('accident_history', []).filter((x) => matchesCompany(x, company));

  const alerts: string[] = [];

  // 1. Extintores
  let extExpired = 0;
  let extSoon = 0;
  extinguishers.forEach((ext) => {
    const dRec = daysUntil(ext.ultimaCarga, 12);
    const dPh = daysUntil(ext.ultimaPH, 60);
    const minD = dRec !== null && dPh !== null ? Math.min(dRec, dPh) : (dRec ?? dPh);
    if (minD !== null && minD < 0) {
      extExpired++;
      if (alerts.length < 6) alerts.push(`Extintor Chapa #${ext.chapa || 'S/N'} vencido hace ${Math.abs(minD)} días.`);
    } else if (minD !== null && minD <= 30) {
      extSoon++;
      if (alerts.length < 6) alerts.push(`Extintor Chapa #${ext.chapa || 'S/N'} vence en ${minD} días.`);
    }
  });

  // 2. Aptitudes Médicas
  let medExpired = 0;
  let medSoon = 0;
  medicals.forEach((m) => {
    const d = daysUntil(m.expirationDate || m.nextExamDate);
    if (m.result === 'no_apto' || (d !== null && d < 0)) {
      medExpired++;
      if (alerts.length < 6) alerts.push(`Aptitud médica vencida o No Apto: ${m.workerName || m.dni || 'Trabajador'}.`);
    } else if (d !== null && d <= 30) {
      medSoon++;
    }
  });

  // 3. CAPA abiertas
  const openCapas = capas.filter((c) => c.status !== 'Cerrada' && c.status !== 'closed');
  const overdueCapas = openCapas.filter((c) => {
    const d = daysUntil(c.targetDate);
    return d !== null && d < 0;
  });
  overdueCapas.slice(0, 2).forEach((c) => {
    if (alerts.length < 6) alerts.push(`Acción CAPA vencida: ${c.title || 'Hallazgo abierto'}.`);
  });

  // 4. Capacitaciones
  const expTrainings = trainings.filter((t) => {
    const d = daysUntil(t.nextTrainingDate);
    return d !== null && d <= 30;
  }).length;

  const pillars: PillarStatus[] = [
    {
      label: 'Matafuegos / Extintores',
      norm: 'Dec. 351/79 Anexo VII',
      metric: `${extinguishers.length} equipos`,
      detail: extExpired > 0 ? `${extExpired} vencidos · ${extSoon} por vencer` : extSoon > 0 ? `${extSoon} por vencer (30 d)` : 'Dotación al día',
      status: extExpired > 0 ? 'critical' : extSoon > 0 ? 'warn' : 'ok',
    },
    {
      label: 'Aptitudes Médicas',
      norm: 'Res. SRT 37/10',
      metric: `${medicals.length} legajos`,
      detail: medExpired > 0 ? `${medExpired} vencidos / No Apto` : medSoon > 0 ? `${medSoon} por vencer (30 d)` : 'Padrón vigente',
      status: medExpired > 0 ? 'critical' : medSoon > 0 ? 'warn' : 'ok',
    },
    {
      label: 'Acciones Correctivas (CAPA)',
      norm: 'ISO 45001 / ISO 9001',
      metric: `${openCapas.length} abiertas`,
      detail: overdueCapas.length > 0 ? `${overdueCapas.length} vencidas` : openCapas.length > 0 ? 'En plazo de gestión' : 'Sin desvíos abiertos',
      status: overdueCapas.length > 0 ? 'critical' : openCapas.length > 0 ? 'warn' : 'ok',
    },
    {
      label: 'Entregas de EPP',
      norm: 'Res. SRT 299/11',
      metric: `${ppeItems.length} registros`,
      detail: ppeItems.length > 0 ? 'Planillas documentadas' : 'Sin entregas cargadas aún',
      status: ppeItems.length > 0 ? 'ok' : 'warn',
    },
    {
      label: 'Capacitaciones',
      norm: 'Res. SRT 905/15',
      metric: `${trainings.length} registros`,
      detail: expTrainings > 0 ? `${expTrainings} re-entrenamientos próximos` : trainings.length > 0 ? 'Plan anual en curso' : 'Sin capacitaciones cargadas',
      status: expTrainings > 0 ? 'warn' : trainings.length > 0 ? 'ok' : 'warn',
    },
    {
      label: 'Operación en Campo',
      norm: 'ATS · Permisos · Checklists',
      metric: `${atsList.length + permits.length + checklists.length} docs`,
      detail: `${atsList.length} ATS · ${permits.length} Permisos · ${checklists.length} Checklists · ${accidents.length} Accid.`,
      status: accidents.length > 0 ? 'warn' : 'ok',
    },
  ];

  // Puntaje consolidado (0-100)
  const score = Math.round(
    (pillars.reduce((acc, p) => acc + (p.status === 'ok' ? 100 : p.status === 'warn' ? 70 : 30), 0)) / pillars.length
  );
  const globalColor: [number, number, number] =
    score >= 85 ? [16, 185, 129] : score >= 60 ? [245, 158, 11] : [239, 68, 68];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const now = new Date();
  const monthLabel = now.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  const companyName = company?.name || 'Todas las Empresas (Consolidado)';
  const docId = `RES-EJEC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

  // ── Header Corporativo ───────────────────────────────────────────────────
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 36, 210, 2, 'F');

  doc.setTextColor(147, 197, 253);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ASISTENTE HYS · REPORTE EJECUTIVO MENSUAL DE CUMPLIMIENTO', 14, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(companyName.slice(0, 48), 14, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  const metaLine = [
    `Período: ${monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}`,
    company?.cuit ? `CUIT: ${company.cuit}` : null,
    personalData?.name ? `Prof.: ${personalData.name}${personalData?.license ? ` (Mat. ${personalData.license})` : ''}` : null,
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.text(metaLine.slice(0, 95), 14, 29);

  // Badge Score Global
  doc.setFillColor(globalColor[0], globalColor[1], globalColor[2]);
  doc.roundedRect(166, 8, 30, 22, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${score}%`, 181, 19, { align: 'center' });
  doc.setFontSize(6.5);
  doc.text('CUMPLIMIENTO', 181, 25.5, { align: 'center' });

  // ── Semáforo por Pilar (2 columnas × 3 filas) ────────────────────────────
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Semáforo de Cumplimiento por Área', 14, 49);

  pillars.forEach((pillar, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 14 + col * 93;
    const y = 54 + row * 31;
    const w = 89;
    const h = 26;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, w, h, 3, 3, 'FD');

    const pillColor: [number, number, number] =
      pillar.status === 'ok' ? [16, 185, 129] : pillar.status === 'warn' ? [245, 158, 11] : [239, 68, 68];
    const pillText = pillar.status === 'ok' ? 'AL DÍA' : pillar.status === 'warn' ? 'ATENCIÓN' : 'CRÍTICO';

    // Franja lateral de color
    doc.setFillColor(pillColor[0], pillColor[1], pillColor[2]);
    doc.rect(x, y + 2, 2.2, h - 4, 'F');

    // Título y norma
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(pillar.label, x + 5.5, y + 7.5);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(pillar.norm, x + 5.5, y + 12);

    // Badge estado
    doc.setFillColor(pillColor[0], pillColor[1], pillColor[2]);
    doc.roundedRect(x + w - 21, y + 3.5, 18, 5.5, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text(pillText, x + w - 12, y + 7.2, { align: 'center' });

    // Métrica + detalle
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(pillar.metric, x + 5.5, y + 18.5);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(pillar.detail.slice(0, 48), x + 5.5, y + 23.2);
  });

  // ── Prioridades y Alertas del Mes ────────────────────────────────────────
  const alertsY = 154;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Alertas Prioritarias y Plan de Acción Sugerido', 14, alertsY);

  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(253, 230, 138);
  doc.roundedRect(14, alertsY + 4, 182, 54, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);

  const itemsToRender =
    alerts.length > 0
      ? alerts
      : [
          'No se detectaron vencimientos críticos ni desvíos vencidos al cierre del período.',
          'Mantener las inspecciones periódicas de campo (checklists, ATS y capacitaciones mensuales).',
          'Verificar renovación anual de protocolos SRT (Iluminación 84/12, Ruido 85/12, PAT 900/15 y Ergonomía 886/15).',
        ];

  itemsToRender.slice(0, 6).forEach((line, i) => {
    doc.text(`• ${line.slice(0, 102)}`, 19, alertsY + 12 + i * 7.5);
  });

  // ── Firma Profesional ────────────────────────────────────────────────────
  const sigY = 224;
  doc.setDrawColor(203, 213, 225);
  doc.line(14, sigY, 196, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Responsable del Servicio de Higiene y Seguridad en el Trabajo', 14, sigY + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${personalData?.name || 'Profesional H&S'}  ${personalData?.license ? `· Matrícula: ${personalData.license}` : ''}`,
    14,
    sigY + 13
  );
  doc.text(`Fecha de emisión: ${now.toLocaleDateString('es-AR')} ${now.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`, 14, sigY + 19);

  // ── Sello Digital SHA-256 + QR + Timestamp Servidor ──────────────────────
  const evidence = await captureSignatureEvidence({ includeGps: false, timeoutMs: 2500 });
  const seal = await generatePDFSecuritySeal(
    docId,
    { companyName, monthLabel, score, pillarsCount: pillars.length },
    window.location.origin,
    evidence
  );
  drawPDFSecurityFooter(doc, seal, 1, 1);

  const safeSlug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'empresa';
  void printOrDownloadJsPdf(doc, `Resumen_Ejecutivo_HYS_${safeSlug}_${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}.pdf`, true);
}
