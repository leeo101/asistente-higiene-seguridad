import React from 'react';
import PdfSignatures from './PdfSignatures';
import { Activity, Wind, Clipboard } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import { QRCodeSVG } from 'qrcode.react';
import { formatLocalDateAr } from '../utils/environmentalHelpers';

const MONITORING_TYPES: Record<string, { name: string; icon: string }> = {
  air: { name: 'Calidad de Aire', icon: '💨' },
  water: { name: 'Calidad de Agua', icon: '💧' },
  noise: { name: 'Ruido Ambiental', icon: '🔊' },
  waste: { name: 'Gestión de Residuos', icon: '♻️' },
  emissions: { name: 'Emisiones Industriales', icon: '🏭' },
  soil: { name: 'Calidad de Suelo', icon: '🌱' },
  radiation: { name: 'Radiación', icon: '☢️' },
  vibration: { name: 'Vibraciones', icon: '📳' }
};

const WEATHER_LABELS: Record<string, string> = {
  clear: 'Despejado',
  cloudy: 'Nublado',
  rainy: 'Lluvia',
  windy: 'Viento fuerte',
};

const PARAMETERS_MAP: Record<string, string> = {
  pm25: 'Material Particulado PM2.5',
  pm10: 'Material Particulado PM10',
  co: 'Monóxido de Carbono (CO)',
  co2: 'Dióxido de Carbono (CO₂)',
  no2: 'Dióxido de Nitrógeno (NO₂)',
  so2: 'Dióxido de Azufre (SO₂)',
  o3: 'Ozono (O₃)',
  ph: 'Potencial de Hidrógeno (pH)',
  turbidity: 'Turbidez',
  bod: 'Demanda Bioquímica de Oxígeno (DBO₅)',
  cod: 'Demanda Química de Oxígeno (DQO)',
  tss: 'Sólidos Suspendidos Totales (SST)',
  oil: 'Aceites y Grasas',
  leq: 'Nivel Sonoro Continuo Equivalente (Leq)',
  lmax: 'Nivel Sonoro Máximo (Lmax)',
  lmin: 'Nivel Sonoro Mínimo (Lmin)',
  nox: 'Óxidos de Nitrógeno (NOx)',
  sox: 'Óxidos de Azufre (SOx)',
  particulates: 'Partículas Totales',
};

const LIMITS_MAP: Record<string, string> = {
  pm25: '25 μg/m³', pm10: '50 μg/m³', co: '9 ppm', no2: '100 ppb', so2: '75 ppb', o3: '70 ppb',
  ph: '6.5 - 8.5', turbidity: '5 NTU', bod: '50 mg/L', cod: '150 mg/L', tss: '30 mg/L', oil: '10 mg/L',
  leq: '65 dB(A)', lmax: '80 dB(A)', lmin: 'S/L',
  co2: '1000 ppm', nox: '200 mg/Nm³', sox: '150 mg/Nm³', particulates: '50 mg/Nm³'
};

const UNITS_MAP: Record<string, string> = {
  pm25: 'μg/m³', pm10: 'μg/m³', co: 'ppm', no2: 'ppb', so2: 'ppb', o3: 'ppb',
  ph: 'pH', turbidity: 'NTU', bod: 'mg/L', cod: 'mg/L', tss: 'mg/L', oil: 'mg/L',
  leq: 'dB(A)', lmax: 'dB(A)', lmin: 'dB(A)',
  co2: 'ppm', nox: 'mg/Nm³', sox: 'mg/Nm³', particulates: 'mg/Nm³'
};

const METEO_KEYS = new Set(['temp', 'temperature', 'humidity', 'pressure']);

