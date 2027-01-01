import React, { useRef } from 'react';
import DualPdfHeader from './DualPdfHeader';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import ReportContentRenderer from './reports/ReportContentRenderer';
import { evaluateFullFireLoadProtocol } from '../utils/srtProtocols';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import {
  buildFireLoadConditionsSummary,
  formatExtinguisherPotential,
  getRecommendedExtinguishingAgent,
  type ExtinguisherCoverageResult,
} from '../utils/fireLoadHelpers';
import type { FireLoadAssessmentProtocol } from '../types/fireload';

function formatFireDateAr(raw?: string | null): string {
  if (!raw) return new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const s = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
  return s;
}

export default function FireLoadPdfGenerator({ data, customId = "pdf-content" }: { data: any; customId?: string }): React.ReactElement | null {
  const componentRef = useRef<HTMLDivElement>(null);

  if (!data) return null;

  const report: Partial<FireLoadAssessmentProtocol> & Record<string, any> = data;

  const cleanVal = (v: unknown, blocked: string[] = []): string => {
    const s = String(v || '').trim();
    if (!s) return '';
    if (blocked.includes(s.toLowerCase())) return '';
    return s;
  };

  const cuit = cleanVal(report.cuit || report.empresaCuit, ['no informado']) || '—';
  const razonSocial = cleanVal(report.razonSocial || report.empresa || report.companyName, ['empresa no especificada']) || '____________________________';
  const rawDireccion = cleanVal(report.direccion || report.obra, ['domicilio legal']);
  const rawLocalidad = cleanVal(report.localidad, ['buenos aires']);
  const ubicacionDisplay = rawDireccion
    ? rawLocalidad
      ? `${rawDireccion} (${rawLocalidad})`
      : rawDireccion
    : rawLocalidad || '—';
  const art = cleanVal(report.art, ['asociart art']) || '—';
  const sector = report.sector || 'Sector de Incendio Principal';
  const superficie = Number(report.superficie) || 100;
  const riesgo = (report.riesgo || report.metricas?.clasificacionRiesgo || 'R4') as any;
  const ventilacion = (report.ventilacion || report.metricas?.ventilacion || 'natural') as any;
  const actividad = report.actividadResumen || report.descripcionActividad || report.actividadGrupo || 'Actividad Comercial / Industrial';

  const materiales = report.materiales || [];

  // Evaluación normativa robusta
  const computed = evaluateFullFireLoadProtocol({
    superficie,
    riesgo,
    ventilacion,
    materiales
  });

  const metrics = report.metricas || report.results || {};
  const qf = Number(metrics.cargaFuegoKgM2 ?? metrics.cargaDeFuego ?? metrics.cargaFuego ?? computed.cargaFuegoKgM2) || 0;
  const rawMaderaEq = metrics.maderaEquivalenteKg ?? metrics.maderaEquivalente;
  const maderaEq =
    rawMaderaEq !== undefined && rawMaderaEq !== null && rawMaderaEq !== '' && !Number.isNaN(Number(rawMaderaEq))
      ? Number(rawMaderaEq)
      : Number(computed.maderaEquivalenteKg) || 0;
  const totalKcal = Number(metrics.cargaTermicaTotalKcal ?? metrics.cargaTermicaTotal ?? computed.cargaTermicaTotalKcal) || 0;
  const totalMcal = Number(metrics.cargaTermicaTotalMcal ?? computed.cargaTermicaTotalMcal) || 0;
  const totalMJ = Number(metrics.cargaTermicaTotalMJ ?? computed.cargaTermicaTotalMJ) || 0;
  const rf = metrics.resistenciaFuegoRequerida ?? metrics.rfRequerida ?? metrics.resistenciaRequerida ?? computed.resistenciaFuegoRequerida;
  const minExtintores = Number(metrics.minExtintores ?? metrics.cantidadMatafuegos ?? metrics.minMatafuegos ?? computed.minExtintores) || 2;
  const potNominalRaw = metrics.potencialExtintorNominal ?? metrics.potencialExtintor ?? computed.potencialExtintorNominal;
  const potNominal = formatExtinguisherPotential(potNominalRaw);
  const recommendedAgent = getRecommendedExtinguishingAgent(riesgo, materiales);
  const reqHidrantes = metrics.requiereRedHidrantes ?? computed.requiereRedHidrantes;
  const reqSprinklers = metrics.requiereRociadoresAutomaticos ?? computed.requiereRociadoresAutomaticos;
  const maxDistance = computed.distanciaMaximaRecorridoMetros;

  const totalPesoKg = materiales.reduce((acc: number, m: any) => acc + (Number(m.peso) || 0), 0);
  const poderMedioPonderado = totalPesoKg > 0 ? Math.round(totalKcal / totalPesoKg) : 0;
  const coverage: ExtinguisherCoverageResult | null = report.extinguisherCoverage || null;
  const conditionsSummary = buildFireLoadConditionsSummary(
    {
      resistenciaFuegoRequerida: rf,
      minExtintores,
      potencialExtintorNominal: potNominal,
      distanciaMaximaRecorridoMetros: maxDistance,
      requiereRedHidrantes: reqHidrantes,
      requiereRociadoresAutomaticos: reqSprinklers,
    },
    riesgo
  );

  // Conectar perfil profesional real desde localStorage para evitar placeholders
  const savedPro = getSavedProfessionalData();
  const rawProfName = cleanVal(report.professionalName || report.fullName, ['profesional actuante', 'profesional']);
  const rawProfLic = cleanVal(report.professionalLicense || report.matricula, ['matrícula profesional h&s', 'matrícula profesional']);
  const profName = rawProfName || savedPro.name || 'Profesional de Higiene y Seguridad';
  const profLicense = rawProfLic || savedPro.license || '';
  const profSig = report.professionalSignature || savedPro.signature || null;
  const profStamp = report.professionalStamp || savedPro.stamp || null;
  const profTitle = (report.professionalTitle || savedPro.profession || 'PROFESIONAL DE HIGIENE Y SEGURIDAD').toUpperCase();
  const formattedDate = formatFireDateAr(report.fecha);
  const extCountLabel = `${minExtintores.toLocaleString('es-AR')} ${minExtintores === 1 ? 'extintor' : 'extintores'}`;

  const getRiesgoDescription = (r: string) => {
    switch (r) {
      case 'R1': return 'R1 — Explosivo';
      case 'R2': return 'R2 — Inflamable';
      case 'R3': return 'R3 — Muy Combustible';
      case 'R4': return 'R4 — Combustible (Actividades industriales y depósitos generales)';
      case 'R5': return 'R5 — Poco Combustible';
      default: return r;
    }
  };

  const tablaNormativa = ventilacion === 'natural' ? 'Tabla 2.2.1' : 'Tabla 2.2.2';

  return (
    <div className="w-[100%] flex justify-center bg-slate-100 p-2 sm:p-6 print:p-0 print:bg-white">
      <div
        id={customId}
        className="pdf-container print-area fireload-pdf-root w-[100%] max-w-[210mm] p-[10mm_12mm] bg-[#ffffff] text-[#0f172a] shadow-2xl print:shadow-none rounded-none sm:rounded-xl box-border m-[0_auto] font-sans"
        ref={componentRef}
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
            #${customId}.fireload-pdf-root,
            #${customId}.fireload-pdf-root * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
              box-sizing: border-box !important;
            }
            .no-print { display: none !important; }
            #${customId}.pdf-container.print-area.fireload-pdf-root {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 10mm 12mm !important;
              width: 100% !important;
              max-width: none !important;
              border-radius: 0 !important;
              min-height: auto !important;
              height: auto !important;
              box-sizing: border-box !important;
            }
          `}
        </style>

        {/* Encabezado Oficial Institucional Dec. 351/79 Anexo VII con Doble Membrete */}
        <DualPdfHeader
          title="MEMORIA DE CARGA DE FUEGO Y POTENCIAL EXTINTOR"
          subtitle="Determinación de madera equivalente, resistencia al fuego estructural (F) y dotación de protección contra incendios · IRAM 3517-2"
          normBadge="Decreto PEN N° 351/79 Anexo VII"
          normBadgeColor="red"
          documentId={report.id ? String(report.id).slice(-8) : undefined}
          establishmentName={razonSocial !== '____________________________' ? razonSocial : undefined}
          establishmentCuit={cuit !== '—' ? cuit : undefined}
          establishmentAddress={rawDireccion || undefined}
          date={formattedDate}
        />

        {/* 1. Datos del Establecimiento y Sector de Incendio */}
        <div className="mb-3">
          <div className="bg-slate-900 text-white px-3 py-1 text-[8.2pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span>1. IDENTIFICACIÓN DE LA EMPRESA Y SECTOR DE ESTUDIO</span>
            <span className="text-[7.2pt] text-slate-300 font-normal">
              Fecha: {formattedDate}
            </span>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[8pt]">
            <tbody>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold w-[20%] border border-slate-300">Razón Social:</td>
                <td className="p-1.5 font-black text-slate-900 w-[40%] border border-slate-300">{razonSocial}</td>
                <td className="bg-slate-100 p-1.5 font-bold w-[15%] border border-slate-300">C.U.I.T. N°:</td>
                <td className="p-1.5 font-black text-slate-900 border border-slate-300">{cuit}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Ubicación / Planta:</td>
                <td className="p-1.5 border border-slate-300">{ubicacionDisplay}</td>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">A.R.T.:</td>
                <td className="p-1.5 border border-slate-300">{art}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Sector de Incendio:</td>
                <td className="p-1.5 font-black text-blue-900 border border-slate-300">{sector}</td>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Superficie (S):</td>
                <td className="p-1.5 font-black text-slate-900 border border-slate-300">{superficie.toLocaleString('es-AR')} m²</td>
              </tr>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Actividad / Destino:</td>
                <td className="p-1.5 border border-slate-300 font-semibold text-slate-800" colSpan={3}>
                  <ReportContentRenderer content={actividad} />
                </td>
              </tr>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Riesgo y Ventilación:</td>
                <td className="p-1.5 border border-slate-300" colSpan={3}>
                  <strong className="text-orange-800">{getRiesgoDescription(riesgo)}</strong> • 
                  <span className="font-semibold text-slate-700 ml-1">
                    Ventilación: {ventilacion === 'natural' ? 'Ventilado naturalmente (aberturas al exterior ≥ 1/30 de S)' : 'Sin ventilación natural adecuada / Subsuelo'}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. Inventario de Materiales Combustibles */}
        <div className="mb-3">
          <div className="bg-slate-800 text-white px-3 py-1 text-[8.2pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span>2. INVENTARIO DE MATERIALES COMBUSTIBLES PONDERADOS</span>
            <span className="text-[7.2pt] text-slate-300 font-normal">Poder Calorífico Patrón Madera: 4.400 kcal/kg (18,41 MJ/kg)</span>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[8pt]">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300 text-center">
                <th className="p-1.5 text-left w-[40%] border-r border-slate-300">Material Combustible</th>
                <th className="p-1.5 w-[20%] border-r border-slate-300">Masa / Peso (kg)</th>
                <th className="p-1.5 w-[20%] border-r border-slate-300">Poder Cal. (kcal/kg)</th>
                <th className="p-1.5 w-[20%]">Calor Total (kcal)</th>
              </tr>
            </thead>
            <tbody>
              {materiales.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-3 text-center text-slate-400 italic">No se registraron materiales en el sector.</td>
                </tr>
              ) : (
                materiales.map((m: any, idx: number) => {
                  const p = Number(m.peso) || 0;
                  const c = Number(m.poderCalorifico) || 0;
                  const subtotal = p * c;
                  return (
                    <tr key={idx} className="border-b border-slate-200">
                      <td className="p-1.5 font-bold text-slate-800 border-r border-slate-300">{m.nombre}</td>
                      <td className="p-1.5 text-center font-mono border-r border-slate-300">{p.toLocaleString('es-AR')} kg</td>
                      <td className="p-1.5 text-center font-mono text-slate-600 border-r border-slate-300">{c.toLocaleString('es-AR')}</td>
                      <td className="p-1.5 text-right font-black text-slate-900 pr-3">{subtotal.toLocaleString('es-AR')}</td>
                    </tr>
                  );
                })
              )}
              <tr className="bg-slate-50 font-black text-slate-900 border-t-2 border-slate-400">
                <td className="p-1.5 border-r border-slate-300">TOTALES / PONDERADO:</td>
                <td className="p-1.5 text-center border-r border-slate-300 font-mono">
                  {totalPesoKg.toLocaleString('es-AR')} kg
                </td>
                <td className="p-1.5 text-center border-r border-slate-300 font-mono text-slate-700">
                  {poderMedioPonderado > 0 ? `${poderMedioPonderado.toLocaleString('es-AR')} kcal/kg` : '—'}
                </td>
                <td className="p-1.5 text-right pr-3 font-mono text-blue-900">
                  {Math.round(totalKcal).toLocaleString('es-AR')} kcal
                </td>
              </tr>
              <tr className="bg-slate-100/70 text-[7pt] text-slate-600 font-semibold border-t border-slate-300">
                <td colSpan={2} className="p-1 pl-2 border-r border-slate-300">
                  Energía Térmica Total Ponderada del Sector:
                </td>
                <td colSpan={2} className="p-1 pr-3 text-right font-mono font-bold text-slate-800">
                  {totalMcal.toLocaleString('es-AR')} Mcal &nbsp;•&nbsp; {totalMJ.toLocaleString('es-AR')} MJ
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 3. Resultados del Cálculo Normativo Qf y Resistencia Estructural (F) */}
        <div className="mb-3">
          <div className="bg-slate-800 text-white px-3 py-1 text-[8.2pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span>3. RESULTADOS DE CARGA DE FUEGO Y RESISTENCIA AL FUEGO (DEC. 351/79)</span>
            <span className="text-[7.2pt] text-slate-300 font-normal">{tablaNormativa} Anexo VII</span>
          </div>
          <div className="border border-t-0 border-slate-300 p-2.5 bg-white">
            <div className="grid grid-cols-4 gap-2 text-center mb-2">
              <div className="p-2 bg-blue-50 border border-blue-200 rounded">
                <div className="text-[7pt] text-blue-900 font-bold uppercase">Carga de Fuego (Qf)</div>
                <div className="text-[16pt] font-black text-blue-700 leading-tight">{qf.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                <div className="text-[6.5pt] text-slate-600 font-bold">kg Madera / m²</div>
              </div>
              <div className="p-2 bg-slate-50 border border-slate-300 rounded">
                <div className="text-[7pt] text-slate-700 font-bold uppercase">Madera Equivalente</div>
                <div style={{ color: '#0f172a' }} className="text-[16pt] font-black leading-tight">
                  {Math.round(maderaEq).toLocaleString('es-AR')} kg
                </div>
                <div className="text-[6.5pt] text-slate-500 font-medium">madera patrón</div>
              </div>
              <div className="p-2 bg-orange-50 border border-orange-200 rounded">
                <div className="text-[7pt] text-orange-900 font-bold uppercase">Riesgo Dominante</div>
                <div className="text-[16pt] font-black text-orange-600 leading-tight">{riesgo}</div>
                <div className="text-[6.5pt] text-slate-500 font-medium">{getRiesgoDescription(riesgo).split('—')[1] || riesgo}</div>
              </div>
              <div className="p-2 bg-rose-50 border border-rose-200 rounded">
                <div className="text-[7pt] text-rose-900 font-bold uppercase">Resistencia Estructural</div>
                <div className="text-[16pt] font-black text-rose-700 leading-tight">{rf}</div>
                <div className="text-[6.5pt] text-slate-600 font-bold">Minutos de retardo (F)</div>
              </div>
            </div>
            <div className="text-[7.3pt] text-slate-600 bg-slate-50 p-2 rounded border border-dashed border-slate-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1">
              <span>
                <strong>Fórmula Aplicada:</strong> Qf = ∑(Pi · Ki) / (S × 4.400) = {Math.round(totalKcal).toLocaleString('es-AR')} kcal / ({superficie.toLocaleString('es-AR')} m² × 4.400) = {Math.round(totalKcal).toLocaleString('es-AR')} / {(superficie * 4400).toLocaleString('es-AR')} = <strong>{qf.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg/m²</strong>
              </span>
              <span className="font-bold text-slate-900 whitespace-nowrap">
                {ventilacion === 'natural' ? 'Ventilación Natural' : 'Sin Ventilación Natural / Mecánica'} → {tablaNormativa} ({rf})
              </span>
            </div>
          </div>
        </div>

        {/* 4. Dotación de Extintores y Condiciones Específicas de Extinción */}
        <div className="mb-3">
          <div className="bg-slate-800 text-white px-3 py-1 text-[8.2pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span>4. PROTECCIÓN ACTIVA, EXTINTORES Y CONDICIONES ESPECÍFICAS</span>
            <span className="text-[7.2pt] text-cyan-200">Art. 176 Cap. 18 · IRAM 3517-2</span>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[8pt]">
            <tbody>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold w-[25%] border border-slate-300">Dotación Mínima Extintores:</td>
                <td className="p-1.5 font-black text-emerald-700 border border-slate-300">
                  {extCountLabel} <span className="font-normal text-slate-600">(1 cada 200 m² de superficie, mín. 2)</span>
                </td>
                <td className="bg-slate-100 p-1.5 font-bold w-[20%] border border-slate-300">Potencial Certificado:</td>
                <td className="p-1.5 font-black text-purple-900 border border-slate-300">{potNominal}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Distancia Máx. de Traslado:</td>
                <td className="p-1.5 border border-slate-300 font-semibold text-slate-800">
                  {maxDistance} metros ({maxDistance === 15 ? 'Clase B / Líquidos inflamables' : 'Clase A / Sólidos ordinarios'})
                </td>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Tipo de Agente Recomendado:</td>
                <td className="p-1.5 font-bold text-slate-800 border border-slate-300">{recommendedAgent}</td>
              </tr>
              <tr>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Servicio de Agua (E1 / E4):</td>
                <td className="p-1.5 border border-slate-300">
                  {reqHidrantes ? (
                    <span className="text-rose-700 font-black">EXIGIDA (Anexo VII — Red de Hidrantes)</span>
                  ) : (
                    <span className="text-emerald-700 font-bold">✓ No exigida por superficie/riesgo</span>
                  )}
                </td>
                <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Rociadores Automáticos:</td>
                <td className="p-1.5 border border-slate-300">
                  {reqSprinklers ? (
                    <span className="text-rose-700 font-black">EXIGIDA (Anexo VII / NFPA 13)</span>
                  ) : (
                    <span className="text-emerald-700 font-bold">✓ No exigida reglamentariamente</span>
                  )}
                </td>
              </tr>
              {coverage && coverage.status !== 'sin_inventario' && (
                <tr>
                  <td className="bg-slate-100 p-1.5 font-bold border border-slate-300">Cruce Dotación Real:</td>
                  <td colSpan={3} className="p-1.5 border border-slate-300">
                    <span className={coverage.cumple ? 'text-emerald-700 font-black' : 'text-rose-700 font-black'}>
                      {coverage.cumple
                        ? `✓ CUMPLE (${coverage.operativos.toLocaleString('es-AR')} operativos vigentes / ${coverage.exigidos.toLocaleString('es-AR')} exigidos)`
                        : coverage.deficit > 0
                          ? `DÉFICIT DE ${coverage.deficit.toLocaleString('es-AR')} ${coverage.deficit === 1 ? 'EXTINTOR' : 'EXTINTORES'} (Instalados vigentes: ${coverage.operativos.toLocaleString('es-AR')} / Exigidos: ${coverage.exigidos.toLocaleString('es-AR')}${coverage.vencidos > 0 ? ` · ${coverage.vencidos.toLocaleString('es-AR')} ${coverage.vencidos === 1 ? 'vencido' : 'vencidos'}` : ''})`
                          : `REVISAR VENCIMIENTOS (${coverage.operativos.toLocaleString('es-AR')} vigentes · ${coverage.vencidos.toLocaleString('es-AR')} ${coverage.vencidos === 1 ? 'vencido' : 'vencidos'} o fuera de servicio)`}
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Cuadro compacto de Condiciones S / C / E */}
          <div className="mt-1.5 border border-slate-300 rounded overflow-hidden">
            <div className="bg-slate-100 px-2 py-1 text-[7pt] font-black uppercase text-slate-700 border-b border-slate-300">
              Resumen de Condiciones de Situación (S), Construcción (C) y Extinción (E) — Dec. 351/79 Anexo VII
            </div>
            <div className="divide-y divide-slate-200 text-[7pt]">
              {conditionsSummary.map((cond, idx) => (
                <div key={idx} className="px-2 py-1 flex items-start gap-2 bg-white">
                  <span className={`font-black uppercase whitespace-nowrap min-w-[140px] ${cond.obligatoria ? 'text-slate-900' : 'text-slate-500'}`}>
                    {cond.categoria} • {cond.codigo}:
                  </span>
                  <span className="text-slate-700">{cond.requisito}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Memoria Técnica y Conclusiones */}
        <div className="mb-3">
          <div className="bg-slate-800 text-white px-3 py-1 text-[8.2pt] font-black uppercase tracking-wide rounded-t flex items-center justify-between">
            <span>5. MEMORIA TÉCNICA Y RECOMENDACIONES DE INGENIERÍA</span>
            <span className="text-[7.2pt] text-slate-300">Validez Legal</span>
          </div>
          <div className="border border-t-0 border-slate-300 p-2.5 text-[7.4pt] text-slate-800 leading-relaxed bg-slate-50/50 space-y-1.5">
            <ul className="m-0 pl-4 space-y-1 list-disc">
              <li>
                <strong>Carga de Fuego Ponderada:</strong> El sector presenta una carga de fuego de <strong>{qf.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg/m²</strong> de madera equivalente (total: {Math.round(maderaEq).toLocaleString('es-AR')} kg de madera patrón). Los muros perimetrales y elementos portantes deben garantizar una resistencia al fuego no inferior a <strong>{rf}</strong> según la {tablaNormativa} del Anexo VII del Decreto 351/79.
              </li>
              <li>
                <strong>Dotación y Potencial Extintor:</strong> Se requiere dotar el sector con un mínimo de <strong>{extCountLabel}</strong> manuales ({recommendedAgent}) con sello IRAM y potencial extintor mínimo certificado de <strong>{potNominal}</strong> (Dec. 351/79 Art. 176, Cuadros 1 y 2 / IRAM 3517-2), distribuidos a distancias no superiores a <strong>{maxDistance} metros</strong> de recorrido.
              </li>
              <li>
                <strong>Señalización y Montaje:</strong> Los equipos deben colocarse a una altura reglamentaria entre 1,20 m y 1,50 m respecto del suelo, en lugares visibles, de fácil acceso y señalizados con balizas normalizadas según norma IRAM 10005-2.
              </li>
              {reqHidrantes && (
                <li className="text-rose-900 font-bold">
                  <strong>Instalación Fija contra Incendio (Condición E1 / E4):</strong> El predio debe contar con servicio de agua contra incendios (red húmeda presurizada de hidrantes con reserva exclusiva y sistema motobomba conforme Anexo VII).
                </li>
              )}
              {reqSprinklers && (
                <li className="text-purple-900 font-bold">
                  <strong>Protección por Rociadores Automáticos (Anexo VII / NFPA 13):</strong> Por densidad de carga de fuego y superficie, se exige sistema automático de rociadores de agua (Sprinklers) bajo normas IRAM / NFPA 13.
                </li>
              )}
            </ul>

            {report.conclusion && (
              <div className="mt-2 pt-2 border-t border-slate-200">
                <div className="font-bold text-slate-900 uppercase text-[7pt] mb-1">
                  Observaciones y Conclusiones del Profesional Actuante:
                </div>
                <div className="text-slate-700 bg-white p-2 rounded border border-slate-200 leading-relaxed font-sans">
                  <ReportContentRenderer content={report.conclusion} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 6. Firmas Profesionales + Aviso Legal (sin QR ni emisión duplicados) */}
        <div className="avoid-break mt-3" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={{
              ...report,
              professionalName: profName,
              professionalLicense: profLicense,
              professionalSignature: profSig,
              professionalStamp: profStamp,
              professionalTitle: profTitle
            }}
            box1={report.showSignatures?.operator !== false ? {
              title: 'RESPONSABLE TÉCNICO DEL SECTOR',
              subtitle: 'Recepción del Estudio Técnico',
              signatureUrl: report.operatorSignature || null,
              isProfessional: false
            } : null}
            box2={report.showSignatures?.professional !== false ? {
              title: profTitle,
              subtitle: String(profName).toUpperCase(),
              signatureUrl: profSig,
              stampUrl: profStamp,
              isProfessional: true,
              license: profLicense || null
            } : null}
            box3={report.showSignatures?.supervisor !== false ? {
              title: 'DIRECCIÓN DE LA EMPRESA',
              subtitle: 'Conformidad y Plan de Adecuación',
              signatureUrl: report.supervisorSignature || report.signature || null,
              isProfessional: false
            } : null}
          />

          <PdfBrandingFooter
            legalVariant="fire-load"
            compact={true}
            documentId={`CF-${String(report.id || Date.now()).slice(-6)}`}
            timestamp={formattedDate}
          />
        </div>
      </div>
    </div>
  );
}