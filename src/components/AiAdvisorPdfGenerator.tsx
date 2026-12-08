import React from 'react';
import { Sparkles, ShieldAlert, HardHat, Lightbulb, Gavel, CheckSquare, Layers } from 'lucide-react';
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

  return (
    <div className="w-full flex justify-center">
      <div
        id={elementId}
        className="pdf-container report-print print-area w-full max-w-[210mm] min-h-[297mm] p-[20mm] bg-white text-[#1e293b] shadow-sm rounded-[8px] box-border mx-auto text-[10pt]"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 15mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 5mm !important;
              width: 100% !important;
              max-width: none !important;
              border: none !important;
              border-radius: 0 !important;
            }
          `}
        </style>

        {/* Header */}
        <div className="flex justify-between items-center border-b-2 border-blue-600 pb-6 mb-8">
          <div>
            <h1 className="m-0 text-blue-600 text-[24pt] font-black flex items-center gap-3">
              <Sparkles size={24} /> ASISTENTE H&amp;S
            </h1>
            <p className="m-0 text-[10pt] text-[#475569] uppercase">
              Análisis de Seguridad con Inteligencia Artificial
            </p>
          </div>
          <div className="flex items-center justify-end h-[60px]">
            <CompanyLogo style={{ maxHeight: '48px', maxWidth: '140px', objectFit: 'contain' }} />
          </div>
        </div>

        {/* Info Block */}
        <div className="bg-[#f8fafc] p-6 rounded-[8px] border border-[#e2e8f0] mb-8">
          <p className="m-0 mb-2 text-[9pt] text-[#64748b] font-bold uppercase">Tarea Analizada</p>
          <p className="m-0 font-extrabold text-[14pt] text-[#0f172a] leading-tight">{data.task}</p>
          <p className="m-0 mt-3 text-[9pt] text-[#64748b]">
            Fecha de consulta: {data.date ? new Date(data.date).toLocaleString() : new Date().toLocaleString()}
            {data.sector && data.sector !== 'general' ? ` • Rubro: ${String(data.sector).toUpperCase()}` : ''}
            {data.source === 'local-engine' ? ' • Motor Experto EHS Local' : ' • Asesor IA'}
          </p>
        </div>

        {/* Analysis Sections */}
        <div className="grid grid-cols-1 gap-6 mb-8">
          {data.planDeAccion?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0284c7] mb-3 border-b-2 border-[#e2e8f0] pb-2">
                <CheckSquare size={20} />
                <h3 className="m-0 text-[12pt] font-extrabold">Plan de Acción y Procedimientos</h3>
              </div>
              <ol className="m-0 pl-6 text-[#334155] text-[10pt] leading-relaxed list-decimal">
                {data.planDeAccion.map((item: string, i: number) => (
                  <li key={i} className="mb-1">{item}</li>
                ))}
              </ol>
            </div>
          )}

          {data.riesgos?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#ef4444] mb-3 border-b-2 border-[#e2e8f0] pb-2">
                <ShieldAlert size={20} />
                <h3 className="m-0 text-[12pt] font-extrabold">Riesgos Detectados</h3>
              </div>
              <ul className="m-0 pl-6 text-[#334155] text-[10pt] leading-relaxed list-disc">
                {data.riesgos.map((item: string, i: number) => (
                  <li key={i} className="mb-1">{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.epp?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#3b82f6] mb-3 border-b-2 border-[#e2e8f0] pb-2">
                <HardHat size={20} />
                <h3 className="m-0 text-[12pt] font-extrabold">EPP Recomendado</h3>
              </div>
              <ul className="m-0 pl-6 text-[#334155] text-[10pt] leading-relaxed list-disc">
                {data.epp.map((item: string, i: number) => (
                  <li key={i} className="mb-1">{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.recomendaciones?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#10b981] mb-3 border-b-2 border-[#e2e8f0] pb-2">
                <Lightbulb size={20} />
                <h3 className="m-0 text-[12pt] font-extrabold">Medidas Preventivas</h3>
              </div>
              <ul className="m-0 pl-6 text-[#334155] text-[10pt] leading-relaxed list-disc">
                {data.recomendaciones.map((item: string, i: number) => (
                  <li key={i} className="mb-1">{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.normativa?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#8b5cf6] mb-3 border-b-2 border-[#e2e8f0] pb-2">
                <Gavel size={20} />
                <h3 className="m-0 text-[12pt] font-extrabold">Marco Legal ({countryLabel})</h3>
              </div>
              <ul className="m-0 pl-6 text-[#334155] text-[10pt] leading-relaxed list-disc">
                {data.normativa.map((item: string, i: number) => (
                  <li key={i} className="mb-1">{item}</li>
                ))}
              </ul>
            </div>
          )}

          {data.modulosRecomendados?.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-[#0d9488] mb-3 border-b-2 border-[#e2e8f0] pb-2">
                <Layers size={20} />
                <h3 className="m-0 text-[12pt] font-extrabold">Módulos Recomendados de la Plataforma</h3>
              </div>
              <ul className="m-0 pl-6 text-[#334155] text-[10pt] leading-relaxed list-disc">
                {data.modulosRecomendados.map((mod: any, i: number) => (
                  <li key={i} className="mb-1">
                    <strong>{mod.nombre} ({mod.ruta}):</strong> {mod.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Signature Row */}
        <PdfSignatures data={data} />
        <PdfBrandingFooter />
      </div>
    </div>
  );
}
