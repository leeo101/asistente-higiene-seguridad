import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Warning, Calendar, MapPin, Trash, ShareNetwork as Share2, PencilSimple, FileText, QrCode, DownloadSimple, Plus } from '@phosphor-icons/react';
import { downloadCSV } from '../services/exportCsv';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { usePaywall } from '../hooks/usePaywall';
import AccidentPdfGenerator from '../components/AccidentPdfGenerator';
import ShareModal from '../components/ShareModal';
import QRModal from '../components/QRModal';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { formatDisplayDate } from '../utils/dateHelper';
import { filterAccidentsByCompany } from '../utils/accidentHelpers';

const severityConfig: Record<string, { color: string; bg: string; border: string }> = {
  'Leve': { color: '#16A34A', bg: 'rgba(22,163,74,0.12)', border: 'rgba(22,163,74,0.3)' },
  'Moderado': { color: '#D97706', bg: 'rgba(217,119,6,0.12)', border: 'rgba(217,119,6,0.35)' },
  'Grave': { color: '#DC2626', bg: 'rgba(220,38,38,0.12)', border: 'rgba(220,38,38,0.35)' },
  'Mortal': { color: '#DC2626', bg: 'rgba(220,38,38,0.16)', border: 'rgba(220,38,38,0.45)' }
};

