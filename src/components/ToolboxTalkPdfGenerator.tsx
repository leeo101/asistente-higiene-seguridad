import React from 'react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';

interface Attendee {
  id: string;
  nombre: string;
  dni: string;
  puesto?: string;
  firma: boolean;
  firmaImagen?: string;
}

interface ToolboxTalkData {
  fecha: string;
  hora?: string;
  turno?: string;
  empresa: string;
  area: string;
  responsable: string;
  cargoResponsable: string;
  tema: string;
  desarrollo: string;
  observaciones: string;
  asistentes: Attendee[];
  sgcCode?: string;
  sgcRevision?: string;
  operatorSignature?: string;
  signature?: string;
  supervisorSignature?: string;
  showSignatures?: { operator: boolean; professional: boolean; supervisor: boolean };
  [key: string]: any;
}

interface ProfessionalData {
  name: string;
  license: string;
  signature: string | null;
  stamp: string | null;
}

interface Props {
  data: ToolboxTalkData;
  professional: ProfessionalData;
  customId?: string;
}

function formatToolboxDateAr(raw?: string | null): string {
  if (!raw) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }
  const s = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
  return s;
}

export function buildToolboxPdfFileName(talk: { tema?: string; fecha?: string } | null | undefined): string {
  const safeTema = String(talk?.tema || 'Charla')
    .trim()
    .replace(/[^\w\s-áéíóúñÁÉÍÓÚÑ]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 34) || 'Charla';
  const safeFecha = talk?.fecha ? String(talk.fecha).slice(0, 10) : new Date().toISOString().slice(0, 10);
  return `Charla_5_Min_${safeTema}_${safeFecha}`;
}

interface ParsedQuadrants {
  matched: boolean;
  riesgos: string;
  reglas: string;
  epp: string;
  cierre: string;
}

