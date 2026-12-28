import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Printer, Share2, CheckCircle2, Edit3, Download } from 'lucide-react';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import ShareModal from '../components/ShareModal';
import RiskMatrixPdfGenerator from '../components/RiskMatrixPdfGenerator';
import { usePaywall } from '../hooks/usePaywall';
import { toast } from 'react-hot-toast';
import { summarizeRiskRows } from '../utils/riskMatrixUtils';

export default function RiskMatrixReport(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const [matrix, setMatrix] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [showShare, setShowShare] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true,
  });

  useEffect(() => {
    const current = localStorage.getItem('current_risk_matrix');
    const prof = localStorage.getItem('personalData');
    if (current && !current.startsWith('data:')) {
      try {
        setMatrix(JSON.parse(current));
      } catch {}
    }
    if (prof && !prof.startsWith('data:')) {
      try {
        setProfile(JSON.parse(prof));
      } catch {}
    }
  }, []);

  if (!matrix) {
    return (
      <div className="container max-w-[1100px] py-12 text-center text-[var(--color-text-muted)]">
        <p className="mb-4 font-bold">No se encontró una matriz cargada.</p>
        <button
          onClick={() => navigate('/risk-matrix')}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-sm border-none cursor-pointer"
        >
          Crear Nueva Matriz de Riesgos
        </button>
      </div>
    );
  }

  const summary = summarizeRiskRows(Array.isArray(matrix.rows) ? matrix.rows : []);

  const handlePrint = () =>
    requirePro(() => printElementAsDocument('pdf-content', `Matriz de Riesgos - ${matrix.name || ''}`, true));

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    const toastId = toast.loading('Generando PDF apaisado A4...');
    try {
      const safeName = (matrix.name || 'Riesgos').replace(/[^\w\-]+/g, '_');
      const fileName = `Matriz_IPERC_${safeName}.pdf`;
      const blob = await generatePdfBlob('pdf-content', true);
      if (!blob) {
        toast.error('No se pudo generar el PDF. Probá con Imprimir / PDF.', { id: toastId });
        return;
      }
      await deliverPdfBlob(blob, fileName, {
        title: `Matriz de Riesgos IPERC – ${matrix.name || 'Proyecto'}`,
      });
      toast.success('PDF listo', { id: toastId });
    } catch (err) {
      console.error('Error descargando PDF:', err);
      toast.error('Error al generar el PDF', { id: toastId });
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="container max-w-[1160px] pb-24">
      <ShareModal
        isOpen={showShare}
        open={showShare}
        onClose={() => setShowShare(false)}
        title={`Matriz de Riesgos – ${matrix.name}`}
        text={`📋 Matriz de Riesgos IPERC 5×5\n🏗️ Proyecto: ${matrix.name}\n📍 Ubicación: ${matrix.location || '-'}\n📅 Fecha: ${matrix.date}\n👷 Responsable: ${profile?.name || matrix.responsable || '-'}\n📊 Evaluaciones: ${summary.total} (Críticos: ${summary.critico} · Altos: ${summary.alto} · Medios: ${summary.medio} · Bajos: ${summary.bajo})\n\nGenerado con Asistente HYS`}
        rawMessage={`📋 Matriz de Riesgos IPERC 5×5\n🏗️ Proyecto: ${matrix.name}\n📍 Ubicación: ${matrix.location || '-'}\n📅 Fecha: ${matrix.date}\n👷 Responsable: ${profile?.name || matrix.responsable || '-'}\n📊 Evaluaciones: ${summary.total} (Críticos: ${summary.critico} · Altos: ${summary.alto} · Medios: ${summary.medio} · Bajos: ${summary.bajo})\n\nGenerado con Asistente HYS`}
        elementIdToPrint="pdf-content"
        fileName={`Matriz_IPERC_${(matrix.name || 'Riesgos').replace(/\s+/g, '_')}.pdf`}
      />

      {/* ─── Barra superior (no-print) ─── */}
      <div className="no-print flex flex-wrap justify-between items-center gap-2 mb-4 pt-3">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-3.5 py-2 bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-bold rounded-xl transition-colors cursor-pointer border border-[var(--color-border)]"
        >
          <ArrowLeft size={16} /> Volver
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate('/risk-matrix', { state: { editData: matrix } })}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl border-none transition-colors cursor-pointer"
          >
            <Edit3 size={15} /> Editar
          </button>
          <button
            disabled={downloadingPdf}
            onClick={() => requirePro(handleDownloadPdf)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl border-none transition-colors cursor-pointer disabled:opacity-60"
          >
            <Download size={15} /> {downloadingPdf ? 'Generando...' : 'Descargar PDF'}
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl border-none transition-colors cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            <Printer size={15} /> Imprimir
          </button>
        </div>
      </div>

      {/* ─── Control de Firmas (no-print) ─── */}
      <div className="no-print mb-4 p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col sm:flex-row gap-3 sm:gap-6 justify-center items-center text-xs font-bold text-[var(--color-text)]">
        <span className="uppercase tracking-wider text-[0.68rem] text-[var(--color-text-muted)]">
          Firmas en el PDF:
        </span>
        <div className="flex gap-4 flex-wrap justify-center">
          {(['operator', 'supervisor', 'professional'] as const).map((key) => (
            <label key={key} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showSignatures[key]}
                onChange={(e) => setShowSignatures((s) => ({ ...s, [key]: e.target.checked }))}
                className="w-4 h-4 accent-indigo-600"
              />
              {key === 'operator' ? 'Operador' : key === 'supervisor' ? 'Supervisor' : 'Profesional'}
            </label>
          ))}
        </div>
      </div>

      {/* ─── Documento A4 Apaisado (con scroll horizontal limpio solo en pantallas chicas) ─── */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-sm bg-white">
        <div className="min-w-[820px]">
          <RiskMatrixPdfGenerator data={matrix} customId="pdf-content" showSignatures={showSignatures} />
        </div>
      </div>

      {/* ─── Barra flotante inferior ─── */}
      <div className="no-print floating-action-bar">
        <button
          onClick={() => toast.success('Este reporte ya se encuentra guardado en tu historial.')}
          className="btn-floating-action bg-[#36B37E] text-[white]"
        >
          <CheckCircle2 size={18} /> GUARDADO
        </button>
        <button
          onClick={() => requirePro(() => setShowShare(true))}
          className="btn-floating-action bg-[#0052CC] text-[white]"
        >
          <Share2 size={18} /> COMPARTIR
        </button>
        <button
          disabled={downloadingPdf}
          onClick={() => requirePro(handleDownloadPdf)}
          className="btn-floating-action bg-[#FF8B00] text-[white]"
        >
          <Download size={18} /> {downloadingPdf ? 'PDF...' : 'DESCARGAR PDF'}
        </button>
      </div>
    </div>
  );
}