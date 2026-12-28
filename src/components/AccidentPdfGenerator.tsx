import React from 'react';
import { printElementAsDocument } from '../utils/pdfHelper';
import { ArrowLeft, Printer, MapPin, Calendar, Clock, TriangleAlert, User, FileText, Building2, Search, CheckCircle, AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import { calculateSiniestralityRates, OFFICIAL_ACCIDENT_REGULATORY_CRITERIA } from '../utils/srtProtocols';
import ReportContentRenderer from './reports/ReportContentRenderer';

export default function AccidentPdfGenerator({ report, onBack, isHeadless = false, customId }: { report: any; onBack?: any; isHeadless?: boolean; customId?: string; }): React.ReactElement | null {

  const getSeverityStyle = (sev: any) => {
    if (sev === 'Leve') return { color: '#166534', bg: '#f0fdf4', border: '#86efac', borderTop: '#16a34a', label: 'LEVE — Sin Baja' };
    if (sev === 'Moderado') return { color: '#92400e', bg: '#fffbeb', border: '#fde68a', borderTop: '#d97706', label: 'MODERADO — Con Baja' };
    if (sev === 'Grave') return { color: '#991b1b', bg: '#fef2f2', border: '#fca5a5', borderTop: '#dc2626', label: 'GRAVE — Denuncia ART / SRT' };
    if (sev === 'Mortal') return { color: '#7f1d1d', bg: '#fee2e2', border: '#f87171', borderTop: '#991b1b', label: 'MORTAL — Denuncia ART / SRT' };
    return { color: '#334155', bg: '#f8fafc', border: '#cbd5e1', borderTop: '#475569', label: sev || 'Siniestro Laboral' };
  };

  const tipoLabel =
    report?.tipoAccidente === 'in_itinere'
      ? 'Accidente In Itinere (Trayecto)'
      : report?.tipoAccidente === 'incidente_sin_lesion'
        ? 'Incidente sin Lesión / Cuasi-accidente'
        : 'Accidente de Trabajo (En Ocasión)';

  const ishikawaEntries = report?.ishikawa
    ? [
        { key: 'manpower', label: 'Mano de Obra', items: report.ishikawa.manpower || [] },
        { key: 'methodology', label: 'Método / Procedimiento', items: report.ishikawa.methodology || [] },
        { key: 'machinery', label: 'Maquinaria / Equipos', items: report.ishikawa.machinery || [] },
        { key: 'materials', label: 'Materiales', items: report.ishikawa.materials || [] },
        { key: 'measurement', label: 'Medición / Control', items: report.ishikawa.measurement || [] },
        { key: 'environment', label: 'Medio Ambiente', items: report.ishikawa.environment || [] }
      ].filter((g) => Array.isArray(g.items) && g.items.length > 0)
    : [];

  const cleanPorques = (report?.porques || []).filter((p: any) => typeof p === 'string' && p.trim());
  const systemicRootCause = (report?.causaRaizFinal && String(report.causaRaizFinal).trim())
    || (cleanPorques.length > 0 ? cleanPorques[cleanPorques.length - 1] : '');

  const sev = getSeverityStyle(report?.gravedad);

  // Cálculo riguroso de Índices de Siniestralidad (Res. SRT 503/14)
  const isBaja = report?.gravedad !== 'Leve' || (Number(report?.diasIltEstimados) > 0);
  const accidentsCount = isBaja ? 1 : 0;
  const lostDays = Number(report?.diasIltEstimados) || 0;
  const hht = Number(report?.hhtTotal) || 100000;
  const dotacion = Number(report?.dotacionExpuesta) || 25;
  const siniestrality = calculateSiniestralityRates(accidentsCount, lostDays, hht, dotacion);

  // Obtener firma y datos profesionales desde report o localStorage
  let actSignature: string | null = report?.professionalSignature || null;
  let actStamp: string | null = report?.professionalStamp || null;
  let actName: string | null = report?.professionalName || null;
  let actLic: string | null = report?.professionalLicense || null;

  try {
    if (!actSignature || !actStamp) {
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        actSignature = actSignature || parsed.signature || null;
        actStamp = actStamp || parsed.stamp || null;
      } else if (legacySig) {
        actSignature = actSignature || legacySig;
      }
    }
    if (!actName || !actLic) {
      const lsPersonal = localStorage.getItem('personalData');
      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        actName = actName || pd.fullName || pd.name || null;
        actLic = actLic || pd.matricula || pd.license || null;
      }
    }
  } catch (e) {}

  return (
    <div className={`w-full ${isHeadless ? 'block p-0 m-0' : 'container flex flex-col pb-4'}`}>
      {!isHeadless && (
        <div className="no-print flex items-center justify-between mb-4 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              style={{ boxShadow: 'none', margin: 0 }}
              className="p-2 bg-[var(--color-surface)] border border-[var(--color-border)] cursor-pointer rounded-md text-[var(--color-text)] hover:border-[#F59E0B] transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
            <h1 className="m-0 text-lg font-bold text-[var(--color-text)]">Informe de Investigación de Accidente</h1>
          </div>
          <button
            type="button"
            onClick={() => void printElementAsDocument(customId || 'pdf-content', 'Informe de Investigación de Accidente', false)}
            style={{ boxShadow: 'none', margin: 0 }}
            className="inline-flex items-center gap-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-xs py-2.5 px-4 rounded-md cursor-pointer transition-colors"
          >
            <Printer size={15} /> Imprimir / PDF
          </button>
        </div>
      )}

      <div className={isHeadless ? 'block p-0 m-0' : 'flex justify-center'}>
        <div
          id={customId || "pdf-content"}
          className="pdf-container print-area w-full max-w-[210mm] bg-white text-slate-900 p-[6mm_8mm] shadow-xl rounded-md border border-slate-200 box-border text-[8pt] font-sans"
          style={{
            margin: '0 auto',
            boxSizing: 'border-box'
          }}
        >
          <style type="text/css" media="print">{`
            @page { size: A4 portrait; margin: 5mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: Helvetica, Arial, sans-serif; background: white !important; color: #0f172a !important; margin: 0 !important; padding: 0 !important; }
            .no-print, nav, header, aside, .sidebar, .module-form-toolbar, .module-action-bar, .module-wizard-footer { display: none !important; }
            .avoid-break { break-inside: avoid !important; page-break-inside: avoid !important; }
            #pdf-content, .print-area {
              display: block !important;
              position: absolute !important;
              top: 0 !important;
              left: 0 !important;
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              box-shadow: none !important;
              border: none !important;
              opacity: 1 !important;
              visibility: visible !important;
              z-index: 999999 !important;
            }
          `}</style>

          {/* Encabezado Institucional Industrial Técnico */}
          <div
            className="avoid-break rounded-md overflow-hidden mb-2.5 border border-slate-300"
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          >
            <div
              style={{ backgroundColor: '#0f172a', borderBottom: '3px solid #f59e0b' }}
              className="p-3 flex justify-between items-center flex-row gap-3 text-white"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#f59e0b' }}
                  className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                >
                  <AlertTriangle size={18} />
                </div>
                <div className="min-w-0">
                  <span style={{ color: '#f59e0b' }} className="text-[0.55rem] font-mono font-bold uppercase tracking-widest block">
                    SISTEMA DE GESTIÓN DE HIGIENE Y SEGURIDAD — LEY N° 19.587
                  </span>
                  <h1 className="m-0 text-xs font-black uppercase tracking-tight leading-tight text-white">
                    INFORME DE INVESTIGACIÓN DE ACCIDENTES E INCIDENTES LABORALES
                  </h1>
                  <span className="text-[0.56rem] text-slate-300 font-semibold block mt-0.5">
                    Ley N° 24.557 (L.R.T.) · Res. S.R.T. 475/06 · Res. S.R.T. 905/15 · Res. S.R.T. 503/14 · Árbol de Causas
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <div className="bg-white rounded px-1.5 py-0.5">
                  <CompanyLogo style={{ maxHeight: '26px', maxWidth: '90px', objectFit: 'contain' }} />
                </div>
                <span className="px-2 py-0.5 rounded text-[0.55rem] font-mono font-bold uppercase text-white" style={{ backgroundColor: sev.borderTop }}>
                  {sev.label}
                </span>
                <span className="text-[0.54rem] font-mono text-slate-300 font-bold">REF: INV-{report?.id?.toString().slice(-6) || '000000'}</span>
              </div>
            </div>
          </div>

          {/* 1 - Datos del Siniestro y Registro ART */}
          <div className="avoid-break border border-slate-300 rounded-md mb-2 overflow-hidden" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div
              style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
              className="px-2.5 py-1 flex justify-between items-center text-white"
            >
              <div className="flex items-center gap-1.5">
                <TriangleAlert size={11} style={{ color: '#f59e0b' }} />
                <span className="font-bold text-[0.65rem] uppercase tracking-wider">
                  1 — DATOS DEL SINIESTRO Y REGISTRO FORMAL A.R.T. / S.R.T.
                </span>
              </div>
              {report?.artNombre && (
                <span className="px-2 py-0.5 rounded text-[0.54rem] font-mono font-bold bg-slate-800 text-amber-400 border border-slate-700 uppercase">
                  ART: {report.artNombre}
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 bg-slate-50 border-b border-slate-200 divide-x divide-slate-200">
              <div className="p-1.5 col-span-2">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">EMPRESA / RAZÓN SOCIAL</span>
                <div style={{ color: '#0f172a' }} className="font-extrabold text-[0.78rem] mt-0.5">
                  {report?.empresa || '-'} {report?.cuitEmpresa ? `(CUIT: ${report.cuitEmpresa})` : ''}
                </div>
              </div>
              <div className="p-1.5 col-span-1">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">FECHA DEL HECHO</span>
                <div style={{ color: '#0f172a' }} className="font-mono font-bold text-[0.76rem] mt-0.5">
                  {report?.fecha ? new Date(report.fecha + 'T12:00:00Z').toLocaleDateString('es-AR') : '-'}
                </div>
              </div>
              <div className="p-1.5 col-span-1">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">HORA APROX.</span>
                <div style={{ color: '#0f172a' }} className="font-mono font-bold text-[0.76rem] mt-0.5">{report?.hora || 'N/E'} hs</div>
              </div>
            </div>

            <div className="grid grid-cols-4 bg-white border-b border-slate-200 divide-x divide-slate-200">
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">TIPO DE EVENTO (LEY 24.557)</span>
                <div style={{ color: '#0f172a' }} className="font-bold text-[0.74rem] mt-0.5">{tipoLabel}</div>
              </div>
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">UBICACIÓN / SECTOR</span>
                <div style={{ color: '#0f172a' }} className="font-bold text-[0.74rem] mt-0.5">{report?.ubicacion || '-'}</div>
              </div>
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">N° SINIESTRO / DENUNCIA ART</span>
                <div style={{ color: '#0f172a' }} className="font-mono font-bold text-[0.74rem] mt-0.5">{report?.numeroSiniestro || 'Sin denuncia asentada'}</div>
              </div>
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">CENTRO ASISTENCIAL</span>
                <div style={{ color: '#0f172a' }} className="font-bold text-[0.74rem] mt-0.5">{report?.centroMedico || 'Atención ambulatoria'}</div>
              </div>
            </div>

            {/* Panel de Indicadores Oficiales de Siniestralidad Res. SRT 503/14 */}
            <div className="px-2.5 py-1.5 bg-slate-100 text-slate-900 flex flex-wrap justify-between items-center text-[0.61rem] font-bold border-t border-slate-300">
              <span className="font-mono uppercase text-slate-700">ÍNDICES DE SINIESTRALIDAD (RES. S.R.T. N° 503/14):</span>
              <div className="flex gap-4 font-mono text-slate-900">
                <span>IF: <strong>{siniestrality.indiceFrecuencia}</strong></span>
                <span>IG: <strong>{siniestrality.indiceGravedad}</strong></span>
                <span>II: <strong>{siniestrality.indiceIncidencia} ‰</strong></span>
                <span>HHT: <strong>{siniestrality.hhtTotal.toLocaleString('es-AR')} hs</strong></span>
              </div>
            </div>
          </div>

          {/* 2 - Datos del Accidentado y Clasificación OIT / SRT */}
          <div className="avoid-break border border-slate-300 rounded-md mb-2 overflow-hidden" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div
              style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
              className="px-2.5 py-1 flex justify-between items-center text-white"
            >
              <div className="flex items-center gap-1.5">
                <User size={11} style={{ color: '#f59e0b' }} />
                <span className="font-bold text-[0.65rem] uppercase tracking-wider">
                  2 — DATOS DEL TRABAJADOR Y CLASIFICACIÓN OFICIAL (O.I.T. / S.R.T.)
                </span>
              </div>
              {report?.diasIltEstimados && (
                <span className="px-2 py-0.5 rounded text-[0.54rem] font-mono font-bold bg-red-700 text-white uppercase">
                  ILT: {report.diasIltEstimados} días de baja
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 bg-slate-50 border-b border-slate-200 divide-x divide-slate-200">
              <div className="p-1.5 col-span-2">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">TRABAJADOR AFECTADO</span>
                <div style={{ color: '#0f172a' }} className="font-extrabold text-[0.78rem] mt-0.5">{report?.victimaNombre || '-'}</div>
              </div>
              <div className="p-1.5 col-span-1">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">DNI / C.U.I.L.</span>
                <div style={{ color: '#0f172a' }} className="font-mono font-bold text-[0.76rem] mt-0.5">{report?.victimaDni || '-'}</div>
              </div>
              <div className="p-1.5 col-span-1">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">ANTIGÜEDAD EN PUESTO</span>
                <div style={{ color: '#0f172a' }} className="font-bold text-[0.76rem] mt-0.5">{report?.victimaAntiguedad || '-'}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 bg-white border-b border-slate-200 divide-x divide-slate-200">
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">PUESTO / OCUPACIÓN</span>
                <div style={{ color: '#0f172a' }} className="font-bold text-[0.76rem] mt-0.5">{report?.victimaPuesto || '-'}</div>
              </div>
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">APTO MÉDICO OCUPACIONAL (RES. 37/10)</span>
                <div style={{ color: report?.aptoMedicoVigente !== false ? '#16a34a' : '#dc2626' }} className="font-extrabold text-[0.74rem] mt-0.5">
                  {report?.aptoMedicoVigente !== false ? '✓ Apto Médico Vigente' : '✕ No Acreditado / A Verificar'}
                </div>
              </div>
              <div className="p-1.5">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">CAPACITACIÓN EN EL PUESTO</span>
                <div style={{ color: report?.capacitadoEnRiesgo !== false ? '#16a34a' : '#dc2626' }} className="font-extrabold text-[0.74rem] mt-0.5">
                  {report?.capacitadoEnRiesgo !== false ? '✓ Capacitación Acreditada' : '✕ Pendiente / No Registrada'}
                </div>
              </div>
            </div>

            {/* Clasificación Codificada OIT/SRT */}
            <div className="grid grid-cols-2 bg-slate-50 border-b border-slate-200 divide-x divide-slate-200 text-[0.64rem] p-1.5">
              <div>
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">FORMA DEL ACCIDENTE (S.R.T. / O.I.T.)</span>
                <span style={{ color: '#0f172a' }} className="font-extrabold block mt-0.5">{report?.formaAccidente || report?.mecanismoAccidente || 'No especificada'}</span>
              </div>
              <div className="pl-2">
                <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block">AGENTE MATERIAL CAUSANTE (S.R.T. / O.I.T.)</span>
                <span style={{ color: '#0f172a' }} className="font-extrabold block mt-0.5">{report?.agenteMaterial || 'Herramientas / Maquinarias / Superficie'}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 bg-red-50/60 p-1.5 gap-2 border-t border-red-200">
              <div>
                <span className="text-[0.52rem] font-mono font-bold text-red-800 uppercase block">DIAGNÓSTICO CLÍNICO / NATURALEZA DE LA LESIÓN</span>
                <div style={{ color: '#7f1d1d' }} className="font-extrabold text-[0.76rem] mt-0.5">{report?.lesion || 'No especificada'}</div>
              </div>
              <div>
                <span className="text-[0.52rem] font-mono font-bold text-red-800 uppercase block">UBICACIÓN / PARTE ANATÓMICA AFECTADA</span>
                <div style={{ color: '#7f1d1d' }} className="font-extrabold text-[0.76rem] mt-0.5">
                  {report?.parteCuerpoEspecifica || report?.parteCuerpo || 'No especificada'}
                </div>
              </div>
            </div>
          </div>

          {/* 3 - Descripción del Hecho y Factores Ambientales */}
          <div className="avoid-break border border-slate-300 rounded-md mb-2 overflow-hidden" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div
              style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
              className="px-2.5 py-1 flex items-center gap-1.5 text-white"
            >
              <FileText size={11} style={{ color: '#f59e0b' }} />
              <span className="font-bold text-[0.65rem] uppercase tracking-wider">
                3 — DESCRIPCIÓN DETALLADA Y FACTORES DEL ENTORNO
              </span>
            </div>

            <div className="p-2.5 bg-slate-50 border-t border-slate-200 text-[0.76rem] leading-relaxed text-slate-900">
              <ReportContentRenderer content={report?.descripcionHecho || 'Sin descripción detallada.'} />
            </div>

            {/* Checklist Entorno */}
            {report?.condicionesAmbientales && Object.values(report.condicionesAmbientales).some(Boolean) && (
              <div className="p-1.5 bg-white border-t border-slate-200">
                <div style={{ color: '#0f172a' }} className="text-[0.52rem] font-mono font-bold uppercase mb-1">
                  FACTORES CONTRIBUYENTES DEL ENTORNO DETECTADOS:
                </div>
                <div className="flex flex-wrap gap-1">
                  {report.condicionesAmbientales.iluminacionDeficiente && <span style={{ color: '#0f172a' }} className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[0.58rem] font-bold">Iluminación insuficiente</span>}
                  {report.condicionesAmbientales.ordenLimpiezaDeficiente && <span style={{ color: '#0f172a' }} className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[0.58rem] font-bold">Orden y limpieza deficiente</span>}
                  {report.condicionesAmbientales.pisoResbaladizo && <span style={{ color: '#0f172a' }} className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[0.58rem] font-bold">Piso resbaladizo</span>}
                  {report.condicionesAmbientales.ruidoElevado && <span style={{ color: '#0f172a' }} className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[0.58rem] font-bold">Ruido ambiente elevado</span>}
                  {report.condicionesAmbientales.eppAusenteOInadecuado && <span style={{ color: '#991b1b' }} className="px-1.5 py-0.5 rounded bg-red-50 border border-red-300 text-[0.58rem] font-bold">EPP ausente o no utilizado</span>}
                  {report.condicionesAmbientales.ventilacionInsuficiente && <span style={{ color: '#0f172a' }} className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[0.58rem] font-bold">Ventilación insuficiente</span>}
                  {report.condicionesAmbientales.faltaGuardaProteccion && <span style={{ color: '#991b1b' }} className="px-1.5 py-0.5 rounded bg-red-50 border border-red-300 text-[0.58rem] font-bold">Ausencia de guardas / LOTO</span>}
                </div>
              </div>
            )}

            {report?.testigos?.some((t: any) => t.nombre) && (
              <div className="p-1.5 bg-white border-t border-slate-200 space-y-1">
                <div className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase">TESTIGOS INTERVINIENTES:</div>
                {report.testigos.filter((t: any) => t.nombre).map((t: any, idx: number) => (
                  <div key={idx} className="flex gap-2 text-[0.7rem] p-1 bg-slate-50 rounded border-l-2 border-amber-500">
                    <span style={{ color: '#0f172a' }} className="font-extrabold min-w-[95px]">{t.nombre}:</span>
                    <span className="text-slate-700 italic">&ldquo;{t.declaracion}&rdquo;</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4 - Análisis Causal "5 Porqués", Árbol de Causas e Ishikawa */}
          <div className="avoid-break border border-slate-300 rounded-md mb-2 overflow-hidden" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div
              style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
              className="px-2.5 py-1 flex items-center gap-1.5 text-white"
            >
              <Search size={11} style={{ color: '#f59e0b' }} />
              <span className="font-bold text-[0.65rem] uppercase tracking-wider">
                4 — ANÁLISIS CAUSAL — ÁRBOL DE CAUSAS (METODOLOGÍA SRT)
              </span>
            </div>

            <div className="p-1.5 bg-slate-100 border-b border-slate-200">
              <span className="text-[0.52rem] font-mono font-bold text-slate-600 uppercase block">EFECTO PRINCIPAL / ACCIDENTE</span>
              <div style={{ color: '#0f172a' }} className="font-extrabold text-[0.76rem] mt-0.5">{report?.problemaCentral || 'No definido'}</div>
            </div>

            <div className="p-2 bg-white space-y-1">
              {cleanPorques.map((pq: string, idx: number) => (
                <div key={idx} style={{ paddingLeft: `${idx * 6}px` }} className="flex items-start gap-1.5">
                  <div
                    style={{
                      backgroundColor: idx === cleanPorques.length - 1 ? '#0f172a' : '#f1f5f9',
                      color: idx === cleanPorques.length - 1 ? '#f59e0b' : '#475569',
                      borderColor: idx === cleanPorques.length - 1 ? '#f59e0b' : '#cbd5e1'
                    }}
                    className="w-4 h-4 rounded font-mono border flex items-center justify-center font-bold text-[0.54rem] shrink-0 mt-0.5"
                  >
                    {idx + 1}
                  </div>
                  <div>
                    <span className="text-[0.51rem] font-mono font-bold text-slate-400 uppercase block">Nivel {idx + 1} de Causalidad</span>
                    <div style={{ color: '#0f172a' }} className="font-bold text-[0.72rem] leading-snug">{pq}</div>
                  </div>
                </div>
              ))}

              {ishikawaEntries.length > 0 && (
                <div className="mt-1.5 pt-1.5 border-t border-slate-200">
                  <span className="text-[0.52rem] font-mono font-bold text-slate-500 uppercase block mb-1">FACTORES CONTRIBUYENTES (DIAGRAMA ISHIKAWA 6M):</span>
                  <div className="grid grid-cols-2 gap-1">
                    {ishikawaEntries.map((g) => (
                      <div key={g.key} className="p-1 bg-slate-50 border border-slate-200 rounded text-[0.65rem]">
                        <strong className="text-slate-800">{g.label}:</strong>{' '}
                        <span className="text-slate-600">{g.items.join(' · ')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {systemicRootCause && (
                <div className="mt-1.5 p-1.5 bg-amber-50 border border-amber-300 border-l-4 border-l-amber-500 rounded-sm">
                  <span className="text-[0.52rem] font-mono font-bold text-amber-900 uppercase block">✓ CAUSA RAÍZ SISTÉMICA IDENTIFICADA</span>
                  <div style={{ color: '#0f172a' }} className="font-extrabold text-[0.74rem] mt-0.5">
                    {systemicRootCause}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 5 - Plan de Acción Correctiva */}
          <div className="avoid-break border border-slate-300 rounded-md mb-2 overflow-hidden" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div
              style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
              className="px-2.5 py-1 flex items-center gap-1.5 text-white"
            >
              <CheckCircle size={11} style={{ color: '#f59e0b' }} />
              <span className="font-bold text-[0.65rem] uppercase tracking-wider">
                5 — PLAN DE ACCIÓN CORRECTIVA Y PREVENTIVA (CAPA)
              </span>
            </div>

            <table className="w-full border-collapse text-[7.5pt]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300">
                  <th className="p-1.5 text-left font-mono font-bold text-slate-700 w-5/12 uppercase text-[0.54rem]">Acción Correctiva / Preventiva</th>
                  <th className="p-1.5 text-center font-mono font-bold text-slate-700 w-3/12 uppercase text-[0.54rem]">Jerarquía de Control (SRT)</th>
                  <th className="p-1.5 text-left font-mono font-bold text-slate-700 w-2/12 uppercase text-[0.54rem]">Responsable</th>
                  <th className="p-1.5 text-center font-mono font-bold text-slate-700 w-2/12 uppercase text-[0.54rem]">Fecha Límite</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report?.medidas?.filter((m: any) => m.accion).length > 0 ? (
                  report.medidas.filter((m: any) => m.accion).map((m: any, idx: number) => {
                    const jerarquiaLabel = 
                      m.jerarquia === 'eliminacion' ? '1. Eliminación' :
                      m.jerarquia === 'sustitucion' ? '2. Sustitución' :
                      m.jerarquia === 'ingenieria' ? '3. Ing. / Barrera' :
                      m.jerarquia === 'administrativo' ? '4. Procedimiento / Adm.' :
                      m.jerarquia === 'epp' ? '5. EPP Certificado' : '3. Barrera / Ing.';

                    return (
                      <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                        <td style={{ color: '#0f172a' }} className="p-1.5 font-bold">{m.accion}</td>
                        <td className="p-1.5 text-center">
                          <span className="inline-block px-1.5 py-0.5 rounded font-mono text-[0.54rem] font-bold bg-slate-100 text-slate-800 border border-slate-300">
                            {jerarquiaLabel}
                          </span>
                        </td>
                        <td className="p-1.5 font-semibold text-slate-700">{m.responsable || '-'}</td>
                        <td className="p-1.5 text-center font-mono font-semibold text-slate-700">
                          {m.fechaLimite ? new Date(m.fechaLimite + 'T12:00:00Z').toLocaleDateString('es-AR') : '-'}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4} className="p-1.5 text-center text-slate-400 italic">No se definieron medidas correctivas.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 6 - Registro Fotográfico (Si existe) */}
          {report?.fotos && report.fotos.length > 0 && (
            <div className="avoid-break border border-slate-300 rounded-md mb-2 overflow-hidden" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
              <div
                style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
                className="px-2.5 py-1 flex items-center gap-1.5 text-white"
              >
                <FileText size={11} style={{ color: '#f59e0b' }} />
                <span className="font-bold text-[0.65rem] uppercase tracking-wider">
                  6 — REGISTRO FOTOGRÁFICO / EVIDENCIA DEL SINIESTRO ({report.fotos.length})
                </span>
              </div>
              <div className="p-1.5 grid grid-cols-3 gap-1.5 bg-slate-50">
                {report.fotos.map((foto: string, idx: number) => (
                  <div key={idx} className="border border-slate-200 rounded overflow-hidden bg-white p-1 flex flex-col items-center justify-center">
                    <img src={foto} alt={`Evidencia ${idx + 1}`} className="w-full h-auto max-h-[85px] object-contain block rounded" />
                    <span className="font-mono text-[0.5rem] text-slate-500 mt-0.5">FIG. {idx + 1}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contenedor Unificado de Firmas y Footer */}
          <div className="pdf-signatures-wrapper avoid-break break-inside-avoid w-full block mt-2 border-t border-slate-300 pt-2 text-center" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <p className="text-[0.56rem] text-slate-500 m-0 mb-2 text-left leading-snug">
              <strong>Declaración Técnico-Legal:</strong> El presente informe de investigación se emite en carácter de documento técnico preventivo conforme Ley 19.587, Ley 24.557, Res. SRT 475/06, Res. SRT 905/15 y Res. SRT 503/14, con el objeto exclusivo de identificar causas raíz y evitar la recurrencia del evento.
            </p>
            <PdfSignatures
              data={report}
              box1={report.showSignatures?.operator ? {
                title: 'ACCIDENTADO / TESTIGO',
                subtitle: 'Declaración y firma',
                signatureUrl: report.operatorSignature || null,
                isProfessional: false
              } : null}
              box2={report.showSignatures?.professional ? {
                title: 'PROFESIONAL H&S',
                subtitle: (actName || 'Profesional').toUpperCase(),
                signatureUrl: actSignature || null,
                stampUrl: report.professionalStamp || actStamp || null,
                isProfessional: true,
                license: actLic || null
              } : null}
              box3={report.showSignatures?.supervisor ? {
                title: 'SUPERVISOR / EMPLEADOR',
                subtitle: 'Validación del informe',
                signatureUrl: report.signature || report.supervisorSignature || null,
                isProfessional: false
              } : null}
            />

            <PdfBrandingFooter />
          </div>
        </div>
      </div>
    </div>
  );
}