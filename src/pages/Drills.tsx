import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Siren, Calendar, Timer, AlertTriangle, Trash2, Share2,
  Edit3, QrCode, Plus, CheckCircle2, Users, ShieldCheck, Download, Copy, ShieldAlert, FileText
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import DrillPdfGenerator from '../components/DrillPdfGenerator';
import ShareModal from '../components/ShareModal';
import QRModal from '../components/QRModal';
import ConfirmModal from '../components/ConfirmModal';
import { usePaywall } from '../hooks/usePaywall';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import {
  getDrillLocalTodayIso,
  formatDrillLocalDate,
  parseDrillSeconds,
  evaluateDrillDeviations,
  calculateDrillLegalCompliance,
  filterDrillsByCompany,
  buildDrillCapaPayload,
} from '../utils/drillHelpers';

export default function DrillsHistory(): React.ReactElement | null {
  useDocumentTitle('Actas de Simulacros de Evacuación');
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncing, syncPulse, syncCollection } = useSync();
  const { activeCompany } = useCompany();
  const [history, setHistory] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [hipotesisFilter, setHipotesisFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadHistory = () => {
      const h = safeGetLocalStorage<any[]>('drills_history', []);
      setHistory(
        (Array.isArray(h) ? h : []).sort(
          (a: any, b: any) => (new Date(b.fecha || 0) as any) - (new Date(a.fecha || 0) as any)
        )
      );
    };
    loadHistory();
    window.addEventListener('storage', loadHistory);
    return () => window.removeEventListener('storage', loadHistory);
  }, [syncing, syncPulse]);

  const companyHistory = useMemo(
    () => filterDrillsByCompany(history, activeCompany),
    [history, activeCompany]
  );

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildDrillCapaPayload(item);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada por desvío en simulacro');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const updated = history.filter((item) => item.id !== deleteTarget);
    setHistory(updated);
    localStorage.setItem('drills_history', JSON.stringify(updated));
    syncCollection('drills_history', updated);
    setDeleteTarget(null);
    toast.success('Acta de simulacro eliminada');
  };

  // Resumen Estadístico (KPIs)
  const stats = useMemo(() => {
    const totalDrills = companyHistory.length;
    const totalEvacuated = companyHistory.reduce((acc, curr) => acc + (parseInt(curr.evacuados, 10) || 0), 0);
    
    let totalSecs = 0;
    if (totalDrills > 0) {
      totalSecs = companyHistory.reduce((acc, curr) => acc + parseDrillSeconds(curr), 0);
    }
    const avgSeconds = totalDrills > 0 ? Math.round(totalSecs / totalDrills) : 0;
    const avgMinsFormatted = `${Math.floor(avgSeconds / 60).toString().padStart(2, '0')}:${(avgSeconds % 60).toString().padStart(2, '0')}`;
    const legalCompliance = calculateDrillLegalCompliance(companyHistory);

    return { totalDrills, totalEvacuated, avgMinsFormatted, legalCompliance };
  }, [companyHistory]);

  if (selectedReport) {
    return <DrillPdfGenerator report={selectedReport} onBack={() => setSelectedReport(null)} />;
  }

  const getHipotesisBadge = (hipotesis: string) => {
    const h = (hipotesis || '').toLowerCase();
    let badgeClass = 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30';
    if (h.includes('incendio') || h.includes('bomba') || h.includes('amenaza')) {
      badgeClass = 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30';
    } else if (h.includes('gas') || h.includes('fuga') || h.includes('sismo') || h.includes('terremoto')) {
      badgeClass = 'bg-[var(--color-background)] text-[var(--color-text)] border-[var(--color-border)]';
    }

    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border font-mono text-[11px] font-bold capitalize whitespace-nowrap ${badgeClass}`}>
        {hipotesis || 'General'}
      </span>
    );
  };

  const getTimeBadge = (tiempoStr: string) => {
    const parts = (tiempoStr || '00:00').split(':');
    const mins = parseInt(parts[0], 10) || 0;
    if (mins < 3) return { label: 'Rápido', cls: 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30' };
    if (mins <= 5) return { label: 'Normal', cls: 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30' };
    return { label: 'Revisar', cls: 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30' };
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'fecha',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          <Calendar size={13} className="text-[#F59E0B] shrink-0" />
          {formatDrillLocalDate(item.fecha)}
        </span>
      )
    },
    {
      header: 'Empresa / Instalación',
      accessor: 'empresa',
      sortable: true,
      render: (item: any) => (
        <div>
          <div className="font-bold text-sm text-[var(--color-text)] leading-tight">{item.empresa || 'Empresa N/D'}</div>
          <div className="text-xs text-[var(--color-text-muted)] mt-0.5 font-mono">
            {item.hora || '10:00'} hs {item.origen ? `· ${item.origen}` : item.sector ? `· ${item.sector}` : ''}
          </div>
        </div>
      )
    },
    {
      header: 'Hipótesis de Evento',
      accessor: 'hipotesis',
      sortable: true,
      render: (item: any) => getHipotesisBadge(item.hipotesis)
    },
    {
      header: 'Evacuados',
      accessor: 'evacuados',
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs font-semibold">
          <Users size={13} className="text-[#F59E0B]" /> {item.evacuados || 0} pers.
        </span>
      )
    },
    {
      header: 'Tiempo Total',
      accessor: 'tiempoVisual',
      render: (item: any) => {
        const tb = getTimeBadge(item.tiempoVisual);
        return (
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono text-xs font-bold whitespace-nowrap ${tb.cls}`}>
            <Timer size={13} /> {item.tiempoVisual || '00:00'} ({tb.label})
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const evalRes = evaluateDrillDeviations(item);
        return (
          <div className="flex items-center gap-1.5 justify-end">
            {evalRes.hasDeviations && (
              <button
                type="button"
                onClick={() => handleCreateCapa(item)}
                title="Generar Acción Correctiva (CAPA) por desvío en simulacro"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer transition-colors"
              >
                <ShieldAlert size={13} /> CAPA
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedReport(item)}
              title="Ver Acta de Simulacro PDF"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileText size={13} /> Ver Acta
            </button>
            <TableActions
              actions={[
                {
                  id: 'edit',
                  label: 'Editar simulacro',
                  icon: <Edit3 size={14} />,
                  onClick: () => navigate('/drills/new', { state: { editData: item } })
                },
                {
                  id: 'duplicate',
                  label: 'Duplicar con fecha de hoy',
                  icon: <Copy size={14} />,
                  onClick: () => navigate('/drills/new', { state: { duplicateData: item } })
                },
                {
                  id: 'qr',
                  label: 'Ver Código QR',
                  icon: <QrCode size={14} />,
                  onClick: () => requirePro(() => {
                    const url = `${window.location.origin}/v/${currentUser?.uid}/drill/${item.id}?print=true`;
                    setQrTarget({ text: url, title: `Simulacro — ${item.empresa}` });
                  })
                },
                {
                  id: 'share',
                  label: 'Compartir / Exportar PDF',
                  icon: <Share2 size={14} />,
                  onClick: () => requirePro(() => setShareItem(item))
                },
                {
                  id: 'delete',
                  label: 'Eliminar acta',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onClick: () => setDeleteTarget(item.id)
                }
              ]}
            />
          </div>
        );
      }
    }
  ];

  const filteredHistory = companyHistory.filter((item) => {
    const emp = String(item?.empresa || '').toLowerCase();
    const hip = String(item?.hipotesis || '').toLowerCase();
    const term = String(searchTerm || '').toLowerCase();

    const matchesSearch = emp.includes(term) || hip.includes(term);
    if (!matchesSearch) return false;

    if (hipotesisFilter !== 'all' && !hip.includes(hipotesisFilter.toLowerCase())) return false;

    return true;
  });

  const handleExportCSV = () => {
    if (filteredHistory.length === 0) {
      toast.error('No hay actas de simulacro para exportar');
      return;
    }
    const rows = filteredHistory.map(item => ({
      'Fecha': formatDrillLocalDate(item.fecha),
      'Hora': item.hora || '',
      'Empresa': item.empresa || '',
      'Hipótesis': item.hipotesis || '',
      'Evacuados': item.evacuados || 0,
      'Tiempo Total': item.tiempoVisual || ''
    }));
    downloadCSV(rows, `Simulacros_${getDrillLocalTodayIso()}.csv`);
    toast.success('📊 Actas de simulacro exportadas');
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">

        <ConfirmModal
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title="¿Eliminar acta de simulacro?"
          message="Esta acción eliminará el registro permanentemente del sistema."
          iconEmoji="🗑️"
        />

        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Simulacro - ${shareItem?.empresa || ''}`}
          text={shareItem ? `🔔 Acta de Simulacro\n🏢 Empresa: ${shareItem.empresa}\n📅 Fecha: ${formatDrillLocalDate(shareItem.fecha)}\n⏱️ Tiempo: ${shareItem.tiempoVisual}` : ''}
          rawMessage={shareItem ? `🔔 Acta de Simulacro\n🏢 Empresa: ${shareItem.empresa}\n📅 Fecha: ${formatDrillLocalDate(shareItem.fecha)}\n⏱️ Tiempo: ${shareItem.tiempoVisual}` : ''}
          elementIdToPrint="pdf-content-drills"
          fileName={`Simulacro_${shareItem?.empresa || 'acta'}.pdf`}
        />

        <div id="pdf-content-drills" className="absolute left-0 opacity-0 top-[-9999px] pointer-events-none">
          {shareItem && <DrillPdfGenerator report={shareItem} isHeadless={true} />}
        </div>

        <ModuleHeader
          title="Actas de Simulacros"
          subtitle="Gestión y registro de prácticas de evacuación · Ley 19.587 / Res. 343/11"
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
                onClick={() => navigate('/drills/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} /> Nuevo Simulacro
              </button>
            </div>
          }
        />

        {/* KPIs Industrial Técnico */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setHipotesisFilter('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              hipotesisFilter === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Simulacros Totales</span>
              <Siren size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{stats.totalDrills}</div>
          </button>

          <button
            type="button"
            onClick={() => setHipotesisFilter('Incendio')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              hipotesisFilter === 'Incendio'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Tiempo Promedio</span>
              <Timer size={15} className="text-[#D97706]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">
              {stats.avgMinsFormatted} <span className="text-xs font-semibold text-[var(--color-text-muted)]">min</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setHipotesisFilter('all')}
            className="text-left p-4 rounded-lg border border-[var(--color-border)] hover:border-[#F59E0B]/50 transition-colors cursor-pointer bg-[var(--color-surface)]"
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Evacuados Totales</span>
              <Users size={15} className="text-[#16A34A]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{stats.totalEvacuated}</div>
          </button>

          <button
            type="button"
            onClick={() => setHipotesisFilter('all')}
            className="text-left p-4 rounded-lg border border-[var(--color-border)] hover:border-[#F59E0B]/50 transition-colors cursor-pointer bg-[var(--color-surface)]"
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Conformidad Legal</span>
              <ShieldCheck size={15} className={stats.legalCompliance.percent >= 100 ? 'text-[#16A34A]' : 'text-[#D97706]'} />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">
              {stats.legalCompliance.percent}%{' '}
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">{stats.legalCompliance.label}</span>
            </div>
          </button>
        </div>

        {/* Filtros por Hipótesis */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'Todos los simulacros' },
            { id: 'Incendio', label: 'Incendio' },
            { id: 'Gas', label: 'Gas / Fuga' },
            { id: 'Sismo', label: 'Sismo / Terremoto' },
            { id: 'Bomba', label: 'Amenaza de Bomba' }
          ].map((tab) => {
            const isSelected = hipotesisFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHipotesisFilter(tab.id)}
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

        {/* Tabla de Actas */}
        <DataTable
          data={filteredHistory}
          columns={columns}
          searchPlaceholder="Buscar por empresa, fecha o hipótesis..."
          emptyMessage="No hay actas de simulacro registradas. Hacé clic en 'Nuevo Simulacro' para comenzar."
          emptyIcon={<Siren size={44} className="text-[#F59E0B]" />}
        />

        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
      </div>
    </AnimatedPage>
  );
}