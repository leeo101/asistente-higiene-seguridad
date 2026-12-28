import React, { useState } from 'react';
import { X, Printer, Download, Eye, FileText } from 'lucide-react';
import ProfessionalReportPdfGenerator from '../ProfessionalReportPdfGenerator';
import { generatePdfBlob, deliverPdfBlob } from '../../utils/pdfHelper';
import toast from 'react-hot-toast';

interface ReportPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportData: any;
  onPrint: () => void;
}

export default function ReportPreviewModal({
  isOpen,
  onClose,
  reportData,
  onPrint
}: ReportPreviewModalProps) {
  const [isDownloading, setIsDownloading] = useState(false);

  if (!isOpen || !reportData) return null;

  const handleDownloadPdf = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const safeTitle = String(reportData.title || 'Informe_Profesional').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
      const fileName = `Informe_${safeTitle}_${reportData.date || new Date().toISOString().split('T')[0]}.pdf`;
      const blob = await generatePdfBlob('pdf-modal-preview');
      if (!blob) {
        toast.error('No se pudo generar el PDF. Probá con Imprimir / PDF.');
        return;
      }
      const delivery = await deliverPdfBlob(blob, fileName, { title: reportData.title || 'Informe Técnico' });
      toast.success(delivery === 'sheet' ? 'PDF listo para guardar o compartir' : 'PDF descargado correctamente');
    } catch (err) {
      console.error(err);
      toast.error('Error al descargar el PDF');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs animate-fade-in"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))'
      }}
    >
      <div className="relative w-full max-w-[960px] h-[92dvh] max-h-[92dvh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
        
        {/* Header del Modal */}
        <div className="flex items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 border-b border-[#232830] bg-[#11151B] select-none">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="p-1.5 bg-[#F59E0B]/15 text-[#F59E0B] rounded-md shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white leading-tight m-0 truncate">
                Vista Previa A4 · Informe Técnico
              </h2>
              <p className="font-mono text-[11px] text-slate-400 m-0 hidden sm:block">
                Visualización idéntica al documento A4 final impreso
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1E242C] hover:border-[#F59E0B] border border-[#2E3642] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <Download size={14} />
              <span>{isDownloading ? 'Generando...' : 'Descargar PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onPrint}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
            >
              <Printer size={14} />
              <span>Imprimir A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="p-1.5 text-slate-400 hover:text-white bg-transparent border border-transparent hover:border-[#2E3642] rounded-md transition-colors cursor-pointer"
              title="Cerrar vista previa"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Contenedor del Documento con Scroll */}
        <div className="flex-1 overflow-y-auto overflow-x-auto p-2 sm:p-6 bg-[#0B0D10] flex justify-center">
          <div className="w-full max-w-[210mm] bg-white rounded-md shadow-2xl overflow-hidden border border-slate-300">
            <ProfessionalReportPdfGenerator currentReport={reportData} customId="pdf-modal-preview" />
          </div>
        </div>

        {/* Footer del Modal */}
        <div className="px-3 sm:px-5 py-2 border-t border-[#232830] bg-[#11151B] flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span className="truncate pr-2">A4 Vertical · Formato preservado</span>
          <button
            type="button"
            onClick={onClose}
            style={{ boxShadow: 'none', marginBottom: 0 }}
            className="px-3 py-1 text-slate-300 hover:text-white bg-transparent border border-[#2E3642] hover:border-[#F59E0B] rounded-md transition-colors cursor-pointer shrink-0 font-bold"
          >
            Volver a la edición
          </button>
        </div>
      </div>
    </div>
  );
}
