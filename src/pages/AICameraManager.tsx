import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Search, Download, FileSpreadsheet,
  FileText, Share2, QrCode, Trash2, Calendar, Building2,
  AlertTriangle, CheckCircle2, BarChart2, Eye, ShieldCheck,
  Plus, Layers, ShieldAlert, Sparkles, TriangleAlert
} from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import QRModal from '../components/QRModal';
import { downloadCSV } from '../services/exportCsv';
import ShareModal from '../components/ShareModal';
import AiReportPdfGenerator, { buildEppPdfFileName } from '../components/AiReportPdfGenerator';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import { usePaywall } from '../hooks/usePaywall';
import { captureFromNativeCamera, isMobileDevice } from '../utils/nativeCamera';

export default function AICameraManager(): React.ReactElement | null {
  const { isPro, loading } = usePaywall();
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { currentUser } = useAuth();
  const [history, setHistory] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'ok' | 'fail'>('all');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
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
    const raw = localStorage.getItem('ai_camera_history');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const valid = parsed.filter((item: any) => {
        if (!item || !item.id) return false;
        if (!item.date) return false;
        if (item.type !== 'ppe_check' && item.ppeComplete === undefined) return false;
        return true;
      });
      setHistory(valid);
    } catch {
      setHistory([]);
    }
  }, [syncPulse, loading, isPro]);

  // Métricas para las 4 KPI cards estilo Aptitudes Médicas
  const metrics = useMemo(() => {
    const total = history.length;
    const eppOk = history.filter((i: any) => i.ppeComplete).length;
    const eppFail = history.filter((i: any) => i.ppeComplete === false).length;
    const compliance = total > 0 ? Math.round((eppOk / Math.max(eppOk + eppFail, 1)) * 100) : 0;

    return { total, eppOk, eppFail, compliance };
  }, [history]);

  const getWeeklyStats = () => {
    const stats = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now);
      start.setDate(now.getDate() - (i * 7 + 6));
      start.setHours(0, 0, 0, 0);
      const end = new Date(now);
      end.setDate(now.getDate() - i * 7);
      end.setHours(23, 59, 59, 999);

      const weekItems = history.filter((item: any) => {
        const d = new Date(item.date);
        return d >= start && d <= end;
      });

      const wTotal = weekItems.length;
      const wOk = weekItems.filter((item: any) => item.ppeComplete).length;
      const wFail = weekItems.filter((item: any) => item.ppeComplete === false).length;
      const wComp = wTotal > 0 ? Math.round((wOk / Math.max(wOk + wFail, 1)) * 100) : 0;

      stats.push({ label: i === 0 ? 'Esta sem.' : `Hace ${i} sem.`, value: wComp, count: wTotal });
    }
    return stats;
  };
  const weeklyStats = getWeeklyStats();

  const filtered = useMemo(() => {
    return history.filter((item: any) => {
      if (filterStatus === 'ok' && !item.ppeComplete) return false;
      if (filterStatus === 'fail' && item.ppeComplete) return false;

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          item.company?.toLowerCase().includes(q) ||
          item.location?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [history, filterStatus, searchTerm]);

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
          navigate('/ai-camera', { state: { initialImage: photo } });
          return;
        }
      } catch (err) {
        toast.dismiss(toastId);
        setIsOpeningCamera(false);
      }
    }
    navigate('/ai-camera');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const raw = safeGetLocalStorage<any[]>('ai_camera_history', []);
    const updated = raw.filter((item: any) => item.id !== deleteTarget);

    localStorage.setItem('ai_camera_history', JSON.stringify(updated));
    localStorage.removeItem(`ai_report_full_${deleteTarget}`);
    syncCollection('ai_camera_history', updated);

    setHistory(history.filter((item: any) => item.id !== deleteTarget));
    setDeleteTarget(null);
    toast.success("Inspección de EPP eliminada");
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      toast.error('No hay inspecciones para exportar.');
      return;
    }
    downloadCSV(filtered.map((i: any) => ({
      empresa: i.company,
      ubicacion: i.location,
      fecha: i.date ? new Date(i.date).toLocaleDateString('es-AR') : '',
      resultado: i.ppeComplete ? 'EPP OK' : 'Falta EPP'
    })), 'camara_epp_historial', {
      empresa: 'Empresa',
      ubicacion: 'Ubicación',
      fecha: 'Fecha',
      resultado: 'Resultado'
    });
    toast.success('CSV de Inspecciones EPP exportado');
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
      <div className="container max-w-[1200px] pb-24 min-h-[100vh] flex flex-col">
        {/* Modales de soporte */}
        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}

        <ShareModal
          isOpen={!!shareItem && !document.body.classList.contains('printing-isolated')}
          open={!!shareItem && !document.body.classList.contains('printing-isolated')}
          onClose={() => setShareItem(null)}
          title={`Inspección EPP IA - ${shareItem?.company || ''}`}
          text={shareItem ? `Inspección de EPP con IA\nEmpresa: ${shareItem.company || 'Local'}\nResultado: ${shareItem.ppeComplete ? 'EPP OK' : 'Falta EPP'}` : ''}
          rawMessage={shareItem ? `Inspección de EPP con IA\nEmpresa: ${shareItem.company || 'Local'}\nResultado: ${shareItem.ppeComplete ? 'EPP OK' : 'Falta EPP'}` : ''}
          elementIdToPrint="pdf-content"
          fileName={buildEppPdfFileName(shareItem)}
        />

        {typeof document !== 'undefined' && createPortal(
          <div className="ats-pdf-offscreen">
            {shareItem && <AiReportPdfGenerator item={shareItem} />}
          </div>,
          document.body
        )}

        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Cámara IA — Detección de EPP' }
          ]}
          title="Cámara IA — Detección de EPP"
          subtitle="Verificación automatizada de cascos y elementos de protección personal · ISO 45001 · Dec. 351/79"
          action={
            <button
              type="button"
              onClick={handleNewDetection}
              disabled={isOpeningCamera}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Camera size={16} />
              <span>Nueva Detección EPP</span>
            </button>
          }
        />

        {/* 4 Tarjetas KPI uniformes */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mt-2">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              filterStatus === 'all'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                Total Escaneos
              </span>
              <Layers size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-[var(--color-text)]">{metrics.total}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Inspecciones EPP</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('ok')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              filterStatus === 'ok'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                EPP Conforme
              </span>
              <CheckCircle2 size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-[#16A34A]">{metrics.eppOk}</div>
            <span className="text-xs text-[var(--color-text-muted)]">EPP obligatorios verificados</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('fail')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              filterStatus === 'fail'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                Sin EPP / Desvíos
              </span>
              <TriangleAlert size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-red-600 dark:text-red-400">{metrics.eppFail}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Alertas de protección</span>
          </button>

          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                Cumplimiento
              </span>
              <BarChart2 size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold font-mono text-[var(--color-text)]">{metrics.compliance}%</div>
            <span className="text-xs text-[var(--color-text-muted)]">Tasa de uso EPP</span>
          </div>
        </div>

        {/* Gráfico Semanal Sobrio */}
        {metrics.total > 0 && (
          <div className="mt-5 p-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)]">
            <div className="flex justify-between items-center mb-3">
              <h3 className="m-0 font-mono text-[11px] font-bold flex items-center gap-2 text-[var(--color-text-muted)] uppercase tracking-wider">
                <BarChart2 size={14} className="text-[#F59E0B]" />
                Tendencia de Cumplimiento EPP (últimas 6 semanas)
              </h3>
            </div>
            <div className="flex items-end justify-between h-24 gap-3 px-1 pt-2">
              {weeklyStats.map((s, i) => {
                const hasData = s.count > 0;
                const barColor = !hasData
                  ? '#cbd5e1'
                  : s.value >= 80
                  ? '#16A34A'
                  : s.value >= 50
                  ? '#F59E0B'
                  : '#DC2626';
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
                    <div className="relative w-full h-16 flex items-end">
                      <div className="absolute w-full h-full bg-[var(--color-background)] border border-[var(--color-border)] rounded" />
                      <div
                        style={{
                          height: hasData ? `${Math.max(s.value, 12)}%` : '10%',
                          backgroundColor: barColor,
                          opacity: hasData ? 1 : 0.45
                        }}
                        title={
                          hasData
                            ? `${s.value}% cumplimiento (${s.count} ${s.count === 1 ? 'inspección' : 'inspecciones'})`
                            : 'Sin datos (0 inspecciones)'
                        }
                        className="w-full rounded z-10 transition-all duration-300"
                      />
                    </div>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)] uppercase">
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Toolbar de Búsqueda y Filtros */}
        <div className="mt-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md h-[40px]">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar por empresa o ubicación..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0 }}
                className="w-full h-[40px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-sm text-[var(--color-text)] outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              title="Exportar historial de inspecciones a CSV"
              style={{ boxShadow: 'none', margin: 0 }}
              className="h-[40px] px-3.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet size={14} />
              <span>Exportar CSV</span>
            </button>
          </div>

          {/* Pastillas de filtro */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: `Todos (${metrics.total})` },
              { id: 'ok', label: `EPP OK (${metrics.eppOk})` },
              { id: 'fail', label: `Falta EPP (${metrics.eppFail})` }
            ].map((tab) => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id as any)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Listado de Tarjetas */}
        {filtered.length === 0 ? (
          <div className="mt-6 bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
            <EmptyStateIllustrated
              title="No hay inspecciones EPP registradas"
              description="Apuntá la cámara hacia los operarios para auditar el uso reglamentario de casco y elementos de protección personal."
              actionLabel="Nueva Detección EPP"
              onAction={handleNewDetection}
            />
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item: any) => {
              const isOk = !!item.ppeComplete;
              return (
                <div
                  key={item.id}
                  className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 pb-3 border-b border-[var(--color-border)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="p-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] shrink-0">
                          <Camera size={16} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-bold text-[var(--color-text)] text-sm m-0 truncate">
                            {item.company || 'Empresa Local'}
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)] m-0 truncate">
                            {item.location || 'Planta Principal'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase border shrink-0 ${
                          isOk
                            ? 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/30'
                            : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                        }`}
                      >
                        {isOk ? 'EPP OK' : 'FALTA EPP'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-[var(--color-text-muted)]">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <Calendar size={13} className="shrink-0" />
                        <span>{new Date(item.date).toLocaleDateString('es-AR')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {isOk ? (
                          <CheckCircle2 size={13} className="text-[#16A34A] shrink-0" />
                        ) : (
                          <TriangleAlert size={13} className="text-red-500 shrink-0" />
                        )}
                        <span className="text-[var(--color-text)]">
                          {isOk ? 'EPP obligatorios conformes' : 'Desvío en protección personal'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex justify-end">
                    <TableActions
                      actions={[
                        {
                          id: 'view',
                          icon: <Eye size={15} />,
                          label: 'Ver reporte completo',
                          onClick: () => {
                            const fullReportKey = `ai_report_full_${item.id}`;
                            const savedFull = safeGetLocalStorage<any>(fullReportKey, {});
                            const reportToLoad = {
                              ...item,
                              ...savedFull,
                              image: savedFull?.image || item.image || ''
                            };
                            localStorage.setItem('current_ai_inspection', JSON.stringify(reportToLoad));
                            navigate('/ai-report');
                          }
                        },
                        {
                          id: 'share',
                          icon: <Share2 size={15} />,
                          label: 'Compartir / PDF',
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
                          icon: <QrCode size={15} />,
                          label: 'Código QR',
                          onClick: () => {
                            const url = `${window.location.origin}/v/${currentUser?.uid}/camera/${item.id}?print=true`;
                            setQrTarget({ text: url, title: `Inspección EPP — ${item.company || 'IA'}` });
                          }
                        },
                        {
                          id: 'delete',
                          icon: <Trash2 size={15} />,
                          label: 'Eliminar registro',
                          onClick: () => setDeleteTarget(item.id),
                          danger: true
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
          title="Eliminar Inspección EPP"
          message="¿Estás seguro de que deseas eliminar este registro de inspección EPP? Esta acción no se puede deshacer."
          confirmText="Eliminar"
          cancelText="Cancelar"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      </div>
    </AnimatedPage>
  );
}