export default function AccidentHistory(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  useDocumentTitle('Historial de Accidentes');
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncing, syncPulse, syncCollection } = useSync();
  const { activeCompany } = useCompany();
  const [history, setHistory] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [selectedReport, setSelectedReport] = useState<any>(null);

  useEffect(() => {
    const load = () => {
      const h = safeGetLocalStorage<any[]>('accident_history', []);
      const filtered = filterAccidentsByCompany(h, activeCompany);
      setHistory(filtered.sort((a: any, b: any) => new Date(b.date || b.fecha || 0).getTime() - new Date(a.date || a.fecha || 0).getTime()));
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'accident_history') load();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [syncing, syncPulse, activeCompany]);

  const confirmDelete = () => {
    const updated = history.filter((item) => item.id !== deleteTarget);
    setHistory(updated);
    localStorage.setItem('accident_history', JSON.stringify(updated));
    syncCollection('accident_history', updated);
    setDeleteTarget(null);
  };

  const handleExportCSV = () => {
    requirePro(() => downloadCSV(history.map((i) => ({
      victima: i.victimaNombre, empresa: i.empresa, fecha: i.date,
      lesion: i.lesionTipo || i.lesion || '', sector: i.sector || i.ubicacion || '', gravedad: i.gravedad || ''
    })), 'historial_accidentes', {
      victima: 'Víctima', empresa: 'Empresa', fecha: 'Fecha',
      lesion: 'Tipo de Lesión', sector: 'Sector/Área', gravedad: 'Gravedad'
    }));
  };

  if (selectedReport) {
    return <AccidentPdfGenerator report={selectedReport} onBack={() => setSelectedReport(null)} />;
  }

  const columns = [
    {
      header: 'Fecha',
      accessor: 'date',
      sortable: true,
      render: (item: any) => (
        <span className="font-mono flex items-center gap-1.5 text-[var(--color-text-muted)] text-xs whitespace-nowrap">
          <Calendar size={13} /> {formatDisplayDate(item.fecha || item.date)}
        </span>
      )
    },
    {
      header: 'Accidentado',
      accessor: 'victimaNombre',
      sortable: true,
      render: (item: any) => (
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[#DC2626] shrink-0">
            <Warning size={15} weight="fill" />
          </div>
          <span className="font-bold text-sm text-[var(--color-text)]">{item.victimaNombre}</span>
        </div>
      )
    },
    {
      header: 'Empresa',
      accessor: 'empresa',
      sortable: true,
      render: (item: any) => (
        <span className="flex items-center gap-1.5 text-xs text-[var(--color-text)]">
          <MapPin size={13} className="text-[var(--color-text-muted)]" /> {item.empresa}
        </span>
      )
    },
    {
      header: 'Gravedad',
      accessor: 'gravedad',
      sortable: true,
      render: (item: any) => {
        const cfg = severityConfig[item.gravedad] || { color: '#64748b', bg: 'rgba(100,116,139,0.1)', border: 'rgba(100,116,139,0.25)' };
        return (
          <span
            style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}
            className="font-mono px-2 py-0.5 rounded text-[11px] font-bold uppercase"
          >
            {item.gravedad || '—'}
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const actions: TableActionItem[] = [
          {
            id: 'pdf',
            label: 'Ver Informe A4 / PDF',
            icon: <FileText size={14} />,
            onClick: () => setSelectedReport(item)
          },
          {
            id: 'edit',
            label: 'Editar Investigación',
            icon: <PencilSimple size={14} />,
            onClick: () => navigate('/accident-investigation', { state: { editData: item } })
          },
          {
            id: 'qr',
            label: 'Código QR',
            icon: <QrCode size={14} />,
            onClick: () => requirePro(() => {
              const url = `${window.location.origin}/v/${currentUser?.uid}/accident/${item.id}?print=true`;
              setQrTarget({ text: url, title: `Accidente — ${item.victimaNombre}` });
            })
          },
          {
            id: 'share',
            label: 'Compartir',
            icon: <Share2 size={14} />,
            onClick: () => requirePro(() => setShareItem(item))
          },
          {
            id: 'delete',
            label: 'Eliminar Registro',
            icon: <Trash size={14} />,
            onClick: () => setDeleteTarget(item.id),
            danger: true
          }
        ];
        return <TableActions actions={actions} />;
      }
    }
  ];

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <ConfirmModal
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title="¿Eliminar reporte?"
          message="Esta acción eliminará la investigación de forma permanente."
          confirmText="Eliminar"
          cancelText="Cancelar"
        />

        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Investigación de Accidente - ${shareItem?.victimaNombre || ''}`}
          text={shareItem ? `⚠️ Informe de Investigación\n👤 Accidentado: ${shareItem.victimaNombre}\n🏢 Empresa: ${shareItem.empresa}\n📅 Fecha: ${shareItem.fecha}\n⚠️ Gravedad: ${shareItem.gravedad}` : ''}
          rawMessage={shareItem ? `⚠️ Informe de Investigación\n👤 Accidentado: ${shareItem.victimaNombre}\n🏢 Empresa: ${shareItem.empresa}` : ''}
          elementIdToPrint="pdf-content"
          fileName={`Accidente_${shareItem?.victimaNombre || 'Reporte'}.pdf`}
        />
        <div className="absolute left-[0] opacity-[0.01] top-[-9999px] pointer-events-none">
          {shareItem && <AccidentPdfGenerator report={shareItem} isHeadless={true} />}
        </div>

        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Investigación de Accidentes', to: '/accident-investigation' },
            { label: 'Historial' }
          ]}
          title="Historial de Investigaciones de Accidentes"
          subtitle="Registros de siniestros laborales · Ley 24.557 · Res. SRT 475/06"
          action={
            <div className="flex items-center gap-2 flex-wrap">
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCSV}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <DownloadSimple size={15} /> CSV
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/accident-investigation')}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} weight="bold" /> Nueva Investigación
              </button>
            </div>
          }
        />

        <div className="mt-4">
          <DataTable
            data={history}
            columns={columns}
            searchPlaceholder="Buscar por empleado, empresa o gravedad..."
            searchFields={['victimaNombre', 'empresa', 'gravedad', 'lesionTipo', 'lesion']}
            emptyMessage="No hay investigaciones registradas."
            emptyIcon={<FileText size={48} />}
            onEmptyAction={() => navigate('/accident-investigation')}
            emptyActionLabel="Registrar Accidente"
          />
        </div>

        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
      </div>
    </AnimatedPage>
  );
}
