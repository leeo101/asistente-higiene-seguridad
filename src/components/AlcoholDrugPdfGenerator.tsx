import React from 'react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { safeGetLocalStorage } from '../utils/storageHelper';

export interface AlcoholDrugPdfTest {
  id: string;
  date: string;
  time?: string;
  type: 'alcoholemia' | 'drogas' | 'ambos';
  result: 'negativo' | 'positivo' | 'negativa';
  reason?: string;
  reading?: string;
  deviceId?: string;
  witnessName?: string;
  operatorName?: string;
  consentSigned?: boolean;
  workerSignature?: string;
  witnessSignature?: string;
  notes?: string;
}

export interface AlcoholDrugPdfWorker {
  id: string;
  fullName: string;
  dni: string;
  sector?: string;
  tests: AlcoholDrugPdfTest[];
}

export interface AlcoholDrugSgcHeader {
  code: string;
  revision: string;
  date: string;
  deviceBrandModel?: string;
  deviceSerial?: string;
  deviceLastCalibration?: string;
  deviceCalibrationExpiry?: string;
}

export interface AlcoholDrugSignatureConfig {
  showOperations: boolean;
  showWitness: boolean;
  showProfessional: boolean;
  operationsName: string;
  operationsSignature: string;
  witnessName: string;
  witnessSignature: string;
}

const MONTHS_INFO = [
  { idx: 0, short: 'Ene', name: 'Enero', q: 1 },
  { idx: 1, short: 'Feb', name: 'Febrero', q: 1 },
  { idx: 2, short: 'Mar', name: 'Marzo', q: 1 },
  { idx: 3, short: 'Abr', name: 'Abril', q: 1 },
  { idx: 4, short: 'May', name: 'Mayo', q: 2 },
  { idx: 5, short: 'Jun', name: 'Junio', q: 2 },
  { idx: 6, short: 'Jul', name: 'Julio', q: 2 },
  { idx: 7, short: 'Ago', name: 'Agosto', q: 2 },
  { idx: 8, short: 'Sep', name: 'Septiembre', q: 3 },
  { idx: 9, short: 'Oct', name: 'Octubre', q: 3 },
  { idx: 10, short: 'Nov', name: 'Noviembre', q: 3 },
  { idx: 11, short: 'Dic', name: 'Diciembre', q: 3 },
];

const REASON_LABELS: Record<string, string> = {
  aleatorio: 'Control Aleatorio (Sorteo)',
  pre_ingreso: 'Pre-ingreso / Inicio de Turno',
  post_accidente: 'Post-Accidente / Incidente',
  sospecha: 'Sospecha Fundada',
  seguimiento: 'Seguimiento / Reincorporación',
};

const TYPE_LABELS: Record<string, string> = {
  ambos: 'Alcoholemia + Sustancias Psicoactivas (P.S.A.)',
  alcoholemia: 'Control de Alcoholemia (Etilómetro)',
  drogas: 'Control de Drogas / P.S.A. (Panel Multiparámetro)',
};

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const day = parseInt(parts[2], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const shortMonth = MONTHS_INFO[monthIdx]?.short.toLowerCase() || parts[1];
  return `${day}-${shortMonth}`;
}

function formatDateAr(iso?: string | null): string {
  if (!iso) return '—';
  const raw = String(iso).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return raw;
}

interface AlcoholDrugMatrixPdfProps {
  mode: 'matrix';
  customId?: string;
  companyName: string;
  selectedYear: number;
  quarterFilter: 0 | 1 | 2 | 3;
  workers: AlcoholDrugPdfWorker[];
  sgcHeader: AlcoholDrugSgcHeader;
  signatures: AlcoholDrugSignatureConfig;
}

interface AlcoholDrugActPdfProps {
  mode: 'act';
  customId?: string;
  companyName: string;
  worker: AlcoholDrugPdfWorker;
  test: AlcoholDrugPdfTest;
  sgcHeader: AlcoholDrugSgcHeader;
  signatures: AlcoholDrugSignatureConfig;
}

