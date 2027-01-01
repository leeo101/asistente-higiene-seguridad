import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Factory, Plus, Search, Calendar, FileText,
  Trash2, AlertTriangle, Wind, Droplets,
  FileSpreadsheet, Eye, X, Edit3
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import IndustrialEnvironmentPdfGenerator, {
  buildIndustrialEnvPdfFileName,
  formatEnvArgDate
} from '../components/IndustrialEnvironmentPdfGenerator';
import {
  EmissionSampleRecord,
  buildEnvironmentalCapaPayload,
} from '../data/industrialEnvironmentData';
import { safeGetLocalStorage } from '../utils/storageHelper';
import toast from 'react-hot-toast';
import { printElementAsDocument } from '../utils/pdfHelper';

export default function IndustrialEnvironmentManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [records, setRecords] = useState<EmissionSampleRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewRecord, setViewRecord] = useState<EmissionSampleRecord | null>(null);
  const [printTarget, setPrintTarget] = useState<EmissionSampleRecord | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const raw = localStorage.getItem('industrial_environment_db');
    if (raw) {
      try {
        setRecords(JSON.parse(raw));
      } catch (e) {
        console.error('Error loading environmental samples', e);
      }
    }
  }, [syncPulse]);

  // Registros filtrados por empresa activa (base para KPIs y listado)
  const companyRecords = useMemo(() => {
    if (!activeCompany) return records;
    return records.filter((r) => !r.companyId || r.companyId === activeCompany.id);
  }, [records, activeCompany]);

  // Métricas para las 4 KPI cards
  const metrics = useMemo(() => {
    const total = companyRecords.length;
    const compliant = companyRecords.filter(r => r.complianceOverall === 'compliant').length;
    const exceeded = companyRecords.filter(r => r.complianceOverall === 'exceeded_limits').length;
    const liquid = companyRecords.filter(r => r.sampleType === 'liquid_effluent').length;
    const gas = companyRecords.filter(r => r.sampleType === 'gas_emission').length;

    return { total, compliant, exceeded, liquid, gas };
  }, [companyRecords]);

  const filtered = useMemo(() => {
    return companyRecords.filter(r => {
      if (filterType === 'compliant') {
        if (r.complianceOverall !== 'compliant') return false;
      } else if (filterType === 'exceeded') {
        if (r.complianceOverall !== 'exceeded_limits') return false;
      } else if (filterType !== 'all') {
        if (r.sampleType !== filterType) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          r.reportNumber.toLowerCase().includes(q) ||
          r.pointName.toLowerCase().includes(q) ||
          r.laboratoryName.toLowerCase().includes(q) ||
          r.responsibleAuditor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companyRecords, filterType, searchTerm]);

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = records.filter(r => r.id !== deleteId);
    setRecords(updated);
    localStorage.setItem('industrial_environment_db', JSON.stringify(updated));
    syncCollection('industrial_environment_db', updated);
    setDeleteId(null);
    toast.success('Monitoreo ambiental eliminado');
  };

  const handleCreateCapaFromRecord = (record: EmissionSampleRecord) => {
    const payload = buildEnvironmentalCapaPayload(record, record.companyName || activeCompany?.name);
    if (!payload) {
      toast('Este monitoreo se encuentra dentro de los límites legales.');
      return;
    }
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción CAPA creada para ${record.reportNumber}`);
  };

  const exportToCsv = () => {
    if (companyRecords.length === 0) {
      toast.error('No hay registros de monitoreo ambiental para exportar.');
      return;
    }

    const headers = [
      'Nro Informe',
      'Fecha',
      'Tipo Muestreo',
      'Punto de Muestreo',
      'Laboratorio',
      'Nro Protocolo',
      'Responsable H&S',
      'Estado General'
    ];

    const rows = companyRecords.map(r => [
      `"${r.reportNumber || ''}"`,
      `"${formatEnvArgDate(r.date)}"`,
      `"${r.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido'}"`,
      `"${(r.pointName || '').replace(/"/g, '""')}"`,
      `"${(r.laboratoryName || '').replace(/"/g, '""')}"`,
      `"${r.sampleProtocolNumber || ''}"`,
      `"${(r.responsibleAuditor || '').replace(/"/g, '""')}"`,
      `"${r.complianceOverall === 'compliant' ? 'CONFORME' : 'EXCEDIDO'}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Monitoreo_Efluentes_Emisiones_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Padrón de monitoreos ambientales exportado en CSV.');
  };

  const exportPDF = async (record: EmissionSampleRecord) => {
    try {
      const enriched: EmissionSampleRecord = {
        ...record,
        companyName: record.companyName || activeCompany?.name || '',
        companyCuit: record.companyCuit || activeCompany?.cuit || '',
      };
      setPrintTarget(enriched);
      await new Promise((r) => setTimeout(r, 150));
      const title = buildIndustrialEnvPdfFileName(enriched).replace(/\.pdf$/i, '');
      await printElementAsDocument('pdf-industrial-env-mgr', title, false);
      toast.success('Informe ambiental listo para imprimir / guardar PDF');
    } catch (e) {
      console.error(e);
      toast.error('Error al generar PDF');
    }
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 min-h-[100vh] flex flex-col pt-2">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Efluentes y Emisiones' }
          ]}
          title="Efluentes y Emisiones Industriales"
          subtitle="Ley 25.675 · Dec. 351/79 · Monitoreo y cotejo de descargas líquidas y chimeneas de gases"
          action={
            <button
              type="button"
              onClick={() => navigate('/industrial-environment/new')}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} strokeWidth={2.5} /> Nuevo Monitoreo
            </button>
          }
        />

        {/* 4 Tarjetas KPI uniformes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {[
            { id: 'all', label: 'Total Monitoreos', value: metrics.total, sub: 'Muestras registradas', dot: '#64748b', color: undefined },
            { id: 'compliant', label: 'Conformes', value: metrics.compliant, sub: 'Dentro de límites legales', dot: '#16a34a', color: metrics.compliant > 0 ? '#16a34a' : undefined },
            { id: 'exceeded', label: 'Desvíos / Excedidos', value: metrics.exceeded, sub: 'Requiere adecuación', dot: '#dc2626', color: metrics.exceeded > 0 ? '#dc2626' : undefined },
            {
              id: 'matrices',
              label: 'Matrices Monitoreadas',
              value: `${metrics.liquid} Efl. · ${metrics.gas} Emis.`,
              sub: `${metrics.liquid} Efluentes · ${metrics.gas} Emisiones`,
              dot: '#f59e0b',
              color: undefined
            }
          ].map((kpi) => {
            const active = filterType === kpi.id;
            return (
              <button
                key={kpi.id}
                type="button"
                onClick={() => setFilterType(kpi.id === 'matrices' ? 'all' : kpi.id)}
                style={{
                  boxShadow: 'none',
                  borderColor: active ? '#F59E0B' : 'var(--color-border)'
                }}
                className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                    {kpi.label}
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-bold text-[var(--color-text)] truncate" style={kpi.color ? { color: kpi.color } : undefined}>
                  {kpi.value}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Barra de búsqueda, filtros y CSV */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <input
                type="text"
                placeholder="Buscar por N°, punto o laboratorio..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0, height: '40px' }}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={exportToCsv}
              style={{ boxShadow: 'none', height: '40px', padding: '0 0.85rem' }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileSpreadsheet size={14} /> CSV
            </button>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 flex-wrap pb-1">
            {[
              { id: 'all', label: `Todos (${metrics.total})` },
              { id: 'compliant', label: `Conformes (${metrics.compliant})` },
              { id: 'exceeded', label: `Excedidos (${metrics.exceeded})` },
              { id: 'liquid_effluent', label: `Efluentes Líquidos (${metrics.liquid})` },
              { id: 'gas_emission', label: `Emisiones Gaseosas (${metrics.gas})` }
            ].map((pill) => {
              const active = filterType === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterType(pill.id)}
                  style={{
                    boxShadow: 'none',
                    padding: '0.4rem 0.75rem',
                    backgroundColor: active ? '#F59E0B' : 'var(--color-surface)',
                    color: active ? '#0B0D10' : 'var(--color-text-muted)',
                    borderColor: active ? '#F59E0B' : 'var(--color-border)'
                  }}
                  className="rounded-md border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Listado de Monitoreos */}
          {filtered.length === 0 ? (
            <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
              <EmptyStateIllustrated
                title="No hay registros de monitoreo ambiental"
                description="Registra tomas de muestras en chimeneas (gases/humos) o efluentes industriales para cotejar automáticamente contra los límites admisibles legales."
                actionLabel="Nuevo Monitoreo Ambiental"
                onAction={() => navigate('/industrial-environment/new')}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filtered.map((r) => {
                const isOk = r.complianceOverall === 'compliant';
                const actions: TableActionItem[] = [
                  ...(r.complianceOverall === 'exceeded_limits'
                    ? [{
                        id: 'capa',
                        label: 'Derivar desvío a CAPA',
                        icon: <AlertTriangle size={15} />,
                        onClick: () => handleCreateCapaFromRecord(r),
                        highlight: true
                      }]
                    : []),
                  { id: 'view', label: 'Ver detalles', icon: <Eye size={15} />, onClick: () => setViewRecord(r) },
                  { id: 'pdf', label: 'Imprimir / PDF', icon: <FileText size={15} />, onClick: () => exportPDF(r) },
                  { id: 'edit', label: 'Editar monitoreo', icon: <Edit3 size={15} />, onClick: () => navigate('/industrial-environment/new', { state: { editRecord: r } }) },
                  { id: 'delete', label: 'Eliminar', icon: <Trash2 size={15} />, onClick: () => setDeleteId(r.id), danger: true }
                ];
                return (
                  <div
                    key={r.id}
                    className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 flex flex-col justify-between gap-3"
                    style={{ borderLeft: `3px solid ${isOk ? '#16a34a' : '#dc2626'}` }}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] shrink-0">
                            {r.sampleType === 'gas_emission' ? <Wind size={18} /> : <Droplets size={18} />}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-bold text-[var(--color-text)] text-sm m-0 truncate">
                              {r.pointName}
                            </h3>
                            <p className="text-[11px] text-[var(--color-text-muted)] font-mono m-0 mt-0.5">
                              {r.reportNumber}
                            </p>
                          </div>
                        </div>
                        <span
                          className="font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase shrink-0"
                          style={{
                            color: isOk ? '#16a34a' : '#dc2626',
                            backgroundColor: isOk ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)',
                            border: `1px solid ${isOk ? 'rgba(22,163,74,0.3)' : 'rgba(220,38,38,0.3)'}`
                          }}
                        >
                          {isOk ? 'CONFORME' : 'EXCEDIDO'}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-[var(--color-text-muted)]">
                        <div className="flex items-center gap-2">
                          <Factory size={13} className="shrink-0" />
                          <span>Tipo: <strong className="text-[var(--color-text)]">{r.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido'}</strong></span>
                        </div>
                        <div className="flex items-center gap-2">
                          <FileText size={13} className="shrink-0" />
                          <span className="truncate">
                            Lab: {r.laboratoryName}{r.sampleProtocolNumber ? ` (Prot: ${r.sampleProtocolNumber})` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar size={13} className="shrink-0" />
                          <span className="truncate">{formatEnvArgDate(r.date)} · {r.responsibleAuditor}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--color-border)] flex justify-end">
                      <TableActions actions={actions} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal de Detalle */}
        {viewRecord && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" onClick={() => setViewRecord(null)}>
            <div
              className="bg-[var(--color-surface)] rounded-lg max-w-2xl w-full p-6 border border-[var(--color-border)] space-y-5 max-h-[90dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] shrink-0">
                    <Factory size={18} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--color-text)] m-0 truncate">
                      Monitoreo: {viewRecord.pointName}
                    </h3>
                    <span className="text-xs text-[var(--color-text-muted)] font-mono">
                      {viewRecord.reportNumber} · Fecha: {formatEnvArgDate(viewRecord.date)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewRecord(null)}
                  style={{ boxShadow: 'none', padding: '0.35rem' }}
                  className="rounded-md bg-transparent border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Tipo Muestreo', val: viewRecord.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido' },
                  { label: 'Estado Legal', val: viewRecord.complianceOverall === 'compliant' ? 'CONFORME' : 'EXCEDIDO', color: viewRecord.complianceOverall === 'compliant' ? '#16a34a' : '#dc2626' },
                  { label: 'Laboratorio', val: viewRecord.laboratoryName },
                  { label: 'N° Protocolo Lab.', val: viewRecord.sampleProtocolNumber || 'Sin especificar', mono: true },
                  { label: 'Responsable H&S', val: viewRecord.responsibleAuditor },
                  { label: 'Establecimiento', val: viewRecord.companyName || activeCompany?.name || 'Sin especificar' }
                ].map((f) => (
                  <div key={f.label} className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]">
                    <span className="font-mono text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">{f.label}</span>
                    <span
                      className={`text-xs font-bold block truncate mt-0.5 ${f.mono ? 'font-mono' : ''}`}
                      style={{ color: f.color || 'var(--color-text)' }}
                    >
                      {f.val}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setViewRecord(null)}
                  style={{ boxShadow: 'none', padding: '0.5rem 0.9rem' }}
                  className="bg-transparent border border-[var(--color-border)] text-[var(--color-text)] rounded-md text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => exportPDF(viewRecord)}
                  style={{ boxShadow: 'none', padding: '0.5rem 1rem' }}
                  className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} /> Imprimir PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Plantilla oficial A4 offscreen para impresión/PDF desde el tablero */}
        <div className="ats-pdf-offscreen" aria-hidden="true">
          {printTarget && (
            <IndustrialEnvironmentPdfGenerator
              record={printTarget}
              elementId="pdf-industrial-env-mgr"
            />
          )}
        </div>

        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Monitoreo Ambiental"
          message="¿Estás seguro de que deseas eliminar este registro de monitoreo de efluentes o emisiones? Esta acción no se puede deshacer."
          confirmText="Sí, eliminar"
          cancelText="Cancelar"
          type="danger"
          onConfirm={handleDelete}
          onClose={() => setDeleteId(null)}
        />
      </div>
    </AnimatedPage>
  );
}
