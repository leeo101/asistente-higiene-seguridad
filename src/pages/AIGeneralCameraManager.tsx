import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert, Camera, Search, Download, FileSpreadsheet,
  FileText, Share2, QrCode, Trash2, Calendar, Building2,
  AlertTriangle, CheckCircle2, BarChart2, Eye, ShieldCheck,
  Plus, Layers, Info
} from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useAuth } from '../contexts/AuthContext';
import { useCompany } from '../contexts/CompanyContext';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  computeGeneralRiskLevel,
  filterGeneralRiskHistoryByCompany,
  buildGeneralRiskCapaPayload,
} from '../utils/aiGeneralRiskHelpers';
import QRModal from '../components/QRModal';
import { downloadCSV } from '../services/exportCsv';
import ShareModal from '../components/ShareModal';
import AiReportPdfGenerator from '../components/AiReportPdfGenerator';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import { usePaywall } from '../hooks/usePaywall';
import { captureFromNativeCamera, isMobileDevice } from '../utils/nativeCamera';

export default function AIGeneralCameraManager(): React.ReactElement | null {
  const { isPro, loading } = usePaywall();
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();
  const [history, setHistory] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'risks' | 'clean'>('all');
  const [deleteTarget, setDeleteTarget] = useState<string | number | null>(null);
  const [qrTarget, setQrTarget] = useState<{ text: string; title: string } | null>(null);
  const [shareItem, setShareItem] = useState<any | null>(null);

  useEffect(() => {
    if (!loading && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      navigate('/');
    }
  }, [isPro, loading, navigate]);

  useEffect(() => {
    if (loading || !isPro) return;
    window.scrollTo(0, 0);
    const loadHistory = () => {
      const parsed = safeGetLocalStorage<any[]>('ai_camera_history', []);
      const valid = (Array.isArray(parsed) ? parsed : []).filter((item: any) => {
        if (!item || !item.id) return false;
        if (!item.date) return false;
        if (item.type !== 'general_risks') return false;
        return true;
      });
      setHistory(valid);
    };
    loadHistory();
    window.addEventListener('storage', loadHistory);
    return () => window.removeEventListener('storage', loadHistory);
  }, [syncPulse, loading, isPro]);

  const companyHistory = useMemo(
    () => filterGeneralRiskHistoryByCompany(history, activeCompany),
    [history, activeCompany]
  );

  // Métricas para las 4 KPI cards estilo Aptitudes Médicas
  const metrics = useMemo(() => {
    const total = companyHistory.length;
    const hasRisks = companyHistory.filter((i: any) => (i.findingsCount || 0) > 0).length;
    const clean = total - hasRisks;
    const compliance = total > 0 ? Math.round((clean / total) * 100) : 100;

    return { total, clean, hasRisks, compliance };
  }, [companyHistory]);

  const filtered = useMemo(() => {
    return companyHistory.filter((item: any) => {
      if (filterStatus === 'risks' && (item.findingsCount || 0) === 0) return false;
      if (filterStatus === 'clean' && (item.findingsCount || 0) > 0) return false;

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          item.company?.toLowerCase().includes(q) ||
          item.location?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companyHistory, filterStatus, searchTerm]);

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildGeneralRiskCapaPayload(item);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada desde hallazgo de Riesgos IA');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const raw = safeGetLocalStorage<any[]>('ai_camera_history', []);
    const updated = raw.filter((item: any) => String(item.id) !== String(deleteTarget));

    localStorage.setItem('ai_camera_history', JSON.stringify(updated));
    localStorage.removeItem(`ai_report_full_${deleteTarget}`);
    syncCollection('ai_camera_history', updated);

    setHistory(history.filter((item: any) => String(item.id) !== String(deleteTarget)));
    setDeleteTarget(null);
    toast.success("Análisis de riesgos eliminado");
  };

  const [isOpeningCamera, setIsOpeningCamera] = useState(false);

  const handleNewDetection = async () => {
    if (isMobileDevice()) {
      setIsOpeningCamera(true);
      const toastId = toast.loading('Abriendo cámara de alta resolución...');
      try {
        const photo = await captureFromNativeCamera({ maxDimension: 1400 });
        toast.dismiss(toastId);
        setIsOpeningCamera(false);
        if (photo) {
          navigate('/ai-general-camera', { state: { initialImage: photo } });
          return;
        }
      } catch (err) {
        toast.dismiss(toastId);
        setIsOpeningCamera(false);
      }
    }
    navigate('/ai-general-camera');
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      toast.error('No hay registros de riesgos para exportar.');
      return;
    }
    downloadCSV(filtered.map((i: any) => ({
      empresa: i.company,
      ubicacion: i.location,
      fecha: i.date ? new Date(i.date).toLocaleDateString('es-AR') : '',
      hallazgos: i.findingsCount || 0,
      nivelRiesgo: i.riskLevel || computeGeneralRiskLevel(i.analysis, i.findingsCount)
    })), 'camara_riesgos_historial', {
      empresa: 'Empresa',
      ubicacion: 'Ubicación',
      fecha: 'Fecha',
      hallazgos: 'Hallazgos IA',
      nivelRiesgo: 'Nivel de Riesgo'
    });
    toast.success('CSV de Riesgos IA exportado');
  };

  if (loading) {
    return (
      <div className="container flex items-center justify-center min-h-[50vh]">
        <div className="text-slate-500 font-bold">Cargando permisos...</div>
      </div>
    );
  }

  if (!isPro) return null;

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        {/* Modales de soporte */}
        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}

        <ShareModal
          isOpen={!!shareItem && !document.body.classList.contains('printing-isolated')}
          open={!!shareItem && !document.body.classList.contains('printing-isolated')}
          onClose={() => setShareItem(null)}
          title={`Análisis de Riesgos IA - ${shareItem?.company || ''}`}
          text={shareItem ? `📸 Análisis de Entorno con IA\n🏗️ Empresa: ${shareItem.company || 'Local'}\n⚠️ Riesgos detectados: ${shareItem.findingsCount || 0}` : ''}
          rawMessage={shareItem ? `📸 Análisis de Entorno con IA\n🏗️ Empresa: ${shareItem.company || 'Local'}\n⚠️ Riesgos detectados: ${shareItem.findingsCount || 0}` : ''}
          elementIdToPrint="pdf-content"
          fileName={`Riesgos_IA_${shareItem?.company || 'Sin_Nombre'}.pdf`}
        />

        {typeof document !== 'undefined' && createPortal(
          <div className="ats-pdf-offscreen">
            {shareItem && <AiReportPdfGenerator item={shareItem} />}
          </div>,
          document.body
        )}

        {/* Encabezado Industrial Técnico */}
        <ModuleHeader
          title="Riesgos IA — Análisis de Entorno"
          subtitle="Detección computacional de condiciones inseguras, orden y limpieza y riesgos locativos · ISO 31000 & Dec. 351/79"
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                title="Exportar historial de análisis a CSV"
                className="px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <FileSpreadsheet size={14} className="text-[#F59E0B]" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={handleNewDetection}
                disabled={isOpeningCamera}
                className="px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
              >
                <Camera size={15} />
                <span>Nueva Detección</span>
              </button>
            </div>
          }
        />

        {/* 4 Tarjetas KPI interactivas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          <div
            onClick={() => setFilterStatus('all')}
            className={`p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'all' ? 'border-[#F59E0B]' : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Análisis</span>
              <Layers size={16} />
            </div>
            <div className="text-2xl font-mono font-black text-[var(--color-text)]">{metrics.total}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Escaneos de entorno</span>
          </div>

          <div
            onClick={() => setFilterStatus('clean')}
            className={`p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'clean' ? 'border-[#16A34A]' : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[#16A34A] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Sin Riesgos</span>
              <CheckCircle2 size={16} />
            </div>
            <div className="text-2xl font-mono font-black text-[#16A34A]">{metrics.clean}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Condiciones conformes</span>
          </div>

          <div
            onClick={() => setFilterStatus('risks')}
            className={`p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'risks' ? 'border-[#D97706]' : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[#D97706] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Con Hallazgos</span>
              <AlertTriangle size={16} />
            </div>
            <div className="text-2xl font-mono font-black text-[#D97706]">{metrics.hasRisks}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Peligros detectados</span>
          </div>

          <div
            onClick={() => setFilterStatus('all')}
            className="p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[#F59E0B]/50"
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Cumplimiento</span>
              <BarChart2 size={16} />
            </div>
            <div className="text-2xl font-mono font-black text-[var(--color-text)]">{metrics.compliance}%</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Índice seguro global</span>
          </div>
        </div>

        {/* Toolbar de Búsqueda y Filtros */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar por empresa o ubicación..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[#F59E0B] outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all' as const, label: `Todos (${metrics.total})` },
              { id: 'clean' as const, label: `Sin Riesgos (${metrics.clean})` },
              { id: 'risks' as const, label: `Hallazgos (${metrics.hasRisks})` }
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilterStatus(pill.id)}
                className={`px-3 h-9 rounded-md text-xs font-bold cursor-pointer transition-colors border ${
                  filterStatus === pill.id
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Listado de Tarjetas */}
        {filtered.length === 0 ? (
          <div className="mt-6 bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)]">
            <EmptyStateIllustrated
              title="No hay análisis de riesgos en entorno"
              description="Apunta la cámara a tu área de trabajo para detectar en tiempo real cables sueltos, obstrucciones, falta de orden y condiciones peligrosas."
              actionLabel="Nueva Detección IA"
              onAction={handleNewDetection}
            />
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item: any) => {
              const hasFindings = (item.findingsCount || 0) > 0;
              const resolvedRiskLevel = item.riskLevel || computeGeneralRiskLevel(item.analysis, item.findingsCount);
              return (
                <div
                  key={item.id}
                  className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 flex flex-col justify-between hover:border-[#F59E0B]/50 transition-colors"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="p-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] shrink-0">
                          <ShieldAlert size={18} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-bold text-[var(--color-text)] text-sm truncate m-0">
                            {item.company || 'Empresa Local'}
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)] truncate m-0">
                            {item.location || 'Área General'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase tracking-wider shrink-0 ${
                          hasFindings
                            ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                            : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                        }`}
                      >
                        {hasFindings ? `${item.findingsCount} HALLAZGOS` : 'SEGURO'}
                      </span>
                    </div>

                    <div className="mt-3.5 space-y-1.5 text-xs text-[var(--color-text-muted)]">
                      <div className="flex items-center gap-2 font-mono">
                        <Calendar size={13} className="shrink-0" />
                        <span>{new Date(item.date).toLocaleDateString('es-AR')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building2 size={13} className="shrink-0" />
                        <span className="truncate">Sector: <strong className="text-[var(--color-text)]">{item.location || 'Planta Principal'}</strong></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          size={13}
                          className={
                            resolvedRiskLevel === 'CRÍTICO'
                              ? 'text-[#DC2626] shrink-0'
                              : resolvedRiskLevel === 'ALTO' || resolvedRiskLevel === 'MEDIO'
                              ? 'text-[#D97706] shrink-0'
                              : 'text-[#16A34A] shrink-0'
                          }
                        />
                        <span>Nivel de Riesgo: <strong className="font-mono text-[var(--color-text)]">{resolvedRiskLevel}</strong></span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {hasFindings && (
                        <button
                          type="button"
                          onClick={() => handleCreateCapa(item)}
                          title="Generar Acción Correctiva (CAPA) desde hallazgos IA"
                          className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
                        >
                          <ShieldAlert size={12} /> CAPA
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const fullReportKey = `ai_report_full_${item.id}`;
                          const savedFull = safeGetLocalStorage<any>(fullReportKey, {});
                          const reportToLoad = {
                            ...item,
                            ...savedFull,
                            image: savedFull?.image || item.image || ''
                          };
                          localStorage.setItem('current_ai_inspection', JSON.stringify(reportToLoad));
                          navigate('/ai-report');
                        }}
                        className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-black cursor-pointer inline-flex items-center gap-1 transition-colors"
                      >
                        <Eye size={12} /> Ver
                      </button>
                    </div>

                    <TableActions
                      actions={[
                        {
                          id: 'pdf',
                          label: 'Compartir / PDF',
                          icon: <Share2 size={14} />,
                          onClick: () => {
                            const fullReportKey = `ai_report_full_${item.id}`;
                            const savedFull = safeGetLocalStorage<any>(fullReportKey, {});
                            const reportToLoad = {
                              ...item,
                              ...savedFull,
                              image: savedFull?.image || item.image || ''
                            };
                            setShareItem(reportToLoad);
                          }
                        },
                        {
                          id: 'qr',
                          label: 'Código QR',
                          icon: <QrCode size={14} />,
                          onClick: () => {
                            const url = `${window.location.origin}/v/${currentUser?.uid}/camera/${item.id}?print=true`;
                            setQrTarget({ text: url, title: `Análisis de Entorno — ${item.company || 'IA'}` });
                          }
                        },
                        {
                          id: 'delete',
                          label: 'Eliminar',
                          icon: <Trash2 size={14} />,
                          danger: true,
                          onClick: () => setDeleteTarget(item.id)
                        }
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <ConfirmModal
          isOpen={!!deleteTarget}
          title="Eliminar Análisis de Riesgo"
          message="¿Estás seguro de que deseas eliminar este análisis de riesgo de entorno? Esta acción no se puede deshacer."
          confirmText="Eliminar"
          cancelText="Cancelar"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      </div>
    </AnimatedPage>
  );
}