function parseToolboxContentIntoQuadrants(raw?: string | null): ParsedQuadrants {
  const text = String(raw || '').trim();
  if (!text) return { matched: false, riesgos: '', reglas: '', epp: '', cierre: '' };

  const lines = text.split(/\r?\n/);
  const buckets: Record<'riesgos' | 'reglas' | 'epp' | 'cierre', string[]> = {
    riesgos: [],
    reglas: [],
    epp: [],
    cierre: []
  };
  let current: 'riesgos' | 'reglas' | 'epp' | 'cierre' | null = null;
  let hits = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const norm = line
      .replace(/^[\d#*\-•\.)\s]+/, '')
      .replace(/\*+/g, '')
      .trim();

    if (/^(objetivo\s+y\s+)?riesgos?\s*(clave|principales|asociados)?\b/i.test(norm)) {
      current = 'riesgos';
      hits++;
      const inlineRest = norm.replace(/^[^:]+:\s*/, '').trim();
      if (inlineRest && inlineRest.toLowerCase() !== norm.toLowerCase()) buckets.riesgos.push(inlineRest);
      continue;
    }
    if (/^(reglas?\s+de\s+oro|medidas?\s+preventivas?|controles?|procedimiento)\b/i.test(norm)) {
      current = 'reglas';
      hits++;
      const inlineRest = norm.replace(/^[^:]+:\s*/, '').trim();
      if (inlineRest && inlineRest.toLowerCase() !== norm.toLowerCase()) buckets.reglas.push(inlineRest);
      continue;
    }
    if (/^(epp\b|equipo(s)?\s+de\s+protecci[oó]n\s+personal)/i.test(norm)) {
      current = 'epp';
      hits++;
      const inlineRest = norm.replace(/^[^:]+:\s*/, '').trim();
      if (inlineRest && inlineRest.toLowerCase() !== norm.toLowerCase()) buckets.epp.push(inlineRest);
      continue;
    }
    if (/^(pregunta|verificaci[oó]n\s+de\s+cierre|comprobaci[oó]n|cierre)\b/i.test(norm)) {
      current = 'cierre';
      hits++;
      const inlineRest = norm.replace(/^[^:]+:\s*/, '').trim();
      if (inlineRest && inlineRest.toLowerCase() !== norm.toLowerCase()) buckets.cierre.push(inlineRest);
      continue;
    }

    if (current) {
      buckets[current].push(line.replace(/^\*+\s*/, '').replace(/\*\*/g, ''));
    } else {
      buckets.riesgos.push(line.replace(/\*\*/g, ''));
    }
  }

  return {
    matched: hits >= 2,
    riesgos: buckets.riesgos.join('\n'),
    reglas: buckets.reglas.join('\n'),
    epp: buckets.epp.join('\n'),
    cierre: buckets.cierre.join('\n')
  };
}

export default function ToolboxTalkPdfGenerator({ data, professional, customId }: Props) {
  if (!data) return null;

  const elementId = customId || 'pdf-content';

  // Obtención segura de firma y matrícula profesional desde props o localStorage
  let actSignature = (data as any).professionalSignature || (data as any).signature || (data as any).auditorSignature || professional?.signature || null;
  let actStamp = (data as any).professionalStamp || professional?.stamp || null;
  let actName = (data as any).professionalName || (data as any).responsable || (data as any).expositor || professional?.name || null;
  let actLic = (data as any).professionalLicense || (data as any).license || (data as any).matricula || professional?.license || null;

  if (!actSignature || !actName || !actLic) {
    try {
      const lsPersonal = typeof window !== 'undefined' ? localStorage.getItem('personalData') : null;
      const lsStamp = typeof window !== 'undefined' ? localStorage.getItem('signatureStampData') : null;
      const legacySig = typeof window !== 'undefined' ? localStorage.getItem('capturedSignature') : null;

      if (!actSignature) {
        if (lsStamp) {
          const parsed = JSON.parse(lsStamp);
          actSignature = parsed.signature || legacySig || null;
          actStamp = actStamp || parsed.stamp || null;
        } else if (legacySig) {
          actSignature = legacySig;
        }
      }

      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        actName = actName || pd.fullName || pd.name || null;
        actLic = actLic || pd.matricula || pd.license || null;
      }
    } catch {
      /* ignore */
    }
  }

  const validAttendees = Array.isArray(data.asistentes)
    ? data.asistentes.filter((a) => a && String(a.nombre || '').trim() !== '')
    : [];
  const signedCount = validAttendees.filter((a) => a.firma || a.firmaImagen).length;

  // 9 filas cómodas cuando sale en blanco para firmar a mano en obra (cierra en 1 hoja A4)
  const targetRowCount = validAttendees.length > 0 ? Math.max(validAttendees.length, 8) : 9;
  const filledAttendees: Attendee[] = [
    ...validAttendees,
    ...Array(Math.max(0, targetRowCount - validAttendees.length)).fill({
      id: '',
      nombre: '',
      dni: '',
      puesto: '',
      firma: false
    })
  ].slice(0, 28);

  const formattedDate = formatToolboxDateAr(data.fecha);
  const sgcCode = data.sgcCode || 'REG-HSE-05';
  const sgcRevision = data.sgcRevision || '01';
  const horaTurnoDisplay =
    [data.hora ? `${data.hora} hs` : '', data.turno || ''].filter(Boolean).join(' · ') || '____:____ hs';
  const parsedQuadrants = parseToolboxContentIntoQuadrants(data.desarrollo);
  const expositorDisplay = `${data.responsable || actName || 'Profesional H&S'}${actLic ? ` · Mat. ${actLic}` : ''}`;

  return (
    <div className="w-[100%] flex justify-center">
      <div
        id={elementId}
        className="pdf-container print-area toolbox-pdf-root bg-[#ffffff] text-[#0f172a] w-[100%] max-w-[210mm] box-border relative text-[8pt]"
        style={{
          padding: '10mm 12mm',
          boxSizing: 'border-box',
          fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif"
        }}
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 0; }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
            #${elementId}.toolbox-pdf-root,
            #${elementId}.toolbox-pdf-root * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
              box-sizing: border-box !important;
            }
            .no-print { display: none !important; }
            #${elementId}.pdf-container.print-area.toolbox-pdf-root {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 10mm 12mm !important;
              width: 100% !important;
              max-width: none !important;
              border-radius: 0 !important;
              min-height: auto !important;
              height: auto !important;
              box-sizing: border-box !important;
            }
            .toolbox-attendees-table thead th,
            .toolbox-attendees-table thead tr {
              background-color: #0f172a !important;
              color: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .toolbox-attendees-table tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .avoid-break {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
          `}
        </style>

        {/* 1. ENCABEZADO FORMAL ISO EN 3 BLOQUES */}
        <table
          data-pdf-preserve="true"
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: '1.5px solid #0f172a',
            marginBottom: '8px'
          }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  width: '24%',
                  padding: '6px 8px',
                  borderRight: '1px solid #94a3b8',
                  textAlign: 'center',
                  verticalAlign: 'middle'
                }}
              >
                <CompanyLogo style={{ maxHeight: '36px', maxWidth: '105px', objectFit: 'contain', margin: '0 auto' }} />
              </td>

              <td
                style={{
                  width: '50%',
                  padding: '6px 10px',
                  borderRight: '1px solid #94a3b8',
                  textAlign: 'center',
                  verticalAlign: 'middle'
                }}
              >
                <div style={{ fontSize: '6pt', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Sistema de Gestión de Seguridad y Salud en el Trabajo
                </div>
                <h1 style={{ margin: '2px 0', fontSize: '12pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.02em', lineHeight: 1.1 }}>
                  REGISTRO DE CHARLA DE 5 MINUTOS
                </h1>
                <div style={{ fontSize: '6.8pt', fontWeight: 700, color: '#334155' }}>
                  Constancia de Capacitación Operativa Diaria
                </div>
              </td>

              <td
                style={{
                  width: '26%',
                  padding: '4px 8px',
                  verticalAlign: 'middle',
                  fontSize: '6.8pt',
                  lineHeight: 1.35,
                  backgroundColor: '#f8fafc'
                }}
              >
                <div><strong style={{ color: '#475569' }}>CÓDIGO:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0f172a' }}>{sgcCode}</span></div>
                <div><strong style={{ color: '#475569' }}>REVISIÓN:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>Rev. {sgcRevision}</span></div>
                <div><strong style={{ color: '#475569' }}>FECHA:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{formattedDate}</span></div>
                <div><strong style={{ color: '#475569' }}>HORA / TURNO:</strong> <span style={{ fontFamily: 'monospace' }}>{horaTurnoDisplay}</span></div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 2. TABLA COMPACTA DE DATOS GENERALES (2 FILAS) */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: '1px solid #94a3b8',
            marginBottom: '8px',
            fontSize: '7.5pt'
          }}
        >
          <tbody>
            <tr>
              <td style={{ width: '50%', padding: '4.5px 8px', borderRight: '1px solid #cbd5e1', borderBottom: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.8pt', fontWeight: 800, color: '#475569', textTransform: 'uppercase', display: 'block' }}>
                  EMPRESA / RAZÓN SOCIAL
                </span>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>{data.empresa || '—'}</span>
              </td>
              <td style={{ width: '50%', padding: '4.5px 8px', borderBottom: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.8pt', fontWeight: 800, color: '#475569', textTransform: 'uppercase', display: 'block' }}>
                  ÁREA / OBRA / SECTOR
                </span>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>{data.area || 'General / Operativa'}</span>
              </td>
            </tr>
            <tr>
              <td style={{ width: '50%', padding: '4.5px 8px', borderRight: '1px solid #cbd5e1', backgroundColor: '#f8fafc' }}>
                <span style={{ fontSize: '5.8pt', fontWeight: 800, color: '#475569', textTransform: 'uppercase', display: 'block' }}>
                  TEMA DE LA CHARLA
                </span>
                <span style={{ fontWeight: 900, color: '#0f172a', textTransform: 'uppercase' }}>
                  {data.tema || 'CHARLA OPERATIVA DE HIGIENE Y SEGURIDAD'}
                </span>
              </td>
              <td style={{ width: '50%', padding: '4.5px 8px', backgroundColor: '#f8fafc' }}>
                <span style={{ fontSize: '5.8pt', fontWeight: 800, color: '#475569', textTransform: 'uppercase', display: 'block' }}>
                  EXPOSITOR (NOMBRE, APELLIDO Y MATRÍCULA)
                </span>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>
                  {expositorDisplay}
                  {data.cargoResponsable ? ` (${data.cargoResponsable})` : ''}
                </span>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 3. CONTENIDOS EXPLICADOS AL PERSONAL — GRILLA TÉCNICA 2x2 */}
        <div style={{ marginBottom: '8px', border: '1px solid #94a3b8' }} className="avoid-break">
          <div
            data-pdf-preserve="true"
            style={{
              backgroundColor: '#0f172a',
              color: '#ffffff',
              padding: '3.5px 8px',
              fontSize: '6.5pt',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              borderBottom: '2px solid #d97706'
            }}
          >
            CONTENIDOS Y LINEAMIENTOS PREVENTIVOS EXPLICADOS AL PERSONAL
          </div>

          {parsedQuadrants.matched ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', fontSize: '7.1pt', lineHeight: 1.3 }}>
              <div style={{ padding: '5px 8px', borderRight: '1px solid #cbd5e1', borderBottom: '1px solid #cbd5e1' }}>
                <div style={{ fontSize: '6.1pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', marginBottom: '2px' }}>
                  1. Riesgos Clave
                </div>
                <div style={{ color: '#1e293b', whiteSpace: 'pre-line' }}>
                  {parsedQuadrants.riesgos || '—'}
                </div>
              </div>
              <div style={{ padding: '5px 8px', borderBottom: '1px solid #cbd5e1' }}>
                <div style={{ fontSize: '6.1pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', marginBottom: '2px' }}>
                  2. Reglas de Oro / Medidas Preventivas
                </div>
                <div style={{ color: '#1e293b', whiteSpace: 'pre-line' }}>
                  {parsedQuadrants.reglas || '—'}
                </div>
              </div>
              <div style={{ padding: '5px 8px', borderRight: '1px solid #cbd5e1', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '6.1pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', marginBottom: '2px' }}>
                  3. EPP Obligatorio
                </div>
                <div style={{ color: '#1e293b', whiteSpace: 'pre-line' }}>
                  {parsedQuadrants.epp || '—'}
                </div>
              </div>
              <div style={{ padding: '5px 8px', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '6.1pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', marginBottom: '2px' }}>
                  4. Pregunta / Verificación de Cierre
                </div>
                <div style={{ color: '#1e293b', whiteSpace: 'pre-line' }}>
                  {parsedQuadrants.cierre || '—'}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ padding: '6px 8px', fontSize: '7.3pt', color: '#1e293b', lineHeight: 1.35 }}>
              {data.desarrollo ? (
                <ReportContentRenderer content={data.desarrollo} isPrint={true} />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', color: '#64748b', fontSize: '6.8pt' }}>
                  <div><strong>1. Riesgos Clave:</strong> ____________________________</div>
                  <div><strong>2. Medidas Preventivas:</strong> _____________________</div>
                  <div><strong>3. EPP Obligatorio:</strong> _________________________</div>
                  <div><strong>4. Verificación de Cierre:</strong> __________________</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. NÓMINA DE ASISTENCIA Y FIRMA EN PAPEL (5 COLUMNAS) */}
        <div style={{ marginBottom: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
            <span style={{ fontSize: '6.6pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              NÓMINA DE ASISTENCIA Y CONSTANCIA DE FIRMA DEL PERSONAL
            </span>
            <span style={{ fontSize: '6.6pt', fontWeight: 700, color: '#475569' }}>
              {validAttendees.length > 0 ? (
                <>
                  Total participantes: <strong>{validAttendees.length}</strong> · Firmados: <strong>{signedCount}</strong>
                </>
              ) : (
                <>Total asistentes: ________</>
              )}
            </span>
          </div>

          <table
            className="toolbox-attendees-table"
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              border: '1px solid #94a3b8',
              fontSize: '7.4pt',
              tableLayout: 'fixed'
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                <th style={{ color: '#ffffff', width: '5%', padding: '4px 3px', textAlign: 'center', border: '1px solid #334155', fontSize: '6.6pt', fontWeight: 800 }}>N°</th>
                <th style={{ color: '#ffffff', width: '31%', padding: '4px 6px', textAlign: 'left', border: '1px solid #334155', fontSize: '6.6pt', fontWeight: 800 }}>Apellido y Nombre</th>
                <th style={{ color: '#ffffff', width: '16%', padding: '4px 5px', textAlign: 'center', border: '1px solid #334155', fontSize: '6.6pt', fontWeight: 800 }}>DNI / CUIL</th>
                <th style={{ color: '#ffffff', width: '21%', padding: '4px 6px', textAlign: 'left', border: '1px solid #334155', fontSize: '6.6pt', fontWeight: 800 }}>Puesto / Tarea</th>
                <th style={{ color: '#ffffff', width: '27%', padding: '4px 6px', textAlign: 'center', border: '1px solid #334155', fontSize: '6.6pt', fontWeight: 800 }}>Firma del Trabajador</th>
              </tr>
            </thead>
            <tbody>
              {filledAttendees.map((att, idx) => (
                <tr key={att.id || idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                  <td style={{ padding: '4.5px 3px', textAlign: 'center', color: '#64748b', fontFamily: 'monospace', fontWeight: 700, border: '1px solid #cbd5e1' }}>
                    {idx + 1}
                  </td>
                  <td style={{ padding: '4.5px 6px', fontWeight: 700, color: '#0f172a', border: '1px solid #cbd5e1', height: '21px' }}>
                    {att.nombre || ''}
                  </td>
                  <td style={{ padding: '4.5px 5px', textAlign: 'center', fontFamily: 'monospace', color: '#334155', border: '1px solid #cbd5e1' }}>
                    {att.dni || ''}
                  </td>
                  <td style={{ padding: '4.5px 6px', color: '#334155', border: '1px solid #cbd5e1' }}>
                    {att.puesto || ''}
                  </td>
                  <td style={{ padding: '2px 6px', textAlign: 'center', verticalAlign: 'middle', border: '1px solid #cbd5e1' }}>
                    {att.firmaImagen ? (
                      <img
                        src={att.firmaImagen}
                        alt={`Firma ${att.nombre || 'Asistente'}`}
                        style={{ maxHeight: '22px', maxWidth: '100px', objectFit: 'contain', margin: '0 auto', display: 'block' }}
                      />
                    ) : att.firma ? (
                      <span style={{ fontSize: '6.2pt', fontWeight: 800, color: '#166534' }}>✓ FIRMADO</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Observaciones (solo si existen) */}
        {data.observaciones && data.observaciones.trim() !== '' && (
          <div style={{ marginBottom: '7px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', padding: '4px 8px', fontSize: '7pt' }} className="avoid-break">
            <strong style={{ color: '#0f172a', textTransform: 'uppercase', fontSize: '6.2pt' }}>Observaciones / Compromisos: </strong>
            <span style={{ color: '#334155' }}>{data.observaciones}</span>
          </div>
        )}

        {/* 5. FIRMAS COMPACTAS + AVISO LEGAL (UN SOLO QR, CIERRE EN 1 HOJA A4) */}
        <div className="avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={data}
            box1={
              (data as any).showSignatures?.operator
                ? {
                    title: 'DELEGADO / OPERADOR',
                    subtitle: 'En representación de asistentes',
                    signatureUrl: (data as any).operatorSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box2={
              (data as any).showSignatures?.professional !== false
                ? {
                    title: 'EXPOSITOR / PROFESIONAL H&S',
                    subtitle: (actName || 'Profesional Higiene y Seguridad').toUpperCase(),
                    signatureUrl: (data as any).signature || actSignature || null,
                    stampUrl: (data as any).professionalStamp || actStamp || null,
                    isProfessional: true,
                    license: (data as any).professionalLicense || actLic || null
                  }
                : null
            }
            box3={
              (data as any).showSignatures?.supervisor !== false
                ? {
                    title: 'SUPERVISOR / RESPONSABLE DE OBRA',
                    subtitle: 'Conformidad y Verificación',
                    signatureUrl: (data as any).supervisorSignature || null,
                    isProfessional: false
                  }
                : null
            }
          />

          <PdfBrandingFooter
            legalVariant="toolbox"
            compact={true}
            documentId={`${sgcCode}-${String((data as any).id || Date.now()).slice(-6)}`}
            timestamp={formattedDate}
          />
        </div>
      </div>
    </div>
  );
}
