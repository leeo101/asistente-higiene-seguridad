import React from 'react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';
import { getCountryNormativa } from '../data/legislationData';
import {
  RiskMatrixRow,
  RISK_LEGEND_5X5,
  SEVERITY_SCALE,
  getRiskLevel5x5,
  summarizeRiskRows,
} from '../utils/riskMatrixUtils';

interface RiskMatrixPdfProps {
  data: any;
  customId?: string;
  showSignatures?: {
    operator?: boolean;
    supervisor?: boolean;
    professional?: boolean;
  };
}

export default function RiskMatrixPdfGenerator({
  data,
  customId,
  showSignatures = { operator: true, supervisor: true, professional: true },
}: RiskMatrixPdfProps): React.ReactElement | null {
  if (!data) return null;

  let professional: any = {};
  let signatureData: any = {};
  try {
    const saved = localStorage.getItem('personalData');
    if (saved && !saved.startsWith('data:')) professional = JSON.parse(saved);
    const sig = localStorage.getItem('signatureStampData');
    if (sig && !sig.startsWith('data:')) signatureData = JSON.parse(sig);
  } catch {}

  const userCountry = (professional.country || 'argentina').toLowerCase();
  const countryNorms = getCountryNormativa(userCountry);

  const rows: RiskMatrixRow[] = Array.isArray(data.rows) ? data.rows : [];
  const summary = summarizeRiskRows(rows);
  const hasInitialColumn = rows.some((r) => r.initialProbability && r.initialSeverity);

  const formattedDate = (() => {
    if (!data.date) return new Date().toLocaleDateString('es-AR');
    const parsed = new Date(data.date.includes('T') ? data.date : `${data.date}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? data.date : parsed.toLocaleDateString('es-AR');
  })();

  const cellBorder: React.CSSProperties = {
    border: '1px solid #cbd5e1',
    padding: '6px 7px',
    verticalAlign: 'top',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
  };

  return (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <div
        id={customId || 'pdf-content'}
        data-orientation="landscape"
        className="pdf-container print-area"
        style={{
          width: '100%',
          maxWidth: '297mm',
          background: '#ffffff',
          color: '#0f172a',
          padding: '10mm 11mm',
          boxSizing: 'border-box',
          fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        {/* ─── ENCABEZADO OFICIAL ─── */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            borderBottom: '3px solid #1e293b',
            paddingBottom: '10px',
            marginBottom: '12px',
          }}
        >
          <div style={{ minWidth: '130px' }}>
            <div style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.08em' }}>
              Sistema de Gestión H&S
            </div>
            <div style={{ fontSize: '12px', fontWeight: 900, textTransform: 'uppercase', color: '#1e293b', marginTop: '2px' }}>
              Control Técnico IPERC
            </div>
          </div>

          <div style={{ textAlign: 'center', flex: 1 }}>
            <h1
              style={{
                margin: 0,
                fontSize: '16px',
                fontWeight: 900,
                color: '#1e3a8a',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                lineHeight: 1.2,
              }}
            >
              Matriz de Identificación de Peligros y Evaluación de Riesgos (IPERC 5×5)
            </h1>
            <div style={{ marginTop: '3px', fontSize: '9.5px', fontWeight: 600, color: '#475569' }}>
              ISO 45001:2018 · IRAM 3800 · {countryNorms.general}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', justifyContent: 'flex-end', minWidth: '150px' }}>
            <div style={{ textAlign: 'right', fontSize: '9.5px', color: '#475569', lineHeight: 1.35 }}>
              <div style={{ fontWeight: 800, color: '#0f172a' }}>
                DOC #{data.id ? String(data.id).slice(-6) : 'IPERC'}
              </div>
              <div>Fecha: {formattedDate}</div>
            </div>
            <CompanyLogo
              style={{
                height: '38px',
                width: 'auto',
                maxWidth: '110px',
                objectFit: 'contain',
              }}
            />
          </div>
        </div>

        {/* ─── METADATOS + RESUMEN KPI + MINI MATRIZ 5×5 ─── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.35fr 1fr 0.95fr',
            gap: '10px',
            marginBottom: '12px',
            alignItems: 'stretch',
          }}
        >
          {/* Datos del proyecto */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '9px 11px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: '4px',
              fontSize: '10px',
            }}
          >
            <div>
              <strong style={{ color: '#475569', textTransform: 'uppercase', fontSize: '9px' }}>Proyecto / Obra: </strong>
              <span style={{ fontWeight: 800, color: '#0f172a' }}>{data.name || 'Sin especificar'}</span>
            </div>
            <div>
              <strong style={{ color: '#475569', textTransform: 'uppercase', fontSize: '9px' }}>Ubicación / Sector: </strong>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>{data.location || '—'}</span>
            </div>
            <div>
              <strong style={{ color: '#475569', textTransform: 'uppercase', fontSize: '9px' }}>Responsable H&S: </strong>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>
                {data.responsable || professional.name || '—'}
                {professional.license ? ` (Mat. ${professional.license})` : ''}
              </span>
            </div>
            <div>
              <strong style={{ color: '#475569', textTransform: 'uppercase', fontSize: '9px' }}>Normativa: </strong>
              <span style={{ fontWeight: 600, color: '#334155' }}>{countryNorms.general}</span>
            </div>
          </div>

          {/* Resumen estadístico KPI */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ fontSize: '8.5px', fontWeight: 900, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.06em', marginBottom: '5px' }}>
              Resumen de Criticidad ({summary.total} evaluados)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' }}>
              {[
                { label: 'BAJO', val: summary.bajo, bg: '#dcfce7', color: '#15803d', border: '#86efac' },
                { label: 'MEDIO', val: summary.medio, bg: '#fef9c3', color: '#a16207', border: '#fde047' },
                { label: 'ALTO', val: summary.alto, bg: '#ffedd5', color: '#c2410c', border: '#fdba74' },
                { label: 'CRÍT.', val: summary.critico, bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' },
              ].map((k) => (
                <div
                  key={k.label}
                  style={{
                    background: k.bg,
                    border: `1px solid ${k.border}`,
                    borderRadius: '6px',
                    padding: '5px 3px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '15px', fontWeight: 900, color: k.color, lineHeight: 1 }}>{k.val}</div>
                  <div style={{ fontSize: '7.5px', fontWeight: 800, color: k.color, marginTop: '3px' }}>{k.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Mini Mapa de Calor 5x5 */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '6px 8px',
            }}
          >
            <div style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', color: '#475569', marginBottom: '4px', textAlign: 'center' }}>
              Mapa de Calor 5×5 (P × S)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '18px repeat(5, 1fr)', gap: '2px', alignItems: 'center' }}>
              <div style={{ fontSize: '6.5px', fontWeight: 800, color: '#64748b', textAlign: 'center' }}>P\S</div>
              {SEVERITY_SCALE.map((s) => (
                <div key={s.level} style={{ fontSize: '6.5px', fontWeight: 800, color: '#64748b', textAlign: 'center' }}>
                  {s.short}
                </div>
              ))}
              {[5, 4, 3, 2, 1].map((p) => (
                <React.Fragment key={p}>
                  <div style={{ fontSize: '6.5px', fontWeight: 800, color: '#64748b', textAlign: 'center' }}>
                    P{p}
                  </div>
                  {[1, 2, 3, 4, 5].map((s) => {
                    const count = rows.filter(
                      (r) => Math.round(r.probability) === p && Math.round(r.severity) === s
                    ).length;
                    const lv = getRiskLevel5x5(p, s);
                    return (
                      <div
                        key={`${p}-${s}`}
                        style={{
                          height: '13px',
                          borderRadius: '2px',
                          background: count > 0 ? lv.cellBg : lv.bg,
                          color: count > 0 ? lv.cellText : lv.color,
                          fontSize: '7.5px',
                          fontWeight: 900,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: count > 0 ? '1px solid #0f172a' : `1px solid ${lv.border}`,
                        }}
                      >
                        {count > 0 ? count : ''}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>

        {/* ─── TABLA DE EVALUACIÓN IPERC ─── */}
        <div style={{ marginBottom: '12px' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
              fontSize: '9.5px',
              lineHeight: 1.35,
            }}
          >
            <thead>
              <tr style={{ background: '#1e293b', color: '#ffffff' }}>
                <th style={{ ...cellBorder, width: '3%', textAlign: 'center', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>#</th>
                <th style={{ ...cellBorder, width: '15%', textAlign: 'left', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Tarea / Proceso</th>
                <th style={{ ...cellBorder, width: '8%', textAlign: 'left', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Tipo</th>
                <th style={{ ...cellBorder, width: '16%', textAlign: 'left', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Peligro / Riesgo</th>
                <th style={{ ...cellBorder, width: '13%', textAlign: 'left', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Efecto Probable</th>
                <th style={{ ...cellBorder, width: '4%', textAlign: 'center', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Exp.</th>
                {hasInitialColumn && (
                  <th style={{ ...cellBorder, width: '6%', textAlign: 'center', borderColor: '#334155', fontSize: '8px', fontWeight: 800 }}>R. Ini</th>
                )}
                <th style={{ ...cellBorder, width: '3.5%', textAlign: 'center', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>P</th>
                <th style={{ ...cellBorder, width: '3.5%', textAlign: 'center', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>S</th>
                <th style={{ ...cellBorder, width: '4.5%', textAlign: 'center', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>P×S</th>
                <th style={{ ...cellBorder, width: '7.5%', textAlign: 'center', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Nivel</th>
                <th style={{ ...cellBorder, width: hasInitialColumn ? '16%' : '22%', textAlign: 'left', borderColor: '#334155', fontSize: '8.5px', fontWeight: 800 }}>Medidas de Control</th>
              </tr>
            </thead>
            <tbody>
              {rows.length > 0 ? (
                rows.map((row, i) => {
                  const lv = getRiskLevel5x5(row.probability, row.severity);
                  const initLv =
                    row.initialProbability && row.initialSeverity
                      ? getRiskLevel5x5(row.initialProbability, row.initialSeverity)
                      : null;

                  return (
                    <tr
                      key={row.id || i}
                      style={{
                        background: i % 2 === 0 ? '#ffffff' : '#f8fafc',
                        pageBreakInside: 'avoid',
                      }}
                    >
                      <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 800, color: '#64748b' }}>
                        {i + 1}
                      </td>
                      <td style={{ ...cellBorder, fontWeight: 700, color: '#0f172a' }}>
                        <ReportContentRenderer content={row.task} />
                      </td>
                      <td style={{ ...cellBorder, fontWeight: 600, color: '#334155' }}>
                        {row.hazardType || '—'}
                      </td>
                      <td style={cellBorder}>
                        <ReportContentRenderer content={row.hazard} />
                      </td>
                      <td style={cellBorder}>
                        <ReportContentRenderer content={row.probableEffect} />
                      </td>
                      <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 700 }}>
                        {row.exposedCount ?? 1}
                      </td>
                      {hasInitialColumn && (
                        <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 800 }}>
                          {initLv ? (
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 5px',
                                borderRadius: '4px',
                                background: initLv.bg,
                                color: initLv.color,
                                fontSize: '8.5px',
                              }}
                            >
                              {initLv.score}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 800 }}>
                        {row.probability}
                      </td>
                      <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 800 }}>
                        {row.severity}
                      </td>
                      <td
                        style={{
                          ...cellBorder,
                          textAlign: 'center',
                          fontWeight: 900,
                          background: lv.bg,
                          color: lv.color,
                        }}
                      >
                        {lv.score}
                      </td>
                      <td style={{ ...cellBorder, textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            background: lv.bg,
                            color: lv.color,
                            border: `1px solid ${lv.border}`,
                            borderRadius: '10px',
                            padding: '2px 6px',
                            fontWeight: 900,
                            fontSize: '8px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {lv.label}
                        </span>
                      </td>
                      <td style={cellBorder}>
                        <ReportContentRenderer content={row.controls} />
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={hasInitialColumn ? 12 : 11}
                    style={{
                      ...cellBorder,
                      textAlign: 'center',
                      padding: '20px',
                      color: '#64748b',
                      fontStyle: 'italic',
                    }}
                  >
                    No se registraron evaluaciones de riesgos en esta matriz.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ─── LEYENDA DE ESCALA 5×5 ─── */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '7px 10px',
            marginBottom: '12px',
            fontSize: '8.5px',
          }}
        >
          <div style={{ fontWeight: 900, color: '#334155', textTransform: 'uppercase' }}>
            Criterio IPERC 5×5:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {RISK_LEGEND_5X5.map((l) => (
              <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span
                  style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '2px',
                    background: l.bg,
                    border: `1px solid ${l.color}`,
                    display: 'inline-block',
                  }}
                />
                <span>
                  <strong style={{ color: l.color }}>{l.label}</strong> ({l.range})
                </span>
              </div>
            ))}
          </div>
          <div style={{ color: '#64748b', fontWeight: 600 }}>
            P: 1 Muy Baja · 2 Baja · 3 Media · 4 Alta · 5 Muy Alta | S: 1 Insignif. · 2 Menor · 3 Moderada · 4 Mayor · 5 Catastrófica
          </div>
        </div>

        {/* ─── FIRMAS ─── */}
        <PdfSignatures
          data={{
            ...data,
            professionalSignature: signatureData.signature,
            professionalStamp: signatureData.stamp,
            professionalName: professional.name || data.responsable,
            professionalLicense: professional.license,
          }}
          box1={
            showSignatures.operator !== false
              ? {
                  title: 'OPERADOR / TRABAJADOR',
                  subtitle: 'Aclaración y Firma',
                  signatureUrl: null,
                  isProfessional: false,
                }
              : null
          }
          box2={showSignatures.professional !== false ? undefined : null}
          box3={
            showSignatures.supervisor !== false
              ? {
                  title: 'SUPERVISOR / JEFE DE ÁREA',
                  subtitle: 'Aclaración y Firma',
                  signatureUrl: null,
                  isProfessional: false,
                }
              : null
          }
        />

        <PdfBrandingFooter />
      </div>
    </div>
  );
}