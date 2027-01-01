import React from 'react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';

export type AdvisorExportMode = 'client' | 'internal';

function formatAdvisorDateAr(raw?: string | null): string {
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

export function buildAdvisorPdfFileName(data: any): string {
  const slug = String(data?.task || 'Asesoramiento')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 34) || 'Asesoramiento';
  const datePart = data?.date ? String(data.date).slice(0, 10) : new Date().toISOString().slice(0, 10);
  return `Informe_Tecnico_HS_${slug}_${datePart}`;
}

function cleanLineText(raw: string, isClientMode: boolean): string {
  let text = String(raw || '')
    .replace(/[*`#]/g, '')
    .replace(/^(Paso\s*\d+\s*[:.-]?\s*|\d+[.)-]\s*|[-•]\s*)/i, '')
    .trim();

  if (isClientMode) {
    text = text
      .replace(/\(\/[a-z0-9/_-]+\)/gi, '')
      .replace(/\/[a-z0-9/_-]{2,}/gi, '')
      .replace(/pod[eé]s\s+tocar[^.]*\./gi, '')
      .replace(/ac[aá]\s+ten[eé]s[^:]*:/gi, '')
      .replace(/autocompletar\s+con\s+ia/gi, 'completar los campos técnicos')
      .replace(/\b(con\s+ia|por\s+ia|de\s+ia)\b/gi, '')
      .replace(/utilizando los módulos recomendados de la plataforma/gi, 'conforme a la normativa vigente')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return text;
}

function dedupeNorms(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = String(raw || '').replace(/[*`#]/g, '').trim();
    if (!clean) continue;
    const key = clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
    const core = clean.split('(')[0].trim().toLowerCase();
    if (seen.has(key) || Array.from(seen).some((k) => k.includes(core.replace(/[^a-z0-9]/g, '')) && core.length > 8)) {
      continue;
    }
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function dedupeAndNormalizeEpp(items: string[]): string[] {
  const cleaned = items
    .map((e) => String(e || '').replace(/[*`#]/g, '').replace(/^[-•]\s*/, '').trim())
    .filter(Boolean);

  // Quitar líneas resumen que listan 3+ EPPs separados por comas si ya hay ítems individuales
  const withoutSummaries =
    cleaned.length > 2
      ? cleaned.filter((line) => (line.match(/,/g) || []).length < 3)
      : cleaned;

  const seen = new Set<string>();
  const out: string[] = [];
  for (let item of withoutSummaries) {
    // Asegurar norma IRAM 3622-1 si menciona arnés sin norma
    if (/arn[eé]s/i.test(item) && !/3622/i.test(item)) {
      item = `${item} (IRAM 3622-1)`;
    }
    const key = item
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 28);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

export default function AiAdvisorPdfGenerator({
  data,
  elementId = 'pdf-content-ai',
  exportMode = 'client'
}: {
  data: any;
  elementId?: string;
  exportMode?: AdvisorExportMode;
}): React.ReactElement | null {
  if (!data) return null;

  const isClientMode = exportMode !== 'internal';
  const savedPro = getSavedProfessionalData();
  let personalData: any = {};
  try {
    personalData = JSON.parse(localStorage.getItem('personalData') || '{}');
  } catch {
    personalData = {};
  }

  const countryRaw = (data.country || personalData.country || 'argentina').toLowerCase();
  const countryLabel =
    countryRaw === 'chile' ? 'República de Chile' :
    countryRaw === 'argentina' ? 'República Argentina' :
    countryRaw === 'bolivia' ? 'Estado Plurinacional de Bolivia' :
    countryRaw === 'paraguay' ? 'República del Paraguay' :
    countryRaw === 'uruguay' ? 'República Oriental del Uruguay' : 'Normativa Local';

  const formattedDate = formatAdvisorDateAr(data.date);
  const companyDisplay = String(data.companyName || data.empresa || personalData.empresa || personalData.company || '').trim();
  const sectorDisplay =
    data.sector && data.sector !== 'general'
      ? String(data.sector).toUpperCase()
      : 'GENERAL / MULTISECTOR';

  const taskText = String(data.task || 'Consulta Técnica de Higiene y Seguridad').trim();
  const isDocumentary = /programa de seguridad|aviso de obra|legajo t[eé]cnico|res\.?\s*srt\s*(51|35|319)|tr[aá]mite|art|documentaci[oó]n/i.test(taskText);

  const planSteps: string[] = (Array.isArray(data.planDeAccion) ? data.planDeAccion : [])
    .map((s: string) => cleanLineText(s, isClientMode))
    .filter((s: string) => {
      if (!s) return false;
      if (isDocumentary && /reunir a la cuadrilla|dividir.*4 a 7 etapas/i.test(s)) return false;
      return true;
    });

  const riesgosList: string[] = (Array.isArray(data.riesgos) ? data.riesgos : [])
    .map((r: string) => cleanLineText(r, isClientMode))
    .filter(Boolean);

  const medidasList: string[] = (Array.isArray(data.recomendaciones) ? data.recomendaciones : [])
    .map((r: string) => cleanLineText(r, isClientMode))
    .filter(Boolean);

  const eppList: string[] = dedupeAndNormalizeEpp(Array.isArray(data.epp) ? data.epp : []);
  const normativaList: string[] = dedupeNorms(Array.isArray(data.normativa) ? data.normativa : []);

  const maxPairs = Math.max(riesgosList.length, medidasList.length);
  const docPlazos: { doc: string; plazo: string }[] = isDocumentary
    ? [
        { doc: 'Aviso de Inicio de Obra ante A.R.T. (Res. SRT 552/01)', plazo: 'Mínimo 5 días hábiles antes del inicio' },
        { doc: 'Programa de Seguridad Único (Res. SRT 51/97, 35/98 o 319/99)', plazo: 'Presentación y aprobación previa al inicio de tareas' },
        { doc: 'Legajo Técnico de Obra y Nómina de Personal con ART/SVO', plazo: 'Disponible en obra desde el Día 1' }
      ]
    : [];

  return (
    <div className="w-full flex justify-center">
      <div
        id={elementId}
        className="pdf-container report-print print-area advisor-pdf-root w-full max-w-[210mm] bg-white text-[#0f172a] box-border mx-auto text-[8pt]"
        style={{
          padding: '10mm 12mm',
          boxSizing: 'border-box',
          fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
          lineHeight: 1.32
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
            #${elementId}.advisor-pdf-root,
            #${elementId}.advisor-pdf-root * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
              box-sizing: border-box !important;
            }
            .no-print { display: none !important; }
            #${elementId}.pdf-container.print-area.advisor-pdf-root {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 10mm 12mm !important;
              width: 100% !important;
              max-width: none !important;
              border: none !important;
              border-radius: 0 !important;
              min-height: auto !important;
              height: auto !important;
            }
            .advisor-sec-title {
              break-after: avoid !important;
              page-break-after: avoid !important;
            }
            .avoid-break {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
          `}
        </style>

        {/* 1. ENCABEZADO EJECUTIVO ISO EN GRILLA */}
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
              <td style={{ width: '21%', padding: '5px 8px', borderRight: '1px solid #94a3b8', textAlign: 'center', verticalAlign: 'middle' }}>
                <CompanyLogo style={{ maxHeight: '34px', maxWidth: '100px', objectFit: 'contain', margin: '0 auto' }} />
              </td>
              <td style={{ width: '53%', padding: '5px 10px', borderRight: '1px solid #94a3b8', textAlign: 'center', verticalAlign: 'middle' }}>
                <div style={{ fontSize: '5.8pt', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  Sistema de Gestión de Higiene y Seguridad · {countryLabel}
                </div>
                <h1 style={{ margin: '2px 0', fontSize: '11pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', lineHeight: 1.15 }}>
                  {isClientMode ? 'INFORME TÉCNICO DE ASESORAMIENTO EN H&S' : 'GUÍA OPERATIVA INTERNA DE ASESORAMIENTO H&S'}
                </h1>
                <div style={{ fontSize: '6.5pt', fontWeight: 700, color: '#475569' }}>
                  Rubro: {sectorDisplay}{companyDisplay ? ` · Cliente / Obra: ${companyDisplay}` : ''}
                </div>
              </td>
              <td style={{ width: '26%', padding: '4px 8px', verticalAlign: 'middle', fontSize: '6.6pt', lineHeight: 1.4, backgroundColor: '#f8fafc' }}>
                <div><strong style={{ color: '#475569' }}>DOC:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>INF-HS-{String(data.id || Date.now()).slice(-5)}</span></div>
                <div><strong style={{ color: '#475569' }}>FECHA:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{formattedDate}</span></div>
                <div><strong style={{ color: '#475569' }}>TIPO:</strong> <span style={{ fontWeight: 700 }}>{isClientMode ? 'Informe Cliente' : 'Guía Interna'}</span></div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 2. RECUADRO DE CONSULTA / ALCANCE */}
        <div
          className="avoid-break"
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderLeft: '4px solid #0f172a',
            padding: '6px 10px',
            marginBottom: '8px'
          }}
        >
          <div style={{ fontSize: '5.8pt', fontWeight: 900, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            CONSULTA / ALCANCE DEL RELEVAMIENTO
          </div>
          <div style={{ fontSize: '9pt', fontWeight: 800, color: '#0f172a', marginTop: '2px', lineHeight: 1.25 }}>
            {taskText}
          </div>
        </div>

        {/* 3. PLAN DE ACCIÓN / PROCEDIMIENTO */}
        {planSteps.length > 0 && (
          <div style={{ marginBottom: '8px' }}>
            <div
              className="advisor-sec-title"
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '3.5px 8px',
                fontSize: '6.6pt',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                borderBottom: '2px solid #d97706'
              }}
            >
              1. PLAN DE ACCIÓN Y PROCEDIMIENTO TÉCNICO
            </div>
            <div style={{ border: '1px solid #cbd5e1', borderTop: 'none', padding: '6px 10px' }}>
              <ol style={{ margin: 0, paddingLeft: '16px', fontSize: '7.5pt', color: '#1e293b', lineHeight: 1.35 }}>
                {planSteps.map((step, i) => (
                  <li key={i} style={{ marginBottom: '3px' }}>{step}</li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {/* 4. DOCUMENTACIÓN Y PLAZOS EXIGIBLES (cuando aplica a trámites ART/organismos) */}
        {docPlazos.length > 0 && (
          <div className="avoid-break" style={{ marginBottom: '8px' }}>
            <div
              className="advisor-sec-title"
              style={{
                backgroundColor: '#1e293b',
                color: '#ffffff',
                padding: '3.5px 8px',
                fontSize: '6.5pt',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}
            >
              DOCUMENTACIÓN Y PLAZOS EXIGIBLES ANTE A.R.T. / ORGANISMOS
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #cbd5e1', fontSize: '7.2pt' }}>
              <tbody>
                {docPlazos.map((row, idx) => (
                  <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a', width: '58%' }}>
                      {row.doc}
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', color: '#334155', fontWeight: 600 }}>
                      {row.plazo}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. TABLA DE 2 COLUMNAS: RIESGOS IDENTIFICADOS | MEDIDAS PREVENTIVAS Y DE CONTROL */}
        {maxPairs > 0 && (
          <div style={{ marginBottom: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #94a3b8', fontSize: '7.3pt', tableLayout: 'fixed' }}>
              <thead>
                <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                  <th style={{ color: '#ffffff', width: '48%', padding: '4px 8px', textAlign: 'left', border: '1px solid #334155', fontSize: '6.5pt', fontWeight: 800, textTransform: 'uppercase' }}>
                    2. RIESGOS IDENTIFICADOS
                  </th>
                  <th style={{ color: '#ffffff', width: '52%', padding: '4px 8px', textAlign: 'left', border: '1px solid #334155', fontSize: '6.5pt', fontWeight: 800, textTransform: 'uppercase' }}>
                    3. MEDIDAS PREVENTIVAS Y DE CONTROL
                  </th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: maxPairs }).map((_, idx) => (
                  <tr key={idx} className="avoid-break" style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', verticalAlign: 'top', color: '#1e293b' }}>
                      {riesgosList[idx] ? `• ${riesgosList[idx]}` : ''}
                    </td>
                    <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', verticalAlign: 'top', color: '#1e293b' }}>
                      {medidasList[idx] ? `• ${medidasList[idx]}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 6. EPP OBLIGATORIO / RECOMENDADO (GRILLA 2 COLUMNAS) */}
        {eppList.length > 0 && (
          <div className="avoid-break" style={{ marginBottom: '8px' }}>
            <div
              className="advisor-sec-title"
              style={{
                backgroundColor: '#0f172a',
                color: '#ffffff',
                padding: '3.5px 8px',
                fontSize: '6.5pt',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                borderBottom: '2px solid #d97706'
              }}
            >
              4. ELEMENTOS DE PROTECCIÓN PERSONAL (EPP) OBLIGATORIOS / RECOMENDADOS (RES. SRT 299/11)
            </div>
            <div
              style={{
                border: '1px solid #cbd5e1',
                borderTop: 'none',
                padding: '5px 8px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '3px 12px',
                fontSize: '7.2pt',
                color: '#1e293b'
              }}
            >
              {eppList.map((item, idx) => (
                <div key={idx} style={{ padding: '2px 0', borderBottom: '1px dotted #e2e8f0' }}>
                  <strong>•</strong> {item}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. MARCO NORMATIVO APLICABLE (2 COLUMNAS COMPACTAS) */}
        {normativaList.length > 0 && (
          <div className="avoid-break" style={{ marginBottom: '8px' }}>
            <div
              className="advisor-sec-title"
              style={{
                backgroundColor: '#1e293b',
                color: '#ffffff',
                padding: '3.5px 8px',
                fontSize: '6.5pt',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}
            >
              5. MARCO NORMATIVO APLICABLE ({countryLabel.toUpperCase()})
            </div>
            <div
              style={{
                border: '1px solid #cbd5e1',
                borderTop: 'none',
                padding: '5px 8px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '2.5px 12px',
                fontSize: '7pt',
                color: '#334155',
                backgroundColor: '#f8fafc'
              }}
            >
              {normativaList.map((norm, idx) => (
                <div key={idx} style={{ fontWeight: 600 }}>• {norm}</div>
              ))}
            </div>
          </div>
        )}

        {/* 8. MÓDULOS SUGERIDOS (SOLO EN MODO GUÍA INTERNA) */}
        {!isClientMode && Array.isArray(data.modulosRecomendados) && data.modulosRecomendados.length > 0 && (
          <div className="avoid-break" style={{ marginBottom: '8px' }}>
            <div
              className="advisor-sec-title"
              style={{
                backgroundColor: '#334155',
                color: '#ffffff',
                padding: '3.5px 8px',
                fontSize: '6.5pt',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}
            >
              FLUJO INTERNO — MÓDULOS SUGERIDOS EN ASISTENTE HYS
            </div>
            <div style={{ border: '1px solid #cbd5e1', borderTop: 'none', padding: '5px 8px', fontSize: '7pt', color: '#334155' }}>
              {data.modulosRecomendados.map((mod: any, i: number) => (
                <div key={i} style={{ marginBottom: '2px' }}>
                  <strong>• {mod.nombre} ({mod.ruta}):</strong> {mod.motivo}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 9. PROFUNDIZACIONES (si las hubiera) */}
        {Array.isArray(data.followUps) && data.followUps.length > 0 && (
          <div style={{ marginBottom: '8px' }}>
            <div
              className="advisor-sec-title"
              style={{
                backgroundColor: '#334155',
                color: '#ffffff',
                padding: '3.5px 8px',
                fontSize: '6.5pt',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}
            >
              AMPLIACIONES TÉCNICAS
            </div>
            <div style={{ border: '1px solid #cbd5e1', borderTop: 'none', padding: '5px 8px', fontSize: '7.1pt' }}>
              {data.followUps.map((fu: any, i: number) => (
                <div key={fu.id || i} style={{ marginBottom: '4px' }}>
                  <div style={{ fontWeight: 800, color: '#0f172a' }}>Consulta: {fu.question}</div>
                  <div style={{ color: '#334155', whiteSpace: 'pre-line' }}>
                    {cleanLineText(fu.answer || fu.summary, isClientMode)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 10. FIRMAS + AVISO LEGAL ESPECÍFICO (UN SOLO QR, SIN PÁGINA HUÉRFANA) */}
        <div className="avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid', marginTop: '6px' }}>
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={{
              ...data,
              professionalName: savedPro.name || data.professionalName,
              professionalLicense: savedPro.license || data.professionalLicense,
              professionalSignature: savedPro.signature || data.professionalSignature,
              professionalStamp: savedPro.stamp || data.professionalStamp,
              professionalTitle: savedPro.profession || data.professionalTitle
            }}
            box2={{
              title: (savedPro.profession || 'PROFESIONAL ACTUANTE H&S').toUpperCase(),
              subtitle: (savedPro.name || 'Profesional Matriculado').toUpperCase(),
              signatureUrl: savedPro.signature || null,
              stampUrl: savedPro.stamp || null,
              isProfessional: true,
              license: savedPro.license || null
            }}
            box3={{
              title: 'RECEPCIÓN / CLIENTE',
              subtitle: companyDisplay ? companyDisplay.toUpperCase() : 'FIRMA Y ACLARACIÓN',
              signatureUrl: null,
              isProfessional: false
            }}
          />

          <PdfBrandingFooter
            legalVariant="advisory"
            compact={true}
            documentId={`INF-HS-${String(data.id || Date.now()).slice(-5)}`}
            timestamp={formattedDate}
          />
        </div>
      </div>
    </div>
  );
}
