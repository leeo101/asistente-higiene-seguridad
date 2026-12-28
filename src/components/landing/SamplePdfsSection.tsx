import React, { useState } from 'react';
import {
  FileText,
  Eye,
  Printer,
  X,
  Zap,
  Flame,
  ShieldCheck,
  HardHat,
  ExternalLink,
  Check,
} from 'lucide-react';
import GroundingProtocolPdf from '../GroundingProtocolPdf';
import FireLoadPdfGenerator from '../FireLoadPdfGenerator';
import ATSPdfGenerator from '../ATSPdfGenerator';
import PPEReceiptPdfGenerator from '../PPEReceiptPdfGenerator';
import {
  SAMPLE_GROUNDING_PROTOCOL,
  SAMPLE_FIRE_LOAD_DATA,
  SAMPLE_ATS_DATA,
  SAMPLE_PPE_RECEIPT_DATA,
} from '../../data/samplePdfDocuments';
import { printElementAsDocument } from '../../utils/pdfHelper';

type DocType = 'pat' | 'fire' | 'ats' | 'ppe';

interface SamplePdfsSectionProps {
  onStart: () => void;
  isDark?: boolean;
}

export default function SamplePdfsSection({
  onStart,
  isDark = true,
}: SamplePdfsSectionProps): React.ReactElement {
  const [activeDoc, setActiveDoc] = useState<DocType | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  const surface = isDark ? 'bg-[#13161B] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const textPrimary = isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]';
  const textSecondary = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const divider = isDark ? 'border-[#232830]' : 'border-[#E2E8F0]';
  const iconBox = isDark
    ? 'bg-[#0B0D10] border-[#232830] text-[#F8FAFC]'
    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]';
  const btnSecondary = isDark
    ? 'bg-[#0B0D10] hover:bg-[#1A1F27] text-[#F8FAFC] border-[#232830]'
    : 'bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F172A] border-[#E2E8F0]';

  const sampleDocs = [
    {
      id: 'pat' as DocType,
      title: 'Protocolo Puesta a Tierra',
      norm: 'RES. SRT 900/15',
      icon: Zap,
      desc: 'Medición de jabalinas, resistencia admisible (< 10 Ω), continuidad de masas y prueba de disyuntores.',
      highlights: [
        'Formato oficial SRT Anexo I y II',
        'Datos de calibración del instrumental',
        'Tabla de continuidad y diferenciales',
      ],
      pdfElementId: 'sample-pdf-pat',
    },
    {
      id: 'fire' as DocType,
      title: 'Estudio de Carga de Fuego',
      norm: 'DEC. 351/79 ANEXO VII',
      icon: Flame,
      desc: 'Cálculo de poder calorífico, madera equivalente en kg/m², resistencia al fuego (F30-F180) y potencial extintor.',
      highlights: [
        'Cálculo ponderado Ley 19.587',
        'Potencial extintor mínimo requerido',
        'Exigencia de hidrantes y matafuegos',
      ],
      pdfElementId: 'sample-pdf-fire',
    },
    {
      id: 'ats' as DocType,
      title: 'ATS con Cálculo de Caída',
      norm: 'RES. SRT 61/23 · DEC. 911',
      icon: ShieldCheck,
      desc: 'Análisis de Trabajo Seguro en altura con cálculo de DLC, verificación de anclaje y espacio de firmas.',
      highlights: [
        'Cálculo de DLC con amortiguador',
        'Verificación de anclaje 22 kN',
        'Firmas de operario, capataz y técnico',
      ],
      pdfElementId: 'sample-pdf-ats',
    },
    {
      id: 'ppe' as DocType,
      title: 'Constancia de Entrega de EPP',
      norm: 'RES. SRT 299/11',
      icon: HardHat,
      desc: 'Planilla oficial exigible por ART con normas IRAM, fechas de entrega, vida útil y firma del trabajador.',
      highlights: [
        'Certificación IRAM por elemento',
        'Control de vencimiento y recambio',
        'Acuse legal firmado en pantalla',
      ],
      pdfElementId: 'sample-pdf-ppe',
    },
  ];

  const activeConfig = sampleDocs.find((d) => d.id === activeDoc);

  const handlePrintSample = async () => {
    if (!activeConfig) return;
    setIsPrinting(true);
    try {
      await printElementAsDocument(activeConfig.pdfElementId, `Muestra - ${activeConfig.title}`, false);
    } catch (e) {
      console.error(e);
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <section id="muestras-pdf" className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}>
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              ENTREGABLES REALES · FORMATO A4
            </span>
            <h2 className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight ${textPrimary}`}>
              PDFs listos para imprimir o mandar por WhatsApp sin que se desarmen
            </h2>
            <p className={`mt-2 text-sm sm:text-base ${textSecondary}`}>
              Revisá cómo salen los documentos antes de registrarte. Cada informe incluye tu logo, matrícula y firma.
            </p>
          </div>

          <a
            href="/ejemplo-pdf.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-md border text-sm font-semibold no-underline transition-colors shrink-0 self-start md:self-auto ${btnSecondary}`}
          >
            <FileText size={16} />
            <span>Abrir PDF de ejemplo</span>
            <ExternalLink size={14} />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {sampleDocs.map((doc) => {
            const Icon = doc.icon;
            return (
              <div
                key={doc.id}
                className={`rounded-lg border p-5 flex flex-col justify-between ${surface}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className={`w-9 h-9 rounded-md border flex items-center justify-center ${iconBox}`}>
                      <Icon size={18} strokeWidth={1.8} />
                    </div>
                    <span className={`font-mono text-[10px] uppercase tracking-wider ${textSecondary}`}>
                      {doc.norm}
                    </span>
                  </div>
                  <h3 className={`text-base font-bold mb-2 ${textPrimary}`}>{doc.title}</h3>
                  <p className={`text-sm leading-relaxed mb-4 ${textSecondary}`}>{doc.desc}</p>
                  <ul className="space-y-1.5 mb-5 p-0 list-none">
                    {doc.highlights.map((h) => (
                      <li key={h} className={`flex items-start gap-2 text-xs ${textSecondary}`}>
                        <Check size={14} className="text-[#16A34A] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveDoc(doc.id)}
                  className={`w-full py-2.5 px-3 rounded-md border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${btnSecondary}`}
                >
                  <Eye size={15} />
                  <span>Ver vista previa</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Vista Previa del Documento */}
      {activeDoc && activeConfig && (
        <div
          className="fixed inset-0 z-[1000] bg-black/80 flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveDoc(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[92dvh] bg-[#13161B] border border-[#232830] rounded-lg flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#0B0D10] border-b border-[#232830]">
              <div className="flex items-center gap-3 min-w-0">
                <FileText size={18} className="text-[#F59E0B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#F8FAFC] truncate">{activeConfig.title}</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    {activeConfig.norm} · DOCUMENTO DE MUESTRA
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintSample}
                  disabled={isPrinting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#13161B] hover:bg-[#1D222A] border border-[#232830] text-xs font-semibold text-[#F8FAFC] cursor-pointer"
                >
                  <Printer size={14} />
                  <span>{isPrinting ? 'Preparando...' : 'Imprimir muestra'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDoc(null);
                    onStart();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-xs font-bold text-[#0B0D10] cursor-pointer"
                >
                  <span>Crear el mío gratis</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  aria-label="Cerrar vista previa"
                  className="p-1.5 rounded-md bg-[#13161B] hover:bg-[#1D222A] border border-[#232830] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#1E232B] p-4 sm:p-6">
              <div className="max-w-[820px] mx-auto bg-white text-slate-900 rounded-md overflow-hidden border border-slate-300">
                {activeDoc === 'pat' && (
                  <div id="sample-pdf-pat">
                    <GroundingProtocolPdf data={SAMPLE_GROUNDING_PROTOCOL} />
                  </div>
                )}
                {activeDoc === 'fire' && (
                  <div id="sample-pdf-fire">
                    <FireLoadPdfGenerator data={SAMPLE_FIRE_LOAD_DATA} />
                  </div>
                )}
                {activeDoc === 'ats' && (
                  <div id="sample-pdf-ats">
                    <ATSPdfGenerator atsData={SAMPLE_ATS_DATA as any} />
                  </div>
                )}
                {activeDoc === 'ppe' && (
                  <div id="sample-pdf-ppe">
                    <PPEReceiptPdfGenerator
                      items={SAMPLE_PPE_RECEIPT_DATA.items}
                      receiptData={SAMPLE_PPE_RECEIPT_DATA.receiptData}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
