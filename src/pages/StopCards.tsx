import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar, AlertTriangle, CheckCircle2, XCircle, QrCode, FileText,
  Trash2, Plus, MapPin, ShieldCheck, Download, Edit3, ShieldAlert, Eye, Share2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ConfirmModal from '../components/ConfirmModal';
import ShareModal from '../components/ShareModal';
import QRModal from '../components/QRModal';
import StopCardPdfGenerator from '../components/StopCardPdfGenerator';
import { usePaywall } from '../hooks/usePaywall';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import { downloadCSV } from '../services/exportCsv';
import { printElementAsDocument } from '../utils/pdfHelper';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  getStopCardLocalTodayIso,
  formatStopCardLocalDate,
  stopCardNeedsCapa,
  filterStopCardsByCompany,
  buildStopCardCapaPayload,
} from '../utils/stopCardHelpers';

function DeleteConfirm({ onConfirm, onCancel }: any) {
  return (
    <ConfirmModal
      isOpen={true}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="¿Eliminar registro?"
      message="Esta acción no se puede deshacer."
      iconEmoji="🗑️"
    />
  );
}

const typeConfig: Record<string, { label: string; color: string; bg: string; border: string }> = {
  'Condición Insegura': { label: 'Condición Insegura', color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  'Acto Inseguro': { label: 'Acto Inseguro', color: '#dc2626', bg: '#fef2f2', border: '#fecdd3' },
  'Casi Accidente': { label: 'Casi Accidente', color: '#b91c1c', bg: '#fff1f2', border: '#fecdd3' },
  'Acto Seguro': { label: 'Acto Seguro', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' }
};

export default function StopCards(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  useDocumentTitle('Historial Tarjetas STOP');
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();

  const [cards, setCards] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareCard, setShareCard] = useState<any>(null);
  const [previewCard, setPreviewCard] = useState<any>(null);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadCards = () => {
      const parsed = safeGetLocalStorage<any[]>('stop_cards_history', []);
      setCards(Array.isArray(parsed) ? parsed : []);
    };
    loadCards();
    window.addEventListener('storage', loadCards);
    return () => window.removeEventListener('storage', loadCards);
  }, [syncPulse]);

  const companyCards = useMemo(
    () => filterStopCardsByCompany(cards, activeCompany),
    [cards, activeCompany]
  );

  const handleCreateCapa = (card: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildStopCardCapaPayload(card, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada desde Tarjeta STOP (${card.type})`);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const updated = cards.filter((c) => c.id !== deleteTarget);
    localStorage.setItem('stop_cards_history', JSON.stringify(updated));
    syncCollection('stop_cards_history', updated);
    setCards(updated);
    setDeleteTarget(null);
    toast.success('Tarjeta STOP eliminada');
  };

  // Resumen Estadístico (KPIs)
  const stats = useMemo(() => {
    const total = companyCards.length;
    let condicionInsegura = 0;
    let actoInseguro = 0;
    let casiAccidente = 0;
    let actoSeguro = 0;

    companyCards.forEach(c => {
      if (c.type === 'Condición Insegura') condicionInsegura++;
      else if (c.type === 'Acto Inseguro') actoInseguro++;
      else if (c.type === 'Casi Accidente') casiAccidente++;
      else if (c.type === 'Acto Seguro') actoSeguro++;
    });

    return { total, condicionInsegura, actoInseguro, casiAccidente, actoSeguro };
  }, [companyCards]);

  const getTypeBadge = (type: string) => {
    let badgeClass = 'bg-[var(--color-background)] text-[var(--color-text)] border-[var(--color-border)]';
    if (type === 'Acto Seguro') {
      badgeClass = 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30';
    } else if (type === 'Condición Insegura') {
      badgeClass = 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30';
    } else if (type === 'Acto Inseguro' || type === 'Casi Accidente') {
      badgeClass = 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30';
    }
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono text-[11px] font-bold whitespace-nowrap ${badgeClass}`}>
        {type === 'Acto Seguro' ? <CheckCircle2 size={12} /> : type === 'Condición Insegura' ? <AlertTriangle size={12} /> : <XCircle size={12} />}
        {type}
      </span>
    );
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'date',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          <Calendar size={13} className="text-[#F59E0B] shrink-0" />
          {formatStopCardLocalDate(item.date)} {item.time ? `· ${item.time}` : ''}
        </span>
      )
    },
    {
      header: 'Tipo Observación',
      accessor: 'type',
      sortable: true,
      render: (item: any) => getTypeBadge(item.type)
    },
    {
      header: 'Descripción / Hallazgo',
      accessor: 'description',
      render: (item: any) => (
        <span className="block max-w-[320px] truncate text-xs font-semibold text-[var(--color-text)]" title={item.description || ''}>
          {item.description || 'Sin descripción'}
        </span>
      )
    },
    {
      header: 'Ubicación / Sector',
      accessor: 'location',
      render: (item: any) => (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-muted)]">
          <MapPin size={12} className="text-[#F59E0B] shrink-0" />
          {item.location || 'N/D'}
        </span>
      )
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => (
        <div className="flex items-center gap-1.5 justify-end">
          {stopCardNeedsCapa(item) && (
            <button
              type="button"
              onClick={() => handleCreateCapa(item)}
              title="Generar Acción Correctiva (CAPA) desde Tarjeta STOP"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer transition-colors"
            >
              <ShieldAlert size={13} /> CAPA
            </button>
          )}
          <button
            type="button"
            onClick={() => setPreviewCard(item)}
            title="Ver / Imprimir PDF"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Eye size={13} /> Ver PDF
          </button>
          <TableActions
            actions={[
              {
                id: 'edit',
                label: 'Editar tarjeta',
                icon: <Edit3 size={14} />,
                onClick: () => navigate('/stop-cards/new', { state: { editData: item } })
              },
              {
                id: 'qr',
                label: 'Ver Código QR',
                icon: <QrCode size={14} />,
                onClick: () => requirePro(() => {
                  const url = `${window.location.origin}/v/${currentUser?.uid}/stopcard/${item.id}?print=true`;
                  setQrTarget({ text: url, title: `Tarjeta — ${item.type}` });
                })
              },
              {
                id: 'share',
                label: 'Compartir / Exportar',
                icon: <Share2 size={14} />,
                onClick: () => requirePro(() => setShareCard(item))
              },
              {
                id: 'delete',
                label: 'Eliminar tarjeta',
                icon: <Trash2 size={14} />,
                danger: true,
                onClick: () => setDeleteTarget(item.id)
              }
            ]}
          />
        </div>
      )
    }
  ];

  const filteredCards = companyCards.filter((c) => {
    const desc = String(c?.description || '').toLowerCase();
    const loc = String(c?.location || '').toLowerCase();
    const typeStr = String(c?.type || '').toLowerCase();
    const term = String(searchTerm || '').toLowerCase();

    const matchesSearch = desc.includes(term) || loc.includes(term) || typeStr.includes(term);
    if (!matchesSearch) return false;

    if (typeFilter !== 'all' && c.type !== typeFilter) return false;

    return true;
  });

  const handleExportCSV = () => {
    if (filteredCards.length === 0) {
      toast.error('No hay tarjetas STOP para exportar');
      return;
    }
    const rows = filteredCards.map(c => ({
      'Fecha': formatStopCardLocalDate(c.date),
      'Hora': c.time || '',
      'Tipo Observación': c.type || '',
      'Ubicación': c.location || '',
      'Descripción / Hallazgo': c.description || '',
      'Acción Tomada': c.actionTaken || c.action || '',
      'Reportado Por': c.observer || c.reportedBy || ''
    }));
    downloadCSV(rows, `Tarjetas_STOP_${getStopCardLocalTodayIso()}.csv`);
    toast.success('📊 Tarjetas STOP exportadas');
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        {deleteTarget && <DeleteConfirm onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}

        {/* Modal de Vista Previa PDF */}
        {previewCard && (
          <div className="fixed inset-0 bg-[#0B0D10]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#0B0D10] border border-slate-700 rounded-lg max-w-4xl w-full max-h-[92dvh] overflow-y-auto p-4 shadow-2xl relative">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4 no-print">
                <div>
                  <h3 className="text-sm font-bold text-white m-0">
                    Tarjeta STOP — {previewCard.type}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    {formatStopCardLocalDate(previewCard.date)} {previewCard.time ? `· ${previewCard.time} hs` : ''} · {previewCard.location || 'Sin ubicación'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      requirePro(() =>
                        printElementAsDocument(
                          'stop-modal-pdf',
                          `Tarjeta_STOP_${previewCard.type || 'Registro'}`
                        )
                      )
                    }
                    className="px-3.5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <FileText size={14} /> Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewCard(null)}
                    className="px-3.5 py-2 bg-[#161B22] hover:bg-[#1F2630] text-slate-200 border border-slate-700 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
              <div id="stop-modal-pdf" className="rounded-md overflow-hidden">
                <StopCardPdfGenerator card={previewCard} />
              </div>
            </div>
          </div>
        )}

        <ShareModal
          open={!!shareCard}
          onClose={() => setShareCard(null)}
          title={`Tarjeta STOP - ${shareCard?.type || ''}`}
          text={shareCard ? `🚨 Tarjeta STOP\n🛑 Tipo: ${shareCard.type}\n📍 Ubicación: ${shareCard.location}\n📅 Fecha: ${formatStopCardLocalDate(shareCard.date)} ${shareCard.time || ''}\n\n📝 Hallazgo:\n${shareCard.description}` : ''}
          elementIdToPrint="stop-card-pdf-content"
        />

        <div id="stop-card-pdf-container" style={{ zIndex: -9999 }} className="fixed left-0 top-0 opacity-0 pointer-events-none">
          {shareCard && <StopCardPdfGenerator card={shareCard} />}
        </div>

        <ModuleHeader
          title="Tarjetas STOP"
          subtitle="Observaciones preventivas de seguridad, condiciones inseguras y actos subestándar"
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Download size={15} /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => navigate('/stop-cards/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} /> Nueva Tarjeta STOP
              </button>
            </div>
          }
        />

        {/* KPIs Industrial Técnico */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              typeFilter === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Registros</span>
              <ShieldCheck size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{stats.total}</div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('Condición Insegura')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              typeFilter === 'Condición Insegura'
                ? 'border-[#D97706] ring-1 ring-[#D97706]/30'
                : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Cond. Insegura</span>
              <AlertTriangle size={15} className="text-[#D97706]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#D97706]">{stats.condicionInsegura}</div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('Acto Inseguro')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              typeFilter === 'Acto Inseguro'
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30'
                : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Acto Inseguro</span>
              <XCircle size={15} className="text-[#DC2626]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#DC2626]">{stats.actoInseguro}</div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('Casi Accidente')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              typeFilter === 'Casi Accidente'
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30'
                : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Casi Accidente</span>
              <AlertTriangle size={15} className="text-[#DC2626]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#DC2626]">{stats.casiAccidente}</div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter('Acto Seguro')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              typeFilter === 'Acto Seguro'
                ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30'
                : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Acto Seguro</span>
              <CheckCircle2 size={15} className="text-[#16A34A]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#16A34A]">{stats.actoSeguro}</div>
          </button>
        </div>

        {/* Filtros */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'Todos los registros' },
            { id: 'Condición Insegura', label: 'Condición Insegura' },
            { id: 'Acto Inseguro', label: 'Acto Inseguro' },
            { id: 'Casi Accidente', label: 'Casi Accidente' },
            { id: 'Acto Seguro', label: 'Acto Seguro' }
          ].map((tab) => {
            const isSelected = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3.5 py-2 rounded-md font-bold text-xs whitespace-nowrap cursor-pointer border transition-colors ${
                  isSelected
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tabla de Registros */}
        <DataTable
          data={filteredCards}
          columns={columns}
          searchPlaceholder="Buscar por descripción, ubicación o tipo..."
          emptyMessage="No hay tarjetas STOP registradas en esta vista."
          emptyIcon={<AlertTriangle size={44} className="text-[#F59E0B]" />}
        />

        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
      </div>
    </AnimatedPage>
  );
}