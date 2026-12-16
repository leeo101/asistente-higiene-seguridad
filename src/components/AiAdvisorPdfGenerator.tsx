import React from 'react';
import { Sparkles, ShieldAlert, HardHat, Lightbulb, Gavel, CheckSquare, Layers, MessageSquarePlus } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';

export default function AiAdvisorPdfGenerator({
  data,
  elementId = 'pdf-content-ai'
}: {
  data: any;
  elementId?: string;
}): React.ReactElement | null {
  if (!data) return null;

  let personalData: any = {};
  try {
    personalData = JSON.parse(localStorage.getItem('personalData') || '{}');
  } catch {
    personalData = {};
  }

  const countryRaw = (data.country || personalData.country || 'argentina').toLowerCase();
  const countryLabel =
    countryRaw === 'chile' ? 'Chile' :
    countryRaw === 'argentina' ? 'Argentina' :
    countryRaw === 'bolivia' ? 'Bolivia' :
    countryRaw === 'paraguay' ? 'Paraguay' :
    countryRaw === 'uruguay' ? 'Uruguay' : 'Local';

  const narrativeLines = data.chatResponse
    ? String(data.chatResponse)
        .replace(/[#*`]/g, '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="w-full flex justify-center">
      <div
        id={elementId}
        className="pdf-container report-print print-area w-full max-w-[210mm] min-h-[297mm] p-[18mm] bg-white text-[#0f172a] rounded-md border border-[#e2e8f0] box-border mx-auto text-[10pt]"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 14mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 4mm !important;
              width: 100% !important;
              max-width: none !important;
              border: none !important;
              border-radius: 0 !important;
            }
          `}
        </style>

        {/* Industrial Técnico Header */}
        <div className="flex justify-between items-center border-b-2 border-[#0f172a] pb-4 mb-6">
          <div>
            <div className="font-mono text-[8pt] font-bold uppercase tracking-widest text-[#64748b] mb-1">
              INFORME TÉCNICO · ASISTENTE HYS
            </div>
            <h1 className="m-0 text-[#0f172a] text-[18pt] font-extrabold tracking-tight">
              Análisis Preventivo y Normativo
            </h1>
            <p className="m-0 mt-1 text-[9pt] text-[#475569]">
              {data.source === 'local-engine' ? 'Motor Experto EHS Local (Offline)' : 'Asesor de Seguridad con IA'}
              {' · '}Marco legal: {countryLabel}
            </p>
          </div>
          <div className="flex items-center justify-end h-[52px]">
            <CompanyLogo style={{ maxHeight: '44px', maxWidth: '130px', objectFit: 'contain' }} />
          </div>
        </div>

        {/* Info Block */}
        <div className="bg-[#f8fafc] p-4 rounded-md border border-[#e2e8f0] border-l-4 border-l-[#f59e0b] mb-6">
          <p className="m-0 mb-1 font-mono text-[8pt] text-[#64748b] font-bold uppercase tracking-wider">
            Tarea / Consulta Analizada
          </p>
          <p className="m-0 font-bold text-[12pt] text-[#0f172a] leading-snug">{data.task}</p>
          <p className="m-0 mt-2 font-mono text-[8pt] text-[#64748b]">
            FECHA: {data.date ? new Date(data.date).toLocaleString() : new Date().toLocaleString()}
            {data.sector && data.sector !== 'general' ? ` · RUBRO: ${String(data.sector).toUpperCase()}` : ''}
            {personalData.empresa || personalData.company ? ` · EMPRESA: ${personalData.empresa || personalData.company}` : ''}
          </p>
        </div>

        {/* Analysis Sections */}
        <div className="grid grid-cols-1 gap-5 mb-6">
          {narrativeLines.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <Sparkles size={15} className="text-[#f59e0b]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Guía Técnica del Asesor</h3>
              </div>
              <div className="text-[#334155] text-[9.5pt] leading-relaxed space-y-1.5">
                {narrativeLines.map((line, i) => (
                  <p key={i} className="m-0">{line}</p>
                ))}
              </div>
            </div>
          )}

          {data.planDeAccion?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <CheckSquare size={15} className="text-[#f59e0b]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Plan de Acción y Procedimientos</h3>
              </div>
              <ol className="m-0 pl-5 text-[#334155] text-[9.5pt] leading-relaxed list-decimal space-y-1">
                {data.planDeAccion.map((item: string, i: number) => (
                  <li key={i}>{String(item).replace(/^(Paso\s*\d+\s*[:.-]?\s*|\d+[.)-]\s*)/i, '')}</li>
                ))}
              </ol>
            </div>
          )}

          {data.riesgos?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <ShieldAlert size={15} className="text-[#dc2626]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Riesgos Detectados</h3>
              </div>
              <ul className="m-0 pl-5 text-[#334155] text-[9.5pt] leading-relaxed list-disc space-y-1">
                {data.riesgos.map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.epp?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <HardHat size={15} className="text-[#f59e0b]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">EPP Recomendado</h3>
              </div>
              <ul className="m-0 pl-5 text-[#334155] text-[9.5pt] leading-relaxed list-disc space-y-1">
                {data.epp.map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.recomendaciones?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <Lightbulb size={15} className="text-[#16a34a]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Medidas Preventivas</h3>
              </div>
              <ul className="m-0 pl-5 text-[#334155] text-[9.5pt] leading-relaxed list-disc space-y-1">
                {data.recomendaciones.map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.normativa?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <Gavel size={15} className="text-[#475569]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Marco Legal ({countryLabel})</h3>
              </div>
              <ul className="m-0 pl-5 text-[#334155] text-[9.5pt] leading-relaxed list-disc space-y-1">
                {data.normativa.map((item: string, i: number) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.modulosRecomendados?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <Layers size={15} className="text-[#475569]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Módulos Recomendados de la Plataforma</h3>
              </div>
              <ul className="m-0 pl-5 text-[#334155] text-[9.5pt] leading-relaxed list-disc space-y-1">
                {data.modulosRecomendados.map((mod: any, i: number) => (
                  <li key={i}>
                    <strong>{mod.nombre} ({mod.ruta}):</strong> {mod.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.followUps?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0f172a] mb-2.5 border-b border-[#e2e8f0] pb-1.5">
                <MessageSquarePlus size={15} className="text-[#475569]" />
                <h3 className="m-0 text-[10.5pt] font-bold uppercase tracking-wide">Profundizaciones / Repreguntas</h3>
              </div>
              <div className="space-y-2">
                {data.followUps.map((fu: any, i: number) => (
                  <div key={fu.id || i} className="p-2.5 rounded bg-[#f8fafc] border border-[#e2e8f0] text-[9pt]">
                    <div className="font-bold text-[#0f172a] mb-0.5">Pregunta: {fu.question}</div>
                    <div className="text-[#334155] whitespace-pre-line">
                      {String(fu.answer || fu.summary).replace(/[#*`]/g, '')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Nota técnica de validación */}
        <div className="p-3 mb-6 rounded bg-[#f8fafc] border border-[#e2e8f0] text-[8pt] text-[#64748b] italic leading-relaxed">
          Nota técnica: Análisis orientativo generado por Asistente HYS. Su aplicación en obra o planta queda sujeta a verificación y validación en campo por el profesional matriculado interviniente.
        </div>

        {/* Signature Row */}
        <PdfSignatures data={data} />
        <PdfBrandingFooter />
      </div>
    </div>
  );
}
