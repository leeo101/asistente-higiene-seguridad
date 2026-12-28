import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Trash2, Edit3, Printer, Share2, Timer, Clock, Building2, Users, ShieldAlert, Download, Eye, FileText } from 'lucide-react';
import { toast } from 'react-hot-toast';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import ShareModal from '../components/ShareModal';
import EvacuationPdfGenerator from '../components/EvacuationPdfGenerator';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import { usePaywall } from '../hooks/usePaywall';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { printElementAsDocument } from '../utils/pdfHelper';
import { downloadCSV } from '../services/exportCsv';
import {
  getEvacuationLocalTodayIso,
  formatEvacuationLocalDate,
  evaluateEvacuationSimulation,
  filterEvacuationByCompany,
  buildEvacuationCapaPayload,
} from '../utils/evacuationHelpers';

const formatDateSafe = (dateVal: any): string => formatEvacuationLocalDate(dateVal);

export default function EvacuationSimulatorHistory(): React.ReactElement | null {
  useDocumentTitle('Simulador de Evacuación (NFPA 101 / Dec. 351/79)');
  const navigate = useNavigate();
  const { requirePro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [searchTerm, setSearchTerm] = useState('');
  const [simulations, setSimulations] = useState<any[]>([]);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });
  const [shareItem, setShareItem] = useState<any | null>(null);
  const [previewItem, setPreviewItem] = useState<any | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadSimulations = () => {
      const saved = safeGetLocalStorage<any[]>('evacuation_simulator_db', []);
      setSimulations(Array.isArray(saved) ? saved : []);
    };
    loadSimulations();
    window.addEventListener('storage', loadSimulations);
    return () => window.removeEventListener('storage', loadSimulations);
  }, [syncPulse]);

  const companySimulations = useMemo(
    () => filterEvacuationByCompany(simulations, activeCompany),
    [simulations, activeCompany]
  );

  const handleDelete = (id: string) => {
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = simulations.filter((p: any) => p.id !== confirmModal.payload);
      localStorage.setItem('evacuation_simulator_db', JSON.stringify(updated));
      syncCollection('evacuation_simulator_db', updated);
      setSimulations(updated);
      toast.success('Simulación eliminada correctamente');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const handleCreateCapa = (sim: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildEvacuationCapaPayload(sim, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`CAPA creada por desvío en evacuación (${sim.sector || 'Sector'})`);
  };

  const handleEdit = (form: any) => {
    navigate('/evacuation-form', { state: { editData: form } });
  };

  const handleShare = (item: any) => {
    requirePro(() => setShareItem(item));
  };

  const handlePrint = (item: any) => {
    requirePro(() => setShareItem(item));
  };

  // Metrics (KPI Cards)
  const metrics = useMemo(() => {
    const total = companySimulations.length;
    const totalPeople = companySimulations.reduce((sum, s) => sum + (Number(s.peopleCount) || 0), 0);
    const avgTime = total > 0 ? (companySimulations.reduce((sum, s) => sum + (Number(s.calculatedTime) || 0), 0) / total).toFixed(1) : '0';
    const sectorsCount = new Set(companySimulations.map(s => s.sector).filter(Boolean)).size;

    return { total, totalPeople, avgTime, sectorsCount };
  }, [companySimulations]);

  const filteredSimulations = companySimulations.filter((p: any) =>
    !searchTerm.trim() ||
    (p?.sector && String(p.sector).toLowerCase().includes(searchTerm.toLowerCase())) ||
    (p?.evaluator && String(p.evaluator).toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const handleExportCSV = () => {
    if (filteredSimulations.length === 0) {
      toast.error('No hay simulaciones para exportar');
      return;
    }
    const rows = filteredSimulations.map((sim: any) => {
      const ev = evaluateEvacuationSimulation(sim);
      return {
        Fecha: formatDateSafe(sim.date),
        Sector: sim.sector || 'Sector General',
        Evaluador: sim.evaluator || '',
        'Personas (N)': sim.peopleCount || 0,
        'Ancho Salida (m)': sim.exitWidth || 0,
        'Mínimo Dec. 351/79 (m)': ev.anchoMinimoReglamentarioM,
        'Distancia (m)': sim.maxDistance || 0,
        'Tiempo Movimiento (s)': sim.calculatedTime || 0,
        'RSET Total (s)': ev.rsetTotalSeg,
        'Dictamen Dec. 351/79': ev.isCompliant ? 'CONFORME' : 'NO CONFORME',
      };
    });
    downloadCSV(rows, `Simulador_Evacuacion_${getEvacuationLocalTodayIso()}.csv`);
    toast.success('Simulaciones de evacuación exportadas en CSV');
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'date',
      render: (item: any) => (
        <span className="font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          {formatDateSafe(item.date)}
        </span>
      )
    },
    {
      header: 'Sector / Edificio',
      accessor: 'sector',
      render: (item: any) => (
        <div>
          <div className="font-bold text-sm text-[var(--color-text)] leading-tight">
            {item.sector || 'Sector General'}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Evaluador: {item.evaluator || 'No asignado'}
          </div>
        </div>
      )
    },
    {
      header: 'Parámetros',
      accessor: 'peopleCount',
      render: (item: any) => (
        <span className="font-mono text-xs font-semibold text-[var(--color-text)]">
          {item.peopleCount || 0} pers. · {item.exitWidth || 0} m salida · {item.maxDistance || 0} m
        </span>
      )
    },
    {
      header: 'Tiempo / Cumplimiento',
      accessor: 'calculatedTime',
      render: (item: any) => {
        const ev = evaluateEvacuationSimulation(item);
        const badgeClass = ev.isCompliant
          ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
          : (!ev.cumpleAnchoSalida || !ev.cumpleDistanciaRecorrido)
          ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
          : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30';
        const statusColor = ev.isCompliant
          ? 'text-[#16A34A]'
          : (!ev.cumpleAnchoSalida || !ev.cumpleDistanciaRecorrido)
          ? 'text-[#DC2626]'
          : 'text-[#D97706]';
        return (
          <div className="flex flex-col gap-1 items-start">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono text-xs font-bold whitespace-nowrap ${badgeClass}`}>
              <Timer size={13} /> {item.calculatedTime || 0}s · RSET {ev.rsetTotalSeg}s
            </span>
            <span className={`font-mono text-[10px] font-bold uppercase ${statusColor}`}>
              {ev.isCompliant ? '✓ Conforme Dec. 351/79' : '⚠ No Conforme Dec. 351/79'}
            </span>
          </div>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const ev = evaluateEvacuationSimulation(item);
        return (
          <div className="flex items-center gap-1.5 justify-end">
            {ev.needsCapa && (
              <button
                type="button"
                onClick={() => handleCreateCapa(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer transition-colors"
                title="Generar Acción Correctiva (CAPA) por desvío Dec. 351/79"
              >
                <ShieldAlert size={13} /> CAPA
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewItem(item)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer transition-colors"
              title="Ver / Imprimir PDF"
            >
              <Eye size={13} /> Ver PDF
            </button>
            <TableActions
              actions={[
                {
                  id: 'edit',
                  label: 'Editar simulación',
                  icon: <Edit3 size={14} />,
                  onClick: () => handleEdit(item)
                },
                {
                  id: 'share',
                  label: 'Compartir / Exportar',
                  icon: <Share2 size={14} />,
                  onClick: () => handleShare(item)
                },
                {
                  id: 'delete',
                  label: 'Eliminar simulación',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onClick: () => handleDelete(item.id)
                }
              ]}
            />
          </div>
        );
      }
    }
  ];

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        {/* Modal de Vista Previa PDF */}
        {previewItem && (
          <div className="fixed inset-0 bg-[#0B0D10]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#0B0D10] border border-slate-700 rounded-lg max-w-4xl w-full max-h-[92dvh] overflow-y-auto p-4 shadow-2xl relative">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4 no-print">
                <div>
                  <h3 className="text-sm font-bold text-white m-0">
                    Simulación de Evacuación — {previewItem.sector || 'Sector General'}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    {formatDateSafe(previewItem.date)} · {previewItem.peopleCount || 0} pers. · {previewItem.calculatedTime || 0}s
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      requirePro(() =>
                        printElementAsDocument(
                          'evac-modal-pdf',
                          `Evacuacion_${previewItem.sector || 'Reporte'}`
                        )
                      )
                    }
                    className="px-3.5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <FileText size={14} /> Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="px-3.5 py-2 bg-[#161B22] hover:bg-[#1F2630] text-slate-200 border border-slate-700 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
              <div id="evac-modal-pdf" className="rounded-md overflow-hidden">
                <EvacuationPdfGenerator data={previewItem} />
              </div>
            </div>
          </div>
        )}

        {/* Modal de Compartir / Exportar PDF */}
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Simulación - ${shareItem?.sector || 'Evacuación'}`}
          text={shareItem ? `⏱️ Simulación de Evacuación\n📍 Sector: ${shareItem.sector}\n⚡ Tiempo Total: ${shareItem.calculatedTime || 0} segundos` : ''}
          rawMessage={shareItem ? `⏱️ Simulación de Evacuación\n📍 Sector: ${shareItem.sector}\n⚡ Tiempo Total: ${shareItem.calculatedTime || 0} segundos` : ''}
          elementIdToPrint="pdf-portal-container"
          fileName={`Evacuacion_${shareItem?.sector || 'Reporte'}.pdf`}
        />

        {/* Portal Offscreen para Renderizado del PDF Vectorial */}
        <div
          id="pdf-portal-container"
          className="ats-pdf-offscreen"
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '-9999px',
            top: '-99999px',
            width: '210mm',
            height: 'auto',
            overflow: 'visible',
            opacity: 1,
            pointerEvents: 'none',
            zIndex: -9999,
            background: '#ffffff'
          }}
        >
          {shareItem && <EvacuationPdfGenerator data={shareItem} />}
        </div>

        <ModuleHeader
          title="Simulador de Evacuación"
          subtitle="Cálculo teórico de tiempos de escape (NFPA 101 · Fórmula Togawa · Dec. 351/79 Anexo VII)"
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
                onClick={() => navigate('/evacuation-form')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} /> Nueva Simulación
              </button>
            </div>
          }
        />

        {/* KPIs Industrial Técnico */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Simulaciones</span>
              <Timer size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{metrics.total}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Evaluaciones guardadas</span>
          </div>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Tiempo Promedio</span>
              <Clock size={15} className="text-[#16A34A]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{metrics.avgTime}s</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Segundos de escape</span>
          </div>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Población Total</span>
              <Users size={15} className="text-[#D97706]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{metrics.totalPeople}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Personas amparadas</span>
          </div>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Sectores Evaluados</span>
              <Building2 size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{metrics.sectorsCount}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Edificios / Plantas</span>
          </div>
        </div>

        {/* Buscador y Tabla */}
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar por sector o evaluador..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-medium text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <DataTable
            data={filteredSimulations}
            columns={columns}
            emptyMessage="No se encontraron simulaciones registradas."
          />
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, payload: null })}
        onConfirm={executeDelete}
        title="¿Eliminar simulación?"
        message="Esta acción eliminará la evaluación del historial."
        iconEmoji="🗑️"
      />
    </AnimatedPage>
  );
}