import React from 'react';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import {
  EmissionSampleRecord,
  evaluateIndustrialEnvironmentSample,
} from '../data/industrialEnvironmentData';
import { safeGetLocalStorage } from '../utils/storageHelper';

interface IndustrialEnvironmentPdfGeneratorProps {
  record: EmissionSampleRecord;
  elementId?: string;
}

export function formatEnvArgDate(val?: string | Date | null): string {
  if (!val) return '___/___/_____';
  if (typeof val === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function formatEnvEmissionDateTime(now: Date = new Date()): string {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min} hs`;
}

export function buildIndustrialEnvPdfFileName(record?: Partial<EmissionSampleRecord> | null): string {
  const code = String(record?.reportNumber || 'AMB-000000').replace(/[^a-zA-Z0-9_-]/g, '');
  const d = record?.date ? new Date(record.date.includes('T') ? record.date : `${record.date}T12:00:00`) : new Date();
  const valid = !Number.isNaN(d.getTime()) ? d : new Date();
  const dd = String(valid.getDate()).padStart(2, '0');
  const mm = String(valid.getMonth() + 1).padStart(2, '0');
  const yyyy = valid.getFullYear();
  return `Protocolo_Ambiental_${code}_${dd}-${mm}-${yyyy}.pdf`;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export default function IndustrialEnvironmentPdfGenerator({
  record,
  elementId = 'pdf-industrial-env-export',
}: IndustrialEnvironmentPdfGeneratorProps): React.ReactElement | null {
  if (!record) return null;

  const personalData = safeGetLocalStorage<any>('personalData', {});
  const stampData = safeGetLocalStorage<any>('signatureStampData', {});

  const profName =
    (record.responsibleAuditor || '').trim() ||
    personalData?.fullName ||
    personalData?.name ||
    'Servicio de Higiene y Seguridad';
  const profTitle =
    personalData?.profesion ||
    personalData?.profession ||
    'Control y Seguimiento de Higiene y Seguridad';
  const profLicense = personalData?.matricula || personalData?.license || '';

  const isGas = record.sampleType === 'gas_emission';
  const evaluation = evaluateIndustrialEnvironmentSample({
    sampleType: record.sampleType,
    dischargeDestination: record.dischargeDestination,
    normativeJurisdiction: record.normativeJurisdiction,
    customNormativeRef: record.customNormativeRef,
    customLiquidLimits: record.customLiquidLimits,
    customGasLimits: record.customGasLimits,
    gasParameters: record.gasParameters,
    liquidParameters: record.liquidParameters,
  });

  const isCompliant = evaluation.isCompliant;
  const isPending = evaluation.status === 'pending';
  const samplingDateArg = formatEnvArgDate(record.date);
  const emissionDateTime = formatEnvEmissionDateTime(new Date());

  type ParamRow = {
    name: string;
    value: string;
    limit: string;
    status: 'CONFORME' | 'EXCEDIDO' | 'REFERENCIA' | 'SIN DATO';
  };

  const rows: ParamRow[] = [];

  if (isGas) {
    const g = record.gasParameters || {};
    const lim = evaluation.gasLimits;
    rows.push(
      {
        name: 'Material Particulado (MP)',
        value: isFiniteNum(g.particulateMatterMgNm3) ? `${g.particulateMatterMgNm3} mg/Nm³` : '—',
        limit: `Máx. ${lim.pmMax} mg/Nm³`,
        status: !isFiniteNum(g.particulateMatterMgNm3)
          ? 'SIN DATO'
          : g.particulateMatterMgNm3 <= lim.pmMax
          ? 'CONFORME'
          : 'EXCEDIDO',
      },
      {
        name: 'Monóxido de Carbono (CO)',
        value: isFiniteNum(g.coPpm) ? `${g.coPpm} ppm` : '—',
        limit: `Máx. ${lim.coMax} ppm`,
        status: !isFiniteNum(g.coPpm) ? 'SIN DATO' : g.coPpm <= lim.coMax ? 'CONFORME' : 'EXCEDIDO',
      },
      {
        name: 'Óxidos de Nitrógeno (NOx)',
        value: isFiniteNum(g.noxMgNm3) ? `${g.noxMgNm3} mg/Nm³` : '—',
        limit: `Máx. ${lim.noxMax} mg/Nm³`,
        status: !isFiniteNum(g.noxMgNm3) ? 'SIN DATO' : g.noxMgNm3 <= lim.noxMax ? 'CONFORME' : 'EXCEDIDO',
      },
      {
        name: 'Dióxido de Azufre (SO2)',
        value: isFiniteNum(g.so2MgNm3) ? `${g.so2MgNm3} mg/Nm³` : '—',
        limit: `Máx. ${lim.so2Max} mg/Nm³`,
        status: !isFiniteNum(g.so2MgNm3) ? 'SIN DATO' : g.so2MgNm3 <= lim.so2Max ? 'CONFORME' : 'EXCEDIDO',
      },
      {
        name: 'Caudal de Emisión en Conducto',
        value: isFiniteNum(g.gasFlowM3H) ? `${g.gasFlowM3H} m³/h` : '—',
        limit: 'Parámetro operativo',
        status: 'REFERENCIA',
      },
      {
        name: 'Temperatura de Gases en Chimenea',
        value: isFiniteNum(g.gasTempC) ? `${g.gasTempC} °C` : '—',
        limit: 'Parámetro operativo',
        status: 'REFERENCIA',
      }
    );
  } else {
    const l = record.liquidParameters || {};
    const lim = evaluation.liquidLimits;
    rows.push(
      {
        name: 'Potencial Hidrógeno (pH)',
        value: isFiniteNum(l.ph) ? String(l.ph) : '—',
        limit: `${lim.phMin} – ${lim.phMax}`,
        status: !isFiniteNum(l.ph)
          ? 'SIN DATO'
          : l.ph >= lim.phMin && l.ph <= lim.phMax
          ? 'CONFORME'
          : 'EXCEDIDO',
      },
      {
        name: 'Temperatura del Efluente',
        value: isFiniteNum(l.tempC) ? `${l.tempC} °C` : '—',
        limit: `Máx. ${lim.tempMax} °C`,
        status: !isFiniteNum(l.tempC) ? 'SIN DATO' : l.tempC <= lim.tempMax ? 'CONFORME' : 'EXCEDIDO',
      },
      {
        name: 'Demanda Bioquímica de Oxígeno (DBO5)',
        value: isFiniteNum(l.dbo5MgL) ? `${l.dbo5MgL} mg/L` : '—',
        limit: `Máx. ${lim.dbo5Max} mg/L`,
        status: !isFiniteNum(l.dbo5MgL) ? 'SIN DATO' : l.dbo5MgL <= lim.dbo5Max ? 'CONFORME' : 'EXCEDIDO',
      },
      {
        name: 'Demanda Química de Oxígeno (DQO)',
        value: isFiniteNum(l.dqoMgL) ? `${l.dqoMgL} mg/L` : '—',
        limit: `Máx. ${lim.dqoMax} mg/L`,
        status: !isFiniteNum(l.dqoMgL) ? 'SIN DATO' : l.dqoMgL <= lim.dqoMax ? 'CONFORME' : 'EXCEDIDO',
      },
      {
        name: 'Sustancias Solubles en Éter (Grasas y Aceites)',
        value: isFiniteNum(l.oilsAndGreaseMgL) ? `${l.oilsAndGreaseMgL} mg/L` : '—',
        limit: `Máx. ${lim.oilsMax} mg/L`,
        status: !isFiniteNum(l.oilsAndGreaseMgL)
          ? 'SIN DATO'
          : l.oilsAndGreaseMgL <= lim.oilsMax
          ? 'CONFORME'
          : 'EXCEDIDO',
      },
      {
        name: 'Sólidos Sedimentables (2 horas)',
        value: isFiniteNum(l.settleableSolidsMlL) ? `${l.settleableSolidsMlL} ml/L` : '—',
        limit: `Máx. ${lim.settleableMax} ml/L`,
        status: !isFiniteNum(l.settleableSolidsMlL)
          ? 'SIN DATO'
          : l.settleableSolidsMlL <= lim.settleableMax
          ? 'CONFORME'
          : 'EXCEDIDO',
      },
      {
        name: 'Caudal Diario de Vuelco',
        value: isFiniteNum(l.dailyFlowM3Day) ? `${l.dailyFlowM3Day} m³/día` : '—',
        limit: 'Referencia operativa',
        status: 'REFERENCIA',
      }
    );
  }

  const badgeStyles = (status: ParamRow['status']) => {
    if (status === 'CONFORME') {
      return { bg: '#dcfce7', color: '#166534', border: '#86efac' };
    }
    if (status === 'EXCEDIDO') {
      return { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' };
    }
    return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  };

  return (
    <div
      id={elementId}
      className="pdf-container print-area env-pdf-root bg-white text-slate-900"
      style={{
        width: '100%',
        maxWidth: '210mm',
        margin: '0 auto',
        padding: '10mm 12mm',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
      }}
    >
      <style type="text/css" media="print">{`
        @page { size: A4 portrait; margin: 0; }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #${elementId}.pdf-container.print-area.env-pdf-root {
          width: 100% !important;
          max-width: 210mm !important;
          margin: 0 auto !important;
          padding: 10mm 12mm !important;
          box-sizing: border-box !important;
        }
        #${elementId}.env-pdf-root * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          box-sizing: border-box !important;
        }
        .env-no-break {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
      `}</style>

      {/* 1. ENCABEZADO ISO COMPACTO */}
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          border: '1.5px solid #0f172a',
          marginBottom: '8px',
        }}
      >
        <tbody>
          <tr>
            <td
              style={{
                width: '18%',
                padding: '6px 8px',
                borderRight: '1px solid #cbd5e1',
                textAlign: 'center',
                verticalAlign: 'middle',
                backgroundColor: '#f8fafc',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#0f172a', letterSpacing: '0.04em' }}>
                HYS
              </div>
              <div style={{ fontSize: '6.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                Control Ambiental
              </div>
            </td>
            <td
              style={{
                width: '54%',
                padding: '6px 10px',
                borderRight: '1px solid #cbd5e1',
                textAlign: 'center',
                verticalAlign: 'middle',
              }}
            >
              <div style={{ fontSize: '11.5px', fontWeight: 900, color: '#0f172a', letterSpacing: '0.02em' }}>
                REGISTRO DE MONITOREO AMBIENTAL INDUSTRIAL
              </div>
              <div style={{ fontSize: '7.5px', fontWeight: 700, color: isGas ? '#0f766e' : '#0369a1', marginTop: '2px', textTransform: 'uppercase' }}>
                {isGas ? 'Matriz: Emisiones Gaseosas / Chimeneas' : 'Matriz: Efluentes Líquidos Industriales'}
              </div>
              <div style={{ fontSize: '6.8px', color: '#475569', marginTop: '1px' }}>
                {isGas
                  ? 'Ley N° 25.675 · Ley N° 20.284 · Cotejo de Emisiones a la Atmósfera'
                  : 'Ley N° 25.675 · Cotejo Interno de Vuelco de Efluentes Líquidos'}
              </div>
            </td>
            <td
              style={{
                width: '28%',
                padding: '5px 8px',
                verticalAlign: 'middle',
                fontSize: '7px',
                lineHeight: 1.45,
                backgroundColor: '#f8fafc',
              }}
            >
              <div>
                <strong>N° Informe Interno:</strong> {record.reportNumber}
              </div>
              <div>
                <strong>Fecha Muestreo:</strong> {samplingDateArg}
              </div>
              <div>
                <strong>Emisión:</strong> {emissionDateTime}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 2. BLOQUE DE IDENTIFICACIÓN TÉCNICA */}
      <div className="env-no-break" style={{ marginBottom: '8px' }}>
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '3.5px 8px',
            fontSize: '7.5px',
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          1. Identificación del Establecimiento, Punto de Toma y Laboratorio Habilitado
        </div>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '7.5px',
            border: '1px solid #cbd5e1',
            borderTop: 'none',
          }}
        >
          <tbody>
            <tr>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569', width: '20%' }}>
                EMPRESA / RAZÓN SOCIAL:
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#0f172a', width: '34%' }}>
                {record.companyName || '____________________________'}
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569', width: '18%' }}>
                CUIT:
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a', width: '28%' }}>
                {record.companyCuit || '________________'}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                PUNTO DE TOMA:
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                {record.pointName || '____________________________'}
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                {isGas ? 'TIPO DE FUENTE:' : 'CUERPO RECEPTOR:'}
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                {isGas ? 'Fuente Fija / Conducto' : evaluation.liquidLimits.label}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                LABORATORIO ANALÍTICO:
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                {record.laboratoryName || '____________________________'}
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                N° PROTOCOLO LAB.:
              </td>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>
                {record.sampleProtocolNumber || 'Sin especificar'}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                MARCO NORMATIVO:
              </td>
              <td colSpan={3} style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#1e293b' }}>
                {evaluation.resolvedNormRef}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 3. TABLA DE RESULTADOS Y COTEJO */}
      <div className="env-no-break" style={{ marginBottom: '8px' }}>
        <div
          style={{
            backgroundColor: isGas ? '#0f766e' : '#0369a1',
            color: '#ffffff',
            padding: '3.5px 8px',
            fontSize: '7.5px',
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          2. Resultados Analíticos Informados por Laboratorio y Cotejo Normativo
        </div>
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '7.5px',
            border: '1px solid #cbd5e1',
            borderTop: 'none',
          }}
        >
          <thead>
            <tr style={{ backgroundColor: '#f1f5f9', color: '#0f172a' }}>
              <th style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'left', width: '44%', fontWeight: 900 }}>
                PARÁMETRO FÍSICO-QUÍMICO
              </th>
              <th style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'center', width: '18%', fontWeight: 900 }}>
                VALOR MEDIDO
              </th>
              <th style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'center', width: '22%', fontWeight: 900 }}>
                LÍMITE ADMISIBLE
              </th>
              <th style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'center', width: '16%', fontWeight: 900 }}>
                DICTAMEN
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const st = badgeStyles(row.status);
              return (
                <tr key={row.name} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                  <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                    {row.name}
                  </td>
                  <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 800, color: '#0f172a' }}>
                    {row.value}
                  </td>
                  <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'center', color: '#334155', fontWeight: 600 }}>
                    {row.limit}
                  </td>
                  <td style={{ padding: '4px 6px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '1.5px 6px',
                        borderRadius: '999px',
                        fontSize: '6.5px',
                        fontWeight: 900,
                        backgroundColor: st.bg,
                        color: st.color,
                        border: `1px solid ${st.border}`,
                      }}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 4. DICTAMEN FINAL Y OBSERVACIONES TÉCNICAS */}
      <div
        className="env-no-break"
        style={{
          padding: '7px 10px',
          borderRadius: '6px',
          marginBottom: '8px',
          backgroundColor: isPending ? '#f8fafc' : isCompliant ? '#f0fdf4' : '#fef2f2',
          border: `1.5px solid ${isPending ? '#cbd5e1' : isCompliant ? '#86efac' : '#fca5a5'}`,
          borderLeft: `5px solid ${isPending ? '#64748b' : isCompliant ? '#16a34a' : '#dc2626'}`,
        }}
      >
        <div
          style={{
            fontSize: '8.5px',
            fontWeight: 900,
            color: isPending ? '#334155' : isCompliant ? '#166534' : '#991b1b',
            textTransform: 'uppercase',
          }}
        >
          {isPending
            ? 'DICTAMEN DE COTEJO: PENDIENTE DE CARGA DE RESULTADOS ANALÍTICOS'
            : isCompliant
            ? 'DICTAMEN DE COTEJO: CONFORME — DENTRO DE LOS LÍMITES DE REFERENCIA'
            : `DICTAMEN DE COTEJO: EXCEDIDO — ${evaluation.exceededParams.length} PARÁMETRO(S) FUERA DE LÍMITE`}
        </div>
        <p
          style={{
            margin: '3px 0 0 0',
            fontSize: '7.3px',
            color: isPending ? '#475569' : isCompliant ? '#14532d' : '#7f1d1d',
            lineHeight: 1.35,
          }}
        >
          {isPending
            ? 'No se han ingresado valores de ensayo de laboratorio para emitir un dictamen de cumplimiento.'
            : isCompliant
            ? isGas
              ? 'Los valores informados por el laboratorio habilitado para esta fuente fija se encuentran dentro de los límites de emisión gaseosa establecidos por la normativa de referencia.'
              : `Los valores informados por el laboratorio habilitado para el vuelco a ${evaluation.liquidLimits.label} se encuentran dentro de los límites establecidos por la normativa de referencia.`
            : `Se registran excesos en: ${evaluation.exceededParams.map((p) => `${p.name} (${p.value} vs ${p.limit})`).join(' · ')}. Requiere adecuación operativa del sistema de tratamiento/mitigación y contra-muestra verificatoria.`}
        </p>

        {record.notes && record.notes.trim() && (
          <div
            style={{
              marginTop: '5px',
              paddingTop: '4px',
              borderTop: '1px dashed #cbd5e1',
              fontSize: '7.2px',
              color: '#1e293b',
            }}
          >
            <strong>Observaciones Técnicas:</strong> {record.notes.trim()}
          </div>
        )}
      </div>

      {/* 5. FIRMAS Y PIE LEGAL ESPECÍFICO (AGRUPADOS PARA CERRAR EN 1 SOLA HOJA A4) */}
      <div className="env-no-break">
        <PdfSignatures
          hideFooter={true}
          hideQr={true}
          compact={true}
          data={{
            professionalSignature: record.auditorSignature || stampData?.signature || null,
            professionalStamp: stampData?.stamp || null,
            professionalName: profName,
            professionalLicense: profLicense,
          }}
          box1={{
            title: 'REPRESENTANTE DEL ESTABLECIMIENTO',
            subtitle: record.companyName ? record.companyName.toUpperCase() : 'FIRMA Y ACLARACIÓN',
            signatureUrl: null,
            isProfessional: false,
          }}
          box2={null}
          box3={{
            title: profTitle.toUpperCase(),
            subtitle: profName.toUpperCase(),
            signatureUrl: record.auditorSignature || stampData?.signature || null,
            stampUrl: stampData?.stamp || null,
            isProfessional: true,
            license: profLicense,
          }}
        />

        <PdfBrandingFooter
          legalVariant="environmental"
          compact={true}
          documentId={record.reportNumber}
          timestamp={emissionDateTime}
        />
      </div>
    </div>
  );
}
