import React, { useRef } from 'react';
import { MapPin, Calendar, User, AlertCircle, AlertTriangle, ShieldCheck, Camera, FileText, CheckCircle2, Building2 } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { getCountryNormativa } from '../data/legislationData';
import { safeJsonParse } from '../utils/storageHelper';
import { formatStopCardLocalDate } from '../utils/stopCardHelpers';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { DEFAULT_PROFESSION } from '../data/professionOptions';

export default function StopCardPdfGenerator({ card }: { card: any }): React.ReactElement | null {
  const componentRef = useRef<HTMLDivElement>(null);

  if (!card) return null;

  const savedData = localStorage.getItem('personalData');
  const userCountry = savedData ? safeJsonParse<any>(savedData, {}).country || 'argentina' : 'argentina';
  const countryNorms = getCountryNormativa(userCountry);
  const savedPro = getSavedProfessionalData();
  const proTitle = (savedPro.profession || DEFAULT_PROFESSION).toUpperCase();

  const getTypeConfig = (type: string) => {
    switch (type) {
      case 'Condición Insegura':
        return {
          color: '#D97706',
          bg: '#FFFBEB',
          border: '#F59E0B',
          icon: <AlertCircle size={24} strokeWidth={2.5} />,
          label: 'CONDICIÓN INSEGURA'
        };
      case 'Acto Inseguro':
        return {
          color: '#DC2626',
          bg: '#FEF2F2',
          border: '#DC2626',
          icon: <AlertTriangle size={24} strokeWidth={2.5} />,
          label: 'ACTO INSEGURO'
        };
      case 'Casi Accidente':
        return {
          color: '#DC2626',
          bg: '#FEF2F2',
          border: '#DC2626',
          icon: <AlertTriangle size={24} strokeWidth={2.5} />,
          label: 'CASI ACCIDENTE'
        };
      case 'Acto Seguro':
        return {
          color: '#16A34A',
          bg: '#F0FDF4',
          border: '#16A34A',
          icon: <ShieldCheck size={24} strokeWidth={2.5} />,
          label: 'ACTO SEGURO'
        };
      default:
        return {
          color: '#0F172A',
          bg: '#F8FAFC',
          border: '#64748B',
          icon: <AlertCircle size={24} strokeWidth={2.5} />,
          label: type || 'OBSERVACIÓN'
        };
    }
  };

  const typeConfig = getTypeConfig(card.type);
  const formattedDate = formatStopCardLocalDate(card.date);

  return (
    <div className="w-full flex justify-center bg-white text-slate-900">
      <div
        id="stop-card-pdf-content"
        className="pdf-container print-area w-full max-w-[210mm] min-h-[297mm] p-[12mm_16mm] bg-white text-slate-900 box-border mx-auto font-sans text-[9pt]"
        style={{ background: '#ffffff', color: '#0f172a' }}
        ref={componentRef}
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 10mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: #ffffff !important; color: #0f172a !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 8mm !important;
              width: 100% !important;
              max-width: none !important;
              border-radius: 0 !important;
            }
            .avoid-break { page-break-inside: avoid !important; break-inside: avoid !important; }
          `}
        </style>

        {/* Encabezado Industrial Técnico (#0F172A + #F59E0B) */}
        <div
          style={{
            backgroundColor: '#0F172A',
            color: '#FFFFFF',
            borderBottom: '3px solid #F59E0B',
            padding: '14px 18px',
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
          className="avoid-break"
        >
          <div className="flex items-center gap-3">
            <div style={{ background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.4)', padding: '8px', borderRadius: '6px' }}>
              <AlertTriangle size={22} color="#F59E0B" strokeWidth={2.5} />
            </div>
            <div>
              <div style={{ color: '#F59E0B', fontSize: '7pt', fontFamily: 'monospace', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                PROGRAMA DE OBSERVACIÓN PREVENTIVA · {countryNorms?.general || 'LEY 19.587'}
              </div>
              <h1 style={{ color: '#FFFFFF', margin: '2px 0 0 0', fontSize: '16pt', fontWeight: 900, textTransform: 'uppercase', lineHeight: 1.1 }}>
                TARJETA STOP
              </h1>
              <p style={{ color: '#CBD5E1', margin: '2px 0 0 0', fontSize: '7.8pt', fontWeight: 600 }}>
                Seguridad Basada en el Comportamiento y Control de Desvíos
              </p>
            </div>
          </div>

          <div className="ml-4 shrink-0 text-right flex flex-col items-end gap-1">
            <CompanyLogo style={{ maxHeight: '36px', maxWidth: '125px', objectFit: 'contain' }} />
            <div style={{ color: '#94A3B8', fontSize: '6.5pt', fontFamily: 'monospace', fontWeight: 700, textTransform: 'uppercase' }}>
              ID #{String(card.id || '').slice(-6) || 'STOP'}
            </div>
          </div>
        </div>

        {/* Clasificación del Hallazgo */}
        <div
          style={{
            backgroundColor: typeConfig.bg,
            border: `1.5px solid ${typeConfig.border}`,
            borderLeft: `6px solid ${typeConfig.color}`
          }}
          className="flex items-center gap-4 p-4 rounded-md mb-4 avoid-break"
        >
          <div
            style={{ color: typeConfig.color, borderColor: `${typeConfig.border}50` }}
            className="flex items-center justify-center bg-white rounded-md p-2.5 border shrink-0"
          >
            {typeConfig.icon}
          </div>
          <div className="flex-1">
            <div className="text-[7.5pt] text-slate-500 font-bold uppercase tracking-wider">
              Clasificación del Hallazgo
            </div>
            <div style={{ color: typeConfig.color }} className="text-[16pt] font-black leading-tight uppercase">
              {typeConfig.label}
            </div>
          </div>
          <div className="text-right font-mono text-[8.5pt] text-slate-700">
            <div className="font-bold">{formattedDate}</div>
            {card.time && <div className="text-slate-500">{card.time} hs</div>}
          </div>
        </div>

        {/* Metadatos del Registro */}
        <div className="grid grid-cols-3 gap-2.5 mb-4 avoid-break text-[8.5pt]">
          <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
            <div className="text-[7pt] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1 mb-0.5">
              <MapPin size={11} className="text-[#D97706]" /> Ubicación / Sector
            </div>
            <div className="font-bold text-slate-900">{card.location || 'No especificada'}</div>
          </div>

          <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
            <div className="text-[7pt] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1 mb-0.5">
              <User size={11} className="text-[#D97706]" /> Reportado Por
            </div>
            <div className="font-bold text-slate-900">{card.observer || card.reportedBy || 'Usuario'}</div>
          </div>

          <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
            <div className="text-[7pt] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1 mb-0.5">
              <Building2 size={11} className="text-[#D97706]" /> Establecimiento
            </div>
            <div className="font-bold text-slate-900">{card.companyName || card.empresa || 'Establecimiento Principal'}</div>
          </div>
        </div>

        {/* Descripción del Hallazgo */}
        <div className="mb-4 border border-slate-300 rounded-md overflow-hidden avoid-break">
          <div className="bg-[#0F172A] px-3.5 py-2 border-b-2 border-[#F59E0B] flex items-center gap-2 text-white">
            <FileText size={14} className="text-[#F59E0B]" />
            <h3 className="m-0 text-[8.5pt] font-bold uppercase tracking-wider">
              1. Descripción de la Observación / Hallazgo
            </h3>
          </div>
          <div className="p-3.5 bg-white text-slate-800 text-[9.5pt] leading-relaxed whitespace-pre-wrap">
            {card.description || 'Sin descripción registrada.'}
          </div>
        </div>

        {/* Acción Inmediata Tomada */}
        {card.actionTaken && (
          <div className="mb-4 border border-slate-300 rounded-md overflow-hidden avoid-break">
            <div className="bg-[#0F172A] px-3.5 py-2 border-b-2 border-[#16A34A] flex items-center gap-2 text-white">
              <CheckCircle2 size={14} className="text-[#16A34A]" />
              <h3 className="m-0 text-[8.5pt] font-bold uppercase tracking-wider">
                2. Acción Inmediata Tomada
              </h3>
            </div>
            <div className="p-3.5 bg-emerald-50/50 text-slate-800 text-[9.5pt] leading-relaxed whitespace-pre-wrap">
              {card.actionTaken}
            </div>
          </div>
        )}

        {/* Evidencia Fotográfica */}
        {card.photoBase64 && (
          <div className="mb-4 border border-slate-300 rounded-md overflow-hidden avoid-break">
            <div className="bg-[#0F172A] px-3.5 py-2 border-b-2 border-[#F59E0B] flex items-center gap-2 text-white">
              <Camera size={14} className="text-[#F59E0B]" />
              <h3 className="m-0 text-[8.5pt] font-bold uppercase tracking-wider">
                {card.actionTaken ? '3.' : '2.'} Evidencia Fotográfica
              </h3>
            </div>
            <div className="p-3 bg-slate-50 flex justify-center">
              <img
                src={card.photoBase64}
                alt="Evidencia fotográfica"
                className="max-w-full rounded border border-slate-300 bg-white"
                style={{ maxHeight: '220px', objectFit: 'contain' }}
              />
            </div>
          </div>
        )}

        {/* Firmas Oficiales */}
        <div className="avoid-break mt-6">
          <PdfSignatures
            data={card}
            box1={{
              title: 'OBSERVADOR / REPORTANTE',
              subtitle: (card.observer || card.reportedBy || 'Reportante').toUpperCase(),
              signatureUrl: null,
              isProfessional: false
            }}
            box2={{
              title: proTitle,
              subtitle: (savedPro.name || 'Profesional H&S').toUpperCase(),
              signatureUrl: savedPro.signature || null,
              stampUrl: savedPro.stamp || null,
              isProfessional: true,
              license: savedPro.license || null
            }}
            box3={{
              title: 'RESPONSABLE DEL SECTOR',
              subtitle: 'Toma de conocimiento y cierre',
              signatureUrl: null,
              isProfessional: false
            }}
          />
          <PdfBrandingFooter />
        </div>
      </div>
    </div>
  );
}
