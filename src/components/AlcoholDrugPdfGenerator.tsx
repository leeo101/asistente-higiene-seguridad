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
                  {test.date}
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
                <td style={cellTd}>{test.deviceId || 'Alcoholímetro / Kit homologado en servicio'}</td>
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

        {/* Firmas */}
        <PdfSignatures
          hideFooter={true}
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

        <PdfBrandingFooter />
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

  const thStyle: React.CSSProperties = {
    border: '1px solid #334155',
    padding: '5px 4px',
    fontSize: '8px',
    fontWeight: 800,
    textAlign: 'center',
    backgroundColor: '#0f172a',
    color: '#ffffff',
  };
  const tdStyle: React.CSSProperties = {
    border: '1px solid #cbd5e1',
    padding: '4px 5px',
    fontSize: '8px',
    verticalAlign: 'middle',
  };

  return (
    <div
      id={customId || 'psa-matrix-pdf-content'}
      data-orientation="landscape"
      className="pdf-container print-area psa-matrix-pdf-root bg-white text-slate-900 box-border"
      style={{
        width: '100%',
        maxWidth: '297mm',
        margin: '0 auto',
        padding: '9mm 10mm',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      {/* Encabezado Oficial A4 Landscape */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '14px',
          borderBottom: '3px solid #0f172a',
          paddingBottom: '9px',
          marginBottom: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <CompanyLogo style={{ height: '38px', width: 'auto', maxWidth: '110px', objectFit: 'contain' }} />
          <div>
            <div style={{ fontSize: '9px', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              Programa de Prevención de Sustancias Psicoactivas (P.S.A.)
            </div>
            <h1 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', lineHeight: 1.2 }}>
              Planilla Anual de Control de Alcoholemia y Drogas — Año {selectedYear}
            </h1>
            <div style={{ fontSize: '8.5px', fontWeight: 600, color: '#475569', marginTop: '2px' }}>
              Empresa: <strong style={{ color: '#0f172a' }}>{companyName}</strong> · Ley 19.587 · Ley 24.449 / Ley 27.714 (Alcohol Cero) · Confidencialidad Ley 26.529
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto auto',
            gap: '2px 10px',
            fontSize: '8.5px',
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '6px 10px',
            color: '#334155',
            flexShrink: 0,
          }}
        >
          <span style={{ fontWeight: 800, color: '#64748b' }}>CÓDIGO SGC:</span>
          <span style={{ fontWeight: 900, color: '#0f172a' }}>{sgcHeader.code}</span>
          <span style={{ fontWeight: 800, color: '#64748b' }}>REVISIÓN:</span>
          <span style={{ fontWeight: 900, color: '#0f172a' }}>Rev. {sgcHeader.revision}</span>
          <span style={{ fontWeight: 800, color: '#64748b' }}>EMISIÓN:</span>
          <span style={{ fontWeight: 700, color: '#0f172a' }}>{emittedAt}</span>
        </div>
      </div>

      {/* Strip de KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: '8px',
          marginBottom: '10px',
        }}
      >
        {[
          { label: 'PERSONAL EN NÓMINA', val: String(workers.length), bg: '#f8fafc', border: '#cbd5e1', color: '#0f172a' },
          { label: `CONTROLES (${selectedYear})`, val: String(totalTests), bg: '#eff6ff', border: '#bfdbfe', color: '#1d4ed8' },
          { label: 'NEGATIVOS (APTOS)', val: String(totalNeg), bg: '#f0fdf4', border: '#86efac', color: '#15803d' },
          { label: 'POSITIVOS', val: String(totalPos), bg: totalPos > 0 ? '#fef2f2' : '#f8fafc', border: totalPos > 0 ? '#fca5a5' : '#cbd5e1', color: totalPos > 0 ? '#b91c1c' : '#64748b' },
          { label: 'COBERTURA ANUAL', val: `${coveragePct}%`, bg: '#f0fdf4', border: '#86efac', color: '#047857' },
        ].map((k) => (
          <div
            key={k.label}
            style={{
              background: k.bg,
              border: `1px solid ${k.border}`,
              borderRadius: '6px',
              padding: '6px 8px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '7.5px', fontWeight: 800, color: '#475569', letterSpacing: '0.04em' }}>
              {k.label}
            </div>
            <div style={{ fontSize: '14px', fontWeight: 900, color: k.color, marginTop: '2px', lineHeight: 1 }}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* Tabla Matriz Cuatrimestral */}
      <div style={{ marginBottom: '12px' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
          }}
        >
          <thead>
            <tr>
              <th rowSpan={2} style={{ ...thStyle, width: '17%', textAlign: 'left', paddingLeft: '6px' }}>
                Apellido y Nombre
              </th>
              <th rowSpan={2} style={{ ...thStyle, width: '8.5%' }}>DNI</th>
              <th rowSpan={2} style={{ ...thStyle, width: '6.5%' }}>Resultado</th>
              <th rowSpan={2} style={{ ...thStyle, width: '4%' }}>Tot.</th>
              {visibleQuarters.map((vq) => (
                <th key={vq.q} colSpan={vq.months.length} style={{ ...thStyle, backgroundColor: '#1e293b' }}>
                  {vq.label}
                </th>
              ))}
            </tr>
            <tr>
              {visibleMonths.map((m) => (
                <th key={m.idx} style={{ ...thStyle, backgroundColor: '#334155', fontSize: '7.5px' }}>
                  {m.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {workers.length === 0 ? (
              <tr>
                <td colSpan={4 + visibleMonths.length} style={{ ...tdStyle, textAlign: 'center', padding: '16px', color: '#64748b' }}>
                  No hay trabajadores registrados para el filtro seleccionado.
                </td>
              </tr>
            ) : (
              workers.map((w, idx) => {
                const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
                const posTests = yearTests.filter((t) => t.result === 'positivo');
                const negTests = yearTests.filter((t) => t.result === 'negativo');
                const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';

                const getMonthText = (arr: AlcoholDrugPdfTest[], mIdx: number) =>
                  arr
                    .filter((t) => parseInt(t.date.split('-')[1], 10) - 1 === mIdx)
                    .map((t) => formatShortDate(t.date))
                    .join(' · ');

                return (
                  <React.Fragment key={w.id}>
                    <tr style={{ backgroundColor: rowBg, pageBreakInside: 'avoid' }}>
                      <td rowSpan={2} style={{ ...tdStyle, fontWeight: 800, color: '#0f172a', wordBreak: 'break-word' }}>
                        <div>{w.fullName}</div>
                        {w.sector && (
                          <div style={{ fontSize: '7px', fontWeight: 600, color: '#64748b', marginTop: '1px' }}>
                            {w.sector}
                          </div>
                        )}
                      </td>
                      <td rowSpan={2} style={{ ...tdStyle, textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: '#334155' }}>
                        {w.dni}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 900, fontSize: '7px' }}>
                        POSITIVO
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 900, color: posTests.length > 0 ? '#dc2626' : '#94a3b8' }}>
                        {posTests.length}
                      </td>
                      {visibleMonths.map((m) => {
                        const txt = getMonthText(posTests, m.idx);
                        return (
                          <td
                            key={`p-${m.idx}`}
                            style={{
                              ...tdStyle,
                              textAlign: 'center',
                              fontFamily: 'monospace',
                              fontSize: '7.2px',
                              backgroundColor: txt ? '#fee2e2' : rowBg,
                              color: txt ? '#b91c1c' : '#94a3b8',
                              fontWeight: txt ? 800 : 400,
                            }}
                          >
                            {txt}
                          </td>
                        );
                      })}
                    </tr>
                    <tr style={{ backgroundColor: rowBg, borderBottom: '1.5px solid #94a3b8', pageBreakInside: 'avoid' }}>
                      <td style={{ ...tdStyle, textAlign: 'center', backgroundColor: '#dcfce7', color: '#166534', fontWeight: 900, fontSize: '7px' }}>
                        NEGATIVO
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center', fontWeight: 900, color: '#15803d' }}>
                        {negTests.length}
                      </td>
                      {visibleMonths.map((m) => {
                        const txt = getMonthText(negTests, m.idx);
                        return (
                          <td
                            key={`n-${m.idx}`}
                            style={{
                              ...tdStyle,
                              textAlign: 'center',
                              fontFamily: 'monospace',
                              fontSize: '7.2px',
                              backgroundColor: txt ? '#f0fdf4' : rowBg,
                              color: txt ? '#166534' : '#94a3b8',
                              fontWeight: txt ? 700 : 400,
                            }}
                          >
                            {txt}
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Nota normativa */}
      <div
        style={{
          fontSize: '8px',
          color: '#475569',
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: '6px',
          padding: '6px 10px',
          marginBottom: '12px',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <span>
          <strong>Confidencialidad (Ley 26.529):</strong> Registro de uso interno exclusivo del Servicio de H&amp;S y Medicina Laboral.
        </span>
        <span>
          <strong>Período visualizado:</strong>{' '}
          {quarterFilter === 0 ? `Año completo ${selectedYear} (3 Cuatrimestres)` : `${quarterFilter}° Cuatrimestre ${selectedYear}`}
        </span>
      </div>

      {/* Firmas Oficiales */}
      <PdfSignatures
        hideFooter={true}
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

      <PdfBrandingFooter />
    </div>
  );
}
