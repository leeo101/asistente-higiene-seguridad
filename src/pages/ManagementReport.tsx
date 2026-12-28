import { printOrDownloadJsPdf } from '../utils/pdfHelper';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  FileText,
  Calendar,
  TrendingUp,
  ShieldCheck,
  ClipboardList,
  Users,
  Siren,
  Flame,
  Target,
  FileSignature,
  ChevronRight,
  ChevronLeft,
  Building2,
  CheckSquare,
  Square,
  MessageSquare,
  AlertCircle,
  Share2,
  FileSpreadsheet,
  Award,
  Wrench,
  HardHat,
  ArrowUpRight,
  RotateCcw,
  Eye,
  FileCheck2
} from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';

export function parseReportLocalDate(dateString: string | number | undefined): Date | null {
  if (dateString === undefined || dateString === null || dateString === '') return null;
  if (typeof dateString === 'number') {
    const d = new Date(dateString);
    return isNaN(d.getTime()) ? null : d;
  }
  const str = String(dateString).trim();
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (isoDate) {
    return new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]), 12, 0, 0);
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

type ReportScope = 'month' | 'year' | 'all';

interface IncludedSectionsState {
  summary: boolean;
  ats: boolean;
  permits: boolean;
  inspections: boolean;
  srtProtocols: boolean;
  ppeAndAssets: boolean;
  training: boolean;
  talks: boolean;
  drills: boolean;
  fireload: boolean;
  accidents: boolean;
  capa: boolean;
}

