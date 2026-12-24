import React from 'react';
import { Timer } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { formatEvacuationLocalDate } from '../utils/evacuationHelpers';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { DEFAULT_PROFESSION } from '../data/professionOptions';

const formatDateSafe = (dateVal: any): string => formatEvacuationLocalDate(dateVal, true);

export default function EvacuationPdfGenerator({ data }: { data: any }): React.ReactElement | null {
  if (!data) return null;

  const peopleCount = Number(data.peopleCount) || 1;
  const exitWidth = Number(data.exitWidth) || 1.2;
  const maxDistance = Number(data.maxDistance) || 30;
  const walkingSpeed = Number(data.walkingSpeed) || 1.2;
  const specificFlow = Number(data.specificFlow) || 1.3;

  const flowTime = data.flowTime || (exitWidth && specificFlow ? (peopleCount / (exitWidth * specificFlow)).toFixed(1) : '0');
  const travelTime = data.travelTime || (walkingSpeed ? (maxDistance / walkingSpeed).toFixed(1) : '0');
  const calculatedTime = data.calculatedTime || (Number(flowTime) + Number(travelTime)).toFixed(1);
  const exceedsLimit = Number(calculatedTime) > 180;

  const isEmergencyPlanDoc = Boolean(data.title || data.brigadeLeader || data.meetingPoint || data.emergencyContacts);
  const displaySector = data.sector || data.facility || 'Planta General';
  const displayDate = data.date || data.lastUpdate;
  const displayEvaluator = data.evaluator || data.brigadeLeader || '';

  const savedPro = getSavedProfessionalData();
  const proName = data.professionalName || savedPro.name || 'Profesional';
  const proLic = data.professionalLicense || savedPro.license || null;
  const proSig = data.professionalSignature || savedPro.signature || null;
  const proStamp = data.professionalStamp || savedPro.stamp || null;
  const proTitle = (savedPro.profession || DEFAULT_PROFESSION).toUpperCase();

  return (
    <div className="w-full flex justify-center bg-white text-slate-900">
      <div
        id="pdf-content"
        className="pdf-container print-area w-full max-w-[210mm] min-h-0 h-auto p-[6mm_10mm] bg-white text-slate-900 box-border mx-auto font-sans"
        style={{ background: '#ffffff', color: '#0f172a' }}
      >
        <style type="text/css">
          {`
            @page { size: A4 portrait; margin: 6mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: #ffffff !important; color: #0f172a !important; margin: 0 !important; padding: 0 !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 4mm 6mm !important;
              width: 100% !important;
              max-width: none !important;
              border-radius: 0 !important;
              background: #ffffff !important;
              color: #0f172a !important;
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
            padding: '12px 16px',
            marginBottom: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
          className="avoid-break"
        >
          <div className="flex items-center gap-3">
            <div style={{ background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.4)', padding: '7px', borderRadius: '6px' }}>
              <Timer size={22} color="#f59e0b" strokeWidth={2.5} />
            </div>
            <div>
              <div style={{ color: '#f59e0b', fontSize: '6.8pt', fontFamily: 'monospace', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                LEY 19.587 · DEC. 351/79 · NFPA 101 · FÓRMULA TOGAWA
              </div>
              <h1 style={{ color: '#ffffff', margin: '2px 0 0 0', fontSize: '14pt', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.01em', lineHeight: 1.1 }}>
                {isEmergencyPlanDoc ? (data.title || 'PLAN DE EMERGENCIA Y EVACUACIÓN') : 'SIMULACIÓN DE EVACUACIÓN'}
              </h1>
              <p style={{ color: '#cbd5e1', margin: '2px 0 0 0', fontSize: '7.5pt', fontWeight: 600 }}>
                Reporte Técnico de Respuesta a Emergencias y Cálculo de Tiempos de Escape
              </p>
            </div>
          </div>

          <div className="ml-4 shrink-0 text-right flex flex-col items-end gap-1">
            <CompanyLogo style={{ maxHeight: '34px', maxWidth: '115px', objectFit: 'contain' }} />
            <div style={{ color: '#94a3b8', fontSize: '6pt', fontFamily: 'monospace', fontWeight: 700, textTransform: 'uppercase' }}>
              Doc. Controlado
            </div>
          </div>
        </div>

        {/* Datos Principales */}
        <div className="bg-slate-50 border border-slate-300 p-3 rounded flex justify-between items-center mb-3 avoid-break">
          <div>
            <span className="text-[0.6rem] font-extrabold text-slate-500 block uppercase tracking-wider">INSTALACIÓN / SECTOR EVALUADO</span>
            <h2 className="m-0 text-[1.1rem] font-black text-slate-900 uppercase mt-0.5">{displaySector}</h2>
            {displayEvaluator && (
              <span className="text-[0.72rem] font-semibold text-slate-600 block mt-0.5">
                {isEmergencyPlanDoc ? 'Líder de Brigada:' : 'Evaluador:'} <strong className="text-slate-900">{displayEvaluator}</strong>
              </span>
            )}
          </div>
          <div className="text-right bg-white p-2 rounded border border-slate-300 shrink-0">
            <span className="text-[0.58rem] font-extrabold text-slate-500 block uppercase tracking-wider mb-0.5">FECHA DE EVALUACIÓN</span>
            <span className="font-mono font-extrabold text-slate-900 text-[0.9rem]">
              {formatDateSafe(displayDate)}
            </span>
          </div>
        </div>

        {/* Protocolo de Brigada y Emergencia (si proviene de Plan de Emergencia) */}
        {isEmergencyPlanDoc && (
          <div className="mb-3 avoid-break">
            <h3 className="m-0 text-[9.5pt] font-black border-b-2 border-slate-900 pb-0.5 text-slate-900 mb-2 uppercase tracking-tight">
              PROTOCOLO DE RESPUESTA Y ORGANIZACIÓN DE BRIGADA
            </h3>
            <div className="grid grid-cols-3 gap-2 text-[7.5pt] mb-2">
              <div className="bg-slate-50 p-2 border border-slate-300 rounded">
                <span className="text-[0.58rem] font-extrabold block text-slate-500 uppercase">Punto de Encuentro Seguro</span>
                <span className="font-bold text-slate-900">{data.meetingPoint || 'No especificado'}</span>
              </div>
              <div className="bg-slate-50 p-2 border border-slate-300 rounded">
                <span className="text-[0.58rem] font-extrabold block text-slate-500 uppercase">Próximo Simulacro</span>
                <span className="font-mono font-bold text-slate-900">{data.nextDrill ? formatDateSafe(data.nextDrill) : 'A programar'}</span>
              </div>
              <div className="bg-slate-50 p-2 border border-slate-300 rounded">
                <span className="text-[0.58rem] font-extrabold block text-slate-500 uppercase">Estado del Plan</span>
                <span className="font-bold uppercase text-slate-900">{data.status === 'review' ? 'En Revisión' : 'Vigente'}</span>
              </div>
            </div>
            {data.emergencyContacts && (
              <div className="p-2 bg-rose-50 border border-rose-300 rounded text-[7.5pt]">
                <span className="font-extrabold text-rose-700 uppercase mr-2">Teléfonos / Contactos de Emergencia:</span>
                <span className="font-mono font-bold text-rose-950">{data.emergencyContacts}</span>
              </div>
            )}
          </div>
        )}

        {/* Parámetros de Cálculo */}
        <h3 className="m-0 text-[9.5pt] font-black border-b-2 border-slate-900 pb-0.5 text-slate-900 mb-2 uppercase tracking-tight avoid-break">
          1. PARÁMETROS DE CÁLCULO UTILIZADOS
        </h3>
        <div className="grid grid-cols-4 gap-2 mb-3 avoid-break">
          <div className="bg-slate-50 p-2 border border-slate-300 rounded">
            <span className="text-[0.58rem] font-extrabold block text-slate-500 mb-0.5 uppercase tracking-wider">POBLACIÓN (N)</span>
            <span className="font-mono font-black text-[1rem] text-slate-900">{peopleCount} <span className="text-[0.68rem] font-bold text-slate-500">pers.</span></span>
          </div>
          <div className="bg-slate-50 p-2 border border-slate-300 rounded">
            <span className="text-[0.58rem] font-extrabold block text-slate-500 mb-0.5 uppercase tracking-wider">ANCHO SALIDAS (A)</span>
            <span className="font-mono font-black text-[1rem] text-slate-900">{exitWidth} <span className="text-[0.68rem] font-bold text-slate-500">m</span></span>
          </div>
          <div className="bg-slate-50 p-2 border border-slate-300 rounded">
            <span className="text-[0.58rem] font-extrabold block text-slate-500 mb-0.5 uppercase tracking-wider">DISTANCIA MÁX. (D)</span>
            <span className="font-mono font-black text-[1rem] text-slate-900">{maxDistance} <span className="text-[0.68rem] font-bold text-slate-500">m</span></span>
          </div>
          <div className="bg-slate-50 p-2 border border-slate-300 rounded">
            <span className="text-[0.58rem] font-extrabold block text-slate-500 mb-0.5 uppercase tracking-wider">VELOCIDAD (V)</span>
            <span className="font-mono font-black text-[1rem] text-slate-900">{walkingSpeed} <span className="text-[0.68rem] font-bold text-slate-500">m/s</span></span>
          </div>
        </div>

        {/* Resultados del Cálculo */}
        <h3 className="m-0 text-[9.5pt] font-black border-b-2 border-slate-900 pb-0.5 text-slate-900 mb-2 uppercase tracking-tight avoid-break">
          2. RESULTADOS DEL CÁLCULO TEÓRICO (TOGAWA)
        </h3>
        <div
          style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
          className="avoid-break bg-slate-50 border border-slate-300 rounded p-3 mb-3 flex flex-col gap-2"
        >
          <div className="flex justify-between border-b border-dashed border-slate-300 pb-1.5">
            <span className="font-bold text-[8.5pt] text-slate-700">Tiempo de Desplazamiento Teórico (D / V)</span>
            <span className="font-mono font-black text-[9.5pt] text-slate-900">{travelTime} seg</span>
          </div>

          <div className="flex justify-between border-b border-dashed border-slate-300 pb-1.5">
            <span className="font-bold text-[8.5pt] text-slate-700">Tiempo de Paso por Puertas / Salidas (N / (A · k))</span>
            <span className="font-mono font-black text-[9.5pt] text-slate-900">{flowTime} seg</span>
          </div>

          <div
            className={`flex justify-between items-center mt-0.5 p-2.5 rounded border ${
              exceedsLimit
                ? 'bg-rose-50 border-rose-300'
                : 'bg-emerald-50 border-emerald-300'
            }`}
          >
            <div>
              <span className={`font-black text-[9.5pt] uppercase block ${exceedsLimit ? 'text-rose-800' : 'text-emerald-800'}`}>
                Tiempo Total de Evacuación Estimado {exceedsLimit ? '(EXCEDE 3 MIN)' : '(APTO)'}
              </span>
              <span className={`text-[0.68rem] font-bold block mt-0.5 ${exceedsLimit ? 'text-rose-700' : 'text-emerald-700'}`}>
                (~{((Number(calculatedTime) || 0) / 60).toFixed(1)} minutos requeridos para vaciar el sector)
              </span>
            </div>
            <span className={`font-mono font-black text-[1.45rem] shrink-0 ${exceedsLimit ? 'text-rose-700' : 'text-emerald-700'}`}>
              {calculatedTime} <span className="text-xs font-bold">seg</span>
            </span>
          </div>

          {data.uasEval && (
            <div className="grid grid-cols-3 gap-2 mt-1 pt-2 border-t border-slate-200 text-[7.5pt]">
              <div className="bg-white p-2 rounded border border-slate-200">
                <span className="text-[0.58rem] font-extrabold uppercase text-slate-500 block">Ancho Mínimo (Dec. 351/79)</span>
                <span className={`font-mono font-black ${data.uasEval.cumpleAnchoSalida ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {data.uasEval.uasRequeridas} UAS · ≥ {data.uasEval.anchoMinimoReglamentarioM} m {data.uasEval.cumpleAnchoSalida ? '✓' : '✗'}
                </span>
              </div>
              <div className="bg-white p-2 rounded border border-slate-200">
                <span className="text-[0.58rem] font-extrabold uppercase text-slate-500 block">Recorrido Máximo Admisible</span>
                <span className={`font-mono font-black ${data.uasEval.cumpleDistanciaRecorrido ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {maxDistance} m / {data.uasEval.distanciaMaximaAdmisibleM} m {data.uasEval.cumpleDistanciaRecorrido ? '✓' : '✗'}
                </span>
              </div>
              <div className="bg-white p-2 rounded border border-slate-200">
                <span className="text-[0.58rem] font-extrabold uppercase text-slate-500 block">RSET Total (con pre-mov.)</span>
                <span className="font-mono font-black text-slate-900">
                  {data.uasEval.rsetTotalSeg} seg ({(Number(data.uasEval.rsetTotalSeg) / 60).toFixed(1)} min)
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Conclusiones y Observaciones */}
        <h3 className="m-0 text-[9.5pt] font-black border-b-2 border-slate-900 pb-0.5 text-slate-900 mb-2 uppercase tracking-tight avoid-break">
          3. CONCLUSIONES Y RECOMENDACIONES
        </h3>
        <div
          style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
          className="avoid-break mb-3 border border-slate-300 border-l-4 border-l-amber-500 rounded p-2.5 min-h-[45px] bg-slate-50/60"
        >
          <p className="m-0 text-[8pt] text-slate-700 leading-relaxed">
            {data.observations ||
              (exceedsLimit
                ? 'ATENCIÓN: El tiempo estimado de evacuación supera el umbral de referencia de 3 minutos (180 s). Se recomienda ampliar el ancho útil de salidas, redistribuir la dotación o habilitar vías de escape adicionales conforme a Dec. 351/79 Anexo VII y NFPA 101.'
                : 'El tiempo de evacuación teórico resultante cumple con los parámetros aceptables de dinámica de fluidos y movimiento peatonal según NFPA 101 y Dec. 351/79. Se recomienda realizar simulacros prácticos periódicos para validar los tiempos en campo.')}
          </p>
        </div>

        {/* Bloque de Firmas y Pie de Página */}
        <div style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }} className="avoid-break mt-2">
          <PdfSignatures
            data={data}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: isEmergencyPlanDoc ? 'LÍDER DE BRIGADA' : 'EVALUADOR TÉCNICO',
                    subtitle: (displayEvaluator || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.evaluatorSignature || data.signatures?.evaluator || null,
                    isProfessional: false
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: proTitle,
                    subtitle: proName.toUpperCase(),
                    signatureUrl: proSig,
                    stampUrl: proStamp,
                    isProfessional: true,
                    license: proLic
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'RESPONSABLE SECTOR',
                    subtitle: 'Firma de Responsable',
                    signatureUrl: data.supervisorSignature || data.signatures?.manager || null,
                    isProfessional: false
                  }
                : null
            }
          />

          <PdfBrandingFooter />

          <div className="text-center mt-2 text-[0.6rem] text-slate-500 border-t border-slate-200 pt-1.5 font-medium">
            Documento elaborado por Asistente HYS · Plan de Emergencia y Simulación Teórica de Evacuación (NFPA 101 / Dec. 351/79).
          </div>
        </div>
      </div>
    </div>
  );
}
