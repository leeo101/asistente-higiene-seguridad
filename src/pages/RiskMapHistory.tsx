import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Map as MapIcon, Plus, Search, Eye, Edit2, Trash2, X, Calendar,
  Activity, Target, Share2, QrCode, Building, Layers, Download, Copy
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import RiskMapPdfGenerator from '../components/RiskMapPdfGenerator';
import ShareModal from '../components/ShareModal';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import { usePaywall } from '../hooks/usePaywall';
import { downloadCSV } from '../services/exportCsv';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import {
  isEvacuationMap,
  filterRiskMapsByCompany,
  summarizeRiskMaps,
  buildRiskMapDuplicate,
  buildRiskMapCsvRows,
} from '../utils/riskMapHelpers';

export default function RiskMapHistory(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  useDocumentTitle('Historial de Mapas de Riesgo');
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncing, syncPulse, syncCollection } = useSync();
  const { activeCompany } = useCompany();

  const [history, setHistory] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'risk' | 'evacuation'>('all');
  const [selectedMap, setSelectedMap] = useState<any>(null);
  const [qrModal, setQrModal] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  const loadHistory = () => {
    try {
      const parsed = safeGetLocalStorage<any[]>('risk_map_history', []);
      setHistory(
        [...parsed].sort(
          (a: any, b: any) =>
            new Date(b.fecha || b.date || b.createdAt || 0).getTime() -
            new Date(a.fecha || a.date || a.createdAt || 0).getTime()
        )
      );
    } catch (e) {
      console.error('[RISK MAP HISTORY] Error reading localStorage:', e);
      setHistory([]);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    loadHistory();
  }, [syncing, syncPulse]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'risk_map_history') loadHistory();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const saveHistory = (updated: any[]) => {
    setHistory(updated);
    try {
      localStorage.setItem('risk_map_history', JSON.stringify(updated));
      syncCollection('risk_map_history', updated);
    } catch (e) {
      console.error('[RISK MAP HISTORY] Error saving:', e);
      toast.error('Error al guardar el historial de mapas.');
    }
  };

  const handleDelete = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = history.filter((item) => item.id !== confirmModal.payload);
      saveHistory(updated);
      toast.success('Mapa eliminado del historial.');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const handleDuplicate = (mapItem: any) => {
    const duplicated = buildRiskMapDuplicate(mapItem, getLocalTodayIso());
    const updated = [duplicated, ...history];
    saveHistory(updated);
    toast.success(`Plano duplicado como "${duplicated.sector}".`);
  };

  const companyHistory = useMemo(
    () => filterRiskMapsByCompany(history, activeCompany),
    [history, activeCompany]
  );

  const metrics = useMemo(() => summarizeRiskMaps(companyHistory), [companyHistory]);

  const handleExportCSV = () => {
    if (companyHistory.length === 0) {
      toast.error('No hay mapas registrados para exportar.');
      return;
    }
    downloadCSV(buildRiskMapCsvRows(companyHistory), 'mapas_de_riesgos_iso7010', {
      empresa: 'Empresa',
      sector: 'Sector / Área',
      tipo: 'Tipo de Plano',
      fecha: 'Fecha',
      elementosTotales: 'Elementos Totales',
      senaleticasIso: 'Señaléticas ISO 7010',
    });
  };

  const filteredHistory = useMemo(() => {
    return companyHistory.filter((item) => {
      if (!item) return false;
      const searchStr = `${item.empresa || ''} ${item.sector || ''} ${item.id || ''}`.toLowerCase();
      const matchesSearch = searchStr.includes(searchTerm.toLowerCase());

      const isEvac = isEvacuationMap(item);

      let matchesType = true;
      if (filterType === 'risk') matchesType = !isEvac;
      else if (filterType === 'evacuation') matchesType = isEvac;

      return matchesSearch && matchesType;
    });
  }, [companyHistory, searchTerm, filterType]);

  if (selectedMap) {
    return (
      <>
        <RiskMapPdfGenerator data={selectedMap} onBack={() => setSelectedMap(null)} onShare={() => setShareItem(selectedMap)} />
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Mapa de Riesgo - ${shareItem?.empresa || ''}`}
          text={shareItem ? `🗺️ Mapa de Riesgos ISO 7010\n🏢 Empresa: ${shareItem.empresa}\n📍 Sector: ${shareItem.sector}\n📅 Fecha: ${shareItem.fecha || new Date().toLocaleDateString('es-AR')}` : ''}
          rawMessage={shareItem ? `🗺️ Mapa de Riesgos ISO 7010\n🏢 Empresa: ${shareItem.empresa}\n📍 Sector: ${shareItem.sector}\n📅 Fecha: ${shareItem.fecha || new Date().toLocaleDateString('es-AR')}` : ''}
          elementIdToPrint="pdf-content"
          isLandscape={true}
          fileName={`Mapa_Riesgos_${shareItem?.empresa || 'Empresa'}.pdf`}
        />
      </>
    );
  }

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col">
        <ModuleHeader
          title="Mapas de Riesgos y Evacuación"
          subtitle="Croquis CAD, planos de evacuación e identificación de peligros ISO 7010 / IRAM 10005 / ISO 45001"
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Mapas de Riesgos' },
          ]}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              {companyHistory.length > 0 && (
                <button
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
                >
                  <Download size={14} />
                  <span>Exportar CSV</span>
                </button>
              )}
              <button
                onClick={() => requirePro(() => navigate('/risk-maps'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
              >
                <Plus size={15} />
                <span>Nuevo Mapa</span>
              </button>
            </div>
          }
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Mapas</span>
              <Activity size={16} className="text-[#F59E0B]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{metrics.total}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Planos guardados</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('risk')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'risk'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Sectores Mapeados</span>
              <Building size={16} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{metrics.sectors}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Áreas diferenciadas</span>
          </button>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Elementos ISO</span>
              <Target size={16} className="text-[#D97706]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{metrics.elements}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Señaléticas colocadas</span>
          </div>

          <button
            type="button"
            onClick={() => setFilterType('evacuation')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'evacuation'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Evacuación</span>
              <Layers size={16} className="text-[#16A34A]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#16A34A]">{metrics.evacuation}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Planos de emergencia</span>
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="relative flex-1 max-w-sm">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar por empresa o sector..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-9 pl-9 pr-3 rounded-md text-xs font-medium bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                filterType === 'all'
                  ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
              }`}
            >
              Todos ({metrics.total})
            </button>
            <button
              onClick={() => setFilterType('risk')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                filterType === 'risk'
                  ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
              }`}
            >
              Mapas de Riesgo ({metrics.total - metrics.evacuation})
            </button>
            <button
              onClick={() => setFilterType('evacuation')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                filterType === 'evacuation'
                  ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
              }`}
            >
              Planos Evacuación ({metrics.evacuation})
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex flex-col gap-3">
          {filteredHistory.length === 0 ? (
            <EmptyStateIllustrated
              title="Sin Mapas Registrados"
              description="Creá croquis CAD, planos de evacuación e identificación de riesgos según ISO 7010 / IRAM 10005."
              icon={<MapIcon />}
            />
          ) : (
            filteredHistory.map((map) => (
              <RiskMapCard
                key={map.id || Math.random()}
                mapItem={map}
                onView={() => setSelectedMap(map)}
                onEdit={() => navigate('/risk-maps', { state: { editData: map } })}
                onDuplicate={() => handleDuplicate(map)}
                onQR={() => setQrModal(map)}
                onShare={() => setShareItem(map)}
                onDelete={() => handleDelete(map.id)}
              />
            ))
          )}
        </div>

        {/* Modal QR de Validación */}
        {qrModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-[var(--color-surface)] rounded-lg p-6 max-w-sm w-full text-center shadow-2xl relative border border-[var(--color-border)] space-y-4">
              <button
                onClick={() => setQrModal(null)}
                aria-label="Cerrar modal QR"
                className="absolute top-3 right-3 p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="w-12 h-12 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 flex items-center justify-center mx-auto">
                <QrCode size={24} />
              </div>

              <div>
                <h3 className="text-base font-bold text-[var(--color-text)] m-0">Mapa de Riesgos Verificado</h3>
                <p className="text-[var(--color-text-muted)] text-xs font-medium mt-1">
                  {qrModal.empresa || 'Empresa'} · {qrModal.sector || 'Sector General'}
                </p>
              </div>

              <div className="bg-white p-4 rounded-lg inline-block border border-[var(--color-border)]">
                <QRCodeSVG value={`${window.location.origin}/v/${currentUser?.uid || 'pub'}/riskmap/${qrModal.id}`} size={180} />
              </div>

              <p className="text-xs text-[var(--color-text-muted)]">
                Escaneá este código QR para validar y auditar el plano ISO 7010 / IRAM 10005 en tiempo real.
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

        {/* Modal de Compartir / Impresión PDF */}
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Mapa de Riesgo - ${shareItem?.empresa || ''}`}
          text={shareItem ? `🗺️ Mapa de Riesgos ISO 7010\n🏢 Empresa: ${shareItem.empresa}\n📍 Sector: ${shareItem.sector}\n📅 Fecha: ${shareItem.fecha || new Date().toLocaleDateString('es-AR')}` : ''}
          rawMessage={shareItem ? `🗺️ Mapa de Riesgos ISO 7010\n🏢 Empresa: ${shareItem.empresa}\n📍 Sector: ${shareItem.sector}\n📅 Fecha: ${shareItem.fecha || new Date().toLocaleDateString('es-AR')}` : ''}
          elementIdToPrint="pdf-content"
          isLandscape={true}
          fileName={`Mapa_Riesgos_${shareItem?.empresa || 'Empresa'}.pdf`}
        />

        <div className="ats-pdf-offscreen">
          {shareItem && <RiskMapPdfGenerator data={shareItem} />}
        </div>

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar mapa de riesgos?"
          message="Esta acción borrará definitivamente el croquis seleccionado."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}

function RiskMapCard({ mapItem, onView, onEdit, onDuplicate, onQR, onShare, onDelete }: any) {
  if (!mapItem) return null;
  const elementCount = Array.isArray(mapItem.elements) ? mapItem.elements.length : 0;
  const isEvac = isEvacuationMap(mapItem);

  const accentBorder = isEvac ? '#16A34A' : '#F59E0B';

  return (
    <div
      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] hover:border-[var(--color-text-muted)]/40 transition-colors"
      style={{ borderLeft: `3px solid ${accentBorder}` }}
    >
      {/* Icon & Details */}
      <div className="flex items-center gap-3.5 flex-1 min-w-0">
        <div
          className="w-11 h-11 rounded-md flex items-center justify-center flex-shrink-0 border"
          style={{
            background: isEvac ? 'rgba(22, 163, 74, 0.1)' : 'rgba(245, 158, 11, 0.1)',
            borderColor: isEvac ? 'rgba(22, 163, 74, 0.3)' : 'rgba(245, 158, 11, 0.3)',
            color: accentBorder,
          }}
        >
          <MapIcon size={20} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="m-0 text-sm sm:text-base font-bold text-[var(--color-text)] truncate">
              {mapItem.empresa || 'Empresa Sin Nombre'}
            </h3>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                isEvac
                  ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                  : 'bg-[#F59E0B]/10 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/30'
              }`}
            >
              {isEvac ? 'Evacuación' : 'Mapa de Riesgo'}
            </span>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Building size={13} />
              <span>{mapItem.sector || 'Sector General'}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono">
              <Calendar size={13} />
              <span>
                {mapItem.fecha
                  ? new Date(mapItem.fecha + 'T12:00:00Z').toLocaleDateString('es-AR')
                  : 'Sin fecha'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono">
              <Target size={13} />
              <span>{elementCount} elem.</span>
            </span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 justify-end shrink-0">
        <button
          onClick={onView}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
        >
          <Eye size={14} />
          <span>Ver / PDF</span>
        </button>

        <TableActions
          actions={[
            { id: 'edit', label: 'Editar en CAD', icon: <Edit2 size={14} />, onClick: onEdit },
            { id: 'duplicate', label: 'Duplicar a otro sector', icon: <Copy size={14} />, onClick: onDuplicate },
            { id: 'qr', label: 'Credencial QR', icon: <QrCode size={14} />, onClick: onQR },
            { id: 'share', label: 'Compartir PDF', icon: <Share2 size={14} />, onClick: onShare },
            { id: 'delete', label: 'Eliminar mapa', icon: <Trash2 size={14} />, onClick: onDelete, danger: true },
          ]}
        />
      </div>
    </div>
  );
}
