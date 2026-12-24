import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Plus, FileText, Download, Trash2, Edit, AlertCircle, Building2,
  Search, Filter, CheckCircle2, Clock, AlertTriangle, ArrowLeft, X, QrCode,
  Eye, Printer, ZoomIn, ZoomOut, RotateCcw, ShieldAlert
} from 'lucide-react';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { useAuth } from '../contexts/AuthContext';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { usePaywall } from '../hooks/usePaywall';
import { db } from '../firebase';
import { QRCodeSVG } from 'qrcode.react';
import { collection, query, getDocs, deleteDoc, doc, orderBy } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AnimatedPage from '../components/AnimatedPage';
import LegajoPdf from '../components/LegajoPdf';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import QRModal from '../components/QRModal';
import { downloadCSV } from '../services/exportCsv';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  type LegajoRecord,
  getLegajoCompletionPercent,
  getLegajoStatusInfo,
  filterLegajosByCompany,
  summarizeLegajos,
  buildLegajoCapaPayload,
  buildLegajoCsvRows,
} from '../utils/legajoHelpers';

type Legajo = LegajoRecord;

const getStatusBadge = (legajo: Legajo) => {
  const info = getLegajoStatusInfo(legajo);
  const icon =
    info.text === 'Vencido'
      ? AlertTriangle
      : info.text === 'Completo'
      ? CheckCircle2
      : Clock;
  return { ...info, icon };
};

