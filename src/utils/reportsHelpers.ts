import { formatDisplayDate } from './dateHelper';

export const REPORT_TEMPLATE_LABELS: Record<string, string> = {
  general: 'Técnico',
  accident: 'Accidentes',
  training: 'Capacitaciones',
  rgrl: 'RGRL',
  epp: 'EPP',
};

export interface ReportsMetricsSummary {
  total: number;
  thisMonth: number;
  companies: number;
  topTemplate: string;
}

export function stripHtmlToPlainText(html?: string, maxLength = 260): string {
  if (!html) return '';
  const text = String(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}…`;
}

export function summarizeReportsHistory(
  reports: any[],
  referenceDate: Date = new Date()
): ReportsMetricsSummary {
  const list = Array.isArray(reports) ? reports : [];
  const total = list.length;
  const currentMonth = referenceDate.getMonth();
  const currentYear = referenceDate.getFullYear();

  const thisMonth = list.filter((r) => {
    const raw = r.date || r.createdAt;
    if (!raw) return false;
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw));
    if (isoMatch) {
      return Number(isoMatch[1]) === currentYear && Number(isoMatch[2]) - 1 === currentMonth;
    }
    const d = new Date(raw);
    return !Number.isNaN(d.getTime()) && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  }).length;

  const companies = new Set(list.map((r) => String(r.company || '').trim()).filter(Boolean)).size;

  const templateCounts: Record<string, number> = {};
  list.forEach((r) => {
    const t = r.template || 'general';
    templateCounts[t] = (templateCounts[t] || 0) + 1;
  });

  let topTemplate = 'Técnico';
  let maxCount = 0;
  Object.entries(templateCounts).forEach(([tpl, count]) => {
    if (count > maxCount) {
      maxCount = count;
      topTemplate = REPORT_TEMPLATE_LABELS[tpl] || 'Técnico';
    }
  });

  return { total, thisMonth, companies, topTemplate };
}

export function buildReportCapaPayload(report: any, companyName?: string) {
  const now = new Date();
  const isAccident = report?.template === 'accident';
  const due = new Date(now.getTime() + (isAccident ? 3 : 10) * 24 * 60 * 60 * 1000);
  const tplLabel = REPORT_TEMPLATE_LABELS[report?.template || 'general'] || 'Técnico';
  const excerpt = stripHtmlToPlainText(report?.content, 240);

  return {
    id: `capa-rep-${Date.now()}`,
    title: `Acción Derivada de Informe (${tplLabel}) — ${report?.title || 'Sin título'}`,
    description: `Derivado del informe "${report?.title || 'Informe Técnico'}" (${report?.location || 'Sede Operativa'}, ${formatDisplayDate(report?.date || report?.createdAt)}).${excerpt ? ` Extracto: ${excerpt}` : ''}`,
    origin: `Informes Técnicos (${tplLabel})`,
    sourceModule: 'reports',
    sourceId: String(report?.id || ''),
    companyName: companyName || report?.company || '',
    sector: report?.location || 'Planta / Sede Operativa',
    priority: isAccident ? 'alta' : 'media',
    severity: isAccident ? 'critica' : 'media',
    status: 'abierta',
    responsible: report?.responsable || report?.professionalName || 'Responsable de Higiene y Seguridad',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

function escapeCsvCell(val: unknown): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function formatReportsCsv(reports: any[]): string {
  const headers = ['ID', 'Fecha', 'Titulo', 'Empresa', 'Ubicacion', 'Tipo', 'Responsable'];
  const rows = reports.map((r) =>
    [
      escapeCsvCell(r.id || ''),
      escapeCsvCell(formatDisplayDate(r.date || r.createdAt)),
      escapeCsvCell(r.title || ''),
      escapeCsvCell(r.company || ''),
      escapeCsvCell(r.location || ''),
      escapeCsvCell((r.template || 'general').toUpperCase()),
      escapeCsvCell(r.responsable || ''),
    ].join(';')
  );
  return '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
}
