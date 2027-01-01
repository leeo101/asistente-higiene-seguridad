import React from 'react';
import { ClipboardList, ShieldCheck, AlertTriangle, Clock } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { evaluateFleetInspectionStatus, formatFleetArgDate } from '../utils/fleetHelpers';

export default function FleetPdfGenerator({
  data,
  checklistItems,
  customId = 'pdf-content',
}: {
  data: any;
  checklistItems: Array<{ id: string; category: string; code?: string; label: string }>;
  customId?: string;
}): React.ReactElement | null {
  if (!data) return null;

  const evalRes = evaluateFleetInspectionStatus(data.checklist, checklistItems);
  const { okCount, failCount, naCount, pendingCount, failedItems } = evalRes;
  const effectiveStatus = data.status === 'No Apto' ? 'No Apto' : evalRes.status;
  const isApto = effectiveStatus === 'Apto';
  const isPending = effectiveStatus === 'Pendiente';

  const totalItems = checklistItems.length;
  const evaluatedDenom = okCount + failCount;
  const compliancePct =
    evaluatedDenom > 0 ? Math.round((okCount / evaluatedDenom) * 100) : pendingCount > 0 ? 0 : 100;

  const isHazmatLiquid =
    data.cargoMode === 'liquida' ||
    data.cargoMode === 'mixta_ambas' ||
    String(data.vehicleType || '').toLowerCase().includes('cisterna') ||
    /petr[oó]leo|gasolina|onu|combustible|inflamable/i.test(String(data.cargoSubstance || ''));

  const legalLine = isHazmatLiquid
    ? 'Ley N° 19.587 · Ley N° 24.449 · Dec. 779/95 (Anexo S) · Res. ST 195/97 · ISO 39001'
    : 'Ley N° 19.587 · Ley N° 24.449 · Dec. 779/95 · ISO 39001';

  const cargoSubtitle =
    data.cargoMode === 'operaciones_campo'
      ? 'INSPECCIÓN DE OPERACIONES EN CAMPO — YACIMIENTO, FLOTA Y CARGAS'
      : data.cargoMode === 'liquida'
      ? 'TRANSPORTE DE CARGAS LÍQUIDAS PELIGROSAS (PETRÓLEO · GASOLINA · AGUA)'
      : data.cargoMode === 'solida_tubular'
      ? 'TRANSPORTE DE CARGAS SÓLIDAS Y MATERIAL TUBULAR (CAÑERÍA · CASING · HIDROGRÚA)'
      : data.cargoMode === 'mixta_ambas'
      ? 'CONTROL INTEGRAL: CARGAS LÍQUIDAS, MATERIAL TUBULAR E HIDROGRÚA'
      : 'CONTROL PRE-OPERACIONAL DE VEHÍCULOS Y FLOTA';

  const categories = Array.from(new Set(checklistItems.map((i) => i.category)));
  const companyLabel = String(data.companyName || data.company || '').trim();
  const refCode = data.inspectionCode || (data.id && /^FLT-/i.test(String(data.id)) ? data.id : `FLT-${new Date().getFullYear()}-001`);
  const formattedDate = formatFleetArgDate(data.date, '—');
  const formattedValidity = formatFleetArgDate(data.sgcValidityDate || data.date, '—');
  const notesText = String(data.observations || '').trim();

  const statusColor = isApto ? '#15803d' : isPending ? '#b45309' : '#b91c1c';
  const statusBg = isApto ? '#dcfce7' : isPending ? '#fef3c7' : '#fee2e2';
  const statusBorder = isApto ? '#16a34a' : isPending ? '#d97706' : '#dc2626';
  const statusLabel = isApto
    ? 'UNIDAD APTA PARA SALIDA'
    : isPending
    ? 'PENDIENTE DE INSPECCIÓN'
    : 'NO APTA / BLOQUEADA';

  return (
    <div className="w-full flex justify-center">
      <div
        id={customId}
        className="pdf-container print-area fleet-pdf-root w-full max-w-[210mm] bg-white text-slate-900 shadow-xl rounded-xl border border-slate-200 box-border text-[8pt] font-sans"
        style={{
          margin: '0 auto',
          padding: '8mm 10mm',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          color: '#0f172a',
        }}
      >
        <style>{`
          @media print {
            @page { size: A4 portrait; margin: 0; }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #0f172a !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print, nav, header, aside, .sidebar, .module-form-toolbar, .module-action-bar, .module-wizard-footer {
              display: none !important;
            }
            #${customId}.pdf-container.print-area.fleet-pdf-root {
              display: block !important;
              width: 210mm !important;
              max-width: 210mm !important;
              margin: 0 !important;
              padding: 8mm 10mm !important;
              box-sizing: border-box !important;
              box-shadow: none !important;
              border: none !important;
              border-radius: 0 !important;
              opacity: 1 !important;
              visibility: visible !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        `}</style>

        {/* ── 1. ENCABEZADO TÉCNICO UNIFICADO ESTILO ISO (SIN DUPLICACIÓN) ── */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            marginBottom: '6px',
            border: '1.5px solid #0f172a',
            fontSize: '7pt',
            backgroundColor: '#ffffff',
          }}
        >
          <tbody>
            <tr>
              <td
                rowSpan={3}
                style={{
                  width: '17%',
                  border: '1px solid #94a3b8',
                  padding: '5px 6px',
                  textAlign: 'center',
                  backgroundColor: '#ffffff',
                }}
              >
                <CompanyLogo
                  style={{ maxHeight: '34px', maxWidth: '92px', objectFit: 'contain', margin: '0 auto' }}
                />
                <div style={{ fontSize: '5.3pt', fontWeight: 800, color: '#475569', marginTop: '3px', letterSpacing: '0.04em' }}>
                  ASISTENTE HYS
                </div>
              </td>
              <td
                rowSpan={2}
                style={{
                  width: '51%',
                  border: '1px solid #94a3b8',
                  padding: '5px 8px',
                  textAlign: 'center',
                  backgroundColor: '#f8fafc',
                }}
              >
                <div style={{ fontSize: '5.8pt', fontWeight: 800, color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  {companyLabel ? `${companyLabel} · ` : ''}
                  {data.sgcProcedure || 'Sistema de Gestión Integrado HYS'}
                </div>
                <div style={{ fontSize: '9.8pt', fontWeight: 900, color: '#0f172a', marginTop: '2px', lineHeight: 1.15 }}>
                  CHECKLIST PRE-OPERACIONAL DE FLOTA Y TRANSPORTE DE CARGAS
                </div>
                <div style={{ fontSize: '6.2pt', fontWeight: 700, color: '#334155', marginTop: '2px' }}>
                  {cargoSubtitle}
                </div>
              </td>
              <td style={{ width: '16%', border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.3pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  CÓDIGO SGC
                </span>
                <strong style={{ fontFamily: 'monospace', fontSize: '7.5pt', fontWeight: 900, color: '#0f172a' }}>
                  {data.includeSgcCoding !== false ? data.sgcCode || 'HH-PO 01-17' : refCode}
                </strong>
              </td>
              <td style={{ width: '16%', border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.3pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  REVISIÓN / N°
                </span>
                <strong style={{ fontFamily: 'monospace', fontSize: '7.3pt', fontWeight: 900, color: '#0f172a' }}>
                  Rev. {data.sgcRevision ?? '04'} · {refCode}
                </strong>
              </td>
            </tr>
            <tr>
              <td style={{ border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.3pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  VIGENCIA SGC
                </span>
                <strong style={{ fontSize: '7pt', fontFamily: 'monospace', fontWeight: 800, color: '#0f172a' }}>
                  {formattedValidity}
                </strong>
              </td>
              <td style={{ border: '1px solid #94a3b8', padding: '2.5px 6px', backgroundColor: statusBg }}>
                <span style={{ fontSize: '5.3pt', fontWeight: 800, color: '#475569', display: 'block' }}>
                  DICTAMEN
                </span>
                <strong
                  style={{
                    fontSize: '6.6pt',
                    fontWeight: 900,
                    color: statusColor,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                  }}
                >
                  {isApto ? <ShieldCheck size={10} /> : isPending ? <Clock size={10} /> : <AlertTriangle size={10} />}
                  {isApto ? 'APTA' : isPending ? 'PENDIENTE' : 'NO APTA'}
                </strong>
              </td>
            </tr>
            <tr>
              <td
                colSpan={3}
                style={{
                  border: '1px solid #94a3b8',
                  padding: '3px 8px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '6pt', fontWeight: 700, color: '#e2e8f0' }}>{legalLine}</span>
                  <span
                    style={{
                      padding: '1.5px 7px',
                      borderRadius: '3px',
                      backgroundColor: statusBg,
                      border: `1px solid ${statusBorder}`,
                      color: statusColor,
                      fontSize: '6.4pt',
                      fontWeight: 900,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {statusLabel} ({compliancePct}%)
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── 2. FICHA TÉCNICA DE LA UNIDAD, CHOFER Y DESPACHO (CAMPOS DESCOMPRIMIDOS) ── */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            marginBottom: '6px',
            fontSize: '7.2pt',
            border: '1px solid #cbd5e1',
          }}
        >
          <tbody>
            <tr style={{ backgroundColor: '#f8fafc' }}>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', width: '25%' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  EMPRESA / RAZÓN SOCIAL
                </span>
                <strong style={{ color: '#0f172a' }}>{companyLabel || '—'}</strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', width: '20%' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  DOMINIO / PATENTE
                </span>
                <strong style={{ fontSize: '9pt', fontFamily: 'monospace', fontWeight: 900, color: '#0f172a' }}>
                  {data.plate || '—'}
                </strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', width: '30%' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  TIPO DE UNIDAD / MARCA Y MODELO
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {data.vehicleType || '—'}
                  {data.brandModel ? ` · ${data.brandModel}` : ''}
                </strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', width: '25%' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  CONDUCTOR / CHOFER ASIGNADO
                </span>
                <strong style={{ color: '#0f172a' }}>{data.driver || '—'}</strong>
              </td>
            </tr>
            <tr style={{ backgroundColor: '#ffffff' }}>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  FECHA DE INSPECCIÓN
                </span>
                <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{formattedDate}</strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  HORA
                </span>
                <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>
                  {data.time ? `${data.time} hs` : '—'}
                </strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  KILOMETRAJE / HORÓMETRO (KM / HS)
                </span>
                <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>
                  {data.mileage !== '' && data.mileage !== undefined && data.mileage !== null
                    ? `${data.mileage} km/hs`
                    : '—'}
                </strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  INSPECTOR / SUPERVISOR DE CONTROL
                </span>
                <strong style={{ color: '#0f172a' }}>{data.inspector || '—'}</strong>
              </td>
            </tr>
            <tr style={{ backgroundColor: '#fffbeb' }}>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  YACIMIENTO / LUGAR
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {[data.originDestination, data.fieldLocation].filter(Boolean).join(' · ') || '—'}
                </strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  PRODUCTO / CARGA · VOLUMEN
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {data.cargoSubstance || '—'}
                  {data.cargoVolumeOrWeight ? ` (${data.cargoVolumeOrWeight})` : ''}
                </strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  CISTERNA / SEMI / HIDROGRÚA
                </span>
                <strong style={{ color: '#0f172a' }}>{data.trailerPlate || '—'}</strong>
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  REALIZÓ TARJETA OPT
                </span>
                <strong
                  style={{
                    color:
                      data.optCard === 'si'
                        ? '#15803d'
                        : data.optCard === 'no'
                        ? '#b91c1c'
                        : data.optCard === 'na'
                        ? '#475569'
                        : '#b45309',
                    fontWeight: 900,
                  }}
                >
                  {data.optCard === 'si'
                    ? '✓ Sí'
                    : data.optCard === 'no'
                    ? '✗ No'
                    : data.optCard === 'na'
                    ? '— N/A'
                    : 'Pendiente'}
                </strong>
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── 3. BARRA DE RESUMEN DE CUMPLIMIENTO ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '4.5px 9px',
            borderRadius: '5px 5px 0 0',
            fontSize: '7pt',
            fontWeight: 800,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <ClipboardList size={12} color="#f59e0b" />
            LISTA DE VERIFICACIÓN TÉCNICA Y SEGURIDAD DE LA CARGA ({totalItems} PUNTOS)
          </span>
          <div style={{ display: 'flex', gap: '9px', fontSize: '6.6pt' }}>
            <span style={{ color: '#4ade80' }}>✓ Sí: {okCount}</span>
            <span style={{ color: failCount > 0 ? '#f87171' : '#94a3b8' }}>✗ Falla: {failCount}</span>
            {pendingCount > 0 && <span style={{ color: '#fbbf24' }}>• Pend.: {pendingCount}</span>}
            <span style={{ color: '#cbd5e1' }}>— N/A: {naCount}</span>
          </div>
        </div>

        {/* ── 4. TABLA DE PUNTOS DE INSPECCIÓN EN 2 COLUMNAS COMPACTAS ── */}
        <div
          style={{
            border: '1px solid #cbd5e1',
            borderTop: 'none',
            marginBottom: '6px',
            padding: '5px',
            backgroundColor: '#f8fafc',
          }}
        >
          {categories.map((cat) => {
            const catItems = checklistItems.filter((i) => i.category === cat);
            return (
              <div key={cat} style={{ marginBottom: '4px', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                <div
                  style={{
                    backgroundColor: '#e2e8f0',
                    color: '#1e293b',
                    fontWeight: 900,
                    fontSize: '6.4pt',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    padding: '2px 6px',
                    borderRadius: '3px',
                    marginBottom: '2.5px',
                  }}
                >
                  {cat}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '2.5px 5px',
                  }}
                >
                  {catItems.map((item, idx) => {
                    const val = data.checklist?.[item.id] || '';
                    const isOk = val === 'ok';
                    const isFail = val === 'fail';
                    const isNa = val === 'na';
                    const badgeBg = isOk ? '#dcfce7' : isFail ? '#fee2e2' : isNa ? '#e2e8f0' : '#fef3c7';
                    const badgeBorder = isOk ? '#86efac' : isFail ? '#fca5a5' : isNa ? '#cbd5e1' : '#fcd34d';
                    const badgeColor = isOk ? '#15803d' : isFail ? '#b91c1c' : isNa ? '#475569' : '#92400e';
                    const badgeText = isOk ? 'Sí' : isFail ? 'No' : isNa ? 'N/A' : 'Pend.';

                    return (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '5px',
                          backgroundColor: '#ffffff',
                          border: `1px solid ${isFail ? '#fca5a5' : '#e2e8f0'}`,
                          borderRadius: '3px',
                          padding: '2px 5px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '4px', minWidth: 0 }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '5.8pt',
                              fontWeight: 900,
                              color: '#475569',
                              flexShrink: 0,
                              marginTop: '1px',
                            }}
                          >
                            {idx + 1}.
                          </span>
                          <span
                            style={{
                              fontSize: '6.6pt',
                              fontWeight: 600,
                              color: '#1e293b',
                              lineHeight: 1.2,
                            }}
                          >
                            {item.label}
                          </span>
                        </div>
                        <span
                          style={{
                            backgroundColor: badgeBg,
                            border: `1px solid ${badgeBorder}`,
                            color: badgeColor,
                            fontWeight: 900,
                            fontSize: '6pt',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            flexShrink: 0,
                            minWidth: '28px',
                            textAlign: 'center',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {badgeText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── 4B. RESUMEN DE NO CONFORMIDADES / BLOQUEO (SI HAY FALLAS) ── */}
        {failedItems.length > 0 && (
          <div
            style={{
              border: '1.5px solid #dc2626',
              borderLeft: '4px solid #dc2626',
              backgroundColor: '#fef2f2',
              borderRadius: '4px',
              padding: '5px 8px',
              marginBottom: '6px',
              breakInside: 'avoid',
              pageBreakInside: 'avoid',
            }}
          >
            <span
              style={{
                fontSize: '6.3pt',
                fontWeight: 900,
                color: '#b91c1c',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '2px',
              }}
            >
              DESVÍOS / FALLAS DETECTADAS ({failedItems.length}) — UNIDAD INHABILITADA HASTA REGULARIZACIÓN:
            </span>
            <ul style={{ margin: 0, paddingLeft: '14px', fontSize: '6.6pt', color: '#7f1d1d', fontWeight: 700, lineHeight: 1.3 }}>
              {failedItems.map((fi) => (
                <li key={fi.id}>
                  <strong>[{fi.category}]</strong> {fi.label}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── 5. OBSERVACIONES REALES (SIN DECLARACIÓN AFIRMATIVA FALSA) ── */}
        <div
          style={{
            border: '1px solid #94a3b8',
            backgroundColor: '#ffffff',
            borderRadius: '4px',
            padding: '4.5px 8px',
            marginBottom: '6px',
            breakInside: 'avoid',
            pageBreakInside: 'avoid',
          }}
        >
          <span
            style={{
              fontSize: '6pt',
              fontWeight: 900,
              color: '#334155',
              textTransform: 'uppercase',
              display: 'block',
              marginBottom: '2px',
            }}
          >
            OBSERVACIONES TÉCNICAS, HALLAZGOS Y RESTRICCIONES DE SALIDA:
          </span>
          <p style={{ margin: 0, fontSize: '7pt', color: '#0f172a', minHeight: '10px' }}>
            {notesText || (isPending ? 'Inspección pendiente de finalización.' : 'Sin observaciones registradas.')}
          </p>
        </div>

        {/* ── 6. FIRMAS + PIE LEGAL ESPECÍFICO DE FLOTA (UN SOLO QR) ── */}
        <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={data}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: 'CONDUCTOR / CHOFER ASIGNADO',
                    subtitle: (data.driver || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.driverSignature || data.signatures?.driver || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: 'PROFESIONAL HYS',
                    subtitle: (data.professionalName || 'Profesional').toUpperCase(),
                    signatureUrl: data.professionalSignature || null,
                    stampUrl: data.professionalStamp || null,
                    isProfessional: true,
                    license: data.professionalLicense || null,
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'SUPERVISOR / CONTROL DESPACHO',
                    subtitle: (data.inspector || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.supervisorSignature || data.signatures?.inspector || null,
                    isProfessional: false,
                  }
                : null
            }
          />

          <PdfBrandingFooter
            legalVariant="fleet"
            compact={true}
            documentId={refCode}
            signedBy={data.professionalName || undefined}
            timestamp={formatFleetArgDate(new Date())}
          />
        </div>
      </div>
    </div>
  );
}