export default function EnvironmentalPdf({ data, id = "pdf-content" }: { data: any; id?: string }): React.ReactElement | null {
  if (!data) return null;

  let actSignature: string | null = data?.professionalSignature || null;
  let actStamp: string | null = data?.professionalStamp || null;
  let actName: string | null = data?.professionalName || null;
  let actLic: string | null = data?.professionalLicense || data?.license || null;

  if (!actSignature) {
    try {
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      const lsPersonal = localStorage.getItem('personalData');
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        actSignature = parsed.signature;
        actStamp = parsed.stamp;
      } else if (legacySig) {
        actSignature = legacySig;
      }
      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        actName = actName || pd.name;
        actLic = actLic || pd.license;
      }
    } catch {
      // ignore storage errors
    }
  }

  const typeConfig = MONITORING_TYPES[data.monitoringType] || { name: 'Monitoreo Ambiental', icon: '🌍' };

  const isCritical = data.status === 'critical' || data.status === 'exceeded';
  const isWarning = data.status === 'warning';

  const statusColor = isCritical ? '#dc2626' : isWarning ? '#d97706' : '#16a34a';
  const statusBg = isCritical ? '#fef2f2' : isWarning ? '#fffbeb' : '#f0fdf4';
  const statusBorder = isCritical ? '#fecaca' : isWarning ? '#fde68a' : '#bbf7d0';

  const verificationUrl = `${window.location.origin}/verify/env_${data.id || 'record'}`;

  // Normalizar parámetros desde array o desde objeto { pm25, co2, ph, ... }
  const normalizedParams: Array<{ parameterId: string; value: string }> = Array.isArray(data.parameters)
    ? data.parameters.filter((p: any) => p && p.value !== '' && p.value !== null && p.value !== undefined)
    : data.parameters && typeof data.parameters === 'object'
    ? Object.entries(data.parameters)
        .filter(([k, v]) => !METEO_KEYS.has(k) && v !== '' && v !== null && v !== undefined)
        .map(([k, v]) => ({ parameterId: k, value: String(v) }))
    : [];

  const weatherObj = typeof data.weather === 'object' && data.weather !== null ? data.weather : null;
  const weatherTemp = weatherObj?.temperature || data.parameters?.temp || '-';
  const weatherHum = weatherObj?.humidity || data.parameters?.humidity || '-';
  const weatherPress = data.parameters?.pressure || '-';
  const weatherCond = typeof data.weather === 'string'
    ? WEATHER_LABELS[data.weather] || data.weather
    : weatherObj?.windSpeed ? `${weatherObj.windSpeed} km/h` : '-';

  const equipmentDisplay = data.instrument?.model
    ? `${data.instrument.model}${data.instrument.serial ? ` · S/N: ${data.instrument.serial}` : ''}${data.instrument.lastCalibration ? ` · Calib.: ${formatLocalDateAr(data.instrument.lastCalibration)}` : ''}`
    : data.equipment || 'Analizador ambiental calibrado bajo norma ISO/IEC 17025.';

  const displayDate = formatLocalDateAr(data.measurementDate || data.date || data.createdAt);
  const displayTime = data.measurementTime || data.time || '';

  return (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'center', backgroundColor: '#ffffff' }}>
      <div
        id={id}
        className="pdf-container print-area"
        style={{
          width: '100%',
          maxWidth: '190mm',
          minHeight: '0',
          height: 'auto',
          padding: '6mm 8mm',
          backgroundColor: '#ffffff',
          color: '#0f172a',
          boxSizing: 'border-box',
          margin: '0 auto',
          fontSize: '8pt',
          fontFamily: 'Helvetica, Arial, sans-serif'
        }}
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 8mm 10mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: Helvetica, Arial, sans-serif; background: #ffffff !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 auto !important;
              padding: 6mm 8mm !important;
              width: 100% !important;
              max-width: 190mm !important;
              min-height: auto !important;
              height: auto !important;
              background: #ffffff !important;
              box-sizing: border-box !important;
            }
            .avoid-break { page-break-inside: avoid !important; break-inside: avoid !important; }
          `}
        </style>

        {/* Encabezado Industrial Técnico (#0F172A + #F59E0B) */}
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            borderBottom: '3px solid #f59e0b',
            padding: '10px 14px',
            marginBottom: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxSizing: 'border-box'
          }}
        >
          <div style={{ flex: 1, minWidth: 0, paddingRight: '12px' }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: '6.5pt', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#f59e0b', fontFamily: 'monospace' }}>
              SISTEMA DE GESTIÓN AMBIENTAL ISO 14001:2015 · LEY 19.587 · RES. SRT 295/03
            </p>
            <h1 style={{ margin: '2px 0 0 0', fontWeight: 900, fontSize: '13pt', letterSpacing: '0.01em', textTransform: 'uppercase', color: '#ffffff', lineHeight: 1.15 }}>
              PROTOCOLO DE MONITOREO AMBIENTAL
            </h1>
            <p style={{ margin: '2px 0 0 0', fontWeight: 600, fontSize: '7pt', color: '#cbd5e1' }}>
              Registro Oficial de Evaluación de Impacto y Control de Emisiones
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <div style={{ backgroundColor: '#ffffff', padding: '3px', borderRadius: '4px', display: 'inline-block' }}>
              <QRCodeSVG value={verificationUrl} size={38} />
            </div>
            <CompanyLogo style={{ maxHeight: '30px', maxWidth: '105px', objectFit: 'contain' }} />
          </div>
        </div>

        {/* Banner de Identidad & Estado */}
        <div
          style={{
            backgroundColor: statusBg,
            border: `1px solid ${statusBorder}`,
            borderLeft: `4px solid ${statusColor}`,
            padding: '8px 12px',
            borderRadius: '4px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '10px',
            boxSizing: 'border-box'
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <span style={{ fontSize: '5.5pt', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block' }}>
              ESTACIÓN / PUNTO DE CONTROL AMBIENTAL
            </span>
            <h2 style={{ margin: '1px 0 0 0', fontSize: '11.5pt', fontWeight: 900, color: '#0f172a' }}>
              {data.stationName || 'Estación Monitoreada'}
            </h2>
            <div style={{ display: 'flex', gap: '14px', fontSize: '7pt', fontWeight: 700, color: '#475569', marginTop: '2px' }}>
              <span>Tipo: <b>{typeConfig.name}</b></span>
              <span>ID Registro: <b style={{ fontFamily: 'monospace' }}>{data.id ? String(data.id).slice(0, 12) : 'ENV-REG'}</b></span>
            </div>
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '8px' }}>
            <span
              style={{
                backgroundColor: statusColor,
                color: '#ffffff',
                padding: '4px 10px',
                borderRadius: '4px',
                fontWeight: 900,
                fontSize: '7.5pt',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                display: 'inline-block'
              }}
            >
              ESTADO: {data.status?.toUpperCase() || 'NORMAL'}
            </span>
          </div>
        </div>

        {/* Grid de Metadatos Trazables */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '8px 10px', backgroundColor: '#f8fafc', fontSize: '7.5pt', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '2px' }}>
              <span style={{ fontWeight: 700, color: '#64748b', fontSize: '6pt', textTransform: 'uppercase' }}>Ubicación:</span>
              <span style={{ fontWeight: 800, color: '#0f172a' }}>
                {data.location || 'Sector Monitoreado'} {data.latitude ? `(${data.latitude}, ${data.longitude || ''})` : ''}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '2px' }}>
              <span style={{ fontWeight: 700, color: '#64748b', fontSize: '6pt', textTransform: 'uppercase' }}>Fecha y Hora:</span>
              <span style={{ fontWeight: 800, color: '#0f172a', fontFamily: 'monospace' }}>
                {displayDate} {displayTime}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, color: '#64748b', fontSize: '6pt', textTransform: 'uppercase' }}>Normativa:</span>
              <span style={{ fontWeight: 800, color: '#0f172a' }}>{data.regulation || 'ISO 14001:2015 / Res. 295/03'}</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', paddingLeft: '8px', borderLeft: '1px solid #cbd5e1', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '2px' }}>
              <span style={{ fontWeight: 700, color: '#64748b', fontSize: '6pt', textTransform: 'uppercase' }}>Técnico de Campo:</span>
              <span style={{ fontWeight: 800, color: '#0f172a' }}>{data.technician || 'Personal Acreditado'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '2px' }}>
              <span style={{ fontWeight: 700, color: '#64748b', fontSize: '6pt', textTransform: 'uppercase' }}>VLE de Referencia:</span>
              <span style={{ fontWeight: 800, color: '#0f172a', fontFamily: 'monospace' }}>{data.regulatoryLimit || 'Según normativa'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, color: '#64748b', fontSize: '6pt', textTransform: 'uppercase' }}>Empresa:</span>
              <span style={{ fontWeight: 800, color: '#0f172a' }}>{data.companyName || 'Establecimiento'}</span>
            </div>
          </div>
        </div>

        {/* Tabla Dinámica de Parámetros */}
        <div style={{ marginBottom: '10px', backgroundColor: '#ffffff', width: '100%', boxSizing: 'border-box' }}>
          <h3 style={{ margin: '0 0 4px 0', fontSize: '8pt', fontWeight: 900, textTransform: 'uppercase', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '5px', paddingBottom: '3px', borderBottom: '2px solid #0f172a' }}>
            <Activity size={13} color="#f59e0b" /> RESULTADOS Y PARÁMETROS MEDIDOS
          </h3>
          <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', border: '1px solid #cbd5e1', fontSize: '7.5pt', backgroundColor: '#ffffff' }}>
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.03em', fontSize: '6pt' }}>
                <th style={{ width: '34%', padding: '5px 6px', textAlign: 'left', border: '1px solid #0f172a' }}>PARÁMETRO MEDIDO</th>
                <th style={{ width: '16%', padding: '5px 6px', textAlign: 'center', border: '1px solid #0f172a' }}>VALOR HALLADO</th>
                <th style={{ width: '22%', padding: '5px 6px', textAlign: 'center', border: '1px solid #0f172a' }}>LÍMITE REFERENCIA</th>
                <th style={{ width: '13%', padding: '5px 6px', textAlign: 'center', border: '1px solid #0f172a' }}>UNIDAD</th>
                <th style={{ width: '15%', padding: '5px 6px', textAlign: 'center', border: '1px solid #0f172a' }}>EVALUACIÓN</th>
              </tr>
            </thead>
            <tbody>
              {normalizedParams.length > 0 ? (
                normalizedParams.map((p, i) => {
                  const paramName = PARAMETERS_MAP[p.parameterId] || p.parameterId.toUpperCase();
                  const limitVal = LIMITS_MAP[p.parameterId] || data.regulatoryLimit || 'S/L';
                  const unitVal = UNITS_MAP[p.parameterId] || '-';
                  const rowBg = i % 2 === 0 ? '#ffffff' : '#f8fafc';
                  return (
                    <tr key={p.parameterId + i} className="avoid-break" style={{ backgroundColor: rowBg }}>
                      <td style={{ padding: '5px 6px', border: '1px solid #e2e8f0', fontWeight: 700, color: '#0f172a' }}>{paramName}</td>
                      <td style={{ padding: '5px 6px', border: '1px solid #e2e8f0', textAlign: 'center', fontWeight: 900, fontFamily: 'monospace', fontSize: '8pt', color: statusColor }}>
                        {p.value}
                      </td>
                      <td style={{ padding: '5px 6px', border: '1px solid #e2e8f0', textAlign: 'center', fontFamily: 'monospace', fontWeight: 600, color: '#475569' }}>{limitVal}</td>
                      <td style={{ padding: '5px 6px', border: '1px solid #e2e8f0', textAlign: 'center', fontFamily: 'monospace', color: '#64748b' }}>{unitVal}</td>
                      <td style={{ padding: '5px 6px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                        <span
                          style={{
                            backgroundColor: statusBg,
                            color: statusColor,
                            border: `1px solid ${statusBorder}`,
                            padding: '2px 5px',
                            borderRadius: '3px',
                            fontSize: '5.5pt',
                            fontWeight: 900,
                            textTransform: 'uppercase',
                            display: 'inline-block'
                          }}
                        >
                          {isCritical ? 'EXCEDIDO' : isWarning ? 'PRECAUCIÓN' : 'CONFORME'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr className="avoid-break" style={{ backgroundColor: '#ffffff' }}>
                  <td colSpan={5} style={{ padding: '10px', border: '1px solid #e2e8f0', textAlign: 'center', color: '#64748b', fontStyle: 'italic' }}>
                    Sin parámetros específicos registrados para esta medición.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Condiciones Meteorológicas y Calibración */}
        <div className="avoid-break" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px', boxSizing: 'border-box' }}>
          <div style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', backgroundColor: '#f8fafc' }}>
            <h4 style={{ margin: '0 0 3px 0', fontSize: '6.5pt', fontWeight: 900, textTransform: 'uppercase', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Wind size={11} color="#f59e0b" /> CONDICIONES METEOROLÓGICAS
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px', fontSize: '7pt', color: '#334155', fontFamily: 'monospace' }}>
              <span>Temp.: <b>{weatherTemp} °C</b></span>
              <span>Humedad: <b>{weatherHum} %</b></span>
              <span>Presión: <b>{weatherPress} hPa</b></span>
              <span>Clima: <b>{weatherCond}</b></span>
            </div>
          </div>

          <div style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <h4 style={{ margin: '0 0 3px 0', fontSize: '6.5pt', fontWeight: 900, textTransform: 'uppercase', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Clipboard size={11} color="#f59e0b" /> INSTRUMENTAL Y CALIBRACIÓN
            </h4>
            <p style={{ margin: 0, fontSize: '7pt', fontWeight: 700, color: '#0f172a', lineHeight: 1.25 }}>
              {equipmentDisplay}
            </p>
          </div>
        </div>

        {/* Observaciones y Conclusión Técnica */}
        <div className="avoid-break" style={{ marginBottom: '10px', borderLeft: '4px solid #f59e0b', backgroundColor: '#f8fafc', padding: '6px 8px', borderTop: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', fontSize: '7.5pt', boxSizing: 'border-box' }}>
          <span style={{ fontWeight: 800, textTransform: 'uppercase', fontSize: '6pt', color: '#0f172a', display: 'block', marginBottom: '2px' }}>
            OBSERVACIONES Y CONCLUSIÓN TÉCNICA
          </span>
          <p style={{ margin: 0, color: '#334155', fontWeight: 500, lineHeight: 1.35 }}>
            {data.observations ||
              'Se han completado los ensayos de control ambiental registrando valores compatibles con el marco regulatorio ISO 14001:2015. El estado operativo de la estación se declara CONFORME a las directrices vigentes.'}
          </p>
        </div>

        {/* Bloque de Firmas */}
        <div className="avoid-break" style={{ marginTop: '10px', backgroundColor: '#ffffff', width: '100%', boxSizing: 'border-box' }}>
          <PdfSignatures
            data={data}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: 'TÉCNICO DE CAMPO',
                    subtitle: 'Firma y Aclaración',
                    signatureUrl: data.operatorSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: 'ESPECIALISTA H&S',
                    subtitle: (actName || 'Profesional').toUpperCase(),
                    signatureUrl: actSignature || null,
                    stampUrl: data.professionalStamp || actStamp || null,
                    isProfessional: true,
                    license: actLic || null
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'RESPONSABLE AMBIENTAL',
                    subtitle: 'Aprobación / Autoridad',
                    signatureUrl: data.signature || data.supervisorSignature || null,
                    isProfessional: false
                  }
                : null
            }
          />
        </div>

        <PdfBrandingFooter />

        <div style={{ marginTop: '6px', fontSize: '5.5pt', color: '#64748b', textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          DOCUMENTO OFICIAL AUDITABLE DE SEGUIMIENTO AMBIENTAL · REGISTRO DIGITAL SEGÚN NORMA ISO 14001:2015
        </div>
      </div>
    </div>
  );
}
