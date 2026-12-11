import { describe, it, expect } from 'vitest';
import { escapeXmlForSvg, getLogoExtensionFromDataUrl } from '../../pages/LogoSettings';
import { parseReportLocalDate } from '../../pages/ManagementReport';
import { diffDays } from '../../pages/SafetyCalendar';

describe('Core pages fixes (LogoSettings, ManagementReport, SafetyCalendar)', () => {
  it('escapes XML special characters in SVG monogram titles (&, <, >, quotes)', () => {
    const escaped = escapeXmlForSvg('Logística & Almacenes <Centrales> "S.A."');
    expect(escaped).toBe('Logística &amp; Almacenes &lt;Centrales&gt; &quot;S.A.&quot;');
    expect(escaped).not.toContain(' & ');
  });

  it('detects correct file extension from logo data URL MIME type', () => {
    expect(getLogoExtensionFromDataUrl('data:image/svg+xml;utf8,%3Csvg%3E')).toBe('svg');
    expect(getLogoExtensionFromDataUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe('jpg');
    expect(getLogoExtensionFromDataUrl('data:image/webp;base64,UklGR')).toBe('webp');
    expect(getLogoExtensionFromDataUrl('data:image/png;base64,iVBOR')).toBe('png');
  });

  it('parses YYYY-MM-DD as local midday so 1st-of-month never shifts to prior month', () => {
    const parsed = parseReportLocalDate('2026-07-01');
    expect(parsed).not.toBeNull();
    expect(parsed!.getFullYear()).toBe(2026);
    expect(parsed!.getMonth()).toBe(6); // July (0-based)
    expect(parsed!.getDate()).toBe(1);
    expect(parseReportLocalDate('')).toBeNull();
  });

  it('diffDays returns 0 for today, -1 for yesterday, and +1 for tomorrow without off-by-one', () => {
    const ref = new Date(2026, 11, 11, 22, 30, 0); // Dec 11, 2026 22:30 local
    expect(diffDays('2026-12-11', ref)).toBe(0);
    expect(diffDays('2026-12-10', ref)).toBe(-1);
    expect(diffDays('2026-12-12', ref)).toBe(1);
  });
});