export type AlcoholDrugPdfGeneratorProps = AlcoholDrugMatrixPdfProps | AlcoholDrugActPdfProps;

export default function AlcoholDrugPdfGenerator(props: AlcoholDrugPdfGeneratorProps): React.ReactElement {
  const profile = safeGetLocalStorage<any>('personalData', null);
  const savedStamp = safeGetLocalStorage<any>('signatureStampData', null);
  const profName = profile?.fullName || profile?.name || 'Servicio de Higiene y Seguridad';
  const profLicense = profile?.license || profile?.matricula || '';
  const emittedAt = new Date().toLocaleDateString('es-AR');

  const { customId, companyName, sgcHeader, signatures } = props;

  if (props.mode === 'act') {
    const { worker, test } = props;
    const isNeg = test.result === 'negativo';
    const isRefused = test.result === 'negativa';

    const bannerStyle = isNeg
      ? { bg: '#f0fdf4', border: '#86efac', accent: '#16a34a', text: '#14532d', label: 'RESULTADO: NEGATIVO — APTO PARA OPERAR' }
      : isRefused
        ? { bg: '#fff7ed', border: '#fdba74', accent: '#ea580c', text: '#9a3412', label: 'RESULTADO: NEGATIVA AL CONTROL (REHUSADO)' }
        : { bg: '#fef2f2', border: '#fca5a5', accent: '#dc2626', text: '#7f1d1d', label: 'RESULTADO: POSITIVO — ACTIVAR PROTOCOLO P.S.A.' };

    const workerSig = test.workerSignature || signatures.operationsSignature || null;
    const witnessSig = test.witnessSignature || signatures.witnessSignature || null;
    const witnessDisplay = test.witnessName || signatures.witnessName || 'Aclaración y DNI';

    const cellTh: React.CSSProperties = {
      padding: '6px 9px',
      border: '1px solid #cbd5e1',
      backgroundColor: '#f8fafc',
      fontWeight: 800,
      color: '#475569',
      width: '34%',
      fontSize: '0.72rem',
    };
    const cellTd: React.CSSProperties = {
      padding: '6px 9px',
      border: '1px solid #cbd5e1',
      fontWeight: 600,
      color: '#0f172a',
      fontSize: '0.73rem',
      wordBreak: 'break-word',
    };

    return (
      <div
        id={customId || 'psa-act-pdf-content'}
        data-orientation="portrait"
        className="pdf-container print-area psa-pdf-root bg-white text-slate-900 box-border"
        style={{
          width: '100%',
          maxWidth: '210mm',
          margin: '0 auto',
          padding: '10mm 11mm',
          backgroundColor: '#ffffff',
          color: '#0f172a',
          fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        <style type="text/css">{`
          @media screen and (max-width: 640px) {
            .psa-pdf-root { padding: 12px !important; }
          }
        `}</style>

        {/* Encabezado Oficial */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            borderBottom: '3px solid #0f172a',
            paddingBottom: '10px',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CompanyLogo style={{ height: '38px', width: 'auto', maxWidth: '100px', objectFit: 'contain' }} />
            <div>
              <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {companyName}
              </div>
              <h1 style={{ margin: 0, fontSize: '14px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', lineHeight: 1.2 }}>
                Acta Individual de Control de Alcoholemia y Drogas (P.S.A.)
              </h1>
              <div style={{ fontSize: '8.5px', fontWeight: 600, color: '#475569', marginTop: '2px' }}>
                Ley 19.587 · Ley 24.449 / Ley 27.714 (Alcohol Cero) · Confidencialidad Ley 26.529
              </div>
            </div>
          </div>

          <div
            style={{
              textAlign: 'right',
              fontSize: '8.5px',
              color: '#334155',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '5px 8px',
              lineHeight: 1.4,
              flexShrink: 0,
            }}
          >
            <div><strong>Cód:</strong> {sgcHeader.code}</div>
            <div><strong>Rev:</strong> {sgcHeader.revision}</div>
            <div><strong>Emisión:</strong> {emittedAt}</div>
          </div>
        </div>

        {/* Banner de Resultado */}
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: bannerStyle.bg,
            border: `1.5px solid ${bannerStyle.border}`,
            borderLeft: `6px solid ${bannerStyle.accent}`,
            marginBottom: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div>
            <div style={{ fontSize: '8.5px', fontWeight: 800, color: bannerStyle.accent, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Dictamen del Control P.S.A. · Registro #{test.id.slice(-6)}
            </div>
            <div style={{ fontSize: '13px', fontWeight: 900, color: bannerStyle.text, marginTop: '2px' }}>
              {bannerStyle.label}
            </div>
          </div>
          {test.reading && (
            <div
              style={{
                background: '#ffffff',
                border: `1px solid ${bannerStyle.border}`,
                borderRadius: '6px',
                padding: '5px 10px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '8px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Lectura</div>
              <div style={{ fontSize: '12px', fontWeight: 900, color: bannerStyle.text }}>{test.reading}</div>
            </div>
          )}
        </div>

        {/* Sección I: Datos del Trabajador y Procedimiento */}
        <div style={{ marginBottom: '12px' }}>
          <div
            style={{
              backgroundColor: '#0f172a',
              color: '#ffffff',
              padding: '5px 10px',
              fontSize: '9.5px',
              fontWeight: 900,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              borderTopLeftRadius: '6px',
              borderTopRightRadius: '6px',
            }}
          >
            I. Datos del Trabajador y del Procedimiento
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #cbd5e1' }}>
            <tbody>
              <tr>
                <td style={cellTh}>Apellido y Nombre</td>
                <td style={{ ...cellTd, fontWeight: 800 }}>{worker.fullName}</td>
              </tr>
              <tr>
                <td style={cellTh}>DNI / Documento</td>
                <td style={cellTd}>{worker.dni}</td>
              </tr>
              <tr>
                <td style={cellTh}>Sector / Área</td>
                <td style={cellTd}>{worker.sector || 'No especificado'}</td>
              </tr>
              <tr>
                <td style={cellTh}>Fecha y Hora del Control</td>
                <td style={cellTd}>
                  {formatDateAr(test.date)}
                  {test.time ? ` — ${test.time} hs` : ''}
                </td>
              </tr>
              <tr>
                <td style={cellTh}>Tipo de Ensayo</td>
                <td style={cellTd}>{TYPE_LABELS[test.type] || test.type}</td>
              </tr>
              <tr>
                <td style={cellTh}>Motivo del Control</td>
                <td style={cellTd}>{REASON_LABELS[test.reason || 'aleatorio'] || 'Control Aleatorio'}</td>
              </tr>
              <tr>
                <td style={cellTh}>Consentimiento Informado</td>
                <td style={cellTd}>
                  {test.consentSigned !== false
                    ? 'SÍ — Aceptado voluntariamente por el trabajador'
                    : 'NO REGISTRADO / REHUSADO'}
                </td>
              </tr>
              <tr>
                <td style={cellTh}>Testigo Presencial</td>
                <td style={cellTd}>{witnessDisplay}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Sección II: Trazabilidad Metrológica y Actuación */}
        <div style={{ marginBottom: '12px' }}>
          <div
            style={{
              backgroundColor: '#1e293b',
              color: '#ffffff',
              padding: '5px 10px',
              fontSize: '9.5px',
              fontWeight: 900,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              borderTopLeftRadius: '6px',
              borderTopRightRadius: '6px',
            }}
          >
            II. Trazabilidad Metrológica y Actuación Adoptada
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #cbd5e1' }}>
            <tbody>
              <tr>
                <td style={cellTh}>Lectura / Valor Registrado</td>
                <td style={{ ...cellTd, fontWeight: 800 }}>
                  {test.reading || (isRefused ? 'Rehusó realizarse el control' : isNeg ? '0,00 g/L (Negativo)' : 'Positivo')}
                </td>
              </tr>
              <tr>
                <td style={cellTh}>Equipo / Alcoholímetro / Kit</td>
                <td style={cellTd}>
                  {test.deviceId ||
                    [sgcHeader.deviceBrandModel, sgcHeader.deviceSerial ? `S/N ${sgcHeader.deviceSerial}` : '']
                      .filter(Boolean)
                      .join(' · ') ||
                    'Alcoholímetro / Kit homologado en servicio'}
                  {sgcHeader.deviceCalibrationExpiry && (
                    <span style={{ color: '#475569', marginLeft: '6px' }}>
                      (Calibración vigente hasta {formatDateAr(sgcHeader.deviceCalibrationExpiry)})
                    </span>
                  )}
                </td>
              </tr>
              <tr>
                <td style={cellTh}>Actuación / Medida Adoptada</td>
                <td style={cellTd}>
                  {isNeg
                    ? 'Trabajador habilitado para desempeñar sus tareas habituales.'
                    : 'Retiro preventivo del puesto de trabajo, notificación a Supervisión/RRHH y derivación a Medicina Laboral según protocolo P.S.A.'}
                </td>
              </tr>
              <tr>
                <td style={cellTh}>Observaciones</td>
                <td style={cellTd}>{test.notes || 'Sin observaciones adicionales.'}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Cláusula de Confidencialidad */}
        <div
          style={{
            padding: '8px 10px',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            fontSize: '9px',
            color: '#475569',
            lineHeight: 1.45,
            fontStyle: 'italic',
            marginBottom: '14px',
          }}
        >
          Documento confidencial amparado por la Ley Nº 26.529 (Derechos del Paciente) y política interna de Prevención de Sustancias Psicoactivas (P.S.A.). El trabajador declara haber presenciado la apertura de boquilla/kit descartable estéril y la lectura directa del resultado.
        </div>

        {/* Firmas + Pie Legal agrupados */}
        <div className="avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <PdfSignatures
            hideFooter={true}
            hideQr={true}
            compact={true}
            data={{
              professionalSignature: savedStamp?.signature,
              professionalStamp: savedStamp?.stamp,
              professionalName: profName,
              professionalLicense: profLicense,
            }}
            box1={
              signatures.showOperations
                ? {
                    title: 'TRABAJADOR EVALUADO',
                    subtitle: `${worker.fullName} (DNI ${worker.dni})`,
                    signatureUrl: workerSig,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              signatures.showWitness
                ? {
                    title: 'TESTIGO / SUPERVISOR',
                    subtitle: witnessDisplay.toUpperCase(),
                    signatureUrl: witnessSig,
                    isProfessional: false,
                  }
                : null
            }
            box3={
              signatures.showProfessional
                ? {
                    title: 'PROFESIONAL H&S / EVALUADOR',
                    subtitle: profName.toUpperCase(),
                    signatureUrl: savedStamp?.signature || null,
                    stampUrl: savedStamp?.stamp || null,
                    isProfessional: true,
                    license: profLicense,
                  }
                : null
            }
          />

          <PdfBrandingFooter
            legalVariant="psa"
            compact={true}
            documentId={`${sgcHeader.code}-ACT-${test.id.slice(-6)}`}
            timestamp={emittedAt}
          />
        </div>
      </div>
    );
  }

  // ─── MODO MATRIZ ANUAL / CUATRIMESTRAL (A4 APAISADA) ──────────────────────
  const { selectedYear, quarterFilter, workers } = props;
  const visibleMonths =
    quarterFilter === 0 ? MONTHS_INFO : MONTHS_INFO.filter((m) => m.q === quarterFilter);
  const allQuarters = [
    { q: 1 as const, label: '1° Cuatrimestre', months: MONTHS_INFO.filter((m) => m.q === 1) },
    { q: 2 as const, label: '2° Cuatrimestre', months: MONTHS_INFO.filter((m) => m.q === 2) },
    { q: 3 as const, label: '3° Cuatrimestre', months: MONTHS_INFO.filter((m) => m.q === 3) },
  ];
  const visibleQuarters =
    quarterFilter === 0 ? allQuarters : allQuarters.filter((q) => q.q === quarterFilter);

  let totalTests = 0;
  let totalPos = 0;
  let totalNeg = 0;
  let workersWithAtLeastOne = 0;

  workers.forEach((w) => {
    const yt = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
    if (yt.length > 0) workersWithAtLeastOne += 1;
    totalTests += yt.length;
    totalPos += yt.filter((t) => t.result === 'positivo').length;
    totalNeg += yt.filter((t) => t.result === 'negativo').length;
  });

  const coveragePct = workers.length > 0 ? Math.round((workersWithAtLeastOne / workers.length) * 100) : 0;
  const todayIso = new Date().toISOString().split('T')[0];
  const isCalibrationExpired = Boolean(
    sgcHeader.deviceCalibrationExpiry && sgcHeader.deviceCalibrationExpiry.slice(0, 10) < todayIso
  );

  const thStyle: React.CSSProperties = {
    border: '1px solid #334155',
    padding: '2.5px 2px',
    fontSize: '7px',
    fontWeight: 800,
    textAlign: 'center',
    backgroundColor: '#0f172a',
    color: '#ffffff',
  };
  const tdStyle: React.CSSProperties = {
    border: '1px solid #cbd5e1',
    padding: '1.8px 3px',
    fontSize: '7px',
    lineHeight: 1.15,
    verticalAlign: 'middle',
  };

  const hasCompanyLogo = typeof window !== 'undefined' && Boolean(localStorage.getItem('companyLogo'));

  return (
    <div
      id={customId || 'psa-matrix-pdf-content'}
      data-orientation="landscape"
      className="pdf-container print-area psa-matrix-pdf-root bg-white text-slate-900 box-border"
      style={{
        width: '100%',
        maxWidth: '297mm',
        margin: '0 auto',
        padding: '4mm 6mm',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      <style type="text/css">{`
        @page { size: A4 landscape; margin: 5mm 6mm; }
        .psa-matrix-pdf-root thead th {
          background-color: #0f172a !important;
          color: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .psa-matrix-pdf-root thead tr:nth-child(2) th {
          background-color: #1e293b !important;
          color: #f8fafc !important;
        }
        .psa-matrix-pdf-root tbody.psa-worker-group {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        @media print {
          .psa-matrix-pdf-root {
            padding: 0 !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
          }
        }
      `}</style>

      {/* Encabezado Oficial Industrial Técnico A4 Landscape */}
      <div
        data-pdf-preserve="true"
        style={{
          backgroundColor: '#0f172a',
          color: '#ffffff',
          borderRadius: '5px',
          overflow: 'hidden',
          marginBottom: '5px',
        }}
      >
        <div style={{ height: '3px', backgroundColor: '#F59E0B', width: '100%' }} />
        <div
          style={{
            padding: '5.5px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {hasCompanyLogo && (
              <div
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '4px',
                  padding: '2px 5px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CompanyLogo style={{ height: '24px', width: 'auto', maxWidth: '82px', objectFit: 'contain' }} />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '7px', fontWeight: 800, color: '#F59E0B', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Programa de Prevención de Sustancias Psicoactivas (P.S.A.)
              </div>
              <h1 style={{ margin: 0, fontSize: '12px', fontWeight: 900, color: '#ffffff', textTransform: 'uppercase', lineHeight: 1.15 }}>
                Planilla Anual de Control de Alcoholemia y Drogas — Año {selectedYear}
              </h1>
              <div style={{ fontSize: '7.2px', fontWeight: 600, color: '#cbd5e1', marginTop: '1px' }}>
                Empresa: <strong style={{ color: '#ffffff' }}>{companyName}</strong> · Ley 19.587 · Ley 24.449 / Ley 27.714 (Alcohol Cero) · Confidencialidad Ley 26.529
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto auto',
              gap: '1px 7px',
              fontSize: '7px',
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: '4px',
              padding: '3.5px 7px',
              color: '#e2e8f0',
              flexShrink: 0,
            }}
          >
            <span style={{ fontWeight: 700, color: '#94a3b8' }}>CÓDIGO SGC:</span>
            <span style={{ fontWeight: 900, color: '#ffffff', fontFamily: 'monospace' }}>{sgcHeader.code}</span>
            <span style={{ fontWeight: 700, color: '#94a3b8' }}>REVISIÓN:</span>
            <span style={{ fontWeight: 900, color: '#F59E0B', fontFamily: 'monospace' }}>Rev. {sgcHeader.revision}</span>
            <span style={{ fontWeight: 700, color: '#94a3b8' }}>EMISIÓN:</span>
            <span style={{ fontWeight: 700, color: '#ffffff', fontFamily: 'monospace' }}>{emittedAt}</span>
          </div>
        </div>
      </div>

      {/* Strip de KPIs compacto */}
      <div
        data-pdf-preserve="true"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: '5px',
          marginBottom: '5px',
        }}
      >
        {[
          { label: 'PERSONAL EN NÓMINA', val: String(workers.length), bg: '#f8fafc', border: '#cbd5e1', color: '#0f172a' },
          { label: `CONTROLES (${selectedYear})`, val: String(totalTests), bg: '#f8fafc', border: '#cbd5e1', color: '#0f172a' },
          { label: 'NEGATIVOS (APTOS)', val: String(totalNeg), bg: '#f0fdf4', border: '#86efac', color: '#15803d' },
          { label: 'POSITIVOS', val: String(totalPos), bg: totalPos > 0 ? '#fef2f2' : '#f8fafc', border: totalPos > 0 ? '#fca5a5' : '#cbd5e1', color: totalPos > 0 ? '#b91c1c' : '#64748b' },
          { label: 'COBERTURA ANUAL', val: `${coveragePct}%`, bg: '#fffbeb', border: '#fcd34d', color: '#b45309' },
        ].map((k) => (
          <div
            key={k.label}
            style={{
              background: k.bg,
              border: `1px solid ${k.border}`,
              borderRadius: '4px',
              padding: '2.5px 5px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '6.3px', fontWeight: 800, color: '#475569', letterSpacing: '0.04em' }}>
              {k.label}
            </div>
            <div style={{ fontSize: '10.5px', fontWeight: 900, fontFamily: 'monospace', color: k.color, marginTop: '0.5px', lineHeight: 1.05 }}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* Tabla Matriz Cuatrimestral */}
      <div style={{ marginBottom: '5px' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
          }}
        >
          <thead>
            <tr>
              <th rowSpan={2} style={{ ...thStyle, width: '19%', textAlign: 'left', paddingLeft: '5px' }}>
                Apellido y Nombre
              </th>
              <th rowSpan={2} style={{ ...thStyle, width: '9%' }}>DNI</th>
              <th rowSpan={2} style={{ ...thStyle, width: '6.5%' }}>Resultado</th>
              <th rowSpan={2} style={{ ...thStyle, width: '3.5%' }}>Tot.</th>
              {visibleQuarters.map((vq) => (
                <th key={vq.q} colSpan={vq.months.length} style={{ ...thStyle, backgroundColor: '#1e293b' }}>
                  {vq.label}
                </th>
              ))}
            </tr>
            <tr>
              {visibleMonths.map((m) => (
                <th key={m.idx} style={{ ...thStyle, backgroundColor: '#334155', fontSize: '6.8px' }}>
                  {m.short}
                </th>
              ))}
            </tr>
          </thead>
          {workers.length === 0 ? (
            <tbody>
              <tr>
                <td colSpan={4 + visibleMonths.length} style={{ ...tdStyle, textAlign: 'center', padding: '12px', color: '#64748b' }}>
                  No hay trabajadores registrados para el filtro seleccionado.
                </td>
              </tr>
            </tbody>
          ) : (
            workers.map((w, idx) => {
              const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
              const posTests = yearTests.filter((t) => t.result === 'positivo');
              const negTests = yearTests.filter((t) => t.result === 'negativo');
              const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
              const displayName = (w.fullName || '').trim() || 'Sin nombre registrado';
              const displayDni = (w.dni || '').trim() || '—';

              const getMonthDates = (arr: AlcoholDrugPdfTest[], mIdx: number): string[] =>
                arr
                  .filter((t) => parseInt(t.date.split('-')[1], 10) - 1 === mIdx)
                  .map((t) => formatShortDate(t.date));

              return (
                <tbody key={w.id} className="psa-worker-group">
                  <tr style={{ backgroundColor: rowBg }}>
                    <td
                      rowSpan={2}
                      data-pdf-preserve="true"
                      style={{
                        ...tdStyle,
                        fontWeight: 800,
                        color: '#0f172a',
                        overflow: 'visible',
                        whiteSpace: 'normal',
                        overflowWrap: 'break-word',
                        wordBreak: 'normal',
                      }}
                    >
                      <div style={{ lineHeight: 1.15 }}>{displayName}</div>
                      {w.sector && (
                        <div style={{ fontSize: '6.2px', fontWeight: 600, color: '#64748b', marginTop: '1px', lineHeight: 1.1 }}>
                          {w.sector}
                        </div>
                      )}
                    </td>
                    <td
                      rowSpan={2}
                      data-pdf-preserve="true"
                      style={{
                        ...tdStyle,
                        textAlign: 'center',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        color: '#334155',
                        whiteSpace: 'nowrap',
                        fontSize: '6.8px',
                      }}
                    >
                      {displayDni}
                    </td>
                    <td
                      data-pdf-preserve="true"
                      style={{ ...tdStyle, textAlign: 'center', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 900, fontSize: '6.3px' }}
                    >
                      POSITIVO
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 900, color: posTests.length > 0 ? '#dc2626' : '#94a3b8' }}>
                      {posTests.length}
                    </td>
                    {visibleMonths.map((m) => {
                      const dates = getMonthDates(posTests, m.idx);
                      const hasDates = dates.length > 0;
                      return (
                        <td
                          key={`p-${m.idx}`}
                          style={{
                            ...tdStyle,
                            textAlign: 'center',
                            fontFamily: 'monospace',
                            fontSize: '6.5px',
                            backgroundColor: hasDates ? '#fee2e2' : rowBg,
                            color: hasDates ? '#b91c1c' : '#94a3b8',
                            fontWeight: hasDates ? 800 : 400,
                            padding: '1.5px 1.5px',
                          }}
                        >
                          {hasDates && (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px' }}>
                              {dates.map((d, dIdx) => (
                                <span key={dIdx} style={{ whiteSpace: 'nowrap', display: 'inline-block', lineHeight: 1.05 }}>
                                  {d}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr style={{ backgroundColor: rowBg, borderBottom: '1.5px solid #94a3b8' }}>
                    <td
                      data-pdf-preserve="true"
                      style={{ ...tdStyle, textAlign: 'center', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 900, fontSize: '6.3px' }}
                    >
                      NEGATIVO
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 900, color: '#15803d' }}>
                      {negTests.length}
                    </td>
                    {visibleMonths.map((m) => {
                      const dates = getMonthDates(negTests, m.idx);
                      const hasDates = dates.length > 0;
                      return (
                        <td
                          key={`n-${m.idx}`}
                          style={{
                            ...tdStyle,
                            textAlign: 'center',
                            fontFamily: 'monospace',
                            fontSize: '6.5px',
                            backgroundColor: hasDates ? '#f0fdf4' : rowBg,
                            color: hasDates ? '#166534' : '#94a3b8',
                            fontWeight: hasDates ? 700 : 400,
                            padding: '1.5px 1.5px',
                          }}
                        >
                          {hasDates && (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px' }}>
                              {dates.map((d, dIdx) => (
                                <span key={dIdx} style={{ whiteSpace: 'nowrap', display: 'inline-block', lineHeight: 1.05 }}>
                                  {d}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              );
            })
          )}
        </table>
      </div>

      {/* Trazabilidad Metrológica del Alcoholímetro (Respaldo ante positivos) */}
      <div
        data-pdf-preserve="true"
        style={{
          fontSize: '6.8px',
          color: '#1e293b',
          background: isCalibrationExpired ? '#fef2f2' : '#f8fafc',
          border: `1px solid ${isCalibrationExpired ? '#fca5a5' : '#cbd5e1'}`,
          borderLeft: `3.5px solid ${isCalibrationExpired ? '#dc2626' : '#0f172a'}`,
          borderRadius: '4px',
          padding: '3.5px 8px',
          marginBottom: '4px',
          display: 'grid',
          gridTemplateColumns: '1.4fr 1fr 1fr 1.1fr',
          gap: '8px',
          alignItems: 'center',
        }}
      >
        <div>
          <strong style={{ color: '#0f172a', textTransform: 'uppercase' }}>Alcoholímetro (Marca / Modelo): </strong>
          <span>{sgcHeader.deviceBrandModel?.trim() || '__________________________'}</span>
        </div>
        <div>
          <strong style={{ color: '#0f172a', textTransform: 'uppercase' }}>N° de Serie: </strong>
          <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>
            {sgcHeader.deviceSerial?.trim() || '______________'}
          </span>
        </div>
        <div>
          <strong style={{ color: '#0f172a', textTransform: 'uppercase' }}>Últ. Calibración: </strong>
          <span style={{ fontFamily: 'monospace' }}>
            {sgcHeader.deviceLastCalibration ? formatDateAr(sgcHeader.deviceLastCalibration) : '___/___/_____'}
          </span>
        </div>
        <div style={{ color: isCalibrationExpired ? '#b91c1c' : '#1e293b', fontWeight: isCalibrationExpired ? 800 : 500 }}>
          <strong style={{ color: isCalibrationExpired ? '#b91c1c' : '#0f172a', textTransform: 'uppercase' }}>
            Próx. Vencimiento:{' '}
          </strong>
          <span style={{ fontFamily: 'monospace' }}>
            {sgcHeader.deviceCalibrationExpiry ? formatDateAr(sgcHeader.deviceCalibrationExpiry) : '___/___/_____'}
          </span>
          {isCalibrationExpired && ' (VENCIDA)'}
        </div>
      </div>

      {/* Firmas Oficiales + Aviso Legal PSA (agrupados para cerrar en 1 página) */}
      <div className="avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
        <PdfSignatures
          hideFooter={true}
          hideQr={true}
          compact={true}
          data={{
            professionalSignature: savedStamp?.signature,
            professionalStamp: savedStamp?.stamp,
            professionalName: profName,
            professionalLicense: profLicense,
          }}
          box1={
            signatures.showOperations
              ? {
                  title: 'RESPONSABLE DE OPERACIONES / RRHH',
                  subtitle: (signatures.operationsName || 'Firma y Aclaración').toUpperCase(),
                  signatureUrl: signatures.operationsSignature || null,
                  isProfessional: false,
                }
              : null
          }
          box2={
            signatures.showWitness
              ? {
                  title: 'TESTIGO / REPRESENTANTE GREMIAL',
                  subtitle: (signatures.witnessName || 'Firma y Aclaración').toUpperCase(),
                  signatureUrl: signatures.witnessSignature || null,
                  isProfessional: false,
                }
              : null
          }
          box3={
            signatures.showProfessional
              ? {
                  title: 'RESPONSABLE DE HIGIENE Y SEGURIDAD',
                  subtitle: profName.toUpperCase(),
                  signatureUrl: savedStamp?.signature || null,
                  stampUrl: savedStamp?.stamp || null,
                  isProfessional: true,
                  license: profLicense,
                }
              : null
          }
        />

        <PdfBrandingFooter
          legalVariant="psa"
          compact={true}
          documentId={`${sgcHeader.code}-${selectedYear}`}
          timestamp={emittedAt}
        />
      </div>
    </div>
  );
}
