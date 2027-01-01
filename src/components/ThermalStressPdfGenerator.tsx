import React, { useRef } from 'react';
import {
  ThermometerSun,
  Info,
  Droplets,
  Wind,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Activity,
  Building2,
} from 'lucide-react';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import CompanyLogo from './CompanyLogo';
import { CLOTHING_CAV_OPTIONS } from '../utils/srtProtocols';
import {
  isThermalCalibrationExpired,
  getThermalCalibrationAgeMonths,
  formatThermalArgDate,
} from '../utils/thermalHelpers';

function parseOptionalNumber(val: unknown): number | null {
  if (val === '' || val === null || val === undefined) return null;
  const n = typeof val === 'number' ? val : parseFloat(String(val));
  return Number.isFinite(n) ? n : null;
}

export default function ThermalStressPdfGenerator({
  data,
  customId,
}: {
  data: any;
  onBack?: () => void;
  isHeadless?: boolean;
  customId?: string;
}): React.ReactElement | null {
  const report = data || {};
  const componentRef = useRef<HTMLDivElement>(null);
  const rootId = customId || 'pdf-content';

  // Datos de empresa y puesto (sin valores inventados)
  const cuit = String(report.cuit || report.empresaCuit || '').trim() || '—';
  const razonSocial = String(report.razonSocial || report.empresa || report.companyName || '').trim() || '—';
  const direccionRaw = String(report.direccion || '').trim();
  const localidadRaw = String(report.localidad || '').trim();
  const direccionCompleta =
    direccionRaw && localidadRaw
      ? `${direccionRaw} (${localidadRaw})`
      : direccionRaw || localidadRaw || '—';
  const art = String(report.art || '').trim() || '—';

  const puesto = String(report.trabajador?.puesto || report.puesto || '').trim() || '—';
  const sector = String(report.trabajador?.sector || report.sector || '').trim() || '—';
  const tarea = String(report.trabajador?.tarea || report.tarea || '').trim() || '—';
  const cantTrabajadores = Number(report.trabajador?.cantTrabajadoresExpuestos ?? report.cantTrabajadores ?? 1) || 1;
  const fechaRelevamientoArg = formatThermalArgDate(report.fecha || new Date(), formatThermalArgDate(new Date()));

  // Variables ambientales
  const tbh = report.ambiental?.tbh ?? report.tbh ?? 0;
  const tg = report.ambiental?.tg ?? report.tg ?? 0;
  const tbs = report.ambiental?.tbs ?? report.tbs ?? 0;
  const cargaSolar = Boolean(report.ambiental?.cargaSolar ?? report.cargaSolar ?? false);
  const vientoNum = parseOptionalNumber(report.ambiental?.velocidadViento ?? report.viento);

  // Instrumental (sin equipos ni series inventadas)
  const instMarca = String(report.instrumento?.marca ?? report.instMarca ?? '').trim();
  const instModelo = String(report.instrumento?.modelo ?? report.instModelo ?? '').trim();
  const instNombre =
    instMarca && instModelo
      ? instModelo.toLowerCase().includes(instMarca.toLowerCase())
        ? instModelo
        : `${instMarca} — ${instModelo}`
      : instMarca || instModelo || '—';
  const instSerie = String(report.instrumento?.numeroSerie ?? report.instSerie ?? '').trim() || '—';
  const instCalibRaw = String(report.instrumento?.fechaCalibracionLaboratorio ?? report.fechaCalibracion ?? '').trim();
  const instCalibArg = instCalibRaw ? formatThermalArgDate(instCalibRaw, instCalibRaw) : '';

  // Cálculo real de calibración anual (12 meses) respecto a la fecha del relevamiento
  const isCalibExpired = instCalibRaw
    ? isThermalCalibrationExpired(instCalibRaw, report.fecha)
    : false;
  const calibAgeMonths = instCalibRaw
    ? getThermalCalibrationAgeMonths(instCalibRaw, report.fecha)
    : null;

  // Deriva in-situ solo si el profesional cargó valores reales
  const verifPre = parseOptionalNumber(report.instrumento?.verificacionInSituPre ?? report.verifPre);
  const verifPost = parseOptionalNumber(report.instrumento?.verificacionInSituPost ?? report.verifPost);
  const hasDerivaInSitu = verifPre !== null && verifPost !== null;
  const derivaInstNum = hasDerivaInSitu ? Math.abs(verifPost - verifPre) : 0;
  const derivaInst = derivaInstNum.toFixed(1);

  // Exigencia y Ropa
  const ritmo = report.trabajador?.ritmo || report.ritmo || 'moderado';
  const ciclo = report.trabajador?.ciclo || report.ciclo || 'continuo';
  const indumentariaId = report.trabajador?.indumentariaId || report.indumentariaId || 'standard';
  const clothingObj = CLOTHING_CAV_OPTIONS.find((c) => c.id === indumentariaId) || CLOTHING_CAV_OPTIONS[0];
  const cav = Number(report.trabajador?.cav ?? report.cav ?? clothingObj.cav ?? 0) || 0;
  const aclimatado = report.trabajador?.aclimatado ?? report.aclimatado ?? true;
  const aptaMedica = report.trabajador?.aptaMedica ?? report.aptaMedica ?? true;

  // Métricas de Evaluación
  const tgbhMedido = report.metricas?.tgbhMedido ?? report.resultados?.tgbh ?? 0;
  const tgbhEfectivo = report.metricas?.tgbhEfectivo ?? Number((Number(tgbhMedido) + cav).toFixed(1));
  const vle = report.metricas?.vlePermisible ?? report.resultados?.vle ?? report.resultados?.limite ?? 26.7;
  const vla = report.metricas?.vlaAccion ?? report.resultados?.vla ?? Number((vle - 3.0).toFixed(1));
  const isCritico = report.metricas?.dictamenGeneral === 'CRÍTICO / TRABAJO SUSPENDIDO';
  const enVLA = report.metricas
    ? report.metricas.dictamenGeneral === 'ZONA DE ACCIÓN (VLA)'
    : Boolean(report.resultados?.enVLA ?? (tgbhEfectivo >= vla && tgbhEfectivo <= vle));
  const isAdmisible = report.metricas
    ? report.metricas.dictamenGeneral === 'CONFORME'
    : Boolean(report.resultados?.admisible ?? (tgbhEfectivo <= vle && !enVLA));

  const tasaHidratacion =
    report.metricas?.tasaHidratacionMlPorHora || (isCritico ? 1200 : !isAdmisible && !enVLA ? 1000 : enVLA ? 750 : 500);
  const regimenRecomendado =
    report.metricas?.regimenRecomendado ||
    (isAdmisible
      ? 'Continuo (100% Trabajo)'
      : 'Rotación obligatoria con descansos en ambiente climatizado');

  // Estrés por frío (solo si está activado)
  const coldData = report.frio;
  const evaluarFrio = Boolean(coldData?.evaluarFrio);
  const docTitle = evaluarFrio
    ? 'PROTOCOLO DE MEDICIÓN DE CARGA TÉRMICA (TGBH) Y FRÍO'
    : 'PROTOCOLO DE MEDICIÓN DE CARGA TÉRMICA (TGBH)';

  // Firmas
  let actSignature = report?.professionalSignature || null;
  let actStamp = report?.professionalStamp || null;
  let actName = report?.professionalName || null;
  let actLic = report?.professionalLicense || null;

  if (!actSignature || !actName || !actLic) {
    try {
      const lsPersonal = localStorage.getItem('personalData');
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      if (!actSignature) {
        if (lsStamp) {
          const parsed = JSON.parse(lsStamp);
          actSignature = parsed.signature || null;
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
      // ignore storage read error
    }
  }

  const getRitmoLabel = (r: string) => {
    switch (r) {
      case 'liviano':
        return { name: 'Liviano (≤ 200 W / ≤ 172 kcal/h)', desc: 'Trabajo sentado, mecanografía, ensamble ligero' };
      case 'moderado':
        return {
          name: 'Moderado (200 - 350 W / 172 - 300 kcal/h)',
          desc: 'Trabajo de pie, manipulación de cargas medias, marcha continua',
        };
      case 'pesado':
        return { name: 'Pesado (350 - 500 W / 300 - 430 kcal/h)', desc: 'Trabajo intenso, picado, paleo, acarreo de bultos pesados' };
      case 'muy_pesado':
        return { name: 'Muy Pesado (> 500 W / > 430 kcal/h)', desc: 'Actividad máxima a ritmo acelerado' };
      default:
        return { name: r, desc: '' };
    }
  };

  const getCicloLabel = (c: string) => {
    switch (c) {
      case 'continuo':
        return '100% Trabajo Continuo';
      case '75_25':
        return '75% Trabajo / 25% Descanso cada hora (45 min × 15 min)';
      case '50_50':
        return '50% Trabajo / 50% Descanso cada hora (30 min × 30 min)';
      case '25_75':
        return '25% Trabajo / 75% Descanso cada hora (15 min × 45 min)';
      default:
        return c;
    }
  };

  const dictamenTitle = isCritico
    ? 'TRABAJO PROHIBIDO / CRÍTICO'
    : !isAdmisible && !enVLA
    ? 'SUPERA LÍMITE PERMISIBLE (VLE EXCEDIDO)'
    : enVLA
    ? isCalibExpired
      ? 'ZONA DE ACCIÓN (VLA) — CALIBRACIÓN VENCIDA'
      : 'ZONA DE ACCIÓN PREVENTIVA (VLA SUPERADO)'
    : isCalibExpired
    ? 'CONFORME TÉRMICO — OBSERVADO POR CALIBRACIÓN VENCIDA'
    : !aptaMedica
    ? 'CONFORME TÉRMICO — APTO MÉDICO PENDIENTE'
    : 'CONFORME — CONDICIÓN TÉRMICA ADMISIBLE';

  const dictamenCardClass = isCritico
    ? 'bg-rose-50 border-rose-600 text-rose-950'
    : !isAdmisible && !enVLA
    ? 'bg-red-50 border-red-500 text-red-950'
    : enVLA || isCalibExpired
    ? 'bg-amber-50 border-amber-500 text-amber-950'
    : 'bg-emerald-50 border-emerald-500 text-emerald-950';

  return (
    <div className="w-[100%] flex justify-center bg-slate-100 p-2 sm:p-5 print:p-0 print:bg-white">
      <div
        id={rootId}
        className="pdf-container print-area thermal-pdf-root w-[100%] max-w-[210mm] bg-[#ffffff] text-[#0f172a] border border-slate-200 print:border-none print:shadow-none rounded-none sm:rounded-lg box-border m-[0_auto] font-sans"
        style={{ padding: '10mm 12mm' }}
        ref={componentRef}
      >
        <style>{`
          @media print {
            @page { size: A4 portrait; margin: 0; }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print { display: none !important; }
            #${rootId}.pdf-container.print-area.thermal-pdf-root {
              box-shadow: none !important;
              border: none !important;
              margin: 0 !important;
              padding: 10mm 12mm !important;
              width: 210mm !important;
              max-width: 210mm !important;
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        `}</style>

        {/* Barra superior técnica */}
        <div
          className="w-full h-1.5 mb-2.5"
          style={{
            backgroundColor:
              isCritico || (!isAdmisible && !enVLA)
                ? '#DC2626'
                : isCalibExpired || enVLA
                ? '#F59E0B'
                : '#0F172A',
          }}
        />

        {/* Encabezado Institucional Unificado */}
        <div className="border-b-2 border-slate-900 pb-2.5 mb-3">
          <div className="flex justify-between items-center gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="shrink-0">
                <CompanyLogo
                  style={{ maxHeight: '40px', maxWidth: '115px', objectFit: 'contain' }}
                  className="p-0.5 border border-slate-200 rounded bg-white"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                  <span className="text-[7.5pt] font-black uppercase tracking-wider bg-slate-900 text-white px-2 py-0.5 rounded">
                    ASISTENTE HYS · PROTOCOLO OFICIAL
                  </span>
                  <span className="text-[7.5pt] font-bold text-slate-600">
                    Res. MTEySS N° 295/03 Anexo II · Res. S.R.T. N° 30/2023
                  </span>
                </div>
                <h1 className="text-[13.5pt] font-black text-slate-900 uppercase tracking-tight leading-tight m-0">
                  {docTitle}
                </h1>
                <p className="text-[7.2pt] text-slate-500 m-0 mt-0.5">
                  Ley N° 19.587 · Decreto 351/79 Cap. 8 · ISO 7243 · Criterios ACGIH
                </p>
              </div>
            </div>
            <div className="shrink-0 border border-slate-300 rounded px-2.5 py-1.5 bg-slate-50 text-right">
              <div className="text-[6.5pt] font-bold uppercase text-slate-500">Fecha Relevamiento</div>
              <div className="text-[9pt] font-black font-mono text-slate-900">{fechaRelevamientoArg}</div>
              <div className="text-[6.5pt] font-mono text-slate-500">REG-CT-295</div>
            </div>
          </div>
        </div>

        {/* 1. Datos del Empleador y Establecimiento */}
        <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Building2 size={12} className="text-amber-400" />
              1. IDENTIFICACIÓN DE LA EMPRESA Y PUESTO DE TRABAJO
            </span>
            <span className="text-[7pt] text-slate-300 font-normal">Fecha: {fechaRelevamientoArg}</span>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[7.8pt]">
            <tbody>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold w-[18%] border border-slate-300">Razón Social:</td>
                <td className="px-2 py-1 font-black text-slate-900 w-[42%] border border-slate-300">{razonSocial}</td>
                <td className="bg-slate-100 px-2 py-1 font-bold w-[15%] border border-slate-300">C.U.I.T. N°:</td>
                <td className="px-2 py-1 font-black font-mono text-slate-900 border border-slate-300">{cuit}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Dirección / Planta:</td>
                <td className="px-2 py-1 border border-slate-300">{direccionCompleta}</td>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">A.R.T.:</td>
                <td className="px-2 py-1 border border-slate-300">{art}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Sector / Área:</td>
                <td className="px-2 py-1 font-bold text-slate-800 border border-slate-300">{sector}</td>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Puesto Evaluado:</td>
                <td className="px-2 py-1 font-black text-blue-900 border border-slate-300">{puesto}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Tarea Principal:</td>
                <td className="px-2 py-1 border border-slate-300" colSpan={3}>
                  {tarea} · <span className="font-semibold text-slate-600">Personal expuesto:</span>{' '}
                  {cantTrabajadores} {cantTrabajadores === 1 ? 'trabajador' : 'trabajadores'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. Instrumental y Verificación In-Situ */}
        <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ThermometerSun size={12} className="text-amber-400" />
              2. INSTRUMENTAL DE MEDICIÓN TGBH Y VERIFICACIÓN
            </span>
            <span className="text-[7pt] text-slate-300 font-normal">
              ISO 7243 · Res. MTEySS N° 295/03 Anexo II · Res. SRT N° 30/2023
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[7.8pt]">
            <tbody>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold w-[18%] border border-slate-300">Instrumento:</td>
                <td className="px-2 py-1 font-semibold border border-slate-300">{instNombre}</td>
                <td className="bg-slate-100 px-2 py-1 font-bold w-[15%] border border-slate-300">N° Serie:</td>
                <td className="px-2 py-1 font-mono border border-slate-300">{instSerie}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Calibración Lab.:</td>
                <td className="px-2 py-1 border border-slate-300">
                  {instCalibArg ? (
                    <>
                      <span className="font-mono font-semibold">{instCalibArg}</span>{' '}
                      {isCalibExpired ? (
                        <span className="text-red-700 font-bold">
                          (VENCIDA &gt; 12 meses{calibAgeMonths !== null ? ` · ${calibAgeMonths} m` : ''})
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-bold">(Vigente ≤ 12 meses)</span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-500">No informada</span>
                  )}
                </td>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Deriva In-Situ:</td>
                <td className="px-2 py-1 border border-slate-300">
                  {hasDerivaInSitu ? (
                    <>
                      Pre: {verifPre}°C | Post: {verifPost}°C |{' '}
                      <strong className={derivaInstNum > 0.5 ? 'text-red-700' : 'text-slate-800'}>
                        Δ = {derivaInst}°C{derivaInstNum > 0.5 ? ' (ALERTA)' : ''}
                      </strong>
                    </>
                  ) : (
                    <span className="text-slate-500">No registrada</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 3. Variables Ambientales y TGBH Medido */}
        <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Droplets size={12} className="text-amber-400" />
              3. VARIABLES AMBIENTALES Y PONDERACIÓN TGBH
            </span>
            <span className="text-[7pt] text-amber-300 font-bold">
              {cargaSolar ? 'Exterior con Sol Directo' : 'Interior o Sombra'}
            </span>
          </div>
          <div className="border border-t-0 border-slate-300 p-2">
            <div className="grid grid-cols-4 gap-2 text-center mb-1.5">
              <div className="p-1.5 bg-blue-50 border border-blue-200 rounded">
                <div className="text-[6.8pt] text-blue-900 font-bold uppercase">T. Bulbo Húmedo (Tbh)</div>
                <div className="text-[13pt] font-black text-blue-700 leading-tight">{tbh}°C</div>
                <div className="text-[6.2pt] text-slate-500 font-medium">Ponderación: 70%</div>
              </div>
              <div className="p-1.5 bg-orange-50 border border-orange-200 rounded">
                <div className="text-[6.8pt] text-orange-900 font-bold uppercase">T. Globo Térmico (Tg)</div>
                <div className="text-[13pt] font-black text-orange-600 leading-tight">{tg}°C</div>
                <div className="text-[6.2pt] text-slate-500 font-medium">Ponderación: {cargaSolar ? '20%' : '30%'}</div>
              </div>
              <div className="p-1.5 bg-red-50 border border-red-200 rounded">
                <div className="text-[6.8pt] text-red-900 font-bold uppercase">T. Bulbo Seco (Tbs)</div>
                <div className="text-[13pt] font-black text-red-600 leading-tight">
                  {cargaSolar ? `${tbs}°C` : 'N/A'}
                </div>
                <div className="text-[6.2pt] text-slate-500 font-medium">{cargaSolar ? 'Ponderación: 10%' : 'Sin sol directo'}</div>
              </div>
              <div className="p-1.5 bg-slate-50 border border-slate-300 rounded">
                <div className="text-[6.8pt] text-slate-700 font-bold uppercase">Velocidad del Aire</div>
                <div className="text-[13pt] font-black text-slate-800 leading-tight">
                  {vientoNum !== null ? `${vientoNum} m/s` : 'No medida'}
                </div>
                <div className="text-[6.2pt] text-slate-500 font-medium">
                  {vientoNum !== null ? 'Dato relevado en puesto' : 'Sin registro anemométrico'}
                </div>
              </div>
            </div>
            <div className="text-[7.3pt] text-slate-700 bg-slate-50 px-2 py-1 rounded border border-dashed border-slate-300 flex justify-between items-center">
              <span>
                <strong>Ecuación Reglamentaria:</strong>{' '}
                {cargaSolar ? 'TGBH = 0.7 × Tbh + 0.2 × Tg + 0.1 × Tbs' : 'TGBH = 0.7 × Tbh + 0.3 × Tg'}
              </span>
              <span className="font-mono font-bold text-slate-900">TGBH Medido = {tgbhMedido}°C</span>
            </div>
          </div>
        </div>

        {/* 4. Exigencia Física, Indumentaria (CAV) y Condiciones Médicas */}
        <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Activity size={12} className="text-amber-400" />
              4. CARGA METABÓLICA, INDUMENTARIA (CAV) Y VIGILANCIA MÉDICA
            </span>
            <span className="text-[7pt] text-slate-300">Res. SRT N° 30/2023</span>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[7.8pt]">
            <tbody>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold w-[22%] border border-slate-300">Carga Metabólica:</td>
                <td className="px-2 py-1 border border-slate-300">
                  <strong className="text-slate-900">{getRitmoLabel(ritmo).name}</strong>
                  <div className="text-[6.8pt] text-slate-500">{getRitmoLabel(ritmo).desc}</div>
                </td>
                <td className="bg-slate-100 px-2 py-1 font-bold w-[18%] border border-slate-300">Régimen Declarado:</td>
                <td className="px-2 py-1 font-bold text-slate-900 border border-slate-300">{getCicloLabel(ciclo)}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Indumentaria de Trabajo:</td>
                <td className="px-2 py-1 border border-slate-300">
                  {clothingObj.label}
                  <div className="text-[6.8pt] text-slate-500">{clothingObj.description}</div>
                </td>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Ajuste por Ropa (CAV):</td>
                <td className="px-2 py-1 font-black text-slate-900 font-mono border border-slate-300">+{cav.toFixed(1)} °C</td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Aclimatación Fisiológica:</td>
                <td className="px-2 py-1 border border-slate-300">
                  {aclimatado ? (
                    <span className="text-emerald-700 font-bold">Aclimatado (Plan 5 a 14 días completado)</span>
                  ) : (
                    <span className="text-amber-700 font-bold">No Aclimatado (Penalización en VLE)</span>
                  )}
                </td>
                <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Apto Médico Específico:</td>
                <td className="px-2 py-1 border border-slate-300">
                  {aptaMedica ? (
                    <span className="text-emerald-700 font-bold">Presentado / Vigente</span>
                  ) : (
                    <span className="text-red-700 font-bold">Pendiente (Exigido por Res. SRT 30/2023)</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 5. Módulo Opcional: Estrés por Frío (solo si aplica) */}
        {evaluarFrio && (
          <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Wind size={12} className="text-amber-400" />
                5. EVALUACIÓN DE ESTRÉS POR FRÍO — WIND CHILL (RES. 295/03 ANEXO II)
              </span>
              <span className="text-[7pt] text-slate-300">Enfriamiento por Viento</span>
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[7.8pt]">
              <tbody>
                <tr>
                  <td className="bg-slate-100 px-2 py-1 font-bold w-[22%] border border-slate-300">Temp. Aire Seco:</td>
                  <td className="px-2 py-1 font-bold border border-slate-300">{coldData.temperaturaAireSeco ?? 0}°C</td>
                  <td className="bg-slate-100 px-2 py-1 font-bold w-[22%] border border-slate-300">Velocidad del Viento:</td>
                  <td className="px-2 py-1 font-bold border border-slate-300">{coldData.velocidadVientoKmH ?? 0} km/h</td>
                </tr>
                <tr>
                  <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Sensación Térmica (Twc):</td>
                  <td className="px-2 py-1 font-black text-sky-800 text-[8.5pt] border border-slate-300">
                    {coldData.sensacionTermicaViento ?? 0}°C
                  </td>
                  <td className="bg-slate-100 px-2 py-1 font-bold border border-slate-300">Categoría y Permanencia:</td>
                  <td className="px-2 py-1 border border-slate-300">
                    <strong className="text-sky-900">{coldData.categoriaRiesgoFrio}</strong>
                    {coldData.tiempoMaximoExposicionMin && ` (Máx. ${coldData.tiempoMaximoExposicionMin} min)`}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* 5/6. Comparativa Normativa y Dictamen Técnico Oficial */}
        <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldAlert size={12} className="text-amber-400" />
              {evaluarFrio ? '6' : '5'}. DICTAMEN TÉCNICO NORMATIVO Y LÍMITES PERMISIBLES
            </span>
            <span className="text-[7pt] text-slate-300">Res. SRT N° 30/2023 · Res. MTEySS N° 295/03</span>
          </div>
          <div className="border border-t-0 border-slate-400 p-2.5 bg-white">
            <div className="grid grid-cols-12 gap-2.5 items-stretch">
              {/* TGBH Efectivo vs VLE */}
              <div className="col-span-5 bg-slate-50 border border-slate-300 rounded p-2 text-center flex flex-col justify-center">
                <div className="text-[6.8pt] text-slate-500 font-bold uppercase mb-0.5">TGBH EFECTIVO (CON CAV)</div>
                <div className="text-[22pt] font-black text-slate-900 leading-none mb-1">{tgbhEfectivo}°C</div>
                <div className="text-[7pt] text-slate-600 font-medium">
                  TGBH Base: {tgbhMedido}°C + CAV: {cav > 0 ? `+${cav}°C` : '0°C'}
                </div>
                <div className="mt-1 pt-1 border-t border-slate-200 grid grid-cols-2 text-[7.2pt]">
                  <div>
                    <span className="text-amber-700 font-bold">VLA (Acción):</span> {vla}°C
                  </div>
                  <div>
                    <span className="text-red-700 font-bold">VLE (Límite):</span> {vle}°C
                  </div>
                </div>
              </div>

              {/* Tarjeta de Dictamen */}
              <div className={`col-span-7 rounded p-2 flex flex-col justify-between border-2 ${dictamenCardClass}`}>
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    {isAdmisible && !enVLA && !isCalibExpired ? (
                      <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    ) : enVLA || isCalibExpired ? (
                      <Info size={16} className="text-amber-600 shrink-0" />
                    ) : (
                      <AlertTriangle size={16} className="text-red-600 shrink-0" />
                    )}
                    <span className="text-[9pt] font-black uppercase tracking-tight leading-tight">
                      {dictamenTitle}
                    </span>
                  </div>
                  <p className="text-[7.2pt] leading-snug m-0 font-medium">
                    {isCritico
                      ? 'El TGBH efectivo supera los límites absolutos de tolerancia fisiológica. Se ordena la suspensión inmediata de las actividades operativas.'
                      : !isAdmisible && !enVLA
                      ? `El TGBH efectivo (${tgbhEfectivo}°C) supera el VLE normativo (${vle}°C). Requiere rotación obligatoria de régimen de trabajo/descanso y controles de ingeniería.`
                      : enVLA
                      ? `El TGBH efectivo (${tgbhEfectivo}°C) supera el Nivel de Acción (${vla}°C). Se exige hidratación programada y vigilancia médica activa.`
                      : 'El puesto opera dentro de los márgenes térmicos admisibles para jornada completa continua sin exceder el Nivel de Acción ni el VLE.'}
                  </p>

                  {isCalibExpired && (
                    <div className="mt-1.5 px-2 py-1 rounded bg-red-100/80 border border-red-300 text-[6.8pt] font-bold text-red-900 leading-tight">
                      ADVERTENCIA METROLÓGICA: Equipo con calibración de laboratorio vencida (&gt; 12 meses). La medición no posee validez legal plena hasta su recalibración trazable (INTI/SAC).
                    </div>
                  )}

                  {!aptaMedica && (
                    <div className="mt-1 px-2 py-1 rounded bg-amber-100/80 border border-amber-300 text-[6.8pt] font-bold text-amber-900 leading-tight">
                      OBSERVACIÓN PENDIENTE (Res. SRT 30/2023): Falta presentar Apto Médico Específico vigente del personal expuesto.
                    </div>
                  )}
                </div>

                <div className="mt-1.5 pt-1 border-t border-slate-300/50 text-[7.2pt] flex justify-between items-center gap-2">
                  <span>
                    <strong>Régimen:</strong> {regimenRecomendado}
                  </span>
                  <span className="font-bold text-slate-900 whitespace-nowrap">Hidratación: {tasaHidratacion} ml/h</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 6/7. Recomendaciones y Conclusiones Técnicas */}
        <div className="mb-2.5" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="bg-slate-900 text-white px-2.5 py-1 text-[8pt] font-black uppercase tracking-wide rounded-t">
            {evaluarFrio ? '7' : '6'}. MEDIDAS DE CONTROL Y RECOMENDACIONES PREVENTIVAS
          </div>
          <div className="border border-t-0 border-slate-300 p-2 text-[7.3pt] text-slate-800 leading-snug bg-slate-50/50">
            <ul className="m-0 pl-4 space-y-1 list-disc">
              <li>
                <strong>Hidratación Continua:</strong> Proveer agua potable fresca (10°C a 15°C) a libre disposición ubicada a no más de 15 metros del puesto de trabajo, recomendando la ingesta de un vaso de 150-200 ml cada 15 a 20 minutos ({tasaHidratacion} ml/h).
              </li>
              <li>
                <strong>Régimen de Trabajo y Descanso:</strong> {regimenRecomendado}. Habilitar áreas de descanso sombreadas o climatizadas con temperatura ambiente inferior a 25°C.
              </li>
              <li>
                <strong>Vigilancia Médica de la Salud:</strong> Cumplimentar con el examen médico ocupacional específico previo de aptitud física y cardiovascular según Resolución S.R.T. N° 30/2023.
              </li>
              {!aclimatado && (
                <li className="text-amber-800 font-semibold">
                  <strong>Plan de Aclimatación:</strong> Aplicar cronograma progresivo de adaptación al calor durante 5 a 14 días (20% de exposición el primer día, incrementando 20% cada jornada sucesiva).
                </li>
              )}
              {isCalibExpired && (
                <li className="text-red-700 font-semibold">
                  <strong>Recalibración del Instrumental:</strong> Regularizar el certificado de calibración anual del monitor TGBH ante laboratorio trazable (INTI/SAC) y repetir la medición para respaldo ante ART/SRT.
                </li>
              )}
              {report.medidasPropuestas && (
                <li>
                  <strong>Medidas Particulares:</strong> {report.medidasPropuestas}
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Firmas + Pie Legal unificado (evita cortes huérfanos) */}
        <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="mt-2">
            <PdfSignatures
              compact={true}
              hideFooter={true}
              hideQr={true}
              data={report}
              box1={
                report.showSignatures?.operator !== false
                  ? {
                      title: 'TRABAJADOR EVALUADO',
                      subtitle: 'Firma de Conformidad e Información',
                      signatureUrl: report.operatorSignature || null,
                      isProfessional: false,
                    }
                  : null
              }
              box2={
                report.showSignatures?.professional !== false
                  ? {
                      title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                      subtitle: (actName || 'Profesional Actuante').toUpperCase(),
                      signatureUrl: actSignature || null,
                      stampUrl: report.professionalStamp || actStamp || null,
                      isProfessional: true,
                      license: actLic || 'Matrícula Profesional HyS',
                    }
                  : null
              }
              box3={
                report.showSignatures?.supervisor !== false
                  ? {
                      title: 'EMPLEADOR / RESPONSABLE DEL ESTABLECIMIENTO',
                      subtitle: 'Recepción y Compromiso de Medidas',
                      signatureUrl: report.signature || report.supervisorSignature || null,
                      isProfessional: false,
                    }
                  : null
              }
            />
          </div>

          <PdfBrandingFooter
            legalVariant="thermal-stress"
            compact={true}
            documentId={report.id ? `CT-${String(report.id).slice(-6)}` : undefined}
            signedBy={actName || undefined}
            timestamp={formatThermalArgDate(new Date())}
          />
        </div>
      </div>
    </div>
  );
}
