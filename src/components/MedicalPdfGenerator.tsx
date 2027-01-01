import React from 'react';
import { HeartPulse, CheckCircle2, XCircle, AlertTriangle, Building2, User, Calendar, Shield, ArrowUpRight, Truck, Zap, QrCode, Stethoscope, AlertCircle, Clock, Lock } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import { QRCodeSVG } from 'qrcode.react';
import { normalizeClearanceState, type MedicalRecord, type MedicalExamType, type MedicalFitnessVerdict } from '../types/medical';

interface MedicalPdfGeneratorProps {
  medicalData: Partial<MedicalRecord> | any;
  showSignatures?: { operator: boolean; supervisor: boolean; professional: boolean };
  confidentialMode?: boolean;
  pdfElementId?: string;
}

function resolveProfessional(data: any) {
  let actSignature = data?.professionalSignature || null;
  let actStamp = data?.professionalStamp || null;
  let actName = data?.professionalName || null;
  let actLic = data?.professionalLicense || null;
  let actTitle = data?.professionalTitle || null;

  if (!actSignature || !actName || !actStamp) {
    try {
      const lsPersonal = typeof window !== 'undefined' ? localStorage.getItem('personalData') : null;
      const lsStamp = typeof window !== 'undefined' ? localStorage.getItem('signatureStampData') : null;
      const legacySig = typeof window !== 'undefined' ? localStorage.getItem('capturedSignature') : null;

      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        if (!actSignature && parsed.signature) actSignature = parsed.signature;
        if (!actStamp && parsed.stamp) actStamp = parsed.stamp;
      } else if (!actSignature && legacySig) {
        actSignature = legacySig;
      }

      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        actName = actName || pd.name || pd.fullName || null;
        actLic = actLic || pd.license || pd.matricula || null;
        actTitle = actTitle || pd.profession || pd.profesion || pd.title || null;
      }
    } catch {
      /* ignore */
    }
  }

  return { actSignature, actStamp, actName, actLic, actTitle };
}

