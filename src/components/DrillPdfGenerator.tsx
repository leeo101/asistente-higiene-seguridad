import React, { useRef } from 'react';
import { printElementAsDocument } from '../utils/pdfHelper';
import { ArrowLeft, Printer, Calendar, Clock, Users, Flame, AlertTriangle, ShieldCheck, CheckCircle2 } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { formatDrillLocalDate } from '../utils/drillHelpers';

export default function DrillPdfGenerator({ report, onBack, isHeadless = false }: { report: any; onBack?: any; isHeadless?: boolean; }): React.ReactElement | null {
  const componentRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    const el = document.getElementById('pdf-content');
    if (el) {
      document.body.classList.add('printing-isolated');
      el.classList.add('isolated-print-target');
    }
    void printElementAsDocument('pdf-content', 'Acta de Simulacro', false);
    setTimeout(() => {
      document.body.classList.remove('printing-isolated');
      if (el) el.classList.remove('isolated-print-target');
    }, 1000);
  };

  let profTitle = 'PROFESIONAL H&S';
  let profName = report?.professionalName || '';
  let profLicense = report?.professionalLicense || null;
  let profSig = report?.professionalSignature || null;
  let profStamp = report?.professionalStamp || null;

  try {
    const lsPersonal = localStorage.getItem('personalData');
    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      if (pd.profession) profTitle = String(pd.profession).toUpperCase();
      if (!profName && pd.name) profName = pd.name;
      if (!profLicense && pd.license) profLicense = pd.license;
    }
    if (!profSig || !profStamp) {
      const lsStamp = localStorage.getItem('signatureStampData');
      if (lsStamp) {
        const st = JSON.parse(lsStamp);
        if (!profSig && st.signature) profSig = st.signature;
        if (!profStamp && st.stamp) profStamp = st.stamp;
      }
    }
  } catch (e) {}

  return (
    <div className={isHeadless ? '' : 'min-h-screen bg-[#0B0D10] pb-12 pt-6 px-4'}>
      {/* Header controls (not printed) */}
      {!isHeadless && (
        <div className="no-print flex items-center justify-between max-w-[210mm] mx-auto mb-5 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#161B22] hover:bg-[#1F2630] border border-slate-700 cursor-pointer rounded-md text-slate-200 text-xs font-semibold transition-colors"
              title="Volver"
            >
              <ArrowLeft size={15} /> Volver
            </button>
            <div>
              <h1 className="m-0 text-sm font-bold text-white">Previsualización del Acta de Simulacro</h1>
              <p className="m-0 text-[11px] text-slate-400">Documento oficial de trazabilidad EHS · Ley 19.587 / Res. 343/11</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 py-2 px-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold cursor-pointer transition-colors text-xs"
          >
            <Printer size={15} /> Imprimir / Exportar PDF
          </button>
        </div>
      )}

      {/* Printable Document Area */}
      <div className="flex-1 flex justify-center">
        <div
          id="pdf-content"
          className="pdf-container print-area w-full max-w-[210mm] min-h-[297mm] p-[14mm_18mm] bg-white text-slate-900 shadow-2xl rounded-md box-border font-sans"
          style={{ borderTop: '8px solid #0F172A' }}
          ref={componentRef}
        >
          <div className="h-1 w-full bg-[#F59E0B] -mt-[14mm] mb-5" />
          <style type="text/css" media="print">
            {`
              @page { size: A4 portrait; margin: 10mm; }
              body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: #ffffff !important; }
              .no-print { display: none !important; }
              .print-area {
                box-shadow: none !important;
                margin: 0 !important;
                padding: 10mm !important;
                width: 100% !important;
                max-width: none !important;
                border-top: 8px solid #0F172A !important;
                border-radius: 0 !important;
                background: #ffffff !important;
                color: #0f172a !important;
              }
              .avoid-break, .break-inside-avoid {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
            `}
          </style>

          {/* Document Header */}
          <div className="border-b-2 border-[#0F172A] pb-4 mb-5 flex justify-between items-start">
            <div className="flex-1">
              <div className="text-[8pt] font-mono font-bold uppercase tracking-widest text-[#D97706] mb-1">
                LEY 19.587 · DEC. 351/79 · RES. 343/11
              </div>
              <h1 className="m-0 mb-1.5 text-[18pt] text-[#0F172A] font-black uppercase tracking-tight">
                ACTA DE SIMULACRO DE EVACUACIÓN
              </h1>
              <div className="flex gap-4 text-slate-600 text-[9.5pt] font-semibold">
                <span><strong>Empresa:</strong> {report?.empresa || 'N/A'}</span>
                <span className="font-mono"><strong>Fecha:</strong> {formatDrillLocalDate(report?.fecha)}</span>
              </div>
            </div>
            <CompanyLogo style={{ maxHeight: '48px', maxWidth: '140px', objectFit: 'contain' }} />
          </div>

          <p className="text-[9.5pt] text-slate-700 text-justify mb-5 leading-relaxed">
            En cumplimiento con la legislación vigente en materia de Higiene y Seguridad Laboral (Ley 19.587 / Res. 343/11)
            y el Plan de Contingencias de la organización, se certifica la realización práctica del simulacro de evacuación,
            registrándose los siguientes parámetros operativos y de respuesta humana.
          </p>

          {/* Hipótesis and Timing Grid */}
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break break-inside-avoid flex gap-4 mb-5">
            <div className="flex-1 border border-slate-300 rounded-md overflow-hidden bg-slate-50/50">
              <div className="bg-[#0F172A] p-2 px-3 font-bold border-b-2 border-[#F59E0B] text-[9pt] flex items-center gap-2 text-white uppercase tracking-wider">
                <Flame size={14} className="text-[#F59E0B]" /> Hipótesis del Evento
              </div>
              <div className="p-3 text-[9.5pt] text-slate-800 space-y-1.5">
                <div><strong>Tipo de Emergencia:</strong> {report?.hipotesis || 'N/A'}</div>
                <div><strong>Sector / Foco:</strong> {report?.origen || 'N/A'}</div>
                <div><strong>Hora de Alarma:</strong> <span className="font-mono">{report?.hora || '--:--'} hs</span></div>
              </div>
            </div>

            <div className="flex-1 border border-slate-300 rounded-md overflow-hidden bg-slate-50/50">
              <div className="bg-[#0F172A] p-2 px-3 font-bold border-b-2 border-[#F59E0B] text-[9pt] flex items-center gap-2 text-white uppercase tracking-wider">
                <Clock size={14} className="text-[#F59E0B]" /> Despliegue Temporal
              </div>
              <div className="p-3 text-center">
                <div className="text-[8pt] text-slate-500 uppercase font-bold tracking-wider">Tiempo Total Evacuación</div>
                <div className="font-mono text-[26pt] font-black text-[#DC2626] leading-none my-1">
                  {report?.tiempoVisual || '00:00'}
                </div>
                <div className="text-[8pt] text-slate-600 font-semibold">Minutos : Segundos</div>
              </div>
            </div>
          </div>

          {/* Población y Estadísticas */}
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break break-inside-avoid mb-5 border border-slate-300 rounded-md overflow-hidden bg-slate-50/50">
            <div className="bg-[#0F172A] p-2 px-3 font-bold border-b-2 border-[#F59E0B] text-[9pt] text-white flex items-center gap-2 uppercase tracking-wider">
              <Users size={14} className="text-[#F59E0B]" /> Población y Estadísticas
            </div>
            <div className="p-3 grid grid-cols-2 gap-3 text-[9.5pt]">
              <div><strong>Personas Evacuadas:</strong> <span className="font-mono text-[11pt] font-black text-slate-900">{report?.evacuados || '-'}</span></div>
              <div><strong>Heridos Simulados:</strong> <span style={{ color: (report?.heridosSimulados || 0) > 0 ? '#dc2626' : '#0f172a' }} className="font-mono text-[11pt] font-black">{report?.heridosSimulados || '0'}</span></div>
              <div className="col-span-2 mt-1">
                <strong>Puntos de Encuentro Utilizados:</strong>
                <p className="m-0 mt-1 bg-white p-2 border-l-4 border-[#F59E0B] rounded-r text-slate-700 min-h-[26px] font-medium">
                  {report?.puntosEncuentro || 'No registrados'}
                </p>
              </div>
              {report?.viasEscape && (
                <div className="col-span-2">
                  <strong>Vías de Escape y Salidas:</strong>
                  <p className="m-0 mt-1 bg-white p-2 border-l-4 border-[#0F172A] rounded-r text-slate-700 font-medium">
                    {report.viasEscape}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Evaluación Checklist */}
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break break-inside-avoid mb-5 border border-slate-300 rounded-md overflow-hidden">
            <div className="bg-[#0F172A] p-2 px-3 font-bold border-b-2 border-[#F59E0B] text-[9pt] text-white uppercase tracking-wider">
              EVALUACIÓN DEL DESEMPEÑO
            </div>
            <table className="w-full border-collapse text-[9.5pt]">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="p-2.5 bg-slate-50 font-medium w-[65%] border-r border-slate-300">¿La alarma fue perfectamente audible en todos los sectores afectados?</td>
                  <td className="p-2.5 font-bold text-center text-slate-900">
                    {report?.alarmaSonó === 'Sí' ? 'SÍ, Audible' : report?.alarmaSonó || '-'}
                  </td>
                </tr>
                <tr>
                  <td className="p-2.5 bg-slate-50 font-medium w-[65%] border-r border-slate-300">¿Se cumplieron los roles de emergencia (guías, líderes de encuentro)?</td>
                  <td className="p-2.5 font-bold text-center text-slate-900">
                    {report?.rolCumplido || '-'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Observaciones */}
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break break-inside-avoid mb-6 border border-slate-300 rounded-md overflow-hidden">
            <div className="bg-[#0F172A] p-2 px-3 font-bold border-b-2 border-[#F59E0B] text-[9pt] text-white uppercase tracking-wider">
              OBSERVACIONES Y OPORTUNIDADES DE MEJORA
            </div>
            <div className="p-3 min-h-[75px] text-[9.5pt] bg-amber-50/40 text-slate-800 leading-relaxed font-medium">
              {report?.observaciones ? report.observaciones : 'No se registraron observaciones o desvíos técnicos durante el ejercicio.'}
            </div>
          </div>

          {/* Signatures Area (Anti-Cut Protected) */}
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break break-inside-avoid mt-5">
            <PdfSignatures
              data={report}
              box1={report?.showSignatures?.operator !== false ? {
                title: 'RESPONSABLE EVACUACIÓN',
                subtitle: 'Brigada / Responsable',
                signatureUrl: report?.operatorSignature || null,
                isProfessional: false
              } : null}
              box2={report?.showSignatures?.professional !== false ? {
                title: profTitle,
                subtitle: (profName || 'Profesional H&S').toUpperCase(),
                signatureUrl: profSig,
                stampUrl: profStamp,
                isProfessional: true,
                license: profLicense
              } : null}
              box3={report?.showSignatures?.supervisor !== false ? {
                title: 'SUPERVISIÓN / CIERRE',
                subtitle: 'Aprobación de Simulacro',
                signatureUrl: report?.supervisorSignature || report?.signature || null,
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