export default function ManagementReport(): React.ReactElement | null {
  const navigate = useNavigate();
  useDocumentTitle('Reporte Mensual H&S');

  const { activeCompany, isAllCompanies } = useCompany();
  const { syncPulse } = useSync();
  const [storageTick, setStorageTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [monthOffset, setMonthOffset] = useState(0);
  const [reportScope, setReportScope] = useState<ReportScope>('month');
  const [showPreview, setShowPreview] = useState(false);

  const [includedSections, setIncludedSections] = useState<IncludedSectionsState>({
    summary: true,
    ats: true,
    permits: true,
    inspections: true,
    srtProtocols: true,
    ppeAndAssets: true,
    training: true,
    talks: true,
    drills: true,
    fireload: true,
    accidents: true,
    capa: true
  });

  const [metrics, setMetrics] = useState({
    ats: { total: 0 },
    permits: { total: 0 },
    inspections: { total: 0, critical: 0 },
    riskAssessments: { total: 0, highRisk: 0 },
    srtProtocols: { total: 0 },
    ppeAndAssets: { total: 0 },
    training: { total: 0, attendees: 0 },
    talks: { total: 0, attendees: 0 },
    drills: { total: 0 },
    accidents: { total: 0 },
    fireload: { total: 0 },
    audits: { total: 0 },
    capa: { total: 0, pending: 0, completed: 0 }
  });

  const targetPeriod = useMemo(() => {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);

    const year = date.getFullYear();
    const month = date.getMonth();

    const firstDay =
      reportScope === 'month'
        ? new Date(year, month, 1, 0, 0, 0)
        : reportScope === 'year'
        ? new Date(year, 0, 1, 0, 0, 0)
        : new Date(2000, 0, 1, 0, 0, 0);

    const lastDay =
      reportScope === 'month'
        ? new Date(year, month + 1, 0, 23, 59, 59)
        : reportScope === 'year'
        ? new Date(year, 11, 31, 23, 59, 59)
        : new Date(2100, 11, 31, 23, 59, 59);

    const monthLabel = date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    const periodLabel =
      reportScope === 'month'
        ? monthLabel
        : reportScope === 'year'
        ? `Año ${year} (Acumulado Anual)`
        : 'Historial Global Acumulado';

    const storageKey = `ehs_monthly_notes_${year}_${month}_${reportScope}`;

    return {
      firstDay,
      lastDay,
      monthName: periodLabel,
      shortMonthName: monthLabel,
      year,
      storageKey
    };
  }, [monthOffset, reportScope]);

  const [customNotes, setCustomNotes] = useState<string>('');

  // Cargar notas guardadas por período
  useEffect(() => {
    try {
      const saved = localStorage.getItem(targetPeriod.storageKey);
      if (saved !== null) {
        setCustomNotes(saved);
      } else {
        setCustomNotes('');
      }
    } catch {
      setCustomNotes('');
    }
  }, [targetPeriod.storageKey]);

  const handleNotesChange = (val: string) => {
    setCustomNotes(val);
    try {
      localStorage.setItem(targetPeriod.storageKey, val);
    } catch {
      // ignore
    }
  };

  const loadMetrics = () => {
    setLoading(true);
    const { firstDay, lastDay } = targetPeriod;

    const isWithinPeriod = (dateString: string | number | undefined) => {
      if (reportScope === 'all') return true;
      const d = parseReportLocalDate(dateString);
      if (!d) return false;
      return d >= firstDay && d <= lastDay;
    };

    const matchesCompany = (item: any) => {
      if (isAllCompanies || !activeCompany) return true;
      const emp =
        item?.empresa ||
        item?.cliente ||
        item?.razonSocial ||
        item?.company ||
        item?.companyName ||
        '';
      if (!emp) return true;
      return (
        String(emp).toLowerCase().includes(activeCompany.name.toLowerCase()) ||
        activeCompany.name.toLowerCase().includes(String(emp).toLowerCase())
      );
    };

    const safeParseArray = (key: string): any[] => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const ats = safeParseArray('ats_history').filter(
      (i: any) => isWithinPeriod(i.fecha || i.createdAt || i.date) && matchesCompany(i)
    );
    const permits = safeParseArray('work_permits_history').filter(
      (i: any) => isWithinPeriod(i.createdAt || i.date || i.fecha) && matchesCompany(i)
    );
    const inspections = [
      ...safeParseArray('inspections_history'),
      ...safeParseArray('tool_checklists_history'),
      ...safeParseArray('observations_history'),
      ...safeParseArray('stop_cards_history')
    ].filter((i: any) => isWithinPeriod(i.date || i.createdAt || i.fecha) && matchesCompany(i));

    const risks = [
      ...safeParseArray('risk_assessment_history'),
      ...safeParseArray('risk_matrix_history')
    ].filter((i: any) => isWithinPeriod(i.date || i.createdAt || i.fecha) && matchesCompany(i));

    const srtProtocols = [
      ...safeParseArray('grounding_protocols_db'),
      ...safeParseArray('lighting_reports_db'),
      ...safeParseArray('lighting_history'),
      ...safeParseArray('noise_assessments_db'),
      ...safeParseArray('rgrl_surveys_db'),
      ...safeParseArray('rar_surveys_db'),
      ...safeParseArray('ergonomics_history')
    ].filter(
      (i: any) =>
        isWithinPeriod(i.date || i.fechaMedicion || i.fechaRelevamiento || i.createdAt || i.fecha) &&
        matchesCompany(i)
    );

    const ppeAndAssets = [
      ...safeParseArray('ppe_items'),
      ...safeParseArray('extinguishers_inventory'),
      ...safeParseArray('ehs_assets')
    ].filter(
      (i: any) =>
        isWithinPeriod(
          i.date || i.purchaseDate || i.addedAt || i.createdAt || i.fecha || i.lastInspection || i.updatedAt
        ) && matchesCompany(i)
    );

    const training = [
      ...safeParseArray('training_history'),
      ...safeParseArray('training_sessions_db')
    ].filter((i: any) => isWithinPeriod(i.date || i.createdAt || i.fecha) && matchesCompany(i));
    const talks = safeParseArray('ehs_toolbox_talks').filter(
      (i: any) => isWithinPeriod(i.date || i.fecha || i.createdAt) && matchesCompany(i)
    );
    const drills = safeParseArray('drills_history').filter(
      (i: any) => isWithinPeriod(i.date || i.createdAt || i.fecha) && matchesCompany(i)
    );
    const accidents = safeParseArray('accident_history').filter(
      (i: any) => isWithinPeriod(i.date || i.createdAt || i.fecha) && matchesCompany(i)
    );
    const fireload = safeParseArray('fireload_history').filter(
      (i: any) => isWithinPeriod(i.createdAt || i.date || i.fecha) && matchesCompany(i)
    );
    const audits = safeParseArray('ehs_audits_db').filter(
      (i: any) => isWithinPeriod(i.date || i.createdAt || i.fecha) && matchesCompany(i)
    );
    const capas = safeParseArray('ehs_capa_db').filter(
      (i: any) => isWithinPeriod(i.createdAt || i.dueDate || i.targetDate || i.date) && matchesCompany(i)
    );

    const pendingCapas = capas.filter((c: any) => {
      const st = String(c.status || '').toLowerCase();
      return st !== 'completed' && st !== 'closed' && st !== 'cerrada' && st !== 'completada';
    }).length;

    setMetrics({
      ats: { total: ats.length },
      permits: { total: permits.length },
      inspections: {
        total: inspections.length,
        critical: inspections.filter((i: any) => (i.score !== undefined && i.score < 50) || i.status === 'NC').length
      },
      riskAssessments: {
        total: risks.length,
        highRisk: risks.filter(
          (r: any) =>
            (r.riskLevel || '').toLowerCase().includes('crítico') ||
            (r.riskLevel || '').toLowerCase().includes('alto')
        ).length
      },
      srtProtocols: { total: srtProtocols.length },
      ppeAndAssets: { total: ppeAndAssets.length },
      training: {
        total: training.length,
        attendees: training.reduce(
          (acc: number, curr: any) =>
            acc +
            (curr.asistentes?.length ||
              curr.attendees?.length ||
              curr.participants?.length ||
              Number(curr.attendeesCount) ||
              1),
          0
        )
      },
      talks: {
        total: talks.length,
        attendees: talks.reduce(
          (acc: number, curr: any) =>
            acc +
            (curr.asistentes?.length ||
              curr.attendees?.length ||
              Number(curr.participantsCount) ||
              1),
          0
        )
      },
      drills: { total: drills.length },
      accidents: { total: accidents.length },
      fireload: { total: fireload.length },
      audits: { total: audits.length },
      capa: {
        total: capas.length,
        pending: pendingCapas,
        completed: Math.max(0, capas.length - pendingCapas)
      }
    });

    setTimeout(() => setLoading(false), 180);
  };

  useEffect(() => {
    loadMetrics();
    const onStorage = () => {
      setStorageTick((t) => t + 1);
      loadMetrics();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [monthOffset, reportScope, activeCompany, syncPulse]);

  const { monthName } = targetPeriod;

  const totalActions =
    metrics.ats.total +
    metrics.permits.total +
    metrics.inspections.total +
    metrics.riskAssessments.total +
    metrics.srtProtocols.total +
    metrics.ppeAndAssets.total +
    metrics.training.total +
    metrics.talks.total +
    metrics.drills.total +
    metrics.accidents.total +
    metrics.fireload.total +
    metrics.audits.total +
    metrics.capa.total;

  const totalTrainedWorkers = metrics.training.attendees + metrics.talks.attendees;

  const complianceScore = useMemo(() => {
    if (totalActions === 0) return 100;
    const issues = metrics.inspections.critical + metrics.capa.pending + metrics.accidents.total * 2;
    const raw = Math.round(Math.max(65, Math.min(100, 100 - (issues / Math.max(totalActions, 4)) * 35)));
    return raw;
  }, [totalActions, metrics]);

  const chartData = useMemo(() => {
    const data = [
      { name: 'ATS / IPERC', value: metrics.ats.total + metrics.riskAssessments.total, color: '#10b981' },
      { name: 'Permisos PTAR', value: metrics.permits.total, color: '#2563eb' },
      { name: 'Inspecciones', value: metrics.inspections.total, color: '#7c3aed' },
      { name: 'Protocolos SRT', value: metrics.srtProtocols.total, color: '#0ea5e9' },
      { name: 'EPP y Activos', value: metrics.ppeAndAssets.total, color: '#eab308' },
      { name: 'Charlas 5 Min', value: metrics.talks.total, color: '#0284c7' },
      { name: 'Capacitaciones', value: metrics.training.total, color: '#ec4899' },
      { name: 'Simulacros', value: metrics.drills.total, color: '#14b8a6' },
      { name: 'Planes CAPA', value: metrics.capa.total, color: '#ef4444' },
      { name: 'Carga de Fuego', value: metrics.fireload.total, color: '#f97316' }
    ];
    return data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  }, [metrics]);

  const personalInfo = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('personalData') || '{}');
    } catch {
      return {};
    }
  }, [syncPulse, storageTick]);

  const companyLogo = useMemo(() => {
    try {
      const raw = localStorage.getItem('companyLogo');
      if (raw && raw.trim() !== '' && raw !== 'null' && raw !== 'undefined') return raw;
      return activeCompany?.logo || null;
    } catch {
      return activeCompany?.logo || null;
    }
  }, [syncPulse, storageTick, activeCompany?.logo]);

  const companyDisplayName = activeCompany
    ? activeCompany.name
    : personalInfo.company || 'Establecimiento General';

  const profDisplayName =
    personalInfo.fullName || personalInfo.name || 'Especialista en Higiene y Seguridad';

  const generateTemplateNote = (type: 'executive' | 'art' | 'board') => {
    if (type === 'executive') {
      const text = `DICTAMEN TÉCNICO MENSUAL (${monthName.toUpperCase()}):
Durante el período evaluado en ${companyDisplayName}, el Servicio de Higiene y Seguridad en el Trabajo ejecutó un total de ${totalActions} actuaciones preventivas y documentales bajo el marco de la Ley Nacional N° 19.587 y el Decreto Reglamentario 351/79. Se registraron ${metrics.inspections.total} inspecciones operativas, ${metrics.ats.total + metrics.permits.total} controles de tareas críticas (ATS/PTAR) y la participación acumulada de ${totalTrainedWorkers} asistentes en instancias de formación y charlas de 5 minutos. El período cierra con ${metrics.accidents.total} siniestros laborales reportados y un índice de cumplimiento preventivo del ${complianceScore}%. Se recomienda mantener la frecuencia de relevamientos en campo y dar cierre prioritario a las ${metrics.capa.pending} acciones correctivas (CAPA) en seguimiento.`;
      handleNotesChange(text);
      toast.success('Dictamen Ejecutivo generado');
    } else if (type === 'art') {
      const text = `CONSTANCIA DE GESTIÓN PARA AUDITORÍA ART / SRT (${monthName.toUpperCase()}):
Se deja constancia que el establecimiento ${companyDisplayName} mantiene vigentes sus programas de prevención, control de contratistas, mediciones reglamentarias (${metrics.srtProtocols.total} protocolos SRT procesados) y registro de entrega de EPP / control de activos (${metrics.ppeAndAssets.total} registros). Las evidencias documentales firmadas obran en el legajo técnico digital del Servicio de Higiene y Seguridad a disposición de la Aseguradora de Riesgos del Trabajo (ART) y la Superintendencia de Riesgos del Trabajo.`;
      handleNotesChange(text);
      toast.success('Plantilla para ART / SRT aplicada');
    } else {
      const text = `RESUMEN PARA DIRECTORIO Y GERENCIA DE PLANTA (${monthName.toUpperCase()}):
1. Desempeño de Seguridad: ${metrics.accidents.total === 0 ? 'Cero accidentes con baja laboral durante el período.' : `${metrics.accidents.total} evento(s) bajo investigación y seguimiento.`}
2. Productividad Preventiva: ${totalActions} documentos técnicos emitidos y ${totalTrainedWorkers} trabajadores alcanzados por capacitaciones.
3. Próximos Pasos: Continuar con el cronograma anual de simulacros (${metrics.drills.total} ejecutados), actualización de estudios de carga de fuego (${metrics.fireload.total}) y cierre de hallazgos operativos.`;
      handleNotesChange(text);
      toast.success('Resumen para Directorio aplicado');
    }
  };

  const handleExportCSV = () => {
    const rows = [
      ['Modulo / Indicador', 'Cantidad Registrada', 'Detalle Operativo', 'Periodo', 'Empresa'],
      ['ATS y Evaluaciones de Riesgo', String(metrics.ats.total + metrics.riskAssessments.total), `${metrics.riskAssessments.highRisk} riesgo alto`, monthName, companyDisplayName],
      ['Permisos de Trabajo (PTAR)', String(metrics.permits.total), 'Altura, Caliente, Confinados, LOTO', monthName, companyDisplayName],
      ['Inspecciones y Checklists', String(metrics.inspections.total), `${metrics.inspections.critical} desvios criticos`, monthName, companyDisplayName],
      ['Protocolos Oficiales SRT', String(metrics.srtProtocols.total), 'PAT 900/15, Iluminacion 84/12, Ruido 85/12, RGRL', monthName, companyDisplayName],
      ['EPP y Activos / Extintores', String(metrics.ppeAndAssets.total), 'Entregas EPP y control de equipos', monthName, companyDisplayName],
      ['Charlas de 5 Minutos', String(metrics.talks.total), `${metrics.talks.attendees} asistentes`, monthName, companyDisplayName],
      ['Capacitaciones Formales', String(metrics.training.total), `${metrics.training.attendees} capacitados`, monthName, companyDisplayName],
      ['Simulacros de Emergencia', String(metrics.drills.total), 'Evacuacion y respuesta', monthName, companyDisplayName],
      ['Estudios Carga de Fuego', String(metrics.fireload.total), 'Dec. 351/79 Anexo VII', monthName, companyDisplayName],
      ['Siniestralidad / Accidentes', String(metrics.accidents.total), 'Investigacion de incidentes', monthName, companyDisplayName],
      ['Planes de Accion (CAPA)', String(metrics.capa.total), `${metrics.capa.pending} pendientes`, monthName, companyDisplayName]
    ];

    const csvContent =
      '\uFEFF' +
      rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte_Mensual_HyS_${companyDisplayName.replace(/[^a-zA-Z0-9]/g, '_')}_${monthName.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Planilla CSV descargada para Excel');
  };

  const handleShareWhatsApp = () => {
    const text = [
      `*REPORTE MENSUAL H&S — ${monthName.toUpperCase()}*`,
      `*Empresa:* ${companyDisplayName}`,
      `*Profesional:* ${profDisplayName}`,
      `────────────────────`,
      `• *Total Actuaciones:* ${totalActions} registros`,
      `• *Cumplimiento Preventivo:* ${complianceScore}%`,
      `• *ATS + Permisos PTAR:* ${metrics.ats.total + metrics.permits.total}`,
      `• *Inspecciones y Protocolos SRT:* ${metrics.inspections.total + metrics.srtProtocols.total}`,
      `• *Personal Capacitado:* ${totalTrainedWorkers} asistentes`,
      `• *Accidentes en el Período:* ${metrics.accidents.total}`,
      customNotes.trim() ? `\n*Conclusión:* ${customNotes.trim().slice(0, 240)}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleExportPDF = async () => {
    let toastId: string | undefined;
    try {
      toastId = toast.loading('Generando Reporte Mensual A4...');
      const { jsPDF } = await import('jspdf');
      const autoTable = (await import('jspdf-autotable')).default;
      const html2canvas = (await import('html2canvas')).default;

      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      const primaryColor: [number, number, number] = [15, 23, 42];
      const accentBarColor: [number, number, number] = [245, 158, 11];
      const sectionColor: [number, number, number] = [15, 23, 42];
      const textDark: [number, number, number] = [30, 41, 59];
      const textGray: [number, number, number] = [100, 116, 139];

      const proData = getSavedProfessionalData();
      const effectiveSignature = proData.signature || personalInfo.signature || null;
      const effectiveStamp = proData.stamp || personalInfo.stamp || null;
      const effectiveLicense = proData.license || personalInfo.license || personalInfo.matricula || 'Vigente';

      // --- PORTADA INSTITUCIONAL ---
      doc.setFillColor(...primaryColor);
      doc.rect(0, 0, pageWidth, 55, 'F');
      doc.setFillColor(...accentBarColor);
      doc.rect(0, 55, pageWidth, 4, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(19);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE MENSUAL DE GESTIÓN H&S', 15, 25);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text('INFORME DE HIGIENE, SEGURIDAD Y MEDIO AMBIENTE LABORAL', 15, 35);
      doc.setFontSize(9.5);
      doc.setTextColor(245, 158, 11);
      doc.setFont('helvetica', 'bold');
      doc.text(`PERÍODO EVALUADO: ${monthName.toUpperCase()}`, 15, 45);

      if (companyLogo && (companyLogo.startsWith('data:image/') || companyLogo.startsWith('http'))) {
        try {
          doc.addImage(companyLogo, 'PNG', pageWidth - 52, 12, 36, 28);
        } catch {
          // ignore
        }
      }

      // --- CAJA DE DATOS DE EMPRESA Y PROFESIONAL ---
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(15, 66, pageWidth - 30, 30, 2, 2, 'FD');

      doc.setTextColor(...textDark);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('EMPRESA / COMITENTE:', 20, 75);
      doc.text('PROFESIONAL ACTUANTE:', 20, 83);
      doc.text('MATRÍCULA / CUIT:', 20, 91);

      doc.setFont('helvetica', 'normal');
      doc.text(companyDisplayName, 74, 75);
      doc.text(profDisplayName, 74, 83);
      doc.text(
        `Mat. ${effectiveLicense} — CUIT: ${
          activeCompany?.cuit || personalInfo.cuit || 'S/D'
        }`,
        74,
        91
      );
      doc.text(`Emisión: ${new Date().toLocaleDateString('es-AR')}`, pageWidth - 65, 75);
      doc.text(`Cumplimiento: ${complianceScore}%`, pageWidth - 65, 83);

      // --- 1. RESUMEN EJECUTIVO ---
      let currentY = 106;
      if (includedSections.summary) {
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...sectionColor);
        doc.text('1. Resumen de Gestión Preventiva', 15, currentY);

        const mainFocus =
          chartData.length > 0
            ? `la gestión de ${chartData[0].name} (${chartData[0].value} actuaciones)`
            : 'el mantenimiento preventivo y control documental de planta';

        const executiveSummary = `Durante el período ${monthName}, el Servicio de Higiene y Seguridad en el Trabajo registró y certificó ${totalActions} actuaciones técnicas para ${companyDisplayName}, con foco principal en ${mainFocus}. Se capacitó a un total de ${totalTrainedWorkers} participantes y se mantuvo un índice de cumplimiento preventivo del ${complianceScore}% bajo los lineamientos de la Ley Nacional N° 19.587, Ley 24.557 y Decreto 351/79.`;

        doc.setTextColor(...textDark);
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'normal');
        const splitSummary = doc.splitTextToSize(executiveSummary, pageWidth - 30);
        doc.text(splitSummary, 15, currentY + 7);
        currentY += 12 + splitSummary.length * 4.5;
      }

      // --- GRÁFICO SI EXISTE ---
      const chartEl = document.getElementById('chart-container-pdf');
      if (chartEl && chartData.length > 0 && includedSections.summary) {
        try {
          const canvas = await html2canvas(chartEl, { scale: 2, useCORS: true });
          const imgData = canvas.toDataURL('image/png');
          const pdfWidth = pageWidth - 30;
          const pdfHeight = Math.min(68, (canvas.height * pdfWidth) / canvas.width);

          if (currentY + pdfHeight > pageHeight - 25) {
            doc.addPage();
            currentY = 20;
          }

          doc.addImage(imgData, 'PNG', 15, currentY, pdfWidth, pdfHeight);
          currentY += pdfHeight + 9;
        } catch (err) {
          console.error('Error capturing chart', err);
        }
      }

      // --- 2. TABLA DETALLADA DE INDICADORES ---
      if (currentY > pageHeight - 55) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...sectionColor);
      doc.text('2. Desglose de Indicadores y Actuaciones Técnicas', 15, currentY);

      const tableData: string[][] = [];

      if (includedSections.ats) {
        tableData.push([
          'Análisis de Trabajo Seguro (ATS) e IPERC',
          `${metrics.ats.total + metrics.riskAssessments.total} registros`,
          `Identificación de peligros y evaluación de riesgos (${metrics.riskAssessments.highRisk} críticos)`
        ]);
      }
      if (includedSections.permits) {
        tableData.push([
          'Permisos de Trabajo de Alto Riesgo (PTAR)',
          `${metrics.permits.total} emitidos`,
          'Control de tareas en altura, trabajo en caliente, espacios confinados y LOTO'
        ]);
      }
      if (includedSections.inspections) {
        tableData.push([
          'Inspecciones Operativas y Tarjetas STOP',
          `${metrics.inspections.total} efectuadas`,
          `${metrics.inspections.critical} hallazgos críticos detectados en recorrida`
        ]);
      }
      if (includedSections.srtProtocols) {
        tableData.push([
          'Protocolos Oficiales SRT (PAT, Luz, Ruido, RGRL, Ergo)',
          `${metrics.srtProtocols.total} protocolos`,
          'Res. SRT 900/15, 84/12, 85/12, 463/09 y 886/15'
        ]);
      }
      if (includedSections.ppeAndAssets) {
        tableData.push([
          'Entregas de EPP (Res. 299/11) y Activos QR / Extintores',
          `${metrics.ppeAndAssets.total} controles`,
          'Trazabilidad de elementos de protección personal y equipos de planta'
        ]);
      }
      if (includedSections.talks) {
        tableData.push([
          'Charlas Operativas de 5 Minutos',
          `${metrics.talks.total} charlas`,
          `${metrics.talks.attendees} firmas de trabajadores registradas`
        ]);
      }
      if (includedSections.training) {
        tableData.push([
          'Capacitaciones Anuales en Planta',
          `${metrics.training.total} sesiones`,
          `${metrics.training.attendees} trabajadores capacitados según Plan Anual`
        ]);
      }
      if (includedSections.drills) {
        tableData.push([
          'Simulacros de Evacuación y Emergencia',
          `${metrics.drills.total} realizados`,
          'Entrenamiento de brigadas, tiempos de evacuación y rol de emergencia'
        ]);
      }
      if (includedSections.fireload) {
        tableData.push([
          'Estudios de Carga de Fuego y Protección Contra Incendio',
          `${metrics.fireload.total} estudios`,
          'Cálculo de resistencia al fuego y potencial extintor (Dec. 351/79 Anexo VII)'
        ]);
      }
      if (includedSections.accidents) {
        tableData.push([
          'Registro e Investigación de Siniestralidad',
          `${metrics.accidents.total} eventos`,
          metrics.accidents.total === 0
            ? 'Período sin accidentes laborales registrados (0 siniestros)'
            : 'Investigación mediante método de Árbol de Causas y medidas correctivas'
        ]);
      }
      if (includedSections.capa) {
        tableData.push([
          'Plan de Acciones Correctivas y Preventivas (CAPA)',
          `${metrics.capa.total} acciones`,
          `${metrics.capa.completed} cerradas / ${metrics.capa.pending} en seguimiento activo`
        ]);
      }

      if (tableData.length === 0) {
        tableData.push(['Sin bloques seleccionados', '0', 'Seleccione al menos un bloque para detallar.']);
      }

      autoTable(doc, {
        startY: currentY + 5,
        head: [['Módulo / Actuación Técnica', 'Volumen', 'Alcance y Respaldo Normativo']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: primaryColor, textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        styles: { fontSize: 9, cellPadding: 4.5 },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 68, textColor: [15, 23, 42] },
          1: { cellWidth: 34, textColor: [15, 23, 42], fontStyle: 'bold' }
        }
      });

      // --- 3. CONCLUSIONES Y RECOMENDACIONES ---
      const finalY = (doc as any).lastAutoTable.finalY || currentY + 60;
      let notesY = finalY + 11;

      const effectiveNotes =
        customNotes.trim() ||
        `Se certifica el cumplimiento de las actividades preventivas detalladas durante ${monthName} en ${companyDisplayName}, recomendándose sostener las recorridas periódicas de seguridad y la actualización continua del legajo técnico.`;

      if (notesY > pageHeight - 65) {
        doc.addPage();
        notesY = 25;
      }

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...sectionColor);
      doc.text('3. Dictamen, Conclusiones y Recomendaciones del Especialista', 15, notesY);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...textDark);
      const splitNotes = doc.splitTextToSize(effectiveNotes, pageWidth - 30);
      doc.text(splitNotes, 15, notesY + 7);
      notesY += 10 + splitNotes.length * 4.5;

      // --- BLOQUE DE FIRMAS ---
      if (notesY > pageHeight - 50) {
        doc.addPage();
        notesY = 30;
      }

      const sigY = notesY + 25;
      doc.setDrawColor(203, 213, 225);

      doc.line(20, sigY, 90, sigY);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...textDark);
      doc.text('RECIBIDO POR LA EMPRESA / GERENCIA', 24, sigY + 5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...textGray);
      doc.text(`Conformidad ${companyDisplayName}`, 28, sigY + 10);

      if (effectiveSignature) {
        try {
          doc.addImage(effectiveSignature, 'PNG', 125, sigY - 21, 36, 18);
        } catch {
          // ignore
        }
      }
      if (effectiveStamp) {
        try {
          doc.addImage(effectiveStamp, 'PNG', 162, sigY - 21, 26, 18);
        } catch {
          // ignore
        }
      }

      doc.line(120, sigY, 192, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...textDark);
      doc.text('PROFESIONAL HIGIENE Y SEGURIDAD', 126, sigY + 5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...textGray);
      doc.text(
        `${profDisplayName} — Mat. ${effectiveLicense}`,
        124,
        sigY + 10
      );

      // --- NUMERACIÓN DE PÁGINAS ---
      const pageCount = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(...textGray);
        doc.text(
          `Reporte Mensual H&S — ${companyDisplayName} (${monthName}) — Página ${i} de ${pageCount}`,
          pageWidth / 2,
          pageHeight - 10,
          { align: 'center' }
        );
      }

      void printOrDownloadJsPdf(doc, `Reporte_Mensual_HyS_${companyDisplayName.replace(/[^a-zA-Z0-9]/g, '_')}_${monthName.replace(/\s+/g, '_')}.pdf`, true);
      toast.success('Reporte Mensual PDF generado con éxito', { id: toastId });
    } catch (error) {
      console.error('Error exportando PDF:', error);
      toast.error('Error al compilar el dossier en PDF', { id: toastId });
    }
  };

  const toggleSection = (key: keyof IncludedSectionsState) => {
    setIncludedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectAllSections = (value: boolean) => {
    setIncludedSections({
      summary: value,
      ats: value,
      permits: value,
      inspections: value,
      srtProtocols: value,
      ppeAndAssets: value,
      training: value,
      talks: value,
      drills: value,
      fireload: value,
      accidents: value,
      capa: value
    });
  };

  const moduleCards = [
    {
      key: 'ats',
      label: 'ATS y Matrices de Riesgo',
      value: metrics.ats.total + metrics.riskAssessments.total,
      sub: `${metrics.riskAssessments.highRisk} de riesgo alto/crítico`,
      route: '/ats',
      icon: <ShieldCheck size={17} />
    },
    {
      key: 'permits',
      label: 'Permisos de Trabajo (PTAR)',
      value: metrics.permits.total,
      sub: 'Altura, Caliente, Confinados, LOTO',
      route: '/work-permit',
      icon: <FileSignature size={17} />
    },
    {
      key: 'inspections',
      label: 'Inspecciones y Checklists',
      value: metrics.inspections.total,
      sub: `${metrics.inspections.critical} con desvíos críticos`,
      route: '/checklists',
      icon: <ClipboardList size={17} />
    },
    {
      key: 'srtProtocols',
      label: 'Protocolos Oficiales SRT',
      value: metrics.srtProtocols.total,
      sub: 'PAT 900/15, Luz, Ruido, RGRL, Ergo',
      route: '/grounding',
      icon: <Award size={17} />
    },
    {
      key: 'ppeAndAssets',
      label: 'EPP y Equipos / Extintores',
      value: metrics.ppeAndAssets.total,
      sub: 'Res. 299/11 + Control de activos QR',
      route: '/ppe-tracker',
      icon: <HardHat size={17} />
    },
    {
      key: 'talks',
      label: 'Charlas de 5 Minutos',
      value: metrics.talks.total,
      sub: `${metrics.talks.attendees} firmas registradas`,
      route: '/toolbox-talk',
      icon: <Users size={17} />
    },
    {
      key: 'training',
      label: 'Capacitaciones Dictadas',
      value: metrics.training.total,
      sub: `${metrics.training.attendees} trabajadores formados`,
      route: '/training-management',
      icon: <Users size={17} />
    },
    {
      key: 'capa',
      label: 'Planes de Acción (CAPA)',
      value: metrics.capa.total,
      sub: `${metrics.capa.pending} pendientes / ${metrics.capa.completed} cerrados`,
      route: '/capa',
      icon: <Wrench size={17} />
    },
    {
      key: 'drills',
      label: 'Simulacros de Emergencia',
      value: metrics.drills.total,
      sub: 'Evacuación y tiempos de respuesta',
      route: '/drills',
      icon: <Siren size={17} />
    },
    {
      key: 'fireload',
      label: 'Carga de Fuego (Dec. 351)',
      value: metrics.fireload.total,
      sub: 'Estudios de potencial extintor',
      route: '/fire-load',
      icon: <Flame size={17} />
    },
    {
      key: 'accidents',
      label: 'Siniestralidad e Incidentes',
      value: metrics.accidents.total,
      sub: metrics.accidents.total === 0 ? 'Período sin accidentes' : 'Eventos investigados',
      route: '/accident-history',
      valueColor: metrics.accidents.total === 0 ? '#16A34A' : '#DC2626',
      icon: <AlertCircle size={17} />
    }
  ];

  return (
    <div
      className="container max-w-6xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{
        paddingTop: '6.5rem',
        paddingBottom: '6.5rem',
        margin: '0 auto',
        width: '100%'
      }}
    >
      {/* Encabezado Industrial Técnico */}
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Reporte Mensual' }
        ]}
        title="Reporte Mensual"
        subtitle="Informe mensual de gestión preventiva, protocolos SRT e indicadores listo para entregar a clientes o auditorías ART."
        action={
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={loading}
            className="rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            style={{
              marginBottom: 0,
              boxShadow: 'none',
              padding: '0.62rem 1.05rem',
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: '1px solid #D97706',
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.7 : 1
            }}
          >
            <Download size={16} /> Exportar PDF
          </button>
        }
      />

      {/* Barra de Control de Período y Exportación */}
      <div
        className="rounded-lg p-3.5 sm:p-4 mb-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        {/* Selector de Alcance + Mes */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-wrap">
          {/* Tabs Mes / Año / Todo */}
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-lg"
            style={{
              backgroundColor: 'var(--color-background)',
              border: '1px solid var(--color-border)'
            }}
          >
            {[
              { id: 'month', label: 'Por Mes' },
              { id: 'year', label: 'Anual' },
              { id: 'all', label: 'Histórico' }
            ].map((tab) => {
              const active = reportScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReportScope(tab.id as ReportScope)}
                  className="rounded-md transition-colors"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    padding: '0.42rem 0.75rem',
                    backgroundColor: active ? '#F59E0B' : 'transparent',
                    color: active ? '#0B0D10' : 'var(--color-text-light)',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    cursor: 'pointer'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Navegador de Mes */}
          {reportScope === 'month' && (
            <div
              className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)'
              }}
            >
              <button
                type="button"
                onClick={() => setMonthOffset((p) => p - 1)}
                title="Mes anterior"
                className="rounded-md"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: 0,
                  width: '30px',
                  height: '30px',
                  backgroundColor: 'var(--color-surface)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <ChevronLeft size={15} />
              </button>

              <div className="flex items-center gap-1.5 px-2.5 min-w-[145px] justify-center">
                <Calendar size={14} style={{ color: 'var(--color-text-light)' }} />
                <span
                  className="text-xs sm:text-sm font-bold capitalize"
                  style={{ color: 'var(--color-text)' }}
                >
                  {monthName}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMonthOffset((p) => p + 1)}
                disabled={monthOffset >= 0}
                title="Mes siguiente"
                className="rounded-md"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: 0,
                  width: '30px',
                  height: '30px',
                  backgroundColor: 'var(--color-surface)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: monthOffset >= 0 ? 'not-allowed' : 'pointer',
                  opacity: monthOffset >= 0 ? 0.35 : 1
                }}
              >
                <ChevronRight size={15} />
              </button>

              {monthOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setMonthOffset(0)}
                  title="Volver al mes actual"
                  className="rounded-md"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    padding: '0.32rem 0.6rem',
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    fontWeight: 700,
                    fontSize: '0.7rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    cursor: 'pointer'
                  }}
                >
                  <RotateCcw size={12} /> Hoy
                </button>
              )}
            </div>
          )}
        </div>

        {/* Acciones Secundarias */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="rounded-lg transition-colors"
            style={{
              marginBottom: 0,
              boxShadow: 'none',
              padding: '0.55rem 0.85rem',
              backgroundColor: showPreview ? 'rgba(245, 158, 11, 0.12)' : 'var(--color-background)',
              color: showPreview ? '#B45309' : 'var(--color-text)',
              border: `1px solid ${showPreview ? '#F59E0B' : 'var(--color-border)'}`,
              fontWeight: 700,
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              cursor: 'pointer'
            }}
          >
            <Eye size={15} /> {showPreview ? 'Ocultar Vista A4' : 'Vista Previa A4'}
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="rounded-lg transition-colors"
            style={{
              marginBottom: 0,
              boxShadow: 'none',
              padding: '0.55rem 0.85rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              fontWeight: 700,
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              cursor: 'pointer'
            }}
          >
            <FileSpreadsheet size={15} /> Exportar CSV
          </button>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="rounded-lg transition-colors"
            style={{
              marginBottom: 0,
              boxShadow: 'none',
              padding: '0.55rem 0.85rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              fontWeight: 700,
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              cursor: 'pointer'
            }}
          >
            <Share2 size={15} /> WhatsApp
          </button>
        </div>
      </div>

      {/* 4 KPIs Uniformes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#64748B' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Actuaciones Técnicas
            </span>
          </div>
          <p className="text-2xl font-black m-0" style={{ color: 'var(--color-text)' }}>
            {totalActions}
          </p>
          <span className="text-xs block mt-1 capitalize truncate" style={{ color: 'var(--color-text-light)' }}>
            {monthName}
          </span>
        </div>

        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#16A34A' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Cumplimiento H&S
            </span>
          </div>
          <p className="text-2xl font-black m-0" style={{ color: '#16A34A' }}>
            {complianceScore}%
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            {metrics.capa.pending} CAPAs en curso
          </span>
        </div>

        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#F59E0B' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Personal Capacitado
            </span>
          </div>
          <p className="text-2xl font-black m-0" style={{ color: 'var(--color-text)' }}>
            {totalTrainedWorkers}
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            {metrics.training.total + metrics.talks.total} sesiones dictadas
          </span>
        </div>

        <div
          className="rounded-lg p-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: metrics.accidents.total === 0 ? '#16A34A' : '#DC2626' }}
            />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Siniestralidad
            </span>
          </div>
          <p
            className="text-xl sm:text-2xl font-black m-0 truncate"
            style={{ color: metrics.accidents.total === 0 ? '#16A34A' : '#DC2626' }}
          >
            {metrics.accidents.total === 0 ? '0 Accidentes' : `${metrics.accidents.total} Eventos`}
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            {metrics.accidents.total === 0 ? 'Período sin siniestros' : 'Con investigación'}
          </span>
        </div>
      </div>

      {/* Vista Previa en Vivo del Reporte A4 (Desplegable) */}
      {showPreview && (
        <div
          className="rounded-lg p-4 sm:p-5 mb-5"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <div className="flex items-center gap-2">
              <FileText size={16} style={{ color: 'var(--color-text-light)' }} />
              <span className="text-sm font-bold" style={{ color: 'var(--color-text)' }}>
                Vista Previa de Portada A4
              </span>
            </div>
            <span
              className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text-light)',
                border: '1px solid var(--color-border)'
              }}
            >
              SIMULACIÓN A4 · LEY 19.587
            </span>
          </div>

          <div
            className="rounded-lg overflow-hidden mx-auto"
            style={{
              maxWidth: '780px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              border: '1px solid #cbd5e1'
            }}
          >
            {/* Cabecera Institucional A4 */}
            <div
              style={{
                backgroundColor: '#0F172A',
                borderBottom: '4px solid #F59E0B',
                padding: '1.15rem 1.4rem',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
                flexWrap: 'wrap'
              }}
            >
              <div>
                <div
                  className="font-mono"
                  style={{ fontSize: '0.68rem', fontWeight: 700, color: '#F59E0B', letterSpacing: '0.06em' }}
                >
                  INFORME DE HIGIENE Y SEGURIDAD LABORAL
                </div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '0.2rem' }}>
                  REPORTE MENSUAL H&S — {monthName.toUpperCase()}
                </div>
              </div>
              {companyLogo ? (
                <img
                  src={companyLogo}
                  alt="Logo"
                  style={{
                    maxHeight: '40px',
                    maxWidth: '110px',
                    objectFit: 'contain',
                    backgroundColor: '#fff',
                    padding: '4px',
                    borderRadius: '4px'
                  }}
                />
              ) : (
                <span
                  className="font-mono"
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '0.28rem 0.6rem',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(255,255,255,0.18)'
                  }}
                >
                  {companyDisplayName}
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-3.5">
              <div
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-md text-xs"
                style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
              >
                <div>
                  <span
                    className="font-mono"
                    style={{ color: '#64748b', fontWeight: 700, display: 'block', fontSize: '0.65rem' }}
                  >
                    COMITENTE / EMPRESA
                  </span>
                  <strong style={{ color: '#0f172a' }}>{companyDisplayName}</strong>
                </div>
                <div>
                  <span
                    className="font-mono"
                    style={{ color: '#64748b', fontWeight: 700, display: 'block', fontSize: '0.65rem' }}
                  >
                    PROFESIONAL RESPONSABLE
                  </span>
                  <strong style={{ color: '#0f172a' }}>{profDisplayName}</strong>
                </div>
                <div>
                  <span
                    className="font-mono"
                    style={{ color: '#64748b', fontWeight: 700, display: 'block', fontSize: '0.65rem' }}
                  >
                    ACTUACIONES / CUMPLIMIENTO
                  </span>
                  <strong style={{ color: '#0f172a' }}>
                    {totalActions} registros ({complianceScore}%)
                  </strong>
                </div>
              </div>

              <div className="text-xs leading-relaxed" style={{ color: '#334155' }}>
                <strong style={{ color: '#0f172a', display: 'block', marginBottom: '0.25rem' }}>
                  Dictamen / Observaciones incluidas:
                </strong>
                {customNotes.trim() ||
                  `Se certifica el cumplimiento de las actividades preventivas detalladas durante ${monthName} en ${companyDisplayName}, bajo Ley Nac. 19.587 y Dec. 351/79.`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Selector de Bloques del Informe */}
      <div
        className="rounded-lg p-4 sm:p-5 mb-5"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              <FileCheck2 size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Bloques a incluir en el PDF
              </h2>
              <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
                Seleccioná los capítulos que se imprimirán en la tabla técnica del reporte A4
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => selectAllSections(true)}
              className="rounded-md"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.38rem 0.7rem',
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                fontWeight: 700,
                fontSize: '0.72rem',
                cursor: 'pointer'
              }}
            >
              Marcar todos
            </button>
            <button
              type="button"
              onClick={() => selectAllSections(false)}
              className="rounded-md"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.38rem 0.7rem',
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text-light)',
                border: '1px solid var(--color-border)',
                fontWeight: 600,
                fontSize: '0.72rem',
                cursor: 'pointer'
              }}
            >
              Limpiar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { key: 'summary', label: 'Resumen', count: null },
            { key: 'ats', label: 'ATS / IPERC', count: metrics.ats.total + metrics.riskAssessments.total },
            { key: 'permits', label: 'Permisos PTAR', count: metrics.permits.total },
            { key: 'inspections', label: 'Checklists / STOP', count: metrics.inspections.total },
            { key: 'srtProtocols', label: 'Protocolos SRT', count: metrics.srtProtocols.total },
            { key: 'ppeAndAssets', label: 'EPP y Equipos', count: metrics.ppeAndAssets.total },
            { key: 'talks', label: 'Charlas 5 Min', count: metrics.talks.total },
            { key: 'training', label: 'Capacitaciones', count: metrics.training.total },
            { key: 'drills', label: 'Simulacros', count: metrics.drills.total },
            { key: 'fireload', label: 'Carga de Fuego', count: metrics.fireload.total },
            { key: 'accidents', label: 'Siniestralidad', count: metrics.accidents.total },
            { key: 'capa', label: 'Plan CAPA', count: metrics.capa.total }
          ].map((block) => {
            const isChecked = includedSections[block.key as keyof IncludedSectionsState];
            return (
              <button
                key={block.key}
                type="button"
                onClick={() => toggleSection(block.key as keyof IncludedSectionsState)}
                className="rounded-lg transition-colors"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: '0.58rem 0.7rem',
                  backgroundColor: isChecked
                    ? 'rgba(245, 158, 11, 0.09)'
                    : 'var(--color-background)',
                  border: `1px solid ${isChecked ? '#F59E0B' : 'var(--color-border)'}`,
                  color: isChecked ? '#D97706' : 'var(--color-text-light)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {isChecked ? <CheckSquare size={14} className="shrink-0" /> : <Square size={14} className="shrink-0" />}
                  <span
                    className="text-xs font-bold truncate"
                    style={{ color: isChecked ? 'var(--color-text)' : 'var(--color-text-light)' }}
                  >
                    {block.label}
                  </span>
                </div>
                {block.count !== null && (
                  <span
                    className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                    style={{
                      backgroundColor: isChecked ? '#F59E0B' : 'var(--color-surface)',
                      color: isChecked ? '#0B0D10' : 'var(--color-text-light)',
                      border: isChecked ? 'none' : '1px solid var(--color-border)'
                    }}
                  >
                    {block.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Balance Operativo + Distribución */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-5">
        {/* Tarjeta Balance Operativo (Grafito Mate) */}
        <div
          className="lg:col-span-5 rounded-lg p-5 flex flex-col justify-between"
          style={{
            backgroundColor: '#0F172A',
            border: '1px solid #232830',
            borderTop: '3px solid #F59E0B',
            color: '#F8FAFC'
          }}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <span
                className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                  color: '#F59E0B',
                  border: '1px solid rgba(245, 158, 11, 0.3)'
                }}
              >
                BALANCE OPERATIVO
              </span>
              {activeCompany && (
                <span className="text-xs font-semibold flex items-center gap-1" style={{ color: '#94A3B8' }}>
                  <Building2 size={13} /> {activeCompany.name}
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-2.5 my-2">
              <span style={{ fontSize: '3rem', fontWeight: 900, lineHeight: 1, color: '#F8FAFC' }}>
                {totalActions}
              </span>
              <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#94A3B8' }}>
                registros auditables
              </span>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#CBD5E1', lineHeight: 1.5, margin: '0.5rem 0 1rem' }}>
              {totalActions > 0
                ? `Volumen documentado durante ${monthName}. Podés exportar el informe mensual en PDF con membrete y firma en cualquier momento.`
                : `Aún no se registraron documentos en ${monthName}. Podés cambiar a vista "Anual" o "Histórico" arriba, o emitir el informe del período sin siniestralidad.`}
            </p>
          </div>

          <div
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ borderColor: '#232830', color: '#94A3B8' }}
          >
            <span className="font-mono text-[11px]">LEY 19.587 · DEC. 351/79</span>
            {totalActions === 0 && reportScope === 'month' && (
              <button
                type="button"
                onClick={() => setReportScope('all')}
                className="rounded-md"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  padding: '0.35rem 0.7rem',
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.72rem',
                  cursor: 'pointer'
                }}
              >
                Ver historial completo →
              </button>
            )}
          </div>
        </div>

        {/* Gráfico de Distribución o Guía de Carga */}
        <div
          id="chart-container-pdf"
          className="lg:col-span-7 rounded-lg p-5 flex flex-col justify-between"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Target size={16} style={{ color: 'var(--color-text-light)' }} />
              <h3 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Distribución del esfuerzo preventivo
              </h3>
            </div>
            <span
              className="font-mono text-[11px] font-semibold uppercase"
              style={{ color: 'var(--color-text-light)' }}
            >
              {monthName}
            </span>
          </div>

          {chartData.length > 0 ? (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="45%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="middle" align="right" layout="vertical" iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div
              className="rounded-lg p-5 text-center my-auto"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px dashed var(--color-border)'
              }}
            >
              <p className="text-sm font-bold m-0 mb-1" style={{ color: 'var(--color-text)' }}>
                Sin gráfico de distribución en {monthName}
              </p>
              <p className="text-xs m-0 mb-3" style={{ color: 'var(--color-text-light)' }}>
                Cargá inspecciones, ATS, protocolos o cambiá el filtro superior a "Anual" / "Histórico" para graficar el acumulado.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setReportScope('all')}
                  className="rounded-md"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    padding: '0.45rem 0.85rem',
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    cursor: 'pointer'
                  }}
                >
                  Cargar acumulado histórico
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/ats')}
                  className="rounded-md"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    padding: '0.45rem 0.85rem',
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    cursor: 'pointer'
                  }}
                >
                  Ir a crear ATS
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Grilla de Módulos con Acceso Directo */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
            Desglose por módulo operativo
          </h2>
          <span className="text-xs" style={{ color: 'var(--color-text-light)' }}>
            Seleccioná cualquier tarjeta para abrir su módulo
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {moduleCards.map((card) => (
            <div
              key={card.key}
              onClick={() => navigate(card.route)}
              className="rounded-lg p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)'
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text-light)'
                  }}
                >
                  {card.icon}
                </div>
                <div className="min-w-0">
                  <span
                    className="text-xs font-bold block truncate"
                    style={{ color: 'var(--color-text)' }}
                  >
                    {card.label}
                  </span>
                  <span
                    className="text-[11px] block truncate mt-0.5"
                    style={{ color: 'var(--color-text-light)' }}
                  >
                    {card.sub}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="font-mono text-lg font-black"
                  style={{ color: card.valueColor || 'var(--color-text)' }}
                >
                  {card.value}
                </span>
                <ArrowUpRight size={15} style={{ color: 'var(--color-text-light)' }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Conclusiones y Recomendaciones con Plantillas 1-Click */}
      <div
        className="rounded-lg p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              <MessageSquare size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Dictamen, conclusiones y recomendaciones
              </h3>
              <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
                Se guarda automáticamente y se imprime en el capítulo 3 del informe PDF
              </p>
            </div>
          </div>

          {/* Botones de Plantillas 1-Click */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => generateTemplateNote('executive')}
              className="rounded-md"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.45rem 0.8rem',
                backgroundColor: '#F59E0B',
                color: '#0B0D10',
                border: '1px solid #D97706',
                fontWeight: 700,
                fontSize: '0.74rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer'
              }}
            >
              <TrendingUp size={13} /> Autocompletar dictamen
            </button>

            <button
              type="button"
              onClick={() => generateTemplateNote('art')}
              className="rounded-md"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.45rem 0.75rem',
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                fontWeight: 700,
                fontSize: '0.74rem',
                cursor: 'pointer'
              }}
            >
              Plantilla ART / SRT
            </button>

            <button
              type="button"
              onClick={() => generateTemplateNote('board')}
              className="rounded-md"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                padding: '0.45rem 0.75rem',
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                fontWeight: 700,
                fontSize: '0.74rem',
                cursor: 'pointer'
              }}
            >
              Plantilla Directorio
            </button>
          </div>
        </div>

        <textarea
          rows={4}
          value={customNotes}
          onChange={(e) => handleNotesChange(e.target.value)}
          placeholder="Ingresá observaciones técnicas, recomendaciones de mejora o tocá 'Autocompletar dictamen' para redactar una conclusión formal basada en las estadísticas del período..."
          className="rounded-lg"
          style={{
            width: '100%',
            padding: '0.85rem 1rem',
            backgroundColor: 'var(--color-background)',
            color: 'var(--color-text)',
            border: '1px solid var(--color-border)',
            fontSize: '0.85rem',
            lineHeight: 1.55,
            outline: 'none'
          }}
        />
      </div>
    </div>
  );
}
