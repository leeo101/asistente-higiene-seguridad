import React from 'react';
import { Building2, MapPin, User, Briefcase } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';
import {
  OFFICIAL_PLANILLA1_FACTORS,
  isPlanilla1FactorActive,
  calculateNioshSrt886,
  evaluateFullErgonomicsProtocol
} from '../utils/srtProtocols';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';

interface ErgonomicsPdfGeneratorProps {
  data: any;
  profile?: any;
  signature?: any;
  showSignatures?: { operator: boolean; supervisor: boolean; professional: boolean; };
  customId?: string;
}

export function formatErgoArgDate(val?: string | number | Date | null): string {
  if (!val) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }
  if (typeof val === 'string') {
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(val.trim());
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const arg = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(val.trim());
    if (arg) return `${arg[1].padStart(2, '0')}/${arg[2].padStart(2, '0')}/${arg[3]}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function buildErgonomicsPdfFileName(data?: any): string {
  const clean = (s: string, fallback: string) =>
    String(s || fallback)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || fallback;
  const empresa = clean(data?.empresa, 'Empresa');
  const puesto = clean(data?.puesto, 'Puesto');
  const fecha = formatErgoArgDate(data?.fechaEvaluacion || data?.fecha).replace(/\//g, '-');
  return `Protocolo_Ergonomia_886-15_${empresa}_${puesto}_${fecha}.pdf`;
}

export default function ErgonomicsPdfGenerator({
  data,
  profile,
  signature,
  showSignatures = { operator: true, supervisor: true, professional: true },
  customId = 'pdf-content'
}: ErgonomicsPdfGeneratorProps) {
  if (!data) return null;

  const p1Raw = data.planilla1 || {};
  const hasLifting = isPlanilla1FactorActive(p1Raw, '1_levantamiento');
  const additionalPlanilla2Factors = OFFICIAL_PLANILLA1_FACTORS.filter(
    (f) => f.id !== '1_levantamiento' && isPlanilla1FactorActive(p1Raw, f.id)
  );

  // Cálculo NIOSH si hay levantamiento
  const nioshInput = {
    pesoCargaKg: Number(data.calculoLevantamiento?.pesoCargaKg ?? data.calculoLevantamiento?.peso ?? 0),
    constanteCargaKg: (data.calculoLevantamiento?.constanteCargaKg === 23 ? 23 : 25) as 23 | 25,
    distanciaHCm: Number(
      data.calculoLevantamiento?.distanciaHCm ??
        (data.calculoLevantamiento?.distanciaH === 'cerca'
          ? 25
          : data.calculoLevantamiento?.distanciaH === 'lejos'
          ? 55
          : 35)
    ),
    distanciaVCm: Number(data.calculoLevantamiento?.distanciaVCm ?? data.calculoLevantamiento?.distanciaV ?? 75),
    desplazamientoDCm: Number(data.calculoLevantamiento?.desplazamientoDCm ?? 25),
    anguloTorsionDeg: Number(data.calculoLevantamiento?.anguloTorsionDeg ?? data.calculoLevantamiento?.torsion ?? 0),
    frecuenciaLiftsMin: Number(data.calculoLevantamiento?.frecuenciaLiftsMin ?? data.calculoLevantamiento?.frecuencia ?? 0.2),
    duracionHoras: Number(data.calculoLevantamiento?.duracionHoras ?? data.calculoLevantamiento?.duracion ?? 1),
    calidadAgarre: (data.calculoLevantamiento?.calidadAgarre || data.calculoLevantamiento?.agarre || 'Bueno') as any
  };

  const nioshMetrics = calculateNioshSrt886(nioshInput);
  const fullEval = evaluateFullErgonomicsProtocol({
    planilla1: p1Raw,
    calculoLevantamiento: nioshMetrics
  });

  const nivelRiesgoFinal =
    data.nivelRiesgoGlobal ||
    fullEval.nivelRiesgoGlobal;
  const isHighRisk = nivelRiesgoFinal.includes('Nivel 3') || data.riesgo === 'Alto';
  const isModerateRisk = nivelRiesgoFinal.includes('Nivel 2') || data.riesgo === 'Moderado';
  const borderColor = isHighRisk ? '#dc2626' : isModerateRisk ? '#d97706' : '#16a34a';

  const resolvedMeasures =
    Array.isArray(data.medidasAccion) && data.medidasAccion.length > 0
      ? data.medidasAccion
      : fullEval.medidasSugeridas;

  const proData = getSavedProfessionalData();
  const resolvedProfName =
    profile?.fullName || profile?.name || data.profesionalNombre || data.professionalName || proData.name || '';
  const resolvedProfLic =
    profile?.matricula || profile?.license || data.profesionalMatricula || data.professionalLicense || proData.license || '';
  const resolvedProfTitle =
    profile?.profession || profile?.profesion || proData.profession || 'PROFESIONAL DE HIGIENE Y SEGURIDAD';
  const resolvedSig = signature?.signature || data.professionalSignature || proData.signature || null;
  const resolvedStamp = signature?.stamp || data.professionalStamp || proData.stamp || null;

  const formattedDate = formatErgoArgDate(data.fechaEvaluacion || data.fecha);
  const lcValue = nioshMetrics.constanteCargaKg || 25;

  return (
    <div
      id={customId}
      className="pdf-container print-area report-print ergo-pdf-root bg-white text-[#0f172a] p-[10mm_12mm] rounded-[6px] h-auto text-[8pt] w-full max-w-[210mm] box-border"
      style={{ borderTop: '4px solid #0F172A' }}
    >
      <style type="text/css" media="print">
        {`
          @page { size: A4 portrait; margin: 0; }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #${customId}.pdf-container.print-area.ergo-pdf-root {
            box-shadow: none !important;
            margin: 0 auto !important;
            padding: 10mm 12mm !important;
            border: none !important;
            border-top: 4px solid #0F172A !important;
            min-height: 0 !important;
            height: auto !important;
            width: 100% !important;
            max-width: 210mm !important;
            box-sizing: border-box !important;
          }
          #${customId}.ergo-pdf-root * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-sizing: border-box !important;
          }
          .no-print { display: none !important; }
          .ergo-pdf-root table {
            width: 100% !important;
            min-width: 0 !important;
            table-layout: fixed !important;
          }
          .ergo-section {
            overflow: visible !important;
            break-inside: auto !important;
            page-break-inside: auto !important;
          }
          .ergo-section-keep {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .ergo-section-header {
            break-after: avoid !important;
            page-break-after: avoid !important;
          }
          .ergo-section thead {
            display: table-header-group !important;
          }
          .ergo-section tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        `}
      </style>

      {/* Franja de acento Amarillo Seguridad */}
      <div className="w-full h-1 mb-2" style={{ backgroundColor: '#F59E0B' }} />

      {/* Header Institucional S.R.T. */}
      <div className="flex flex-row justify-between items-start border-b-[2px] border-slate-900 pb-2 mb-2.5 w-full">
        <div className="flex-1 text-left">
          <p className="m-0 font-mono font-bold text-[0.58rem] uppercase text-slate-500 tracking-wider">
            Superintendencia de Riesgos del Trabajo
          </p>
          <p className="m-0 font-mono font-black text-[0.7rem] uppercase tracking-wide text-slate-900">
            Resolución S.R.T. N° 886/15 — Anexo I
          </p>
        </div>
        <div className="flex-[2] flex flex-col items-center justify-center text-center">
          <h1 className="m-0 font-black text-[1.45rem] tracking-tight uppercase leading-none text-slate-900">
            PROTOCOLO DE ERGONOMÍA
          </h1>
          <div
            style={{ background: borderColor }}
            className="mt-1 text-white px-2.5 py-0.5 rounded text-[0.62rem] font-mono font-bold tracking-wider uppercase"
          >
            {nivelRiesgoFinal}
          </div>
        </div>
        <div className="flex-1 text-right flex flex-col items-end gap-1">
          <CompanyLogo style={{ maxHeight: '34px', maxWidth: '110px', objectFit: 'contain' }} />
        </div>
      </div>

      {/* I — Datos del Establecimiento y Puesto */}
      <div className="ergo-section-keep border border-slate-300 rounded-md mb-2.5 overflow-hidden">
        <div className="ergo-section-header bg-slate-100 border-b border-slate-300 px-2.5 py-1 flex justify-between items-center">
          <span className="font-black text-[0.68rem] text-slate-800 uppercase tracking-wide">
            I — DATOS DEL ESTABLECIMIENTO Y DEL PUESTO DE TRABAJO (RES. 886/15)
          </span>
          <span className="text-[0.62rem] font-bold text-slate-600 font-mono">
            Fecha: {formattedDate}
          </span>
        </div>
        <div className="grid grid-cols-3 bg-slate-50 border-b border-slate-200">
          <div className="p-1.5 border-r border-slate-200">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Building2 size={10} /> EMPRESA / RAZÓN SOCIAL
            </span>
            <div className="font-extrabold text-[0.78rem] text-slate-900 mt-0.5">{data.empresa || '—'}</div>
          </div>
          <div className="p-1.5 border-r border-slate-200">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase">C.U.I.T. N°</span>
            <div className="font-bold text-[0.78rem] text-slate-800 mt-0.5 font-mono">{data.cuit || '—'}</div>
          </div>
          <div className="p-1.5">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase">A.R.T. / AFILIADO</span>
            <div className="font-bold text-[0.78rem] text-slate-800 mt-0.5">{data.art || '—'}</div>
          </div>
        </div>

        <div className="grid grid-cols-4 bg-white border-b border-slate-200">
          <div className="p-1.5 border-r border-slate-200">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <MapPin size={10} /> SECTOR
            </span>
            <div className="font-bold text-[0.74rem] text-slate-800 mt-0.5">{data.sector || '—'}</div>
          </div>
          <div className="p-1.5 border-r border-slate-200">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <Briefcase size={10} /> PUESTO DE TRABAJO
            </span>
            <div className="font-bold text-[0.74rem] text-slate-800 mt-0.5">{data.puesto || '—'}</div>
          </div>
          <div className="p-1.5 border-r border-slate-200">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase">TRABAJADORES EXPUESTOS</span>
            <div className="font-bold text-[0.74rem] text-slate-800 mt-0.5">
              V: {data.trabajadoresVarones || 0} / M: {data.trabajadoresMujeres || 0}
            </div>
          </div>
          <div className="p-1.5">
            <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase flex items-center gap-1">
              <User size={10} /> EVALUADOR / MATRÍCULA
            </span>
            <div className="font-bold text-[0.74rem] text-slate-800 mt-0.5">
              {resolvedProfName || 'Especialista HyS'} {resolvedProfLic ? `(${resolvedProfLic})` : ''}
            </div>
          </div>
        </div>

        <div className="p-1.5 bg-slate-50 text-[0.7rem]">
          <span className="text-[0.56rem] font-extrabold text-slate-500 uppercase block">
            DESCRIPCIÓN DE LA TAREA Y CICLO DE TRABAJO
          </span>
          <div className="m-0 mt-0.5 font-medium text-slate-700 leading-snug">
            <ReportContentRenderer content={data.descripcionTarea || 'Operaciones habituales del puesto evaluado.'} />
          </div>
        </div>
      </div>

      {/* II — Planilla 1: Identificación de Factores de Riesgo (9 Factores Oficiales A–I) */}
      <div className="ergo-section border border-slate-300 rounded-md mb-2.5 overflow-hidden print:overflow-visible">
        <div className="ergo-section-header bg-slate-100 border-b border-slate-300 px-2.5 py-1 flex justify-between items-center">
          <span className="font-black text-[0.68rem] text-slate-800 uppercase tracking-wide">
            II — PLANILLA 1: IDENTIFICACIÓN DE FACTORES DE RIESGO ERGONÓMICO (ANEXO I RES. SRT 886/15)
          </span>
          <span className="text-[0.62rem] font-extrabold text-slate-600">
            9 Factores Reglamentarios (A–I)
          </span>
        </div>
        <table className="w-full table-fixed text-left border-collapse text-[0.68rem] break-words">
          <thead>
            <tr className="bg-slate-200/80 text-slate-700 border-b border-slate-300 font-extrabold text-[0.6rem] uppercase">
              <th className="p-1 text-center w-11 border-r border-slate-300">N°</th>
              <th className="p-1 border-r border-slate-300 w-[30%]">Factor de Riesgo Ergonómico</th>
              <th className="p-1 border-r border-slate-300">Criterio Técnico Oficial SRT</th>
              <th className="p-1 text-center w-14 border-r border-slate-300">Presencia</th>
              <th className="p-1 text-center w-22">Planilla Derivada</th>
            </tr>
          </thead>
          <tbody>
            {OFFICIAL_PLANILLA1_FACTORS.map((factor, index) => {
              const isPresent = isPlanilla1FactorActive(p1Raw, factor.id);
              return (
                <tr
                  key={factor.id}
                  className={`border-b border-slate-200 ${isPresent ? 'bg-amber-50/70 font-semibold' : index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}
                >
                  <td className="p-1 text-center font-bold border-r border-slate-200 text-slate-700 whitespace-nowrap">
                    {factor.numero} ({factor.letra})
                  </td>
                  <td className="p-1 border-r border-slate-200 text-slate-900 leading-tight">
                    {factor.nombre}
                  </td>
                  <td className="p-1 border-r border-slate-200 text-slate-600 text-[0.63rem] leading-tight">
                    {factor.criterioSrt}
                  </td>
                  <td className="p-1 text-center border-r border-slate-200">
                    {isPresent ? (
                      <span className="inline-block text-emerald-800 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded text-[0.6rem] font-black">
                        Sí
                      </span>
                    ) : (
                      <span className="inline-block text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-[0.6rem] font-bold">
                        No
                      </span>
                    )}
                  </td>
                  <td className="p-1 text-center text-slate-700 font-mono text-[0.62rem]">
                    {isPresent ? (
                      <span className="font-extrabold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        {factor.planillaDerivada}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* III — Planilla 2.A: Levantamiento Manual de Cargas (Ecuación NIOSH) + Nota de Planillas Complementarias */}
      {(hasLifting || additionalPlanilla2Factors.length > 0) && (
        <div className="ergo-section-keep border border-slate-300 rounded-md mb-2.5 overflow-hidden">
          <div className="ergo-section-header bg-slate-100 border-b border-slate-300 px-2.5 py-1 flex justify-between items-center">
            <span className="font-black text-[0.68rem] text-slate-800 uppercase tracking-wide">
              III — PLANILLA 2: EVALUACIÓN ESPECÍFICA{hasLifting ? ' — 2.A LEVANTAMIENTO MANUAL DE CARGAS (NIOSH)' : ' DE FACTORES IDENTIFICADOS'}
            </span>
            {hasLifting && (
              <span
                style={{
                  background: nioshMetrics.nivelRiesgo.includes('Nivel 3')
                    ? '#dc2626'
                    : nioshMetrics.nivelRiesgo.includes('Nivel 2')
                    ? '#d97706'
                    : '#16a34a'
                }}
                className="text-white text-[0.6rem] font-black px-2 py-0.5 rounded"
              >
                {nioshMetrics.nivelRiesgo}
              </span>
            )}
          </div>
          <div className="p-2 bg-white space-y-1.5">
            {hasLifting && (
              <>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[0.55rem] font-extrabold text-slate-500 uppercase block">PESO REAL (M)</span>
                    <span className="text-sm font-black text-slate-900">{nioshMetrics.pesoCargaKg} kg</span>
                  </div>
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[0.55rem] font-extrabold text-slate-500 uppercase block">L.P.R. CALCULADO</span>
                    <span className="text-sm font-black text-blue-700">{nioshMetrics.lprKg} kg</span>
                  </div>
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[0.55rem] font-extrabold text-slate-500 uppercase block">ÍNDICE DE LEVANTAMIENTO</span>
                    <span
                      className={`text-sm font-black ${
                        nioshMetrics.indiceLevantamiento > 1.5
                          ? 'text-rose-600'
                          : nioshMetrics.indiceLevantamiento > 1.0
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      IL = {nioshMetrics.indiceLevantamiento}
                    </span>
                  </div>
                  <div className="p-1.5 bg-slate-50 border border-slate-200 rounded">
                    <span className="text-[0.55rem] font-extrabold text-slate-500 uppercase block">LÍMITE ADMISIBLE (SRT)</span>
                    <span className="text-sm font-black text-slate-700">IL ≤ 1.0 (Máx. 25 kg)</span>
                  </div>
                </div>

                {/* Factores de reducción NIOSH */}
                <div className="border border-slate-200 rounded p-1 bg-slate-50/70 text-[0.63rem] grid grid-cols-6 gap-1 text-center font-mono">
                  <div>
                    <span className="text-slate-500 font-sans block text-[0.55rem] font-bold">HM (Horiz.)</span>
                    <span className="font-bold text-slate-800">{nioshMetrics.multiplicadores.HM} ({nioshMetrics.distanciaHCm} cm)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block text-[0.55rem] font-bold">VM (Vert.)</span>
                    <span className="font-bold text-slate-800">{nioshMetrics.multiplicadores.VM} ({nioshMetrics.distanciaVCm} cm)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block text-[0.55rem] font-bold">DM (Despl.)</span>
                    <span className="font-bold text-slate-800">{nioshMetrics.multiplicadores.DM} ({nioshMetrics.desplazamientoDCm} cm)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block text-[0.55rem] font-bold">AM (Asimet.)</span>
                    <span className="font-bold text-slate-800">{nioshMetrics.multiplicadores.AM} ({nioshMetrics.anguloTorsionDeg}°)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block text-[0.55rem] font-bold">FM (Frec.)</span>
                    <span className="font-bold text-slate-800">{nioshMetrics.multiplicadores.FM} ({nioshMetrics.frecuenciaLiftsMin}/min)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block text-[0.55rem] font-bold">CM (Agarre)</span>
                    <span className="font-bold text-slate-800">{nioshMetrics.multiplicadores.CM} ({nioshMetrics.calidadAgarre})</span>
                  </div>
                </div>
                <div className="text-[0.58rem] text-slate-500 font-mono">
                  Criterio NIOSH: LPR = LC × HM × VM × DM × AM × FM × CM · Constante de carga LC = {lcValue} kg ({lcValue === 23 ? 'NIOSH 1991' : 'Res. MTESS 295/03 / ISO 11228-1'}).
                </div>
              </>
            )}

            {additionalPlanilla2Factors.length > 0 && (
              <div className="p-1.5 rounded bg-amber-50 border border-amber-200 text-[0.63rem] text-amber-950 leading-snug">
                <strong>Evaluaciones específicas complementarias requeridas (Planilla 2):</strong>{' '}
                {additionalPlanilla2Factors.map((f) => `${f.planillaDerivada} (${f.nombre})`).join(' · ')}.
                Quedan programadas para evaluación detallada complementaria y seguimiento en Planilla 3.
              </div>
            )}
          </div>
        </div>
      )}

      {/* IV — Planilla 3: Matriz de Medidas Preventivas y Correctivas */}
      <div className="ergo-section border border-slate-300 rounded-md mb-2.5 overflow-hidden print:overflow-visible">
        <div className="ergo-section-header bg-slate-100 border-b border-slate-300 px-2.5 py-1 flex justify-between items-center">
          <span className="font-black text-[0.68rem] text-slate-800 uppercase tracking-wide">
            IV — PLANILLA 3: MATRIZ DE MEDIDAS PREVENTIVAS Y CORRECTIVAS (RES. SRT 886/15)
          </span>
          <span className="text-[0.62rem] font-bold text-slate-500">
            Jerarquía de Controles
          </span>
        </div>
        <table className="w-full table-fixed text-left border-collapse text-[0.66rem] break-words">
          <thead>
            <tr className="bg-slate-200/80 text-slate-700 border-b border-slate-300 font-extrabold text-[0.6rem] uppercase">
              <th className="p-1 border-r border-slate-300 w-[22%]">Factor de Riesgo</th>
              <th className="p-1 border-r border-slate-300">Medida de Intervención Propuesta</th>
              <th className="p-1 border-r border-slate-300 text-center w-24">Tipo</th>
              <th className="p-1 border-r border-slate-300 text-center w-16">Plazo</th>
              <th className="p-1 text-center w-24">Responsable</th>
            </tr>
          </thead>
          <tbody>
            {resolvedMeasures.length > 0 ? (
              resolvedMeasures.map((med: any, i: number) => (
                <tr key={med.id || i} className={`border-b border-slate-200 ${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                  <td className="p-1 font-bold border-r border-slate-200 text-slate-800 leading-tight">{med.factorRiesgo}</td>
                  <td className="p-1 border-r border-slate-200 text-slate-700 leading-tight">{med.medidaPropuesta}</td>
                  <td className="p-1 border-r border-slate-200 text-center">
                    <span className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded text-[0.58rem] font-bold">
                      {med.tipoMedida}
                    </span>
                  </td>
                  <td className="p-1 border-r border-slate-200 text-center font-bold text-slate-600">{med.plazo}</td>
                  <td className="p-1 text-center text-slate-700 leading-tight">{med.responsable}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="p-1.5 text-center text-emerald-700 font-bold">
                  Sin factores de riesgo activos en Planilla 1. Mantener seguimiento anual y capacitación preventiva periódica.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* V — Conclusiones y Dictamen Técnico */}
      <div className="ergo-section border border-slate-300 rounded-md mb-2.5 overflow-hidden print:overflow-visible">
        <div className="ergo-section-header bg-slate-100 border-b border-slate-300 px-2.5 py-1 flex justify-between items-center">
          <span className="font-black text-[0.68rem] text-slate-800 uppercase tracking-wide">
            V — CONCLUSIONES Y RECOMENDACIONES TÉCNICAS (DICTAMEN PROFESIONAL)
          </span>
          <span className="text-[0.62rem] font-bold text-slate-500">
            Validez Anual
          </span>
        </div>
        <div className="p-2 bg-slate-50/60 text-[0.72rem] text-slate-800 font-medium leading-snug">
          <ReportContentRenderer
            content={
              data.conclusiones ||
              data.recomendaciones ||
              fullEval.conclusionesAutomaticas.join('\n\n')
            }
          />
        </div>
      </div>

      {/* Firmas Oficiales + Pie Legal Específico (agrupados para cerrar limpio en 2 hojas sin página 3 huérfana) */}
      <div className="ergo-section-keep">
        <PdfSignatures
          compact={true}
          hideFooter={true}
          hideQr={true}
          data={{
            ...data,
            showSignatures,
            professionalSignature: resolvedSig,
            professionalStamp: resolvedStamp,
            professionalName: resolvedProfName || 'Profesional H&S',
            professionalLicense: resolvedProfLic
          }}
          box1={
            showSignatures.operator
              ? {
                  title: 'OPERADOR / TRABAJADOR',
                  subtitle: 'Toma de Conocimiento',
                  signatureUrl: data.operatorSignature || null,
                  isProfessional: false
                }
              : null
          }
          box2={
            showSignatures.professional
              ? {
                  title: String(resolvedProfTitle).toUpperCase(),
                  subtitle: (resolvedProfName || 'Profesional H&S').toUpperCase(),
                  signatureUrl: resolvedSig,
                  stampUrl: resolvedStamp,
                  isProfessional: true,
                  license: resolvedProfLic || undefined
                }
              : null
          }
          box3={
            showSignatures.supervisor
              ? {
                  title: 'SUPERVISOR / EMPLEADOR',
                  subtitle: 'Firma Autorizada',
                  signatureUrl: data.supervisorSignature || null,
                  isProfessional: false
                }
              : null
          }
        />

        <PdfBrandingFooter
          legalVariant="ergonomics"
          compact={true}
          documentId={`ERG-${String(data.id || Date.now()).slice(-6)}`}
          timestamp={formattedDate}
        />
      </div>
    </div>
  );
}