export default function MedicalPdfGenerator({
  medicalData,
  showSignatures: propShowSignatures,
  confidentialMode = false,
  pdfElementId = 'pdf-content'
}: MedicalPdfGeneratorProps) {
  if (!medicalData) return null;

  const data = medicalData;
  const showSignatures = data.showSignatures || propShowSignatures || {
    operator: true,
    supervisor: true,
    professional: true
  };
  const { actSignature, actStamp, actName, actLic, actTitle } = resolveProfessional(data);

  const now = new Date();
  const isExpired = data.expirationDate && new Date(data.expirationDate) < now;

  let resultLabel = 'APTO (A) · SIN RESTRICCIONES';
  let resultBg = 'bg-emerald-600';
  let resultBorderColor = 'border-emerald-300';
  let resultBoxBg = 'bg-emerald-50';

  if (data.result === 'no_apto') {
    resultLabel = 'NO APTO (D) · NO REÚNE CONDICIONES PSICOFÍSICAS';
    resultBg = 'bg-rose-600';
    resultBorderColor = 'border-rose-300';
    resultBoxBg = 'bg-rose-50';
  } else if (data.result === 'no_apto_temporario') {
    resultLabel = 'NO APTO TEMPORARIO (E) · CUADRO AGUDO EN TRATAMIENTO';
    resultBg = 'bg-indigo-600';
    resultBorderColor = 'border-indigo-300';
    resultBoxBg = 'bg-indigo-50';
  } else if (isExpired) {
    resultLabel = 'VENCIDO · REQUIERE RENOVACIÓN CLÍNICA OBLIGATORIA';
    resultBg = 'bg-rose-600';
    resultBorderColor = 'border-rose-300';
    resultBoxBg = 'bg-rose-50';
  } else if (data.result === 'apto_con_restricciones') {
    resultLabel = 'APTO CON RESTRICCIONES (C) · LIMITACIONES OPERATIVAS';
    resultBg = 'bg-amber-600';
    resultBorderColor = 'border-amber-300';
    resultBoxBg = 'bg-amber-50';
  } else if (data.result === 'apto_con_preexistencias' || data.result === 'preexistencias') {
    resultLabel = 'APTO CON PREEXISTENCIAS (B) · ASENTADAS ANTE A.R.T.';
    resultBg = 'bg-amber-600';
    resultBorderColor = 'border-amber-300';
    resultBoxBg = 'bg-amber-50';
  }

  const examTypeLabels: Record<string, string> = {
    preocupacional: 'Preocupacional o de Ingreso (Art. 2° Res. SRT 37/10)',
    periodico: 'Periódico de Salud Ocupacional / ESOP (Art. 3° Res. SRT 37/10)',
    transferencia: 'Previo a Transferencia de Actividad (Art. 4° Res. SRT 37/10)',
    cambio_tarea: 'Previo a Transferencia de Actividad (Art. 4° Res. SRT 37/10)',
    ausencia_prolongada: 'Posterior a Ausencia Prolongada (Art. 5° Res. SRT 37/10)',
    reincorporacion: 'Posterior a Ausencia Prolongada (Art. 5° Res. SRT 37/10)',
    egreso: 'De Egreso o Terminación Laboral (Art. 6° Res. SRT 37/10)'
  };

  const docId = data.id ? String(data.id).slice(-8).toUpperCase() : 'S/N';

  return (
    <div
      id={pdfElementId}
      data-orientation="portrait"
      className="pdf-container print-area medical-pdf-root bg-white text-slate-900 font-sans p-3 sm:p-3.5 max-w-[210mm] mx-auto shadow-none print:shadow-none print:p-0"
      style={{ boxSizing: 'border-box', paddingBottom: '6px' }}
    >
      <style type="text/css">{`
        @media screen and (max-width: 640px) {
          .medical-pdf-root {
            padding: 12px !important;
          }
          .medical-pdf-root .med-header-row {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 8px !important;
          }
          .medical-pdf-root .med-header-meta {
            text-align: left !important;
          }
          .medical-pdf-root .med-banner-row {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 8px !important;
          }
          .medical-pdf-root .med-banner-exp {
            text-align: left !important;
            border-left: none !important;
            padding-left: 0 !important;
            border-top: 1px solid rgba(148,163,184,0.35);
            padding-top: 6px;
            width: 100%;
          }
          .medical-pdf-root .med-info-grid {
            grid-template-columns: 1fr !important;
          }
          .medical-pdf-root .med-info-grid > div {
            grid-column: span 1 / span 1 !important;
          }
          .medical-pdf-root .med-hab-grid {
            grid-template-columns: 1fr !important;
          }
          .medical-pdf-root .med-hab-grid > div {
            grid-column: span 1 / span 1 !important;
          }
          .medical-pdf-root .pdf-legal-box {
            flex-wrap: wrap !important;
            justify-content: center !important;
          }
          .medical-pdf-root .pdf-brand {
            flex-direction: column !important;
            align-items: flex-start !important;
          }
        }
      `}</style>
      <style type="text/css" media="print">{`
        @page { size: A4 portrait; margin: 5mm 7mm; }
        body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        .medical-pdf-root {
          padding: 0 !important;
        }
        .medical-pdf-root .pdf-brand-container {
          margin-top: 0.2rem !important;
          padding-top: 0.25rem !important;
          padding-bottom: 0 !important;
          margin-bottom: 0 !important;
        }
        .medical-pdf-root .pdf-legal-box {
          padding: 0.35rem 0.55rem !important;
        }
        .medical-pdf-root .pdf-legal-text {
          font-size: 0.54rem !important;
          line-height: 1.3 !important;
        }
        .medical-pdf-root .pdf-brand {
          margin-top: 0.25rem !important;
        }
        .avoid-break, .pdf-signatures-wrapper, .pdf-brand-container {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
      `}</style>

      {/* Encabezado Membretado Oficial */}
      <div
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className="med-header-row flex items-center justify-between pb-1.5 border-b-2 border-slate-900 mb-1.5 avoid-break"
      >
        <div className="flex items-center gap-2.5">
          <CompanyLogo className="h-8 w-auto object-contain" />
          <div>
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 text-[6.3pt] font-black uppercase tracking-wider mb-0.5">
              <Stethoscope size={10} className="text-amber-600" /> Legajo Técnico HyS · Ley 19.587 · Res. S.R.T. N° 37/2010
            </div>
            <h1 className="text-[12.5px] font-black uppercase text-slate-900 tracking-tight m-0 leading-tight">
              FICHA DE REGISTRO Y SEGUIMIENTO DE APTITUD MÉDICA
            </h1>
            <p className="text-[7.2pt] font-bold text-slate-500 uppercase tracking-wide m-0 leading-tight">
              Control en Legajo Técnico de Higiene y Seguridad — Res. SRT N° 37/2010
            </p>
          </div>
        </div>
        <div className="med-header-meta text-right shrink-0">
          <span className="inline-block bg-slate-900 text-white text-[9px] font-mono font-black px-2 py-0.5 rounded">
            REGISTRO Nº {docId}
          </span>
          <p className="text-[7.5pt] font-extrabold text-slate-600 m-0 mt-0.5">
            FECHA: {data.examDate ? new Date(data.examDate).toLocaleDateString('es-AR') : '-'}
          </p>
        </div>
      </div>

      {/* Banner de Resultado Clínico Principal */}
      <div
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className={`med-banner-row p-1.5 px-2.5 rounded-lg border-2 ${resultBorderColor} ${resultBoxBg} mb-1.5 flex items-center justify-between avoid-break`}
      >
        <div>
          <span className="text-[7pt] font-black text-slate-500 uppercase tracking-widest block leading-tight">
            DICTAMEN REGISTRADO DEL SERVICIO DE MEDICINA DEL TRABAJO (RES. SRT 37/10)
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={`${resultBg} text-white font-black text-[10px] px-2 py-0.5 rounded uppercase tracking-wide`}>
              {resultLabel}
            </span>
          </div>
        </div>
        <div className="med-banner-exp text-right border-l border-slate-300/80 pl-3 shrink-0">
          <span className="text-[7pt] font-extrabold text-slate-500 block uppercase leading-tight">VENCIMIENTO DE APTITUD</span>
          <span className={`text-[11px] font-black ${isExpired ? 'text-rose-600' : 'text-slate-900'}`}>
            {data.expirationDate ? new Date(data.expirationDate).toLocaleDateString('es-AR') : 'Sin fecha'}
          </span>
          {isExpired && (
            <span className="text-[6.5pt] font-bold text-rose-600 block uppercase leading-none">Vencido</span>
          )}
        </div>
      </div>

      {/* Datos Filiatorios del Trabajador, Empresa y Médico */}
      <div
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className="mb-1.5 border border-slate-300 rounded-lg overflow-hidden avoid-break"
      >
        <div className="bg-slate-900 border-b-2 border-amber-500 text-white text-[8.5px] font-black px-2.5 py-1 uppercase tracking-wider flex items-center gap-1.5">
          <User size={10} className="text-amber-400" /> 1. DATOS DEL TRABAJADOR, EMPRESA EMPLEADORA Y SERVICIO MÉDICO
        </div>
        <div className="med-info-grid grid grid-cols-3 gap-x-3 gap-y-1 p-1.5 px-2.5 text-xs bg-slate-50/60">
          <div>
            <span className="text-[7pt] font-black text-slate-400 uppercase block leading-none">Nombre y Apellido</span>
            <span className="font-black text-slate-900 text-[10.5px]">{data.workerName || '______________________'}</span>
          </div>
          <div>
            <span className="text-[7pt] font-black text-slate-400 uppercase block leading-none">C.U.I.L. / D.N.I.</span>
            <span className="font-extrabold font-mono text-slate-900 text-[10.5px]">{data.dni || '__________________'}</span>
          </div>
          <div>
            <span className="text-[7pt] font-black text-slate-400 uppercase block leading-none">Puesto / Función</span>
            <span className="font-extrabold text-slate-900 text-[10.5px]">{data.jobTitle || '__________________'}</span>
          </div>
          <div>
            <span className="text-[7pt] font-black text-slate-400 uppercase block leading-none">Razón Social Empleador</span>
            <span className="font-bold text-slate-800 text-[10.5px]">
              {data.company || '__________________'} {data.cuitEmpresa ? `(CUIT: ${data.cuitEmpresa})` : ''}
            </span>
          </div>
          <div>
            <span className="text-[7pt] font-black text-slate-400 uppercase block leading-none">Aseguradora (A.R.T.)</span>
            <span className="font-bold text-slate-800 text-[10.5px]">{data.artNombre?.trim() || '______________________'}</span>
          </div>
          <div>
            <span className="text-[7pt] font-black text-slate-400 uppercase block leading-none">Tipo de Examen Practicado</span>
            <span className="font-bold text-slate-800 text-[10px] leading-tight block">{examTypeLabels[data.examType] || data.examType || '__________________'}</span>
          </div>
          <div className="col-span-2 border-t border-slate-200 pt-1">
            <span className="text-[6.8pt] font-black text-slate-400 uppercase block leading-none">Centro Evaluador / Clínica Laboral</span>
            <span className="font-bold text-slate-700 text-[10px]">{data.clinic?.trim() || '________________________________________'}</span>
          </div>
          <div className="border-t border-slate-200 pt-1">
            <span className="text-[6.8pt] font-black text-slate-400 uppercase block leading-none">Médico Evaluador Otorgante</span>
            <span className="font-bold text-slate-900 text-[10px]">
              {data.doctor?.trim()
                ? `${data.doctor.trim()}${data.doctorLicense ? ` (Mat: ${data.doctorLicense})` : ''}`
                : '______________________'}
            </span>
          </div>
        </div>
      </div>

      {/* Matriz de Habilitaciones Especiales para Tareas de Alto Riesgo */}
      <div
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className="mb-1.5 border border-slate-300 rounded-lg overflow-hidden avoid-break"
      >
        <div className="bg-slate-900 border-b-2 border-amber-500 text-white text-[8.5px] font-black px-2.5 py-1 uppercase tracking-wider flex items-center gap-1.5">
          <Shield size={10} className="text-amber-400" /> 2. HABILITACIONES CLÍNICAS PARA TAREAS DE ALTO RIESGO
        </div>
        <div className="med-hab-grid grid grid-cols-2 gap-1 p-1.5 bg-white">
          {[
            {
              state: normalizeClearanceState(data.allowHeight, data.result),
              title: 'Trabajo en Altura (> 2.00 m)',
              sub: 'Res. SRT 61/23 · ECG sin arritmias/vértigo',
              icon: <ArrowUpRight size={12} className="shrink-0" />,
            },
            {
              state: normalizeClearanceState(data.allowConfined, data.result),
              title: 'Espacios Confinados',
              sub: 'Res. SRT 953/10 · Espirometría / Sin claustrofobia',
              icon: <Shield size={12} className="shrink-0" />,
            },
            {
              state: normalizeClearanceState(data.allowMachinery, data.result),
              title: 'Autoelevador / Clark / Maquinaria',
              sub: 'Dec. 351/79 · Psicotécnico / Agudeza visual',
              icon: <Truck size={12} className="shrink-0" />,
            },
            {
              state: normalizeClearanceState(data.allowElectrical, data.result),
              title: 'Trabajos con Tensión / Riesgo Eléctrico',
              sub: 'Dec. 351/79 Cap. 14 · Visión cromática (Ishihara)',
              icon: <Zap size={12} className="shrink-0" />,
            },
            {
              state: normalizeClearanceState(data.allowNightShift, data.result),
              title: 'Turno Nocturno / Trabajo Solitario',
              sub: 'Ley 19.587 · Evaluación psicofísica compatible',
              icon: <Clock size={12} className="shrink-0" />,
              fullSpan: true,
            },
          ].map((h) => {
            const isYes = h.state === 'si';
            const isNo = h.state === 'no';
            return (
              <div
                key={h.title}
                className={`${h.fullSpan ? 'col-span-2' : ''} px-2 py-1 rounded border flex items-center justify-between ${
                  isYes
                    ? 'bg-emerald-50 border-emerald-300'
                    : isNo
                    ? 'bg-rose-50 border-rose-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className={isYes ? 'text-emerald-700' : isNo ? 'text-rose-600' : 'text-slate-400'}>
                    {h.icon}
                  </span>
                  <div>
                    <span className="text-[9.8px] font-black text-slate-900 block leading-tight">{h.title}</span>
                    <span className="text-[6.6pt] text-slate-500 font-medium leading-tight block">{h.sub}</span>
                  </div>
                </div>
                <span
                  className={`text-[7pt] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                    isYes
                      ? 'bg-emerald-600 text-white'
                      : isNo
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isYes ? 'HABILITADO' : isNo ? 'NO HABILITADO' : 'N/A'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Batería de Estudios Realizados */}
        {Array.isArray(data.estudiosRealizados) && data.estudiosRealizados.length > 0 && (
          <div className="px-2 py-1 bg-slate-50/80 border-t border-slate-200">
            <span className="text-[6.8pt] font-black uppercase text-slate-500 block mb-0.5">
              Batería de Estudios Realizados ({data.estudiosRealizados.length}):
            </span>
            <div className="flex flex-wrap gap-1">
              {data.estudiosRealizados.map((study: string) => (
                <span
                  key={study}
                  className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-[7pt] font-bold"
                >
                  ✓ {study}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Preexistencias y Restricciones Clínicas */}
      <div
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className="mb-1.5 border border-slate-300 rounded-lg overflow-hidden avoid-break"
      >
        <div className="bg-slate-900 border-b-2 border-amber-500 text-white text-[8.5px] font-black px-2.5 py-1 uppercase tracking-wider flex items-center gap-1.5">
          <AlertCircle size={10} className="text-amber-400" /> 3. PREEXISTENCIAS, RESTRICCIONES Y OBSERVACIONES CLÍNICAS
        </div>
        <div className="p-1.5 px-2.5 text-xs bg-slate-50/60 space-y-1">
          {data.preexistencias && (
            <div className="p-1 px-1.5 rounded bg-amber-50 border border-amber-200">
              <span className="text-[6.8pt] font-black uppercase text-amber-800 flex items-center gap-1">
                {confidentialMode && <Lock size={9} />} Patologías Preexistentes Declaradas:
              </span>
              <p className="m-0 text-amber-950 font-medium text-[9.8px]">
                {confidentialMode
                  ? 'Preexistencias asentadas en legajo médico confidencial (Ley N° 26.529 de Derechos del Paciente).'
                  : data.preexistencias}
              </p>
            </div>
          )}
          {data.restricciones && (
            <div className="p-1 px-1.5 rounded bg-rose-50 border border-rose-200">
              <span className="text-[6.8pt] font-black uppercase text-rose-800 block">Restricciones Operativas Indicadas:</span>
              <p className="m-0 text-rose-950 font-medium text-[9.8px]">{data.restricciones}</p>
            </div>
          )}
          <div>
            <span className="text-[6.8pt] font-black uppercase text-slate-500 block">Observaciones del Registro:</span>
            <p className="m-0 text-slate-700 leading-snug font-medium text-[9.8px]">
              {confidentialMode && data.notes
                ? 'Observaciones clínicas resguardadas en legajo confidencial (Ley N° 26.529).'
                : data.notes
                ? data.notes
                : 'Sin observaciones particulares asentadas en el dictamen médico recibido.'}
            </p>
          </div>
        </div>
      </div>

      {/* Firmas Digitalizadas + Pie Legal agrupados para cerrar en 1 sola página */}
      <div
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className="avoid-break avoid-break-strictly break-inside-avoid pdf-signatures-wrapper"
      >
        <PdfSignatures
          compact={true}
          hideFooter={true}
          data={{
            ...data,
            showSignatures,
            professionalSignature: actSignature,
            professionalStamp: actStamp,
            professionalName: actName,
            professionalLicense: actLic,
            professionalTitle: actTitle
          }}
          box1={showSignatures?.operator !== false ? {
            title: 'NOTIFICACIÓN DEL TRABAJADOR',
            subtitle: (data.workerName || 'FIRMA Y ACLARACIÓN').toUpperCase(),
            signatureUrl: data.operatorSignature || null,
            isProfessional: false
          } : null}
          box2={showSignatures?.supervisor !== false ? {
            title: 'MÉDICO EVALUADOR LABORAL',
            subtitle: (data.doctor?.trim() || 'FIRMA Y SELLO MÉDICO').toUpperCase(),
            signatureUrl: data.supervisorSignature || null,
            license: data.doctorLicense || null,
            isProfessional: false
          } : null}
          box3={showSignatures?.professional !== false ? {
            title: (actTitle || 'PROFESIONAL HIGIENE Y SEGURIDAD').toUpperCase(),
            subtitle: (actName || 'REGISTRO H&S').toUpperCase(),
            signatureUrl: actSignature || null,
            stampUrl: actStamp || null,
            isProfessional: true,
            license: actLic || null,
            profession: actTitle || null
          } : null}
        />

        <PdfBrandingFooter
          legalVariant="medical"
          signedByLabel="Registrado por"
          documentId={`MED-${docId}`}
          signedBy={actName || undefined}
        />
      </div>
    </div>
  );
}

