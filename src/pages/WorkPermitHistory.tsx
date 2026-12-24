import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Calendar, Building2, Trash2, Share2,
  Eye, QrCode, Plus, Download, Clock, Flame, CheckCircle2, ClipboardList
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import WorkPermitPdfGenerator from '../components/WorkPermitPdfGenerator';
import QRModal from '../components/QRModal';
import { downloadCSV } from '../services/exportCsv';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useAuth } from '../contexts/AuthContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import toast from 'react-hot-toast';
import { permitTypes } from '../data/workPermits';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  formatPermitLocalDate,
  evaluatePermitValidity,
  filterPermitsByCompany,
  hasPermitBlockingFailures,
  buildWorkPermitCapaPayload,
} from '../utils/workPermitHelpers';

export default function WorkPermitHistory(): React.ReactElement | null {
  useDocumentTitle('Historial de Permisos de Trabajo (PTAR)');
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();
  const [history, setHistory] = useState<any[]>([]);
  const [filterType, setFilterType] = useState('all');
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadData = () => {
      setHistory(safeGetLocalStorage<any[]>('work_permits_history', []));
    };
    loadData();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'work_permits_history') loadData();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const handleCreateCapa = (permit: any) => {
    const payload = buildWorkPermitCapaPayload(permit);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada para este permiso');
  };

  const executeDelete = async () => {
    if (confirmModal.payload) {
      const updated = history.filter((h) => h.id !== confirmModal.payload);
      setHistory(updated);
      localStorage.setItem('work_permits_history', JSON.stringify(updated));
      await syncCollection('work_permits_history', updated);
      toast.success('Permiso de trabajo eliminado correctamente');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const companyHistory = useMemo(
    () => filterPermitsByCompany(history, activeCompany),
    [history, activeCompany]
  );

  const filteredHistory = useMemo(() => {
    return companyHistory.filter((item: any) => {
      if (filterType === 'all') return true;
      if (filterType === 'aprobado') return item.estado === 'Aprobado';
      if (filterType === 'pendiente') return item.estado !== 'Aprobado';
      if (filterType === 'criticos') return ['altura', 'caliente', 'fuego', 'confinado', 'electrico'].includes(item.tipoPermiso);
      if (filterType === 'caliente') return item.tipoPermiso === 'caliente' || item.tipoPermiso === 'fuego';
      return item.tipoPermiso === filterType;
    });
  }, [companyHistory, filterType]);

  const handleExportCSV = () => {
    const rows = filteredHistory.map((i) => ({
      'ID Permiso': i.id || '',
      'N° Permiso': i.numeroPermiso || '',
      'Fecha': i.fecha || '',
      'Empresa': i.empresa || '',
      'Obra / Sector': i.obra || '',
      'Tipo de Tarea': permitTypes.find((t) => t.id === i.tipoPermiso)?.label || 'Permiso',
      'Hora Inicio': i.validezDesde || '',
      'Hora Fin': i.validezHasta || '',
      'Vigencia': evaluatePermitValidity(i.fecha, i.validezDesde, i.validezHasta).label,
      'Estado': i.estado || 'Borrador'
    }));
    downloadCSV(rows, `Permisos_de_Trabajo_${getLocalTodayIso()}.csv`);
    toast.success('Registro de Permisos de Trabajo exportado');
  };

  const stats = useMemo(() => {
    const total = companyHistory.length;
    const aprobados = companyHistory.filter((h: any) => h.estado === 'Aprobado').length;
    const pendientes = companyHistory.filter((h: any) => h.estado !== 'Aprobado').length;
    const criticos = companyHistory.filter((h: any) => ['altura', 'caliente', 'fuego', 'confinado', 'electrico'].includes(h.tipoPermiso)).length;
    return { total, aprobados, pendientes, criticos };
  }, [companyHistory]);

  const columns = [
    {
      header: 'Fecha',
      accessor: 'fecha',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          <Calendar size={13} className="text-[#F59E0B]" />
          {formatPermitLocalDate(item.fecha)}
        </span>
      )
    },
    {
      header: 'Empresa / Obra',
      accessor: 'empresa',
      sortable: true,
      render: (item: any) => (
        <div>
          <div className="font-bold text-xs sm:text-sm text-[var(--color-text)] leading-tight">{item.empresa || 'N/A'}</div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 inline-flex items-center gap-1">
            <Building2 size={11} /> {item.obra || 'Obra General'}
          </div>
        </div>
      )
    },
    {
      header: 'Tipo de Tarea',
      accessor: 'tipoPermiso',
      sortable: true,
      render: (item: any) => {
        const permit = permitTypes.find((t) => t.id === item.tipoPermiso);
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]">
            <ShieldCheck size={12} className="text-[#F59E0B]" /> {permit?.label || 'Permiso Especial'}
          </span>
        );
      }
    },
    {
      header: 'Estado / Vigencia',
      accessor: 'estado',
      render: (item: any) => {
        const isApproved = item.estado === 'Aprobado';
        const validity = evaluatePermitValidity(item.fecha, item.validezDesde, item.validezHasta);
        return (
          <div className="flex flex-col gap-1 items-start">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                isApproved
                  ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                  : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
              }`}
            >
              {isApproved ? <CheckCircle2 size={11} /> : <Clock size={11} />}
              {isApproved ? 'Aprobado' : 'Borrador / Pend.'}
            </span>
            {validity.status !== 'unknown' && (
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold border ${
                  validity.status === 'active'
                    ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/25'
                    : validity.status === 'expired'
                    ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/25'
                    : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                }`}
              >
                {validity.label} ({item.validezDesde || '08:00'}–{item.validezHasta || '18:00'})
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => (
        <div className="flex items-center gap-1.5">
          {hasPermitBlockingFailures(item) && (
            <button
              onClick={() => handleCreateCapa(item)}
              title="Generar Acción Correctiva (CAPA) por desvío bloqueante"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 cursor-pointer transition-colors"
            >
              <ClipboardList size={12} /> CAPA
            </button>
          )}
          <TableActions
            actions={[
              { id: 'edit', label: 'Editar permiso', icon: <Eye size={14} />, onClick: () => navigate('/work-permit', { state: { editData: item } }) },
              { id: 'qr', label: 'Código QR', icon: <QrCode size={14} />, onClick: () => requirePro(() => { const url = `${window.location.origin}/v/${currentUser?.uid}/permit/${item.id}?print=true`; setQrTarget({ text: url, title: `Permiso — ${item.empresa}` }); }) },
              { id: 'pdf', label: 'Exportar / Compartir PDF', icon: <Share2 size={14} />, onClick: () => requirePro(() => setShareItem(item)) },
              { id: 'delete', label: 'Eliminar permiso', icon: <Trash2 size={14} />, onClick: () => setConfirmModal({ isOpen: true, payload: item.id }), danger: true },
            ]}
          />
        </div>
      )
    }
  ];

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col">
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Permiso de Trabajo - ${shareItem?.empresa || ''}`}
          text={shareItem ? `🔐 Permiso de Trabajo\n🏗️ Empresa: ${shareItem.empresa}\n🚧 Obra: ${shareItem.obra}\n📅 Fecha: ${shareItem.fecha}` : ''}
          rawMessage={``}
          elementIdToPrint="pdf-content"
          fileName={`Permiso_${shareItem?.empresa || 'Trabajo'}.pdf`}
        />

        <div className="fixed left-0 opacity-0 top-0 pointer-events-none">
          {shareItem && <WorkPermitPdfGenerator data={shareItem} />}
        </div>

        <ModuleHeader
          title="Permisos de Trabajo (PTAR)"
          subtitle="Trazabilidad y control de tareas críticas · Dec. 351/79 · Dec. 911/96 · Res. SRT 953/10"
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Permisos de Trabajo' },
          ]}
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => requirePro(handleExportCSV)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <Download size={14} /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => navigate('/work-permit')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
              >
                <Plus size={15} /> Nuevo Permiso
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
              filterType === 'all' ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30' : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Permisos</span>
              <ShieldCheck size={16} className="text-[#F59E0B]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{stats.total}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('aprobado')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'aprobado' ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30' : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Aprobados</span>
              <CheckCircle2 size={16} className="text-[#16A34A]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#16A34A]">{stats.aprobados}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('pendiente')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'pendiente' ? 'border-[#D97706] ring-1 ring-[#D97706]/30' : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Pendientes</span>
              <Clock size={16} className="text-[#D97706]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#D97706]">{stats.pendientes}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('criticos')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'criticos' ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30' : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Tareas Críticas</span>
              <Flame size={16} className="text-[#DC2626]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#DC2626]">{stats.criticos}</div>
          </button>
        </div>

        {/* Filtros por tipo */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4 text-xs">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'altura', label: 'Altura' },
            { id: 'caliente', label: 'Trabajo en Caliente' },
            { id: 'electrico', label: 'Eléctrico / LOTO' },
            { id: 'confinado', label: 'Espacio Confinado' },
            { id: 'excavacion', label: 'Excavación' },
            { id: 'aprobado', label: 'Aprobados' }
          ].map((tab) => {
            const isSelected = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B] font-bold'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <DataTable
          data={filteredHistory}
          columns={columns}
          searchPlaceholder="Buscar por empresa, obra o tipo..."
          searchFields={['empresa', 'obra']}
          emptyMessage="No hay permisos de trabajo registrados."
          emptyIcon={<ShieldCheck size={48} />}
        />

        {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar permiso de trabajo?"
          message="Esta acción eliminará el registro permanentemente."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}
