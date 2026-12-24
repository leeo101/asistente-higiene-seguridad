import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Lock, Key, AlertTriangle, Plus, Search,
  FileText, Eye, Edit3, Trash2, CheckCircle2,
  XCircle, Clock, User, Calendar,
  Shield, Zap, Settings, AlertCircle,
  TrendingUp, BarChart3, Activity, Share2, ArrowLeft, QrCode, Layers, Download, Printer, ShieldAlert
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ShareModal from '../components/ShareModal';
import LOTOPdf from '../components/LOTOPdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import AnimatedPage from '../components/AnimatedPage';
import { usePaywall } from '../hooks/usePaywall';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import {
  filterLotoByCompany,
  summarizeLotoProcedures,
  buildLotoCapaPayload,
  formatLotoCsv,
} from '../utils/lotoHelpers';

// Tipos de energía según OSHA 1910.147
const ENERGY_TYPES = [
  { id: 'electrical', name: 'Eléctrica', icon: '⚡', color: '#fbbf24' },
  { id: 'mechanical', name: 'Mecánica', icon: '🔧', color: '#6b7280' },
  { id: 'hydraulic', name: 'Hidráulica', icon: '💧', color: '#3b82f6' },
  { id: 'pneumatic', name: 'Neumática', icon: '💨', color: '#9ca3af' },
  { id: 'chemical', name: 'Química', icon: '🧪', color: '#10b981' },
  { id: 'thermal', name: 'Térmica', icon: '🔥', color: '#ef4444' },
  { id: 'gravitational', name: 'Gravitacional', icon: '⬇️', color: '#8b5cf6' },
  { id: 'radiation', name: 'Radiación', icon: '☢️', color: '#f59e0b' }
];

// Tipos de dispositivos LOTO
const LOTO_DEVICES = [
  { id: 'padlock', name: 'Candado', icon: '🔒' },
  { id: 'hasp', name: 'Grampa Múltiple', icon: '📎' },
  { id: 'breaker_lock', name: 'Bloqueo Interruptor', icon: '⚡' },
  { id: 'valve_lock', name: 'Bloqueo Válvula', icon: '🔩' },
  { id: 'plug_lock', name: 'Bloqueo Enchufe', icon: '🔌' },
  { id: 'tagout', name: 'Etiqueta', icon: '🏷️' }
];

// Estados de un procedimiento LOTO
const LOTO_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  active: { label: 'ACTIVO', color: '#16a34a', bg: '#f0fdf4' },
  pending: { label: 'PENDIENTE', color: '#d97706', bg: '#fffbeb' },
  completed: { label: 'COMPLETADO', color: '#2563eb', bg: '#eff6ff' },
  suspended: { label: 'SUSPENDIDO', color: '#6b7280', bg: '#f3f4f6' },
  emergency: { label: 'EMERGENCIA', color: '#dc2626', bg: '#fef2f2' }
};