export default function Legajos() {
  const [legajos, setLegajos] = useState<Legajo[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const { isPro, isAdmin } = usePaywall();
  const hasAccess = isPro || isAdmin;
  const navigate = useNavigate();
  const [previewLegajo, setPreviewLegajo] = useState<Legajo | null>(null);
  const [previewZoom, setPreviewZoom] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 0.45 : 1));
  const [directPrintLegajo, setDirectPrintLegajo] = useState<Legajo | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });
  const [qrTarget, setQrTarget] = useState<{ text: string; title: string } | null>(null);
  const [showQRModal, setShowQRModal] = useState(false);

  const handleDirectPrint = (e: React.MouseEvent, legajo: Legajo) => {
    e.stopPropagation();
    if (!hasAccess) {
      toast.error('La exportación a PDF requiere una suscripción PRO.');
      navigate('/subscribe');
      return;
    }
    setDirectPrintLegajo(legajo);
    setTimeout(() => {
      printElementAsDocument('legajo-direct-print', `Legajo_Tecnico_${legajo.empresa?.razonSocial || legajo.companyName || 'Obra'}`);
    }, 150);
  };

  const handleDownloadPreviewPdf = async (legajo: Legajo) => {
    if (!hasAccess) {
      toast.error('La exportación a PDF requiere una suscripción PRO.');
      navigate('/subscribe');
      return;
    }
    setIsDownloadingPdf(true);
    const toastId = toast.loading('Generando archivo PDF...');
    try {
      const blob = await generatePdfBlob('legajo-table-preview', false);
      if (!blob) throw new Error('No se pudo generar el PDF.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = String(legajo.empresa?.razonSocial || legajo.companyName || 'Legajo').replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.download = `Legajo_Tecnico_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('PDF descargado correctamente', { id: toastId });
    } catch (err) {
      console.error('[Legajos] Error descargando PDF:', err);
      toast.error('No se pudo descargar el PDF.', { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handlePreview = (e: React.MouseEvent, legajo: Legajo) => {
    e.stopPropagation();
    setPreviewLegajo(legajo);
  };

  const handleCreateCapa = async (legajo: Legajo) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildLegajoCapaPayload(legajo, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    await syncCollection('ehs_capa_db', updated);
    toast.success('Acción CAPA generada desde el Legajo Técnico.');
  };

  const companyLegajos = useMemo(
    () => filterLegajosByCompany(legajos, activeCompany),
    [legajos, activeCompany]
  );

  const summary = useMemo(() => summarizeLegajos(companyLegajos), [companyLegajos]);

  const handleExportCSV = () => {
    if (companyLegajos.length === 0) {
      toast.error('No hay legajos para exportar.');
      return;
    }
    downloadCSV(buildLegajoCsvRows(companyLegajos), 'legajos_tecnicos_dec351', {
      empresa: 'Razón Social',
      cuit: 'CUIT',
      actividad: 'Actividad',
      responsable: 'Responsable H&S',
      completitud: 'Completitud',
      estado: 'Estado',
      estudiosVencidos: 'Estudios Vencidos',
      actualizado: 'Última Actualización',
    });
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchLegajos();
  }, [currentUser]);

  const fetchLegajos = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      const q = query(collection(db, 'users', currentUser.uid, 'legajos'), orderBy('updatedAt', 'desc'));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data()
      })) as Legajo[];
      setLegajos(data);
    } catch (error) {
      console.error("Error fetching legajos:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (id: string) => {
    if (!currentUser) return;
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = async () => {
    if (confirmModal.payload && currentUser) {
      try {
        await deleteDoc(doc(db, 'users', currentUser.uid, 'legajos', confirmModal.payload));
        setLegajos(legajos.filter((l) => l.id !== confirmModal.payload));
        toast.success('Legajo eliminado.');
      } catch (error) {
        console.error("Error deleting legajo:", error);
        toast.error('Hubo un error al eliminar el legajo.');
      }
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const filteredLegajos = companyLegajos.filter((l) => {
    const matchesSearch = !searchTerm ||
      (l.companyName || l.empresa?.razonSocial || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (l.cuit || l.empresa?.cuit || '').includes(searchTerm);

    if (!matchesSearch) return false;
    if (!statusFilter) return true;

    const status = getStatusBadge(l);
    return status.text === statusFilter;
  });

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 flex flex-col">

        {/* Modal de Previsualización A4 */}
        {previewLegajo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 animate-fade-in">
            <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#11151B] select-none">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[#1A2029] border border-[#232830] text-[#F59E0B] rounded-md shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#F3F4F6] leading-tight m-0 truncate">
                      Vista Previa A4 · Legajo Técnico
                    </h2>
                    <p className="font-mono text-[11px] text-[#9CA3AF] m-0 truncate">
                      {previewLegajo.empresa?.razonSocial || previewLegajo.companyName || 'Establecimiento'} · Dec. 351/79 &amp; Ley 19.587
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto flex-wrap">
                  <div className="flex items-center gap-1 bg-[#1A2029] border border-[#2D3440] rounded-md p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.max(0.35, z - 0.1))}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="p-1.5 rounded text-[#D1D5DB] hover:text-white hover:bg-[#232830] transition-colors cursor-pointer bg-transparent border-none"
                      title="Reducir Zoom"
                    >
                      <ZoomOut size={14} />
                    </button>
                    <span className="font-mono text-[11px] font-bold px-1.5 min-w-[38px] text-center text-[#F3F4F6]">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.min(1.5, z + 0.1))}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="p-1.5 rounded text-[#D1D5DB] hover:text-white hover:bg-[#232830] transition-colors cursor-pointer bg-transparent border-none"
                      title="Aumentar Zoom"
                    >
                      <ZoomIn size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1)}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="p-1.5 rounded text-[#D1D5DB] hover:text-white hover:bg-[#232830] transition-colors cursor-pointer bg-transparent border-none"
                      title="Restablecer Zoom"
                    >
                      <RotateCcw size={13} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPreviewPdf(previewLegajo)}
                      disabled={isDownloadingPdf}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F3F4F6] bg-[#1A2029] hover:bg-[#232830] border border-[#2D3440] disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!hasAccess) {
                          toast.error('La exportación a PDF requiere una suscripción PRO.');
                          navigate('/subscribe');
                          return;
                        }
                        printElementAsDocument('legajo-table-preview', `Legajo_Tecnico_${previewLegajo.empresa?.razonSocial || previewLegajo.companyName || 'Obra'}`);
                      }}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Printer size={14} /> Imprimir A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewLegajo(null)}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="p-2 text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1A2029] rounded-md transition-colors cursor-pointer bg-transparent border-none"
                      title="Cerrar vista previa"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-2 sm:p-6 bg-[#0B0D10] flex justify-center items-start">
                <div
                  style={{ zoom: previewZoom, transformOrigin: 'top center' }}
                  className="w-full max-w-[210mm] bg-white rounded shadow-2xl overflow-hidden border border-[#232830]"
                >
                  <LegajoPdf
                    data={{ ...previewLegajo, professionalName: currentUser?.displayName || 'Profesional H&S' }}
                    customId="legajo-table-preview"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 border-t border-[#232830] bg-[#11151B] flex items-center justify-between text-xs text-[#9CA3AF]">
                <span className="font-mono text-[11px] truncate">8 Capítulos Reglamentarios · Dec. 351/79 &amp; Res. SRT 905/15</span>
                <button
                  type="button"
                  onClick={() => setPreviewLegajo(null)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="px-3 py-1 text-[#D1D5DB] hover:text-white hover:bg-[#1A2029] rounded-md transition-colors cursor-pointer bg-transparent border-none"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contenedor Offscreen para Impresión Directa */}
        {directPrintLegajo && (
          <div className="ats-pdf-offscreen" aria-hidden="true">
            <LegajoPdf
              data={{ ...directPrintLegajo, professionalName: currentUser?.displayName || 'Profesional H&S' }}
              customId="legajo-direct-print"
            />
          </div>
        )}

        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Legajos Técnicos' }
          ]}
          title="Legajos Técnicos"
          subtitle="Decreto 351/79 · Ley 19.587 · Res. SRT 905/15 · Gestión documental de establecimientos"
          action={hasAccess ? (
            <div className="flex items-center gap-2 flex-wrap">
              {companyLegajos.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCSV}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Download size={14} /> CSV
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowQRModal(true)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <QrCode size={14} className="text-[#F59E0B]" /> Portal QR
              </button>
              <button
                type="button"
                onClick={() => navigate('/legajos/nuevo')}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
              >
                <Plus size={15} strokeWidth={2.5} /> Nuevo Legajo
              </button>
            </div>
          ) : undefined}
        />

        {/* 4 Tarjetas KPI uniformes Industrial Técnico */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
          {[
            { id: '', label: 'Total Legajos', value: summary.total, sub: 'Registrados en sistema', dot: '#64748b', color: undefined },
            { id: 'Completo', label: 'Completos', value: summary.completos, sub: 'Auditables 100%', dot: '#16a34a', color: summary.completos > 0 ? '#16a34a' : undefined },
            { id: 'En Progreso', label: 'En Progreso', value: summary.enProgreso, sub: 'Con datos parciales', dot: '#d97706', color: summary.enProgreso > 0 ? '#d97706' : undefined },
            { id: 'Vencido', label: 'Vencidos', value: summary.vencidos, sub: 'Protocolos anuales vencidos', dot: '#dc2626', color: summary.vencidos > 0 ? '#dc2626' : undefined }
          ].map((kpi) => {
            const active = statusFilter === kpi.id;
            return (
              <button
                key={kpi.label}
                type="button"
                onClick={() => setStatusFilter(kpi.id)}
                style={{
                  boxShadow: 'none',
                  margin: 0,
                  borderColor: active ? '#F59E0B' : 'var(--color-border)'
                }}
                className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                    {kpi.label}
                  </span>
                </div>
                <div className="font-mono text-2xl font-bold text-[var(--color-text)]" style={kpi.color ? { color: kpi.color } : undefined}>
                  {kpi.value}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Toolbar & Search Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar por empresa o CUIT..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ paddingLeft: '2.25rem', paddingRight: '0.75rem', height: '38px', marginBottom: 0 }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-medium outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ height: '38px', marginBottom: 0 }}
            className="px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text)] outline-none cursor-pointer focus:border-[#F59E0B] min-w-[165px]"
          >
            <option value="">Todos los estados</option>
            <option value="Completo">Completo</option>
            <option value="En Progreso">En Progreso</option>
            <option value="Pendiente">Pendiente</option>
            <option value="Vencido">Vencido</option>
          </select>
        </div>

        {/* Modal Portal Trabajador QR */}
        {showQRModal && (
          <div className="fixed inset-0 bg-black/75 z-[9999] flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] rounded-lg p-6 max-w-[360px] w-full text-center relative border border-[var(--color-border)] shadow-2xl space-y-4">
              <button
                type="button"
                onClick={() => setShowQRModal(false)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="absolute top-3.5 right-3.5 p-1.5 rounded-md border-none bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
                title="Cerrar"
              >
                <X size={16} />
              </button>

              <div className="w-11 h-11 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] flex items-center justify-center mx-auto">
                <QrCode size={22} />
              </div>

              <div>
                <h3 className="m-0 text-base font-bold text-[var(--color-text)]">
                  Portal del Trabajador
                </h3>
                <p className="text-[var(--color-text-muted)] text-xs mt-1 leading-relaxed">
                  Escaneá este código QR para acceder al legajo digital de aptitudes y capacitaciones.
                </p>
              </div>

              <div className="bg-white p-3.5 rounded-md inline-flex items-center justify-center border border-slate-200">
                <QRCodeSVG
                  value={`${window.location.origin}/worker-portal`}
                  size={170}
                  fgColor="#0f172a"
                  bgColor="#ffffff"
                  includeMargin={true}
                />
              </div>

              <button
                type="button"
                onClick={() => setShowQRModal(false)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="w-full py-2.5 px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-xs cursor-pointer transition-colors"
              >
                Cerrar Portal
              </button>
            </div>
          </div>
        )}

        {!hasAccess && (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] rounded-lg p-5 flex gap-3.5 items-start my-5">
            <AlertCircle size={20} className="text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <h3 className="m-0 mb-1 font-bold text-sm text-[var(--color-text)]">Función Exclusiva PRO</h3>
              <p className="m-0 mb-3 text-xs text-[var(--color-text-muted)]">
                El módulo de Legajos Técnicos es una herramienta avanzada para profesionales. Actualizá tu cuenta para crear, gestionar y exportar legajos en PDF.
              </p>
              <button
                type="button"
                onClick={() => navigate('/subscribe')}
                style={{ boxShadow: 'none', margin: 0 }}
                className="py-2 px-4 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold cursor-pointer text-xs transition-colors"
              >
                Mejorar a PRO
              </button>
            </div>
          </div>
        )}

        {/* Tarjetas de Legajos Guardados */}
        <div className="mt-5">
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="w-9 h-9 border-4 border-[var(--color-border)] border-t-[#F59E0B] rounded-full animate-spin" />
            </div>
          ) : filteredLegajos.length === 0 ? (
            <div className="text-center py-14 px-8 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)]">
              <FileText size={44} className="text-[var(--color-text-muted)] opacity-40 mx-auto mb-3" />
              <h3 className="font-bold text-base mb-1.5 text-[var(--color-text)]">{searchTerm || statusFilter ? 'Sin resultados' : 'No hay legajos técnicos'}</h3>
              <p className="text-[var(--color-text-muted)] m-0 mb-5 text-xs">
                {searchTerm || statusFilter ? 'Probá con otros filtros de búsqueda.' : 'Creá tu primer legajo para empezar a gestionar a tus clientes.'}
              </p>
              {hasAccess && !searchTerm && !statusFilter && (
                <button
                  type="button"
                  onClick={() => navigate('/legajos/nuevo')}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors"
                >
                  <Plus size={14} /> Nuevo Legajo
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredLegajos.map((legajo, idx) => {
                const percent = getLegajoCompletionPercent(legajo);
                const status = getStatusBadge(legajo);
                const StatusIcon = status.icon;
                const actions: TableActionItem[] = [
                  {
                    id: 'preview',
                    label: 'Vista Previa A4 / PDF',
                    icon: <Eye size={14} />,
                    onClick: (e?: any) => handlePreview(e || { stopPropagation: () => {} }, legajo)
                  },
                  {
                    id: 'print',
                    label: 'Imprimir PDF Directo',
                    icon: <Printer size={14} />,
                    onClick: (e?: any) => handleDirectPrint(e || { stopPropagation: () => {} }, legajo)
                  },
                  {
                    id: 'qr',
                    label: 'Pasaporte Digital QR',
                    icon: <QrCode size={14} />,
                    onClick: () => {
                      const url = `${window.location.origin}/v/${currentUser?.uid}/pasaporte/${legajo.id}`;
                      setQrTarget({ text: url, title: `Pasaporte Digital H&S — ${legajo.empresa?.razonSocial || legajo.companyName || 'Legajo'}` });
                    }
                  },
                  {
                    id: 'capa',
                    label: 'Generar Acción CAPA',
                    icon: <ShieldAlert size={14} />,
                    onClick: () => handleCreateCapa(legajo),
                    highlight: status.text === 'Vencido'
                  },
                  {
                    id: 'delete',
                    label: 'Eliminar Legajo',
                    icon: <Trash2 size={14} />,
                    onClick: () => handleDelete(legajo.id),
                    danger: true
                  }
                ];

                return (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    key={legajo.id}
                    style={{ borderLeft: `3px solid ${status.color}` }}
                    className="bg-[var(--color-surface)] rounded-lg p-4 border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors cursor-pointer flex flex-col justify-between gap-3"
                    onClick={() => navigate(`/legajos/editar/${legajo.id}`)}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="m-0 font-bold text-sm truncate text-[var(--color-text)]">
                            {legajo.companyName || 'Empresa Sin Nombre'}
                          </h3>
                          <p className="m-0 mt-0.5 text-[11px] text-[var(--color-text-muted)] font-mono">
                            CUIT: {legajo.cuit || 'Sin CUIT'}
                          </p>
                        </div>
                        <span
                          className="font-mono inline-flex items-center gap-1 py-0.5 px-2 rounded text-[10px] font-bold uppercase shrink-0"
                          style={{ background: status.bg, color: status.color, border: `1px solid ${status.color}40` }}
                        >
                          <StatusIcon size={12} /> {status.text}
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div className="mb-3">
                        <div className="flex justify-between mb-1">
                          <span className="font-mono text-[10px] uppercase font-semibold text-[var(--color-text-muted)]">Completitud</span>
                          <span className="font-mono text-[11px] font-bold" style={{ color: status.color }}>{percent}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--color-background)] border border-[var(--color-border)] overflow-hidden">
                          <div style={{ width: `${percent}%`, backgroundColor: status.color }} className="h-full rounded-full transition-all duration-300" />
                        </div>
                      </div>

                      {/* Info row */}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
                        <span className="font-mono">
                          Act: {new Date(legajo.updatedAt || Date.now()).toLocaleDateString('es-AR')}
                        </span>
                        {legajo.empresa?.actividad && (
                          <span className="py-0.5 px-2 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] rounded text-[10px] font-semibold truncate max-w-[140px]">
                            {legajo.empresa.actividad}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className="border-t border-[var(--color-border)] pt-3 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/legajos/editar/${legajo.id}`)}
                        style={{ boxShadow: 'none', margin: 0 }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Edit size={13} className="text-[#F59E0B]" /> Editar Legajo
                      </button>
                      <TableActions actions={actions} />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar Legajo?"
          message="Esta acción no se puede deshacer."
          iconEmoji="🗑️"
        />

        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
      </div>
    </AnimatedPage>
  );
}