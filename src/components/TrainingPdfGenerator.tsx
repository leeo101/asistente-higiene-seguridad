import React, { useRef } from 'react';
import { printElementAsDocument } from '../utils/pdfHelper';
import { ArrowLeft, Printer, BookOpen, AlertTriangle } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import { evaluateTrainingSessionCompliance, calculateTrainingManHours } from '../utils/srtProtocols';

function formatTrainingDateAr(raw?: string | null): string {
  if (!raw) return '—';
  const s = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${parsed.getFullYear()}`;
  }
  return s;
}

export function buildTrainingPdfFileName(training: any): string {
  const slugTema = String(training?.tema || 'Capacitacion')
    .trim()
    .replace(/[^\w\s-áéíóúñÁÉÍÓÚÑ]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 32) || 'Capacitacion';
  const datePart = training?.fecha ? String(training.fecha).slice(0, 10) : new Date().toISOString().slice(0, 10);
  return `Capacitacion_${slugTema}_${datePart}`;
}

export default function TrainingPdfGenerator({
  data,
  onBack = () => window.history.back(),
  isHeadless = false,
  id = 'pdf-content'
}: {
  data: any;
  onBack?: () => void;
  isHeadless?: boolean;
  id?: string;
}): React.ReactElement | null {
  const training = data;
  const componentRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    void printElementAsDocument(id, buildTrainingPdfFileName(training), false);
  };

  const attendees = Array.isArray(training?.asistentes) ? training.asistentes : [];
  const isLandscape = attendees.length > 20;

  // Evaluación normativa Res. SRT 905/15 y Dec. 351/79 Cap. 21
  const compliance = evaluateTrainingSessionCompliance(training);
  const durNum = Number(training?.duracion) || 0;
  const totalHhc = calculateTrainingManHours(durNum, attendees.length);

  // Obtención segura de firma y nombre real desde personalData (evita imprimir alias tipo "Leeo10")
  let actSignature: string | null = null;
  let actStamp: string | null = null;
  let pdFullName = '';
  let pdLicense = '';

  try {
    const lsPersonal = localStorage.getItem('personalData');
    const lsStamp = localStorage.getItem('signatureStampData');
    const legacySig = localStorage.getItem('capturedSignature');

    if (lsStamp) {
      const parsed = JSON.parse(lsStamp);
      actSignature = parsed.signature || null;
      actStamp = parsed.stamp || null;
    } else if (legacySig) {
      actSignature = legacySig;
    }

    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      pdFullName = String(pd.fullName || pd.name || '').trim();
      pdLicense = String(pd.matricula || pd.license || '').trim();
    }
  } catch {
    /* ignore */
  }

  const rawExpositor = String(training?.expositor || '').trim();
  const looksLikeHandle = Boolean(rawExpositor) && !rawExpositor.includes(' ') && /\d/.test(rawExpositor);
  const actName = (!rawExpositor || looksLikeHandle) && pdFullName ? pdFullName : rawExpositor || pdFullName || 'A designar';
  const actLic = String(training?.matriculaExpositor || training?.professionalLicense || pdLicense || '').trim();

  const formattedDate = formatTrainingDateAr(training?.fecha);
  const durationLabel = `${durNum} ${durNum === 1 ? 'Hora' : 'Horas'}`;
  const temarioText = String(training?.temario || training?.objetivo || '').trim();
  const modalidadLabel = String(training?.modalidad || 'Teórico-Práctica').trim();
  const materialFlag = training?.materialDidactico === 'No' ? 'No' : 'Sí';
  const materialDetalle = String(training?.materialDetalle || '').trim();
  const materialDisplay =
    materialFlag === 'Sí' && materialDetalle ? `Sí (${materialDetalle})` : materialFlag;

  const missingWarnings: string[] = [];
  if (!temarioText) missingWarnings.push('Falta completar el Temario / Contenidos desarrollados.');
  if (compliance.averageScore === 0 && attendees.length > 0) {
    missingWarnings.push('Aún no hay notas de evaluación cargadas para los asistentes.');
  }

  const emptyRowsCount = Math.max(0, 3 - attendees.length);

  return (
    <div className={isHeadless ? 'container h-auto flex flex-col' : 'container pb-[3rem] min-h-[100vh] flex flex-col'}>
      {/* Header controls (not printed) */}
      <div className="no-print flex flex-col gap-3 mb-[1.2rem] z-[10]">
        <div className="flex items-center justify-between flex-wrap gap-[1rem]">
          <div className="flex items-center gap-[1rem]">
            <button onClick={onBack} className="p-[0.5rem] bg-[var(--color-surface)] border border-[var(--color-border)] cursor-pointer rounded-[50%] text-[var(--color-text)]">
              <ArrowLeft size={20} />
            </button>
            <h1 className="m-[0] text-[1.4rem] font-[800]">Previsualización de Planilla</h1>
          </div>
          <div className="flex gap-[0.8rem]">
            <button type="button" onClick={handlePrint} style={{ boxShadow: 'none' }} className="m-[0] px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-xs cursor-pointer flex items-center gap-2">
              <Printer size={18} /> Imprimir / Exportar PDF
            </button>
          </div>
        </div>
        {!isHeadless && missingWarnings.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
            <div>
              <strong className="uppercase font-mono text-[11px] block">Observaciones previas a la emisión (no se imprimen en el PDF):</strong>
              <ul className="m-0 pl-4 list-disc">
                {missingWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Printable Document Area */}
      <div className="flex-[1] flex justify-center overflow-x-auto">
        <div
          id={id}
          className="pdf-container print-area training-pdf-root bg-[#ffffff] text-[#1e293b] shadow-sm rounded-[6px] box-border m-[0_auto] text-[8.4pt]"
          ref={componentRef}
          style={{
            width: isLandscape ? '297mm' : '210mm',
            padding: '10mm 12mm',
            boxSizing: 'border-box',
            borderTop: '5px solid #0f172a'
          }}
        >
          <style type="text/css" media="print">
            {`
              @page {
                size: A4 ${isLandscape ? 'landscape' : 'portrait'};
                margin: 0;
              }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                font-family: Helvetica, Arial, sans-serif;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
              }
              #${id}.training-pdf-root,
              #${id}.training-pdf-root * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
                box-sizing: border-box !important;
              }
              .no-print { display: none !important; }
              #${id}.pdf-container.print-area.training-pdf-root {
                box-shadow: none !important;
                margin: 0 !important;
                padding: 10mm 12mm !important;
                width: 100% !important;
                max-width: none !important;
                border-top: 5px solid #0f172a !important;
                border-radius: 0 !important;
                min-height: auto !important;
                height: auto !important;
                box-sizing: border-box !important;
              }
              .training-table thead th,
              .training-table thead tr {
                background-color: #0f172a !important;
                color: #ffffff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
            `}
          </style>

          {/* Header Sequence */}
          <div className="flex flex-row justify-between items-center border-b-[2px] border-b-[#0f172a] pb-[8px] mb-[10px] w-[100%] gap-3">
            <div className="flex-[1] text-left">
              <p className="m-[0] font-[800] text-[0.6rem] uppercase text-[#64748b] tracking-wider">Sistema de Gestión HyS</p>
              <p className="m-[0] font-[900] text-[0.75rem] uppercase text-[#0f172a]">Doc. Reg. Capacitación</p>
              <p className="m-[0] text-[0.58rem] text-[#64748b] font-[700] mt-[1px]">Res. S.R.T. N° 905/15 · Dec. 351/79 Cap. 21</p>
            </div>

            <div className="flex-[2] flex flex-col items-center justify-center text-center">
              <h1 className="m-[0] font-[900] text-[1.55rem] tracking-wider uppercase leading-tight text-[#0f172a]">CAPACITACIÓN</h1>
              <div className="mt-[2px] bg-[#0f172a] text-[#f59e0b] px-[10px] py-[2px] rounded-[4px] text-[0.6rem] font-mono font-[700] tracking-wider">
                PLANILLA OFICIAL DE ASISTENCIA Y EVALUACIÓN
              </div>
            </div>

            <div className="flex-[1] text-right flex flex-col items-end gap-[2px]">
              <CompanyLogo style={{ maxHeight: '34px', maxWidth: '115px', objectFit: 'contain' }} />
              <span className="text-[0.56rem] font-mono font-bold text-[#64748b]">
                FECHA: {formattedDate}
              </span>
            </div>
          </div>

          {/* Datos de la Capacitación */}
          <div className="border border-[#cbd5e1] rounded-[6px] mb-[10px] w-[100%] overflow-hidden">
            <div className="px-[10px] py-[7px] bg-[#f8fafc] border-b border-[#cbd5e1] flex justify-between items-center flex-wrap gap-[6px]">
              <div className="min-w-0 flex-1">
                <span className="text-[0.58rem] font-[800] text-[#b45309] uppercase tracking-wider block">
                  TEMA DICTADO
                </span>
                <div className="font-[900] text-[1rem] text-[#0f172a] mt-[1px] leading-tight">{training.tema || '—'}</div>
              </div>
              {compliance.detectedMandatoryTopic && (
                <div className="bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] px-[7px] py-[2px] rounded-[4px] text-[0.58rem] font-[800] inline-flex items-center gap-[4px] shrink-0">
                  <BookOpen size={10} /> EJE TEMÁTICO OBLIGATORIO SRT
                </div>
              )}
            </div>

            {/* Datos Técnicos ART (Cap. 21 / Res. 905/15): Temario, Modalidad y Material Didáctico */}
            <div className="grid grid-cols-12 bg-[#ffffff] border-b border-[#cbd5e1] text-[0.72rem]">
              <div className="col-span-7 px-[10px] py-[5px] border-r border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">TEMARIO / CONTENIDOS DESARROLLADOS</span>
                <div className="font-[600] text-[#1e293b] mt-[1px] leading-snug">
                  {temarioText || <span className="text-[#94a3b8] italic">________________________________________________</span>}
                </div>
              </div>
              <div className="col-span-2 px-[8px] py-[5px] border-r border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">MODALIDAD</span>
                <div className="font-[700] text-[#0f172a] mt-[1px]">{modalidadLabel}</div>
              </div>
              <div className="col-span-3 px-[8px] py-[5px]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">MATERIAL DIDÁCTICO ENTREGADO</span>
                <div className="font-[700] text-[#0f172a] mt-[1px]">{materialDisplay}</div>
              </div>
            </div>

            {/* Fila 1 */}
            <div className="grid grid-cols-4 bg-[#ffffff]">
              <div className="px-[10px] py-[5px] border-r border-[#cbd5e1] border-b border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">FECHA</span>
                <div className="font-mono font-[700] text-[0.78rem] text-[#0f172a] mt-[1px]">{formattedDate}</div>
              </div>
              <div className="px-[10px] py-[5px] border-r border-[#cbd5e1] border-b border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">DURACIÓN</span>
                <div className="font-[700] text-[0.78rem] text-[#0f172a] mt-[1px]">{durationLabel}</div>
              </div>
              <div className="px-[10px] py-[5px] border-r border-[#cbd5e1] border-b border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">LOCACIÓN / SECTOR</span>
                <div className="font-[700] text-[0.78rem] text-[#0f172a] mt-[1px] truncate">{training.ubicacion || training.lugar || '—'}</div>
              </div>
              <div className="px-[10px] py-[5px] border-b border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">EMPRESA / RAZÓN SOCIAL</span>
                <div className="font-[700] text-[0.78rem] text-[#0f172a] mt-[1px] truncate">{training.empresa || '—'}</div>
              </div>
            </div>

            {/* Fila 2: Métricas Normativas SRT 905/15 */}
            <div className="grid grid-cols-4 bg-[#fcfcfd]">
              <div className="px-[10px] py-[5px] border-r border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">DISERTANTE / MATRÍCULA</span>
                <div className="font-[700] text-[0.74rem] text-[#0f172a] mt-[1px] leading-tight">
                  {actName}{actLic ? ` · Mat. ${actLic}` : ''}
                </div>
              </div>
              <div className="px-[10px] py-[5px] border-r border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">CATEGORÍA / EJE</span>
                <div className="font-[700] text-[0.74rem] text-[#0f172a] mt-[1px] truncate">
                  {training.tipoCapacitacion || training.categoria || 'Higiene y Seguridad'}
                </div>
              </div>
              <div className="px-[10px] py-[5px] border-r border-[#cbd5e1]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">CARGA HORARIA TOTAL</span>
                <div className="font-[700] text-[0.74rem] text-[#0f172a] mt-[1px]">
                  {totalHhc.toFixed(1)} HHC ({attendees.length} {attendees.length === 1 ? 'asistente' : 'asistentes'})
                </div>
              </div>
              <div className="px-[10px] py-[5px]">
                <span className="text-[0.55rem] font-[800] text-[#64748b] uppercase block">EFICACIA / PROMEDIO</span>
                <div className="font-[700] text-[0.74rem] text-[#0f172a] mt-[1px]">
                  {compliance.averageScore > 0
                    ? `${compliance.averageScore.toFixed(1)}/10 (${compliance.passRatePercent}% aprob.)`
                    : 'Sin evaluar'}
                </div>
              </div>
            </div>
          </div>

          {/* Marco Normativo */}
          <div className="mb-[10px] bg-[#f8fafc] border border-[#cbd5e1] border-l-[4px] border-l-[#0f172a] px-[10px] py-[6px] rounded-[4px]">
            <p className="m-[0] text-[0.68rem] text-[#334155] leading-snug font-[600]">
              <strong>MARCO NORMATIVO:</strong> En cumplimiento de la <strong>Ley Nacional N° 19.587</strong> de Higiene y Seguridad en el Trabajo, el <strong>Decreto 351/79 Capítulo 21 (Arts. 208 a 214)</strong> y la <strong>Resolución S.R.T. N° 905/15</strong>: Los abajo firmantes declaran haber asistido, participado e internalizado la capacitación técnica dictada en la fecha, comprendiendo las medidas preventivas y comprometiéndose a su estricto cumplimiento.
            </p>
          </div>

          {/* Tabla de Asistentes / Personal Capacitado */}
          <table className="training-table table-fixed break-words w-[100%] border-collapse text-[8pt] mb-[10px]">
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="avoid-break break-inside-avoid">
                <th style={{ color: '#ffffff' }} className="py-[5px] px-[4px] w-[5%] text-center font-[800] border border-[#334155]">N°</th>
                <th style={{ color: '#ffffff' }} className="py-[5px] px-[7px] w-[30%] text-left font-[800] border border-[#334155]">Apellido y Nombres</th>
                <th style={{ color: '#ffffff' }} className="py-[5px] px-[6px] w-[15%] text-center font-[800] border border-[#334155]">DNI / CUIL</th>
                <th style={{ color: '#ffffff' }} className="py-[5px] px-[7px] w-[20%] text-left font-[800] border border-[#334155]">Puesto de Trabajo</th>
                <th style={{ color: '#ffffff' }} className="py-[5px] px-[6px] w-[14%] text-center font-[800] border border-[#334155]">Nota / Eval.</th>
                <th style={{ color: '#ffffff' }} className="py-[5px] px-[6px] w-[16%] text-center font-[800] border border-[#334155]">Firma del Asistente</th>
              </tr>
            </thead>
            <tbody>
              {attendees.map((asist: any, idx: number) => (
                <tr className="avoid-break break-inside-avoid" key={idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                  <td className="border border-[#cbd5e1] py-[4px] px-[4px] text-center text-[#64748b] font-[700]">{idx + 1}</td>
                  <td className="border border-[#cbd5e1] py-[4px] px-[7px] font-[700] text-[#0f172a]">{asist.nombre}</td>
                  <td className="border border-[#cbd5e1] py-[4px] px-[6px] text-center font-mono text-[#334155]">{asist.dni}</td>
                  <td className="border border-[#cbd5e1] py-[4px] px-[7px] text-[#334155]">{asist.puesto}</td>
                  <td className="border border-[#cbd5e1] py-[4px] px-[6px] text-center font-[800] text-[#0f172a]">{asist.nota || '—'}</td>
                  <td className="border border-[#cbd5e1] py-[2px] px-[6px] text-center align-middle">
                    {asist.firma ? <img src={asist.firma} alt="Firma" style={{ maxHeight: '26px', maxWidth: '100%', objectFit: 'contain' }} /> : ''}
                  </td>
                </tr>
              ))}
              {/* Líneas vacías compactas para completar en campo */}
              {Array.from({ length: emptyRowsCount }).map((_, i) => (
                <tr className="avoid-break break-inside-avoid" key={`empty-${i}`}>
                  <td className="border border-[#cbd5e1] py-[9px] px-[4px] text-center text-[#cbd5e1] font-mono text-[7pt]">{attendees.length + i + 1}</td>
                  <td className="border border-[#cbd5e1] py-[9px] px-[7px]"></td>
                  <td className="border border-[#cbd5e1] py-[9px] px-[6px]"></td>
                  <td className="border border-[#cbd5e1] py-[9px] px-[7px]"></td>
                  <td className="border border-[#cbd5e1] py-[9px] px-[6px]"></td>
                  <td className="border border-[#cbd5e1] py-[9px] px-[6px]"></td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Firmas + Pie Legal (sin QR duplicado, agrupados en 1 página) */}
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break avoid-break-strictly mt-[6px]">
            <PdfSignatures
              compact={true}
              hideFooter={true}
              hideQr={true}
              data={training}
              box1={
                training.showSignatures?.operator
                  ? {
                      title: 'DELEGADO / ASISTENTE',
                      subtitle: 'En representación de asistentes',
                      signatureUrl: training.operatorSignature || null,
                      isProfessional: false
                    }
                  : null
              }
              box2={
                training.showSignatures?.professional !== false
                  ? {
                      title: 'INSTRUCTOR / EXPOSITOR',
                      subtitle: actName.toUpperCase(),
                      signatureUrl: training.signature || actSignature || null,
                      stampUrl: training.professionalStamp || actStamp || null,
                      isProfessional: true,
                      license: actLic || null
                    }
                  : null
              }
              box3={
                training.showSignatures?.supervisor
                  ? {
                      title: 'SUPERVISIÓN / VERIFICADOR',
                      subtitle: 'Verificación de Capacitación',
                      signatureUrl: training.supervisorSignature || null,
                      isProfessional: false
                    }
                  : null
              }
            />

            <PdfBrandingFooter
              legalVariant="training"
              compact={true}
              documentId={`CAP-${String(training?.id || Date.now()).slice(-6)}`}
              timestamp={formattedDate !== '—' ? formattedDate : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  );
}