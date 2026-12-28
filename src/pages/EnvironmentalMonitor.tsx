import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Leaf, Plus, Search, Eye, Edit3, Trash2, CheckCircle2, X, User, Calendar,
  Activity, AlertTriangle, Share2, QrCode, ClipboardList, XCircle
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import ShareModal from '../components/ShareModal';
import EnvironmentalPdf from '../components/EnvironmentalPdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import AnimatedPage from '../components/AnimatedPage';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  filterEnvByCompany,
  formatLocalDateAr,
  buildEnvMeasurementCapaPayload,
} from '../utils/environmentalHelpers';

const MONITORING_TYPES = [
  { id: 'air', name: 'Calidad de Aire', icon: '💨' },
  { id: 'water', name: 'Calidad de Agua', icon: '💧' },
  { id: 'noise', name: 'Ruido Ambiental', icon: '🔊' },
  { id: 'waste', name: 'Gestión de Residuos', icon: '♻️' },
  { id: 'emissions', name: 'Emisiones', icon: '🏭' },
  { id: 'soil', name: 'Calidad de Suelo', icon: '🌱' },
  { id: 'radiation', name: 'Radiación', icon: '☢️' },
  { id: 'vibration', name: 'Vibraciones', icon: '📳' }
];

const MEASUREMENT_STATUS: Record<string, { label: string; color: string; badgeClass: string }> = {
  normal: { label: 'NORMAL', color: '#16A34A', badgeClass: 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30' },
  warning: { label: 'PRECAUCIÓN', color: '#D97706', badgeClass: 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30' },
  critical: { label: 'CRÍTICO', color: '#DC2626', badgeClass: 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30' },
  exceeded: { label: 'EXCEDIDO', color: '#DC2626', badgeClass: 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30' }
};

export default function EnvironmentalMonitor(): React.ReactElement | null {
  useDocumentTitle('Monitoreo Ambiental — ISO 14001');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [measurements, setMeasurements] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'warning' | 'critical'>('all');
  const [selectedMeasurement, setSelectedMeasurement] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [qrModal, setQrModal] = useState<any>(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadData = () => {
      try {
        const parsed = safeGetLocalStorage<any[]>('environmental_measurements_db', []);
        setMeasurements(Array.isArray(parsed) ? parsed : []);
      } catch (e) {
        console.error('[ENVIRONMENTAL] Error loading data:', e);
        setMeasurements([]);
      }
    };

    loadData();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'environmental_measurements_db') loadData();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const saveMeasurements = (data: any[]) => {
    try {
      localStorage.setItem('environmental_measurements_db', JSON.stringify(data));
      setMeasurements(data);
      syncCollection('environmental_measurements_db', data);
    } catch (e) {
      console.error('[ENVIRONMENTAL] Error saving measurements:', e);
    }
  };

  const handleCreateCapa = (m: any) => {
    const payload = buildEnvMeasurementCapaPayload(m, activeCompany?.name);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada para esta medición');
  };

  const deleteMeasurement = (id: string) => {
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      saveMeasurements(measurements.filter((m) => m?.id !== confirmModal.payload));
      toast.success('Medición eliminada');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const companyMeasurements = useMemo(
    () => filterEnvByCompany(measurements, activeCompany),
    [measurements, activeCompany]
  );

  const filteredMeasurements = useMemo(() => {
    return (companyMeasurements || []).filter((m) => {
      if (!m) return false;
      const stationName = String(m.stationName || m.name || '').toLowerCase();
      const locationName = String(m.location || '').toLowerCase();
      const term = String(searchTerm || '').toLowerCase();

      const matchesSearch = stationName.includes(term) || locationName.includes(term);
      const matchesType = filterType === 'all' || m.monitoringType === filterType;

      let matchesStatus = true;
      if (statusFilter === 'normal') matchesStatus = m.status === 'normal';
      else if (statusFilter === 'warning') matchesStatus = m.status === 'warning';
      else if (statusFilter === 'critical') matchesStatus = m.status === 'critical' || m.status === 'exceeded';

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [companyMeasurements, searchTerm, filterType, statusFilter]);

  const metrics = useMemo(() => {
    const total = companyMeasurements.length;
    const normal = companyMeasurements.filter((m) => m && m.status === 'normal').length;
    const warning = companyMeasurements.filter((m) => m && m.status === 'warning').length;
    const critical = companyMeasurements.filter((m) => m && (m.status === 'critical' || m.status === 'exceeded')).length;
    return { total, normal, warning, critical };
  }, [companyMeasurements]);

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col">
        <ModuleHeader
          title="Monitoreo Ambiental"
          subtitle="ISO 14001:2015 · Control de calidad de aire, agua, ruido ambiental, emisiones y residuos"
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Medio Ambiente' },
          ]}
          onBack={() => navigate('/')}
          action={
            <button
              onClick={() => navigate('/environmental/new')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
            >
              <Plus size={15} />
              <span>Nueva Medición</span>
            </button>
          }
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              statusFilter === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Mediciones</span>
              <Activity size={16} className="text-[#F59E0B]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{metrics.total}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Puntos monitoreados</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('normal')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              statusFilter === 'normal'
                ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30'
                : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Conformes</span>
              <CheckCircle2 size={16} className="text-[#16A34A]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#16A34A]">{metrics.normal}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Dentro de norma ISO 14001</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('warning')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              statusFilter === 'warning'
                ? 'border-[#D97706] ring-1 ring-[#D97706]/30'
                : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">En Precaución</span>
              <AlertTriangle size={16} className="text-[#D97706]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#D97706]">{metrics.warning}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Cercano al límite</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('critical')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              statusFilter === 'critical'
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30'
                : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Críticas / Excedidas</span>
              <XCircle size={16} className="text-[#DC2626]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#DC2626]">{metrics.critical}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Requiere acción inmediata</span>
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search size={15} className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar estación o ubicación..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-md text-xs font-medium bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-9 px-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] cursor-pointer"
            >
              <option value="all">Todos los Tipos</option>
              {MONITORING_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
            {[
              { id: 'all', label: `Todos (${metrics.total})` },
              { id: 'normal', label: `Normales (${metrics.normal})` },
              { id: 'warning', label: `Precaución (${metrics.warning})` },
              { id: 'critical', label: `Críticas (${metrics.critical})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Records List */}
        <div className="flex flex-col gap-3">
          {filteredMeasurements.length === 0 ? (
            <EmptyStateIllustrated
              title="Sin Mediciones Ambientales"
              description="Registrá mediciones de monitoreo ambiental según ISO 14001 para control de impacto."
              icon={<Leaf />}
            />
          ) : (
            filteredMeasurements.map((m) => (
              <MeasurementCard
                key={m.id || Math.random()}
                measurement={m}
                statusConfig={MEASUREMENT_STATUS[m?.status] || MEASUREMENT_STATUS.normal}
                monitoringType={MONITORING_TYPES.find((t) => t.id === m?.monitoringType)}
                onView={() => setSelectedMeasurement(m)}
                onEdit={() => navigate('/environmental/new', { state: { editData: m } })}
                onQR={() => setQrModal(m)}
                onShare={() => setShareItem(m)}
                onCapa={() => handleCreateCapa(m)}
                onDelete={() => deleteMeasurement(m.id)}
              />
            ))
          )}
        </div>

        {/* Modal de Detalle */}
        {selectedMeasurement && (
          <MeasurementDetailModal
            measurement={selectedMeasurement}
            statusConfig={MEASUREMENT_STATUS[selectedMeasurement?.status] || MEASUREMENT_STATUS.normal}
            monitoringType={MONITORING_TYPES.find((t) => t.id === selectedMeasurement?.monitoringType)}
            onClose={() => setSelectedMeasurement(null)}
            onShare={() => {
              const item = selectedMeasurement;
              setSelectedMeasurement(null);
              setShareItem(item);
            }}
          />
        )}

        {/* Modal QR de Validación */}
        {qrModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[var(--color-surface)] rounded-lg p-6 max-w-sm w-full text-center shadow-2xl relative border border-[var(--color-border)] space-y-4">
              <button
                onClick={() => setQrModal(null)}
                aria-label="Cerrar modal QR"
                className="absolute top-3 right-3 p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="w-12 h-12 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 flex items-center justify-center mx-auto">
                <QrCode size={24} />
              </div>

              <div>
                <h3 className="text-base font-bold text-[var(--color-text)] m-0">Medición Ambiental Verificada</h3>
                <p className="text-[var(--color-text-muted)] text-xs font-medium mt-1">
                  {qrModal.stationName || qrModal.name} · {qrModal.location || 'Sector Monitoreado'}
                </p>
              </div>

              <div className="bg-white p-4 rounded-lg inline-block border border-[var(--color-border)]">
                <QRCodeSVG value={`${window.location.origin}/verify/env_${qrModal.id}`} size={180} />
              </div>

              <p className="text-xs text-[var(--color-text-muted)]">
                Escaneá este código QR para auditar la medición de impacto ambiental según norma ISO 14001:2015.
              </p>

              <button
                onClick={() => setQrModal(null)}
                className="w-full py-2 px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Monitoreo Ambiental - ${shareItem?.stationName || ''}`}
          text={shareItem ? `🌿 Monitoreo Ambiental (ISO 14001)\n📍 Estación: ${shareItem.stationName}\n📅 Fecha: ${formatLocalDateAr(shareItem.measurementDate || shareItem.date || shareItem.createdAt)}` : ''}
          rawMessage={shareItem ? `🌿 Monitoreo Ambiental (ISO 14001)\n📍 Estación: ${shareItem.stationName}\n📅 Fecha: ${formatLocalDateAr(shareItem.measurementDate || shareItem.date || shareItem.createdAt)}` : ''}
          elementIdToPrint="pdf-content-list"
          fileName={`Monitoreo_${shareItem?.stationName || 'Ambiental'}.pdf`}
        />

        <div className="ats-pdf-offscreen">
          {shareItem && <EnvironmentalPdf data={shareItem} id="pdf-content-list" />}
        </div>

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar medición?"
          message="Esta acción no se puede deshacer."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}

function MeasurementCard({ measurement, statusConfig, monitoringType, onView, onEdit, onQR, onShare, onCapa, onDelete }: any) {
  if (!measurement) return null;
  const safeStatus = statusConfig || MEASUREMENT_STATUS.normal;
  const isCritical = measurement.status === 'critical' || measurement.status === 'exceeded';

  return (
    <div
      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] hover:border-[var(--color-text-muted)]/40 transition-colors"
      style={{ borderLeft: `3px solid ${safeStatus.color}` }}
    >
      <div className="flex items-center gap-3.5 flex-1 min-w-0">
        <div
          className="w-11 h-11 rounded-md flex items-center justify-center flex-shrink-0 border text-lg"
          style={{
            background: `${safeStatus.color}15`,
            borderColor: `${safeStatus.color}40`,
          }}
        >
          <span>{monitoringType?.icon || '🌍'}</span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="m-0 text-sm sm:text-base font-bold text-[var(--color-text)] truncate">
              {measurement.stationName || 'Estación Monitoreada'}
            </h3>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${safeStatus.badgeClass}`}>
              {safeStatus.label}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Leaf size={13} />
              <span>{monitoringType?.name || 'Ambiental'}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono">
              <Calendar size={13} />
              <span>{formatLocalDateAr(measurement.measurementDate || measurement.date || measurement.createdAt)}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <User size={13} />
              <span>{measurement.technician || 'Sin técnico'}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 justify-end shrink-0">
        {isCritical && (
          <button
            onClick={onCapa}
            title="Generar Acción Correctiva (CAPA)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 cursor-pointer transition-colors"
          >
            <ClipboardList size={13} /> CAPA
          </button>
        )}

        <button
          onClick={onView}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
        >
          <Eye size={14} /> Ver
        </button>

        <TableActions
          actions={[
            { id: 'edit', label: 'Editar medición', icon: <Edit3 size={14} />, onClick: onEdit },
            { id: 'qr', label: 'Credencial QR', icon: <QrCode size={14} />, onClick: onQR },
            { id: 'share', label: 'Compartir / PDF', icon: <Share2 size={14} />, onClick: onShare },
            { id: 'delete', label: 'Eliminar medición', icon: <Trash2 size={14} />, onClick: onDelete, danger: true },
          ]}
        />
      </div>
    </div>
  );
}

function MeasurementDetailModal({ measurement, statusConfig, monitoringType, onClose, onShare }: any) {
  if (!measurement) return null;
  const safeStatus = statusConfig || MEASUREMENT_STATUS.normal;

  const paramEntries: Array<{ key: string; value: string }> = Array.isArray(measurement.parameters)
    ? measurement.parameters.map((p: any) => ({ key: p.parameterId, value: String(p.value) }))
    : measurement.parameters && typeof measurement.parameters === 'object'
    ? Object.entries(measurement.parameters)
        .filter(([, v]) => v !== '' && v !== null && v !== undefined)
        .map(([k, v]) => ({ key: k, value: String(v) }))
    : [];

  return (
    <div onClick={onClose} className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg w-full max-w-lg p-5 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center pb-3 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-2">
            <Leaf size={18} className="text-[#F59E0B]" />
            <h2 className="m-0 text-base font-bold text-[var(--color-text)]">Detalle de Monitoreo Ambiental</h2>
          </div>
          <button onClick={onClose} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] border-none bg-transparent cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-base font-bold text-[var(--color-text)] truncate">{measurement.stationName || 'Estación sin nombre'}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-0.5">{measurement.location || 'Sin ubicación geográfica'}</div>
          </div>
          <span className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase border shrink-0 ${safeStatus.badgeClass}`}>
            {safeStatus.label}
          </span>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between border-b border-[var(--color-border)] py-1.5">
            <span className="text-[var(--color-text-muted)]">Tipo de Monitoreo:</span>
            <span className="font-semibold text-[var(--color-text)]">{monitoringType?.name || 'General'}</span>
          </div>
          <div className="flex justify-between border-b border-[var(--color-border)] py-1.5">
            <span className="text-[var(--color-text-muted)]">Fecha de Medición:</span>
            <span className="font-mono font-semibold text-[var(--color-text)]">
              {formatLocalDateAr(measurement.measurementDate || measurement.date || measurement.createdAt)} {measurement.time || measurement.measurementTime || ''}
            </span>
          </div>
          <div className="flex justify-between border-b border-[var(--color-border)] py-1.5">
            <span className="text-[var(--color-text-muted)]">Técnico Responsable:</span>
            <span className="font-semibold text-[var(--color-text)]">{measurement.technician || 'Sin asignar'}</span>
          </div>
          {measurement.instrument?.model && (
            <div className="flex justify-between border-b border-[var(--color-border)] py-1.5">
              <span className="text-[var(--color-text-muted)]">Instrumento:</span>
              <span className="font-mono text-[var(--color-text)]">
                {measurement.instrument.model}{measurement.instrument.serial ? ` (S/N ${measurement.instrument.serial})` : ''}
              </span>
            </div>
          )}

          {paramEntries.length > 0 && (
            <div className="pt-1">
              <span className="font-semibold text-[var(--color-text-muted)] block mb-1.5">Parámetros Medidos:</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {paramEntries.map((p) => (
                  <div key={p.key} className="p-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]">
                    <div className="text-[10px] uppercase text-[var(--color-text-muted)] font-mono">{p.key}</div>
                    <div className="text-sm font-bold font-mono text-[var(--color-text)]">{p.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {measurement.observations && (
            <div className="pt-1">
              <span className="font-semibold text-[var(--color-text-muted)] block mb-1">Observaciones:</span>
              <p className="p-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md m-0 text-xs text-[var(--color-text)] leading-relaxed">
                {measurement.observations}
              </p>
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <button
            onClick={onShare}
            className="flex-1 py-2 px-3 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] font-semibold text-xs rounded-md cursor-pointer transition-colors"
          >
            Exportar / Compartir PDF
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-2 px-3 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs rounded-md border-none cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
