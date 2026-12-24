import React from 'react';
import { CarFront, ClipboardList, ShieldCheck, AlertTriangle, Truck } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';

export default function FleetPdfGenerator({
  data,
  checklistItems,
  customId = 'pdf-content'
}: {
  data: any;
  checklistItems: Array<{ id: string; category: string; code?: string; label: string }>;
  customId?: string;
}): React.ReactElement | null {
  if (!data) return null;

  const isApto = data.status === 'Apto';
  const totalItems = checklistItems.length;
  const okCount = checklistItems.filter((it) => (data.checklist?.[it.id] || 'ok') === 'ok').length;
  const failedItems = checklistItems.filter((it) => data.checklist?.[it.id] === 'fail');
  const failCount = failedItems.length;
  const naCount = checklistItems.filter((it) => data.checklist?.[it.id] === 'na').length;
  const compliancePct = totalItems - naCount > 0 ? Math.round((okCount / (totalItems - naCount)) * 100) : 100;

  const cargoSubtitle =
    data.cargoMode === 'operaciones_campo'
      ? 'INSPECCIÓN DE OPERACIONES EN CAMPO — YACIMIENTO, FLOTA Y CARGAS'
      : data.cargoMode === 'liquida'
      ? 'TRANSPORTE DE CARGAS LÍQUIDAS (PETRÓLEO · GASOLINA · AGUA) — LEY 24.449 / RES. ST 195/97'
      : data.cargoMode === 'solida_tubular'
      ? 'TRANSPORTE DE CARGAS SÓLIDAS Y MATERIAL TUBULAR (CAÑERÍA · CASING · HIDROGRÚA)'
      : data.cargoMode === 'mixta_ambas'
      ? 'CONTROL INTEGRAL: CARGAS LÍQUIDAS, MATERIAL TUBULAR E HIDROGRÚA'
      : 'CONTROL PRE-OPERACIONAL DE VEHÍCULOS Y FLOTA — LEY 19.587 / ISO 39001';

  // Agrupar checklist por categoría para tabla ejecutiva
  const categories = Array.from(new Set(checklistItems.map((i) => i.category)));

  return (
    <div className="w-full flex justify-center">
      <div
        id={customId}
        className="pdf-container print-area w-full max-w-[210mm] bg-white text-slate-900 p-[6mm_8mm] shadow-xl rounded-xl border border-slate-200 box-border text-[8pt] font-sans"
        style={{ margin: '0 auto', boxSizing: 'border-box', backgroundColor: '#ffffff', color: '#0f172a' }}
      >
        <style type="text/css" media="print">{`
          @page { size: A4 portrait; margin: 5mm; }
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-family: Helvetica, Arial, sans-serif;
            background: white !important;
            color: #0f172a !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .no-print, nav, header, aside, .sidebar, .module-form-toolbar, .module-action-bar, .module-wizard-footer {
            display: none !important;
          }
          #pdf-content, .print-area {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 3mm 5mm !important;
            box-shadow: none !important;
            border: none !important;
            opacity: 1 !important;
            visibility: visible !important;
            z-index: 999999 !important;
          }
        `}</style>

        {/* ── 0. MARGEN SUPERIOR DE CONTROL DOCUMENTAL SGC (ISO 9001 / ISO 45001) ── */}
        {data.includeSgcCoding !== false && (
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            marginBottom: '6px',
            border: '1.5px solid #0f172a',
            fontSize: '7pt',
            backgroundColor: '#f8fafc'
          }}
        >
          <tbody>
            <tr>
              <td
                rowSpan={2}
                style={{
                  width: '18%',
                  border: '1px solid #94a3b8',
                  padding: '4px 6px',
                  textAlign: 'center',
                  backgroundColor: '#ffffff'
                }}
              >
                <CompanyLogo style={{ maxHeight: '28px', maxWidth: '95px', objectFit: 'contain', margin: '0 auto' }} />
              </td>
              <td
                rowSpan={2}
                style={{
                  width: '46%',
                  border: '1px solid #94a3b8',
                  padding: '4px 8px',
                  textAlign: 'center'
                }}
              >
                <div style={{ fontSize: '6pt', fontWeight: 900, color: '#475569', letterSpacing: '0.06em' }}>
                  SISTEMA DE GESTIÓN INTEGRADO · CALIDAD, HIGIENE Y SEGURIDAD
                </div>
                <div style={{ fontSize: '9.5pt', fontWeight: 900, color: '#0f172a', marginTop: '1px' }}>
                  CHECKLIST PRE-OPERACIONAL DE FLOTA Y TRANSPORTE DE CARGAS
                </div>
                <div style={{ fontSize: '6.3pt', fontWeight: 700, color: '#475569' }}>
                  {data.sgcProcedure || 'Procedimiento de Gestión 01'}
                </div>
              </td>
              <td style={{ width: '18%', border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  CÓDIGO DE REGISTRO
                </span>
                <strong style={{ fontFamily: 'monospace', fontSize: '8pt', fontWeight: 900, color: '#0f172a' }}>
                  {data.sgcCode || 'HHPG-01-01'}
                </strong>
              </td>
              <td style={{ width: '18%', border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  REVISIÓN / VERSIÓN
                </span>
                <strong style={{ fontFamily: 'monospace', fontSize: '8pt', fontWeight: 900, color: '#0f172a' }}>
                  Rev. {data.sgcRevision ?? '00'}
                </strong>
              </td>
            </tr>
            <tr>
              <td style={{ border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  FECHA DE VIGENCIA
                </span>
                <strong style={{ fontSize: '7.2pt', fontWeight: 800, color: '#0f172a' }}>
                  {data.sgcValidityDate
                    ? new Date(data.sgcValidityDate + 'T12:00:00').toLocaleDateString('es-AR')
                    : data.date
                    ? new Date(data.date + 'T12:00:00').toLocaleDateString('es-AR')
                    : '-'}
                </strong>
              </td>
              <td style={{ border: '1px solid #94a3b8', padding: '2.5px 6px' }}>
                <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  DICTAMEN OPERATIVO
                </span>
                <strong style={{ fontSize: '7.2pt', fontWeight: 900, color: isApto ? '#15803d' : '#b91c1c' }}>
                  {isApto ? '✓ APTO SALIDA' : '✗ NO APTO'}
                </strong>
              </td>
            </tr>
          </tbody>
        </table>
        )}

        {/* ── 1. ENCABEZADO EJECUTIVO INSTITUCIONAL (Industrial Técnico) ── */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderTop: '3.5px solid #0f172a',
            borderLeft: '4px solid #f59e0b',
            borderRadius: '4px',
            padding: '8px 11px',
            marginBottom: '8px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                backgroundColor: '#0f172a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Truck size={18} color="#f59e0b" />
            </div>
            <div>
              <span
                style={{
                  fontSize: '6.2pt',
                  fontWeight: 800,
                  color: '#475569',
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  display: 'block'
                }}
              >
                {data.company ? `${String(data.company).toUpperCase()} · ` : ''}
                LEY N° 19.587 / LEY N° 24.449 / ISO 39001
              </span>
              <h1
                style={{
                  margin: '1px 0',
                  fontSize: '11pt',
                  fontWeight: 900,
                  color: '#0f172a',
                  letterSpacing: '-0.01em',
                  lineHeight: 1.15
                }}
              >
                PLANILLA DE INSPECCIÓN PRE-OPERACIONAL DE FLOTA Y DESPACHO DE CARGAS
              </h1>
              <span style={{ fontSize: '6.6pt', fontWeight: 700, color: '#475569', display: 'block' }}>
                {cargoSubtitle}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px', flexShrink: 0 }}>
            {data.includeSgcCoding === false && (
              <CompanyLogo style={{ maxHeight: '28px', maxWidth: '100px', objectFit: 'contain' }} />
            )}
            <div
              style={{
                padding: '2.5px 8px',
                borderRadius: '4px',
                backgroundColor: isApto ? '#dcfce7' : '#fee2e2',
                border: `1.5px solid ${isApto ? '#16a34a' : '#dc2626'}`,
                color: isApto ? '#15803d' : '#b91c1c',
                fontSize: '7.2pt',
                fontWeight: 900,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              {isApto ? <ShieldCheck size={12} /> : <AlertTriangle size={12} />}
              {isApto ? 'UNIDAD APTA PARA SALIR' : 'NO APTO — BLOQUEO PREVENTIVO'}
            </div>
            <span style={{ fontSize: '6pt', fontFamily: 'monospace', color: '#64748b', fontWeight: 700 }}>
              Ref: {data.id || `FLT-${new Date().getFullYear()}`} · Cumpl.: {compliancePct}%
            </span>
          </div>
        </div>

        {/* ── 2. FICHA TÉCNICA DE LA UNIDAD, CHOFER Y DESPACHO ── */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            marginBottom: '8px',
            fontSize: '7.5pt',
            border: '1px solid #cbd5e1'
          }}
        >
          <tbody>
            <tr style={{ backgroundColor: '#f1f5f9' }}>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1', width: '22%' }}>
                <span style={{ fontSize: '6pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  DOMINIO / PATENTE TRACTOR
                </span>
                <strong style={{ fontSize: '10pt', fontWeight: 900, color: '#0f172a', letterSpacing: '0.03em' }}>
                  {data.plate || 'SIN DOMINIO'}
                </strong>
              </td>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1', width: '28%' }}>
                <span style={{ fontSize: '6pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  TIPO DE UNIDAD / MARCA Y MODELO
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {data.vehicleType || 'Vehículo'} {data.brandModel ? `· ${data.brandModel}` : ''}
                </strong>
              </td>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1', width: '25%' }}>
                <span style={{ fontSize: '6pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  CONDUCTOR / OPERADOR ASIGNADO
                </span>
                <strong style={{ color: '#0f172a' }}>{data.driver || '-'}</strong>
              </td>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1', width: '25%' }}>
                <span style={{ fontSize: '6pt', fontWeight: 800, color: '#64748b', display: 'block' }}>
                  FECHA · HORA · KM · INSPECTOR
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {data.date ? new Date(data.date + 'T12:00:00').toLocaleDateString('es-AR') : '-'}
                  {data.time ? ` ${data.time} hs` : ''} · {data.mileage ? `${data.mileage} km` : 'S/D'} ·{' '}
                  {data.inspector || 'Conductor'}
                </strong>
              </td>
            </tr>
            <tr style={{ backgroundColor: '#fffbeb' }}>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '6pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  YACIMIENTO / LUGAR
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {[data.originDestination, data.fieldLocation].filter(Boolean).join(' · ') || '-'}
                </strong>
              </td>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '6pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  PRODUCTO / CARGA · VOLUMEN / PESO
                </span>
                <strong style={{ color: '#0f172a' }}>
                  {data.cargoSubstance || 'Carga General'}
                  {data.cargoVolumeOrWeight ? ` (${data.cargoVolumeOrWeight})` : ''}
                </strong>
              </td>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '6pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  CISTERNA / SEMI / HIDROGRÚA
                </span>
                <strong style={{ color: '#0f172a' }}>{data.trailerPlate || 'No aplica / Unidad simple'}</strong>
              </td>
              <td style={{ padding: '4px 7px', border: '1px solid #cbd5e1' }}>
                <span style={{ fontSize: '6pt', fontWeight: 900, color: '#92400e', display: 'block' }}>
                  REALIZÓ TARJETA OPT
                </span>
                <strong
                  style={{
                    color:
                      data.optCard === 'no' ? '#b91c1c' : data.optCard === 'na' ? '#475569' : '#15803d',
                    fontWeight: 900
                  }}
                >
                  {data.optCard === 'no' ? '✗ NO' : data.optCard === 'na' ? '— N/A' : '✓ SÍ'}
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
            padding: '5px 10px',
            borderRadius: '6px 6px 0 0',
            fontSize: '7.2pt',
            fontWeight: 800
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ClipboardList size={13} color="#f59e0b" />
            LISTA DE VERIFICACIÓN TÉCNICA Y SEGURIDAD DE LA CARGA ({totalItems} PUNTOS EVALUADOS)
          </span>
          <div style={{ display: 'flex', gap: '10px', fontSize: '6.8pt' }}>
            <span style={{ color: '#4ade80' }}>✓ CONFORME (OK): {okCount}</span>
            <span style={{ color: failCount > 0 ? '#f87171' : '#94a3b8' }}>✗ FALLA: {failCount}</span>
            <span style={{ color: '#cbd5e1' }}>— N/A: {naCount}</span>
          </div>
        </div>

        {/* ── 4. TABLA DE PUNTOS DE INSPECCIÓN EN 2 COLUMNAS COMPACTAS ── */}
        <div
          style={{
            border: '1px solid #cbd5e1',
            borderTop: 'none',
            marginBottom: '8px',
            padding: '6px',
            backgroundColor: '#f8fafc'
          }}
        >
          {categories.map((cat) => {
            const catItems = checklistItems.filter((i) => i.category === cat);
            return (
              <div key={cat} style={{ marginBottom: '5px', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                <div
                  style={{
                    backgroundColor: '#e2e8f0',
                    color: '#1e293b',
                    fontWeight: 900,
                    fontSize: '6.6pt',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    padding: '2.5px 7px',
                    borderRadius: '4px',
                    marginBottom: '3px'
                  }}
                >
                  {cat}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '3px 6px'
                  }}
                >
                  {catItems.map((item, idx) => {
                    const val = data.checklist?.[item.id] || 'ok';
                    const isOk = val === 'ok';
                    const isFail = val === 'fail';
                    const badgeBg = isOk ? '#dcfce7' : isFail ? '#fee2e2' : '#e2e8f0';
                    const badgeBorder = isOk ? '#86efac' : isFail ? '#fca5a5' : '#cbd5e1';
                    const badgeColor = isOk ? '#15803d' : isFail ? '#b91c1c' : '#475569';
                    const badgeText = isOk ? 'SÍ' : isFail ? 'NO' : 'N/A';

                    return (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '6px',
                          backgroundColor: '#ffffff',
                          border: `1px solid ${isFail ? '#fca5a5' : '#e2e8f0'}`,
                          borderRadius: '4px',
                          padding: '2.5px 6px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '6pt',
                              fontWeight: 900,
                              color: '#475569',
                              flexShrink: 0
                            }}
                          >
                            {idx + 1}.
                          </span>
                          <span
                            style={{
                              fontSize: '6.8pt',
                              fontWeight: 600,
                              color: '#1e293b',
                              lineHeight: 1.2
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
                            fontSize: '6.2pt',
                            padding: '1px 5px',
                            borderRadius: '4px',
                            flexShrink: 0,
                            minWidth: '28px',
                            textAlign: 'center'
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
              padding: '6px 9px',
              marginBottom: '8px',
              breakInside: 'avoid',
              pageBreakInside: 'avoid'
            }}
          >
            <span
              style={{
                fontSize: '6.5pt',
                fontWeight: 900,
                color: '#b91c1c',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '3px'
              }}
            >
              DESVÍOS / FALLAS DETECTADAS ({failedItems.length}) — REQUIERE ACCIÓN CORRECTIVA ANTES DE SALIR:
            </span>
            <ul style={{ margin: 0, paddingLeft: '14px', fontSize: '6.8pt', color: '#7f1d1d', fontWeight: 700, lineHeight: 1.35 }}>
              {failedItems.map((fi) => (
                <li key={fi.id}>
                  <strong>[{fi.category}]</strong> {fi.label}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── 5. OBSERVACIONES Y DICTAMEN ── */}
        <div
          style={{
            border: '1px solid #94a3b8',
            backgroundColor: '#ffffff',
            borderRadius: '4px',
            padding: '5px 8px',
            marginBottom: '8px',
            breakInside: 'avoid',
            pageBreakInside: 'avoid'
          }}
        >
          <span
            style={{
              fontSize: '6.3pt',
              fontWeight: 900,
              color: '#334155',
              textTransform: 'uppercase',
              display: 'block',
              marginBottom: '2px'
            }}
          >
            OBSERVACIONES TÉCNICAS, HALLAZGOS Y RESTRICCIONES DE SALIDA:
          </span>
          <p style={{ margin: 0, fontSize: '7.3pt', color: '#0f172a', minHeight: '11px' }}>
            {data.observations ||
              'Sin observaciones ni hallazgos críticos. Unidad y sujeción/estanqueidad de carga verificadas antes de iniciar la marcha.'}
          </p>
        </div>

        {/* ── 6. FIRMAS Y SELLO PROFESIONAL ── */}
        <PdfSignatures
          data={data}
          box1={
            data.showSignatures?.operator !== false
              ? {
                  title: 'CONDUCTOR / CHOFER ASIGNADO',
                  subtitle: (data.driver || 'Firma y Aclaración').toUpperCase(),
                  signatureUrl: data.driverSignature || data.signatures?.driver || null,
                  isProfessional: false
                }
              : null
          }
          box2={
            data.showSignatures?.professional !== false
              ? {
                  title: 'PROFESIONAL',
                  subtitle: (data.professionalName || 'Profesional').toUpperCase(),
                  signatureUrl: data.professionalSignature || null,
                  stampUrl: data.professionalStamp || null,
                  isProfessional: true,
                  license: data.professionalLicense || null
                }
              : null
          }
          box3={
            data.showSignatures?.supervisor !== false
              ? {
                  title: 'SUPERVISOR / CONTROL DESPACHO',
                  subtitle: (data.inspector || 'Firma de Control').toUpperCase(),
                  signatureUrl: data.supervisorSignature || data.signatures?.inspector || null,
                  isProfessional: false
                }
              : null
          }
        />

        <PdfBrandingFooter />
      </div>
    </div>
  );
}