export default function LOTOManager(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  useDocumentTitle('Procedimientos LOTO');
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncing, syncPulse, syncCollection } = useSync();
  const { activeCompany } = useCompany();

  const [procedures, setProcedures] = useState<any[]>([]);
  const [activeLOTOs, setActiveLOTOs] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedProcedure, setSelectedProcedure] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'procedures' | 'active' | 'energy'>('procedures');
  const [shareItem, setShareItem] = useState<any>(null);
  const [qrModal, setQrModal] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  const loadData = () => {
    try {
      const savedProcedures = safeGetLocalStorage<any[]>('loto_procedures_db', []);
      const savedActiveLOTOs = safeGetLocalStorage<any[]>('loto_active_db', []);
      setProcedures(savedProcedures);
      setActiveLOTOs(savedActiveLOTOs);
    } catch (e) {
      console.error('[LOTO] Error loading data:', e);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    loadData();

    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key || e.key === 'loto_procedures_db' || e.key === 'loto_active_db') {
        loadData();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [syncing, syncPulse]);

  const saveProcedures = (data: any[]) => {
    setProcedures(data);
    try {
      localStorage.setItem('loto_procedures_db', JSON.stringify(data));
      syncCollection('loto_procedures_db', data);
    } catch (e) {}
  };

  const deleteProcedure = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = procedures.filter((p) => p.id !== confirmModal.payload);
      saveProcedures(updated);
      toast.success('Procedimiento LOTO eliminado.');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const startLOTO = (procedureId: string) => {
    const procedure = procedures.find((p) => p.id === procedureId);
    if (!procedure) return;

    const newActiveLOTO = {
      ...procedure,
      lotoId: `LOTO-${Date.now().toString().slice(-6)}`,
      status: 'active',
      startedAt: new Date().toISOString()
    };

    const updatedActive = [newActiveLOTO, ...activeLOTOs];
    setActiveLOTOs(updatedActive);
    localStorage.setItem('loto_active_db', JSON.stringify(updatedActive));
    syncCollection('loto_active_db', updatedActive);

    const updatedProcedures = procedures.map((p) =>
      p.id === procedureId ? { ...p, status: 'active' } : p
    );
    saveProcedures(updatedProcedures);
    toast.success('Bloqueo LOTO activado en planta.');
  };

  const completeLOTO = (lotoId: string) => {
    const updatedActive = activeLOTOs.filter((l) => l.id !== lotoId && l.lotoId !== lotoId);
    setActiveLOTOs(updatedActive);
    localStorage.setItem('loto_active_db', JSON.stringify(updatedActive));
    syncCollection('loto_active_db', updatedActive);

    const updatedProcedures = procedures.map((p) =>
      p.id === lotoId ? { ...p, status: 'completed', completedAt: new Date().toISOString() } : p
    );
    saveProcedures(updatedProcedures);
    toast.success('Bloqueo LOTO finalizado y energía liberada.');
  };

  const handleCreateCapa = async (procedure: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildLotoCapaPayload(procedure, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    await syncCollection('ehs_capa_db', updated);
    toast.success('Acción CAPA generada desde el procedimiento LOTO.');
  };

  const handleDownloadDetailPdf = async (procedure: any) => {
    setIsDownloadingPdf(true);
    const toastId = toast.loading('Generando archivo PDF...');
    try {
      const blob = await generatePdfBlob('pdf-content', false);
      if (!blob) throw new Error('No se pudo generar el PDF.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = String(procedure?.equipmentName || 'Equipo').replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.download = `LOTO_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('PDF descargado correctamente', { id: toastId });
    } catch (err) {
      console.error('[LOTO] Error descargando PDF:', err);
      toast.error('No se pudo descargar el PDF.', { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const companyProcedures = useMemo(
    () => filterLotoByCompany(procedures, activeCompany),
    [procedures, activeCompany]
  );

  const companyActiveLOTOs = useMemo(
    () => filterLotoByCompany(activeLOTOs, activeCompany),
    [activeLOTOs, activeCompany]
  );

  const handleExportOfficialCsv = () => {
    if (companyProcedures.length === 0) {
      toast.error('No hay procedimientos LOTO registrados para exportar.');
      return;
    }

    const csvContent = formatLotoCsv(companyProcedures);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Registro_Oficial_LOTO_Dec351_${getLocalTodayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Registro LOTO exportado a CSV / Excel');
  };

  const stats = useMemo(
    () => summarizeLotoProcedures(companyProcedures, companyActiveLOTOs),
    [companyProcedures, companyActiveLOTOs]
  );

  const filteredProcedures = useMemo(() => {
    return companyProcedures.filter((p) => {
      if (!p) return false;
      const searchStr = `${p.equipmentName || ''} ${p.equipmentId || ''} ${p.equipmentTag || ''} ${p.location || ''} ${p.department || ''}`.toLowerCase();
      const matchesSearch = searchStr.includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'all' || p.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [companyProcedures, searchTerm, filterStatus]);

  if (selectedProcedure) {
    return (
      <AnimatedPage>
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20">
          <div className="no-print flex items-center justify-between gap-3 flex-wrap mb-5">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedProcedure(null)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="p-2 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md text-[var(--color-text)] cursor-pointer shrink-0 transition-colors"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="m-0 text-base sm:text-lg font-bold text-[var(--color-text)] truncate">
                  Procedimiento LOTO — {selectedProcedure.equipmentName}
                </h1>
                <p className="m-0 font-mono text-[11px] text-[var(--color-text-muted)]">
                  Dec. 351/79 Cap. 14 y 15 · OSHA 29 CFR 1910.147
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleDownloadDetailPdf(selectedProcedure)}
                disabled={isDownloadingPdf}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60"
              >
                <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
              </button>
              <button
                type="button"
                onClick={() => setShareItem(selectedProcedure)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Share2 size={14} /> Compartir
              </button>
              <button
                type="button"
                onClick={() => printElementAsDocument('pdf-content', `LOTO_${selectedProcedure.equipmentName || 'Equipo'}`, false)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer transition-colors"
              >
                <Printer size={14} /> Imprimir A4
              </button>
            </div>
          </div>
          <LOTOPdf data={selectedProcedure} />
          <ShareModal
            isOpen={!!shareItem}
            open={!!shareItem}
            onClose={() => setShareItem(null)}
            title={`Procedimiento LOTO - ${shareItem?.equipmentName || ''}`}
            text={shareItem ? `🔒 Procedimiento LOTO OSHA 1910.147\n⚙️ Equipo: ${shareItem.equipmentName}\n📍 Ubicación: ${shareItem.location || 'Planta'}\n📅 Fecha: ${new Date(shareItem.createdAt || Date.now()).toLocaleDateString('es-AR')}` : ''}
            rawMessage={shareItem ? `🔒 Procedimiento LOTO OSHA 1910.147\n⚙️ Equipo: ${shareItem.equipmentName}\n📍 Ubicación: ${shareItem.location || 'Planta'}\n📅 Fecha: ${new Date(shareItem.createdAt || Date.now()).toLocaleDateString('es-AR')}` : ''}
            elementIdToPrint="pdf-content"
            fileName={`LOTO_${shareItem?.equipmentName || 'Equipo'}.pdf`}
          />
        </div>
      </AnimatedPage>
    );
  }

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 flex flex-col">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Procedimientos LOTO' }
          ]}
          title="Procedimientos LOTO (Lockout / Tagout)"
          subtitle="Control de energías peligrosas y consignación de equipos · Dec. 351/79 (Cap. 14 y 15) · OSHA 29 CFR 1910.147"
          action={
            <div className="flex items-center gap-2 flex-wrap">
              {companyProcedures.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportOfficialCsv}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                  title="Exportar base LOTO completa a CSV compatible con Excel"
                >
                  <Download size={14} /> CSV
                </button>
              )}
              <button
                type="button"
                onClick={() => requirePro(() => navigate('/loto/new'))}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
              >
                <Plus size={15} strokeWidth={2.5} /> Nuevo Procedimiento
              </button>
            </div>
          }
        />

        {/* 4 Tarjetas KPI uniformes Industrial Técnico */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
          {[
            {
              label: 'Total Procedimientos',
              value: stats.total,
              sub: 'Documentados OSHA',
              dot: '#64748b',
              color: undefined,
              active: activeTab === 'procedures' && filterStatus === 'all',
              onClick: () => { setActiveTab('procedures'); setFilterStatus('all'); }
            },
            {
              label: 'LOTO Activos',
              value: stats.active,
              sub: 'Bloqueados en planta',
              dot: '#16a34a',
              color: stats.active > 0 ? '#16a34a' : undefined,
              active: activeTab === 'active',
              onClick: () => setActiveTab('active')
            },
            {
              label: 'Pendientes',
              value: stats.pending,
              sub: 'En preparación',
              dot: '#d97706',
              color: stats.pending > 0 ? '#d97706' : undefined,
              active: activeTab === 'procedures' && filterStatus === 'pending',
              onClick: () => { setActiveTab('procedures'); setFilterStatus('pending'); }
            },
            {
              label: 'Completados',
              value: stats.completed,
              sub: 'Energía liberada',
              dot: '#64748b',
              color: undefined,
              active: activeTab === 'procedures' && filterStatus === 'completed',
              onClick: () => { setActiveTab('procedures'); setFilterStatus('completed'); }
            }
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              style={{
                boxShadow: 'none',
                margin: 0,
                borderColor: kpi.active ? '#F59E0B' : 'var(--color-border)'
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
          ))}
        </div>

        {/* Toolbar & Filter Tabs */}
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar por equipo, tag, ubicación o depto..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '0.75rem', height: '38px', marginBottom: 0 }}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-medium outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'procedures' as const, label: `Procedimientos (${companyProcedures.length})` },
                { id: 'active' as const, label: `LOTO Activos (${companyActiveLOTOs.length})` },
                { id: 'energy' as const, label: 'Tipos de Energía' }
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      boxShadow: 'none',
                      margin: 0,
                      height: '36px',
                      backgroundColor: active ? '#F59E0B' : 'var(--color-surface)',
                      color: active ? '#0B0D10' : 'var(--color-text-muted)',
                      borderColor: active ? '#F59E0B' : 'var(--color-border)'
                    }}
                    className="px-3 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Content */}
          {activeTab === 'procedures' && (
            <div className="flex flex-col gap-3">
              {filteredProcedures.length === 0 ? (
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-8">
                  <EmptyStateIllustrated
                    title="Sin Procedimientos LOTO"
                    description="Creá procedimientos de Lockout/Tagout según Dec. 351/79 y OSHA 1910.147 para control de energías peligrosas."
                    icon={<Lock />}
                    actionLabel="Nuevo Procedimiento"
                    onAction={() => requirePro(() => navigate('/loto/new'))}
                  />
                </div>
              ) : (
                filteredProcedures.map((procedure) => (
                  <ProcedureCardItem
                    key={procedure.id || Math.random()}
                    procedure={procedure}
                    statusConfig={LOTO_STATUS[procedure.status] || LOTO_STATUS.pending}
                    onStart={() => startLOTO(procedure.id)}
                    onComplete={() => completeLOTO(procedure.id)}
                    onView={() => setSelectedProcedure(procedure)}
                    onEdit={() => navigate('/loto/new', { state: { editData: procedure } })}
                    onQR={() => setQrModal(procedure)}
                    onShare={() => setShareItem(procedure)}
                    onCapa={() => handleCreateCapa(procedure)}
                    onDelete={() => deleteProcedure(procedure.id)}
                  />
                ))
              )}
            </div>
          )}

          {activeTab === 'active' && (
            <ActiveLOTOList
              activeLOTOs={companyActiveLOTOs}
              onComplete={completeLOTO}
              onView={setSelectedProcedure}
            />
          )}

          {activeTab === 'energy' && (
            <EnergyTypesPanel stats={stats} ENERGY_TYPES={ENERGY_TYPES} />
          )}
        </div>

        {/* Modal QR de Validación */}
        {qrModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4">
            <div className="bg-[var(--color-surface)] rounded-lg p-6 max-w-sm w-full text-center shadow-2xl relative border border-[var(--color-border)] space-y-4">
              <button
                type="button"
                onClick={() => setQrModal(null)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="absolute top-3.5 right-3.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer"
              >
                <XCircle size={20} />
              </button>

              <div className="w-11 h-11 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] flex items-center justify-center mx-auto">
                <QrCode size={22} />
              </div>

              <div>
                <h3 className="text-base font-bold text-[var(--color-text)] m-0">Procedimiento LOTO Verificado</h3>
                <p className="text-[var(--color-text-muted)] text-xs mt-1">
                  {qrModal.equipmentName || 'Equipo'} ({qrModal.location || 'Ubicación General'})
                </p>
              </div>

              <div className="bg-white p-3.5 rounded-md inline-block border border-slate-200">
                <QRCodeSVG value={`${window.location.origin}/v/${currentUser?.uid || 'pub'}/loto/${qrModal.id}`} size={175} />
              </div>

              <p className="text-xs text-[var(--color-text-muted)] m-0">
                Escaneá este código QR para auditar la tarjeta de bloqueo y etiqueta LOTO OSHA 1910.147 en tiempo real.
              </p>

              <button
                type="button"
                onClick={() => setQrModal(null)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="w-full py-2.5 px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-xs cursor-pointer transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {/* Modal de Compartir / Impresión PDF */}
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Procedimiento LOTO - ${shareItem?.equipmentName || ''}`}
          text={shareItem ? `🔒 Procedimiento LOTO OSHA 1910.147\n⚙️ Equipo: ${shareItem.equipmentName}\n📍 Ubicación: ${shareItem.location || 'Planta'}\n📅 Fecha: ${new Date(shareItem.createdAt || Date.now()).toLocaleDateString('es-AR')}` : ''}
          rawMessage={shareItem ? `🔒 Procedimiento LOTO OSHA 1910.147\n⚙️ Equipo: ${shareItem.equipmentName}\n📍 Ubicación: ${shareItem.location || 'Planta'}\n📅 Fecha: ${new Date(shareItem.createdAt || Date.now()).toLocaleDateString('es-AR')}` : ''}
          elementIdToPrint="pdf-content"
          fileName={`LOTO_${shareItem?.equipmentName || 'Equipo'}.pdf`}
        />

        <div className="ats-pdf-offscreen">
          {shareItem && <LOTOPdf data={shareItem} />}
        </div>

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar procedimiento LOTO?"
          message="Esta acción no se puede deshacer y borrará la ficha de bloqueo."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}

// Tarjeta de Procedimiento LOTO Industrial Técnico
function ProcedureCardItem({ procedure, statusConfig, onStart, onComplete, onView, onEdit, onQR, onShare, onCapa, onDelete }: any) {
  const isActive = procedure.status === 'active';
  const actions: TableActionItem[] = [
    ...(isActive
      ? [{ id: 'complete', label: 'Liberar Energía (Finalizar)', icon: <CheckCircle2 size={14} />, onClick: onComplete, highlight: true }]
      : [{ id: 'start', label: 'Activar Bloqueo LOTO', icon: <Lock size={14} />, onClick: onStart }]),
    { id: 'edit', label: 'Editar Procedimiento', icon: <Edit3 size={14} />, onClick: onEdit },
    { id: 'qr', label: 'Código QR de Tarjeta', icon: <QrCode size={14} />, onClick: onQR },
    { id: 'share', label: 'Compartir PDF', icon: <Share2 size={14} />, onClick: onShare },
    { id: 'capa', label: 'Generar Acción CAPA', icon: <ShieldAlert size={14} />, onClick: onCapa },
    { id: 'delete', label: 'Eliminar Procedimiento', icon: <Trash2 size={14} />, onClick: onDelete, danger: true }
  ];

  return (
    <div
      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] hover:border-[#F59E0B]"
      style={{ borderLeft: `3px solid ${statusConfig.color}` }}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="w-10 h-10 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] flex items-center justify-center shrink-0">
          <Lock size={18} color={statusConfig.color} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="m-0 text-sm font-bold text-[var(--color-text)] truncate">
              {procedure.equipmentName || 'Equipo Sin Nombre'}
              {procedure.equipmentTag ? ` · ${procedure.equipmentTag}` : ''}
            </h3>
            <span
              style={{ backgroundColor: `${statusConfig.color}18`, color: statusConfig.color, border: `1px solid ${statusConfig.color}40` }}
              className="font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase"
            >
              {statusConfig.label}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-[var(--color-text-muted)]">
            <span className="flex items-center gap-1">
              <Settings size={12} /> {procedure.location || 'Sin ubicación'}
            </span>
            <span className="font-mono flex items-center gap-1">
              <Zap size={12} className="text-[#F59E0B]" /> {procedure.energyTypes?.length || 0} energía(s)
            </span>
            <span className="font-mono flex items-center gap-1">
              <Calendar size={12} /> {new Date(procedure.createdAt || Date.now()).toLocaleDateString('es-AR')}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 justify-end">
        <button
          type="button"
          onClick={onView}
          style={{ boxShadow: 'none', margin: 0 }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
        >
          <Eye size={13} className="text-[#F59E0B]" /> Ver / PDF
        </button>
        <TableActions actions={actions} />
      </div>
    </div>
  );
}

function ActiveLOTOList({ activeLOTOs, onComplete, onView }: any) {
  if (activeLOTOs.length === 0) {
    return (
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-8">
        <EmptyStateIllustrated
          title="Sin LOTOs Activos"
          description="Todos los procedimientos están completados o no hay equipos bloqueados actualmente."
          icon={<CheckCircle2 />}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {activeLOTOs.map((loto: any) => (
        <div
          key={loto.id}
          style={{ borderLeft: '3px solid #16A34A' }}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="w-8 h-8 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[#16A34A] shrink-0">
                <Lock size={15} />
              </div>
              <span
                style={{ backgroundColor: 'rgba(22,163,74,0.12)', color: '#16A34A', border: '1px solid rgba(22,163,74,0.3)' }}
                className="font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0"
              >
                LOTO ACTIVO
              </span>
            </div>

            <h3 className="m-0 text-sm font-bold text-[var(--color-text)] truncate mb-1.5">
              {loto.equipmentName}
            </h3>
            <div className="flex flex-col gap-1 text-xs text-[var(--color-text-muted)]">
              <span className="flex items-center gap-1.5">
                <Settings size={12} /> {loto.location || 'Planta'}
              </span>
              <span className="font-mono text-[11px] flex items-center gap-1.5">
                <Calendar size={12} /> {new Date(loto.startedAt || Date.now()).toLocaleString('es-AR')}
              </span>
            </div>
            <div className="flex gap-1.5 mt-2.5 flex-wrap">
              {loto.energyTypes?.map((et: string) => {
                const energyType = ENERGY_TYPES.find((e) => e.id === et);
                return (
                  <span key={et} className="font-mono px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]">
                    {energyType?.icon} {energyType?.name}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2 justify-end items-center pt-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => onView(loto)}
              style={{ boxShadow: 'none', margin: 0 }}
              className="px-3 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors"
            >
              <Eye size={13} /> Ver
            </button>
            <button
              type="button"
              onClick={() => onComplete(loto.id)}
              style={{ boxShadow: 'none', margin: 0 }}
              className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
            >
              <CheckCircle2 size={13} /> Liberar
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function EnergyTypesPanel({ stats, ENERGY_TYPES }: any) {
  const maxCount = Math.max(...(Object.values(stats.energyTypes || { default: 1 }) as any[]), 1);

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5">
        <h3 className="m-0 mb-4 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
          Distribución de Energías Peligrosas Consignadas (OSHA 1910.147)
        </h3>
        {Object.entries(stats.energyTypes || {}).length === 0 ? (
          <p className="text-[var(--color-text-muted)] text-xs text-center py-8 m-0">
            No hay procedimientos con energías registradas aún.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {Object.entries(stats.energyTypes).map(([typeId, count]) => {
              const energyType = ENERGY_TYPES.find((e: any) => e.id === typeId);
              const percentage = ((count as any) / maxCount) * 100;

              return (
                <div key={typeId} className="p-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-[11px] font-bold uppercase text-[var(--color-text-muted)]">
                      {energyType?.icon} {energyType?.name}
                    </span>
                    <span className="font-mono text-lg font-bold text-[var(--color-text)]">{count as any}</span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden bg-[var(--color-surface)] border border-[var(--color-border)]">
                    <div className="h-full rounded-full transition-all duration-300" style={{ width: `${percentage}%`, backgroundColor: '#F59E0B' }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5">
        <h3 className="m-0 mb-3 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
          Catálogo de Energías Normadas (OSHA 29 CFR 1910.147)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {ENERGY_TYPES.map((type: any) => (
            <div key={type.id} className="p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] flex items-center gap-2">
              <span className="text-base">{type.icon}</span>
              <span className="text-xs font-semibold text-[var(--color-text)]">{type.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}