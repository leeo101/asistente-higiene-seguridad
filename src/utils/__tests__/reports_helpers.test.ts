import { describe, it, expect } from 'vitest';
import {
  stripHtmlToPlainText,
  summarizeReportsHistory,
  buildReportCapaPayload,
  formatReportsCsv,
} from '../reportsHelpers';

describe('reportsHelpers', () => {
  describe('stripHtmlToPlainText', () => {
    it('removes tags, scripts, styles, and decodes entities', () => {
      const html = '<style>.a{color:red}</style><p>Hallazgo &amp; <strong>crítico</strong>&nbsp;&lt;urgente&gt;</p><script>alert(1)</script>';
      expect(stripHtmlToPlainText(html)).toBe('Hallazgo & crítico <urgente>');
    });

    it('truncates long text with ellipsis', () => {
      const longHtml = `<p>${'A'.repeat(300)}</p>`;
      const res = stripHtmlToPlainText(longHtml, 40);
      expect(res.length).toBeLessThanOrEqual(41);
      expect(res.endsWith('…')).toBe(true);
    });
  });

  describe('summarizeReportsHistory', () => {
    it('computes totals, current month count (using ISO date safely), unique companies, and top template', () => {
      const ref = new Date(2026, 4, 15); // May 2026
      const history = [
        { id: 1, date: '2026-05-01', company: 'Planta Norte', template: 'accident' },
        { id: 2, date: '2026-05-12', company: 'Planta Norte', template: 'accident' },
        { id: 3, date: '2026-04-28', company: 'Planta Sur', template: 'general' },
      ];
      const summary = summarizeReportsHistory(history, ref);
      expect(summary.total).toBe(3);
      expect(summary.thisMonth).toBe(2);
      expect(summary.companies).toBe(2);
      expect(summary.topTemplate).toBe('Accidentes');
    });

    it('handles empty array gracefully', () => {
      const summary = summarizeReportsHistory([], new Date(2026, 4, 15));
      expect(summary).toEqual({
        total: 0,
        thisMonth: 0,
        companies: 0,
        topTemplate: 'Técnico',
      });
    });
  });

  describe('buildReportCapaPayload', () => {
    it('creates high-priority CAPA for accident reports with 3-day SLA', () => {
      const payload = buildReportCapaPayload(
        {
          id: 'rep-99',
          template: 'accident',
          title: 'Caída en escalera sector depósito',
          company: 'Acero Sur',
          location: 'Depósito B',
          date: '2026-05-10',
          responsable: 'Ing. Gómez',
          content: '<p>Falta <b>cinta antideslizante</b> en escalones.</p>',
        },
        'Acero Sur S.A.'
      );

      expect(payload.priority).toBe('alta');
      expect(payload.severity).toBe('critica');
      expect(payload.sourceModule).toBe('reports');
      expect(payload.sourceId).toBe('rep-99');
      expect(payload.companyName).toBe('Acero Sur S.A.');
      expect(payload.description).toContain('Falta cinta antideslizante en escalones.');
    });

    it('creates medium-priority CAPA for general technical reports', () => {
      const payload = buildReportCapaPayload({
        id: 'rep-100',
        template: 'general',
        title: 'Relevamiento mensual',
        company: 'Logística SA',
        date: '2026-05-10',
      });
      expect(payload.priority).toBe('media');
      expect(payload.severity).toBe('media');
      expect(payload.origin).toBe('Informes Técnicos (Técnico)');
    });
  });

  describe('formatReportsCsv', () => {
    it('uses UTF-8 BOM, semicolon delimiter, CRLF line endings, and escapes quotes', () => {
      const csv = formatReportsCsv([
        {
          id: 42,
          date: '2026-05-10',
          title: 'Informe "Sector A"',
          company: 'Planta Norte',
          location: 'Nave 1',
          template: 'rgrl',
          responsable: 'Lic. Pérez',
        },
      ]);

      expect(csv.startsWith('\uFEFF')).toBe(true);
      const lines = csv.slice(1).split('\r\n');
      expect(lines[0]).toBe('ID;Fecha;Titulo;Empresa;Ubicacion;Tipo;Responsable');
      expect(lines[1]).toContain('"Informe ""Sector A"""');
      expect(lines[1]).toContain('"RGRL"');
    });
  });
});
