import React, { useState, useEffect, useMemo } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate } from 'react-router-dom';

import {
  Plus, FileText, ArrowLeft,
  Accessibility, Clock, Trash2, Search, Calendar, Building2, AlertTriangle,
  Download, Printer, Eye, ShieldCheck, Activity, X, ZoomIn, ZoomOut, RotateCcw, Copy, Loader2
} from 'lucide-react';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import ModuleHeader from '../components/ModuleHeader';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ErgonomicsPdfGenerator, { buildErgonomicsPdfFileName } from '../components/ErgonomicsPdfGenerator';
import { calculateNioshSrt886 } from '../utils/srtProtocols';
import {
  computeErgonomicsKpis,
  getErgonomicsRiskTier,
  cloneErgonomicsForNewPosition,
  buildErgonomicsCapaPayloads,
  type ErgonomicsRiskTier,
} from '../utils/ergonomicsHelpers';
import toast from 'react-hot-toast';

function DeleteConfirm({ onConfirm, onCancel }: any) {
  return (
    <ConfirmModal
      isOpen={true}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="¿Eliminar estudio de ergonomía?"
      message="Esta acción no se puede deshacer y eliminará el registro local."
      iconEmoji="🗑️"
    />
  );
}

export default function Ergonomics(): React.ReactElement | null {
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const [history, setHistory] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [riskFilter, setRiskFilter] = useState<'all' | ErgonomicsRiskTier>('all');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [previewZoom, setPreviewZoom] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 0.45 : 1));
  const [directPrintItem, setDirectPrintItem] = useState<any>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDirectPrint = (item: any) => {
    setDirectPrintItem(item);
    const title = buildErgonomicsPdfFileName(item).replace(/\.pdf$/i, '');
    setTimeout(() => {
      printElementAsDocument('ergonomics-direct-print', title);
    }, 150);
  };

  const handleDownloadPdf = async (elementId: string, item: any) => {
    setDownloadingPdf(true);
    const toastId = toast.loading('Generando PDF Protocolo Res. SRT 886/15...');
    try {
      const blob = await generatePdfBlob(elementId, false);
      await deliverPdfBlob(blob, buildErgonomicsPdfFileName(item));
      toast.success('PDF descargado correctamente', { id: toastId });
    } catch (err) {
      console.error('[Ergonomics] Error descargando PDF:', err);
      toast.error('No se pudo generar el PDF', { id: toastId });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCloneStudy = (item: any) => {
    const cloned = cloneErgonomicsForNewPosition(item);
    toast.success('Estudio clonado. Ajustá el nuevo puesto y los factores de riesgo.');
    navigate('/ergonomics-form', { state: { editData: cloned } });
  };

  const handleCreateErgoCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const { payloads, skippedCount } = buildErgonomicsCapaPayloads(item, existing);
    if (payloads.length === 0) {
      if (skippedCount > 0) {
        toast('Las medidas de este estudio ya fueron enviadas a CAPA anteriormente.');
      } else {
        toast('Este estudio es Nivel 1 (Aceptable) y no tiene medidas pendientes.');
      }
      return;
    }
    const updated = [...payloads, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`${payloads.length} acción(es) ergonómica(s) enviada(s) a CAPA`);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    const saved = localStorage.getItem('ergonomics_history');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error('Error parsing ergonomics_history', e);
      }
    }
  }, [syncPulse]);

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const updated = history.filter((item) => item.id !== deleteTarget);
    setHistory(updated);
    localStorage.setItem('ergonomics_history', JSON.stringify(updated));
    syncCollection('ergonomics_history', updated);
    setDeleteTarget(null);
    toast.success('Estudio eliminado correctamente.');
  };

  const exportCSV = () => {
    if (history.length === 0) {
      toast.error('No hay datos para exportar');
      return;
    }

    const headers = [
      'ID',
      'Fecha',
      'Empresa',
      'CUIT',
      'Sector',
      'Puesto',
      'Nivel de Riesgo Global',
      'Factores Activos',
      'Peso Real (kg)',
      'LPR (kg)',
      'Índice Levantamiento (IL)'
    ];

    const rows = history.map((item) => {
      const p1 = item.planilla1 || {};
      const activeCount = Object.values(p1).filter(Boolean).length;
      const niosh = item.calculoLevantamiento || {};
      const fecha = item.fechaEvaluacion || (item.id && !isNaN(Number(item.id)) ? new Date(Number(item.id)).toLocaleDateString('es-AR') : '');

      return [
        `"${item.id}"`,
        `"${fecha}"`,
        `"${(item.empresa || '').replace(/"/g, '""')}"`,
        `"${item.cuit || ''}"`,
        `"${(item.sector || '').replace(/"/g, '""')}"`,
        `"${(item.puesto || '').replace(/"/g, '""')}"`,
        `"${item.nivelRiesgoGlobal || item.riesgo || 'Nivel 1 (Aceptable)'}"`,
        activeCount,
        niosh.pesoCargaKg ?? niosh.peso ?? '',
        niosh.lprKg ?? '',
        niosh.indiceLevantamiento ?? ''
      ].join(';');
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Protocolos_Ergonomia_Res_SRT_886_15_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CSV exportado con éxito');
  };

  const companyHistory = useMemo(() => {
    const filterKey = (activeCompany?.name || '').trim().toLowerCase();
    if (!filterKey) return history;
    return history.filter((item) => {
      const emp = String(item.empresa || '').toLowerCase();
      return !emp || emp.includes(filterKey) || filterKey.includes(emp);
    });
  }, [history, activeCompany?.name]);

  const kpis = useMemo(() => computeErgonomicsKpis(companyHistory), [companyHistory]);

  const filteredHistory = companyHistory
    .slice()
    .sort((a, b) => {
      const idA = Number(a.id) || 0;
      const idB = Number(b.id) || 0;
      return idB - idA;
    })
    .filter((item) => {
      if (riskFilter !== 'all' && getErgonomicsRiskTier(item) !== riskFilter) return false;
      const q = searchTerm.toLowerCase();
      if (!q) return true;
      return (
        (item.empresa || '').toLowerCase().includes(q) ||
        (item.puesto || '').toLowerCase().includes(q) ||
        (item.sector || '').toLowerCase().includes(q) ||
        (item.cuit || '').includes(searchTerm)
      );
    });

  return (
    <div className="container max-w-[1200px] mx-auto pb-28" style={{ paddingTop: '6.5rem' }}>
      {deleteTarget && <DeleteConfirm onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}

      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Ergonomía (Res. SRT 886/15)' }
        ]}
        title="Protocolo de Ergonomía Laboral"
        subtitle="Resolución SRT N° 886/15 · Planillas 1, 2 y 3 (Identificación, Evaluación Biomecánica NIOSH y Matriz de Acciones)."
        action={
          <button
            type="button"
            onClick={() => navigate('/ergonomics-form')}
            className="rounded-lg text-sm font-bold inline-flex items-center gap-2 transition-colors"
            style={{
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: '1px solid #D97706',
              padding: '0.6rem 1.05rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            <Plus size={16} /> Nuevo Estudio
          </button>
        }
      />

      {/* 4 Tarjetas KPI Uniformes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <button
          type="button"
          onClick={() => setRiskFilter('all')}
          className="p-4 rounded-lg text-left transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: `1px solid ${riskFilter === 'all' ? '#F59E0B' : 'var(--color-border)'}`,
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#64748B' }} />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--color-text-light)' }}>
              Total estudios
            </span>
          </div>
          <div className="text-2xl font-black" style={{ color: 'var(--color-text)' }}>{kpis.total}</div>
          <span className="text-xs block mt-0.5" style={{ color: 'var(--color-text-light)' }}>Protocolos Res. 886/15</span>
        </button>

        <button
          type="button"
          onClick={() => setRiskFilter((f) => (f === 'nivel3' ? 'all' : 'nivel3'))}
          className="p-4 rounded-lg text-left transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: `1px solid ${riskFilter === 'nivel3' ? '#F59E0B' : 'var(--color-border)'}`,
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#DC2626' }} />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--color-text-light)' }}>
              Nivel 3 (No acept.)
            </span>
          </div>
          <div className="text-2xl font-black" style={{ color: kpis.nivel3 > 0 ? '#DC2626' : 'var(--color-text)' }}>{kpis.nivel3}</div>
          <span className="text-xs block mt-0.5" style={{ color: 'var(--color-text-light)' }}>Intervención prioritaria</span>
        </button>

        <button
          type="button"
          onClick={() => setRiskFilter((f) => (f === 'nivel2' ? 'all' : 'nivel2'))}
          className="p-4 rounded-lg text-left transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: `1px solid ${riskFilter === 'nivel2' ? '#F59E0B' : 'var(--color-border)'}`,
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#F59E0B' }} />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--color-text-light)' }}>
              Nivel 2 (Moderado)
            </span>
          </div>
          <div className="text-2xl font-black" style={{ color: kpis.nivel2 > 0 ? '#D97706' : 'var(--color-text)' }}>{kpis.nivel2}</div>
          <span className="text-xs block mt-0.5" style={{ color: 'var(--color-text-light)' }}>Seguimiento y mejoras</span>
        </button>

        <button
          type="button"
          onClick={() => setRiskFilter((f) => (f === 'nivel1' ? 'all' : 'nivel1'))}
          className="p-4 rounded-lg text-left transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: `1px solid ${riskFilter === 'nivel1' ? '#F59E0B' : 'var(--color-border)'}`,
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#16A34A' }} />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--color-text-light)' }}>
              Nivel 1 (Aceptable)
            </span>
          </div>
          <div className="text-2xl font-black" style={{ color: '#16A34A' }}>{kpis.nivel1}</div>
          <span className="text-xs block mt-0.5" style={{ color: 'var(--color-text-light)' }}>Condiciones conformes</span>
        </button>
      </div>

      {/* Barra de Búsqueda + Exportar CSV */}
      <div
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5 p-3.5 rounded-lg"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div className="relative flex-1 min-w-0">
          <Search
            size={16}
            className="pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--color-text-light)' }}
          />
          <input
            type="text"
            placeholder="Buscar por empresa, CUIT, sector o puesto de trabajo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              height: '40px',
              paddingLeft: '2.4rem',
              paddingRight: '0.9rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              boxSizing: 'border-box',
              outline: 'none',
              marginBottom: 0
            }}
            className="rounded-lg text-sm font-medium"
          />
        </div>

        <button
          type="button"
          onClick={exportCSV}
          className="rounded-lg font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          style={{
            height: '40px',
            padding: '0 14px',
            backgroundColor: 'var(--color-background)',
            color: 'var(--color-text)',
            border: '1px solid var(--color-border)',
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          <Download size={15} /> Exportar CSV
        </button>
      </div>

      {/* Grilla de Estudios */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredHistory.length > 0 ? (
          filteredHistory.map((item) => {
            const p1 = item.planilla1 || {};
            const activeFactorsCount = Object.values(p1).filter(Boolean).length;
            const niosh = item.calculoLevantamiento || {};
            const risk = item.nivelRiesgoGlobal || item.riesgo || 'Nivel 1 (Aceptable)';
            const isHigh = risk.includes('Nivel 3') || risk === 'Alto';
            const isMod = risk.includes('Nivel 2') || risk === 'Moderado';

            const badgeBg = isHigh ? 'rgba(220, 38, 38, 0.12)' : isMod ? 'rgba(245, 158, 11, 0.14)' : 'rgba(22, 163, 74, 0.12)';
            const badgeColor = isHigh ? '#DC2626' : isMod ? '#D97706' : '#16A34A';

            const formattedDate = item.fechaEvaluacion
              ? new Date(item.fechaEvaluacion + 'T00:00:00').toLocaleDateString('es-AR')
              : item.id && !isNaN(Number(item.id))
              ? new Date(Number(item.id)).toLocaleDateString('es-AR')
              : 'Fecha no registrada';

            return (
              <div
                key={item.id}
                className="p-4 border flex flex-col gap-3.5 rounded-lg relative"
                style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="flex gap-2.5 items-start min-w-0">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-light)'
                      }}
                    >
                      <Accessibility size={18} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="m-0 text-sm font-bold leading-snug truncate" style={{ color: 'var(--color-text)' }}>
                        {item.empresa || 'Empresa sin nombre'}
                      </h3>
                      <p className="m-0 text-[11px] mt-0.5 font-mono truncate" style={{ color: 'var(--color-text-light)' }}>
                        CUIT: {item.cuit || 'Sin CUIT'}
                      </p>
                      <p className="m-0 text-xs font-medium mt-0.5 truncate" style={{ color: 'var(--color-text-light)' }}>
                        {item.puesto || 'Puesto no esp.'} · {item.sector || 'Sector no esp.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between text-xs p-2 rounded-md"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--color-text-light)' }}>
                    <Calendar size={13} />
                    <span>{formattedDate}</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--color-text)' }}>
                    {activeFactorsCount} {activeFactorsCount === 1 ? 'factor' : 'factores'} P1
                  </span>
                </div>

                {/* Métricas clave */}
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div
                    className="p-2 rounded-md"
                    style={{ backgroundColor: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                  >
                    <span className="font-mono text-[10px] font-bold block uppercase" style={{ color: 'var(--color-text-light)' }}>
                      Carga NIOSH
                    </span>
                    <span className="font-mono font-black" style={{ color: 'var(--color-text)' }}>
                      {niosh.pesoCargaKg ?? niosh.peso ? `${niosh.pesoCargaKg ?? niosh.peso} kg` : 'N/A'}
                    </span>
                  </div>
                  <div
                    className="p-2 rounded-md"
                    style={{ backgroundColor: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                  >
                    <span className="font-mono text-[10px] font-bold block uppercase" style={{ color: 'var(--color-text-light)' }}>
                      Índice IL
                    </span>
                    <span className="font-mono font-black" style={{ color: 'var(--color-text)' }}>
                      {(() => {
                        const rawIl =
                          niosh.indiceLevantamiento ??
                          niosh.il ??
                          item.il ??
                          item.liftingIndex;
                        if (rawIl !== undefined && rawIl !== null && Number(rawIl) > 0) {
                          return `IL ${Number(rawIl).toFixed(2)}`;
                        }
                        const peso = Number(niosh.pesoCargaKg ?? niosh.peso ?? 0);
                        if (peso > 0) {
                          const computed = calculateNioshSrt886({
                            pesoCargaKg: peso,
                            constanteCargaKg: niosh.constanteCargaKg === 23 ? 23 : 25,
                            distanciaHCm: Number(niosh.distanciaHCm ?? 35),
                            distanciaVCm: Number(niosh.distanciaVCm ?? niosh.distanciaV ?? 75),
                            desplazamientoDCm: Number(niosh.desplazamientoDCm ?? 25),
                            anguloTorsionDeg: Number(niosh.anguloTorsionDeg ?? niosh.torsion ?? 0),
                            frecuenciaLiftsMin: Number(niosh.frecuenciaLiftsMin ?? niosh.frecuencia ?? 0.2),
                            duracionHoras: Number(niosh.duracionHoras ?? niosh.duracion ?? 1),
                            calidadAgarre: niosh.calidadAgarre || niosh.agarre || 'Bueno'
                          });
                          return `IL ${computed.indiceLevantamiento.toFixed(2)}`;
                        }
                        return 'N/A';
                      })()}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between items-center text-xs pt-1.5 border-t border-dashed" style={{ borderColor: 'var(--color-border)' }}>
                  <span className="font-mono text-[10px] font-bold uppercase" style={{ color: 'var(--color-text-light)' }}>
                    Nivel de riesgo
                  </span>
                  <span
                    style={{ background: badgeBg, color: badgeColor }}
                    className="font-mono font-bold px-2 py-0.5 rounded text-[11px]"
                  >
                    {risk}
                  </span>
                </div>

                {/* Acciones sobrias en 1 fila */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t" style={{ borderColor: 'var(--color-border)' }}>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-md font-bold text-xs cursor-pointer"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    title="Vista Previa A4"
                  >
                    <Eye size={13} /> Previa
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDirectPrint(item)}
                    className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-md font-bold text-xs cursor-pointer"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    title="Imprimir Protocolo PDF"
                  >
                    <Printer size={13} /> PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCloneStudy(item)}
                    className="inline-flex items-center gap-1 py-1.5 px-2 rounded-md font-bold text-xs cursor-pointer"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    title="Clonar estudio para otro puesto"
                  >
                    <Copy size={13} />
                  </button>

                  {(isHigh || isMod || (item.medidasAccion && item.medidasAccion.length > 0)) && (
                    <button
                      type="button"
                      onClick={() => handleCreateErgoCapa(item)}
                      className="inline-flex items-center gap-1 py-1.5 px-2 rounded-md font-bold text-xs cursor-pointer"
                      style={{
                        backgroundColor: 'var(--color-background)',
                        color: '#DC2626',
                        border: '1px solid rgba(220, 38, 38, 0.35)',
                        boxShadow: 'none',
                        marginBottom: 0
                      }}
                      title="Enviar medidas al módulo CAPA"
                    >
                      <AlertTriangle size={13} /> CAPA
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/ergonomics-form', { state: { editData: item } })}
                    className="flex-1 min-w-[68px] py-1.5 px-2.5 rounded-md font-bold text-xs cursor-pointer inline-flex justify-center items-center gap-1"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    <FileText size={13} /> Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item.id)}
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text-light)',
                      border: '1px solid var(--color-border)',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    title="Eliminar"
                    className="p-1.5 rounded-md cursor-pointer hover:text-red-600 hover:border-red-400 transition-colors inline-flex justify-center items-center"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div
            className="col-span-full p-10 text-center rounded-lg border border-dashed"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            <Accessibility size={40} className="mx-auto mb-3 opacity-40" style={{ color: 'var(--color-text-light)' }} />
            <h3 className="m-0 text-sm font-bold" style={{ color: 'var(--color-text)' }}>
              No hay estudios ergonómicos registrados
            </h3>
            <p className="text-xs max-w-sm mx-auto mt-1 mb-4" style={{ color: 'var(--color-text-light)' }}>
              Comenzá realizando el relevamiento inicial de factores de riesgo según la Res. SRT 886/15.
            </p>
            <button
              type="button"
              onClick={() => navigate('/ergonomics-form')}
              className="rounded-lg font-bold text-xs"
              style={{
                backgroundColor: '#F59E0B',
                color: '#0B0D10',
                border: '1px solid #D97706',
                padding: '0.58rem 1rem',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              Nuevo Estudio
            </button>
          </div>
        )}
      </div>
      {/* Modal de Previsualización A4 */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 animate-fade-in">
          <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#0F172A] border border-[#232830] rounded-lg overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#13161B] select-none">
              <div className="flex items-center gap-2.5 min-w-0">
                <Accessibility size={18} style={{ color: '#F59E0B' }} className="shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white leading-tight truncate m-0">
                    Vista Previa A4 · Protocolo de Ergonomía
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate m-0">
                    {previewItem.empresa || 'Empresa'} · {previewItem.puesto || 'Puesto'} · Res. SRT 886/15
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-1 bg-[#0B0D10] border border-[#232830] rounded-md p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(z => Math.max(0.35, z - 0.1))}
                    style={{ background: 'transparent', border: 'none', boxShadow: 'none', marginBottom: 0, padding: '4px' }}
                    className="rounded text-slate-300 hover:text-white cursor-pointer"
                    title="Reducir Zoom"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span className="font-mono text-[11px] font-bold px-1.5 min-w-[38px] text-center text-slate-200">
                    {Math.round(previewZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(z => Math.min(1.5, z + 0.1))}
                    style={{ background: 'transparent', border: 'none', boxShadow: 'none', marginBottom: 0, padding: '4px' }}
                    className="rounded text-slate-300 hover:text-white cursor-pointer"
                    title="Aumentar Zoom"
                  >
                    <ZoomIn size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1)}
                    style={{ background: 'transparent', border: 'none', boxShadow: 'none', marginBottom: 0, padding: '4px' }}
                    className="rounded text-slate-300 hover:text-white cursor-pointer"
                    title="Restablecer Zoom"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => handleDownloadPdf('ergonomics-preview-modal', previewItem)}
                    style={{
                      backgroundColor: '#F59E0B',
                      color: '#0B0D10',
                      border: '1px solid #D97706',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    {downloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} <span className="hidden sm:inline">Descargar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printElementAsDocument('ergonomics-preview-modal', `Protocolo_Ergonomia_${previewItem.empresa || 'Empresa'}`)}
                    style={{
                      backgroundColor: '#1E293B',
                      color: '#F8FAFC',
                      border: '1px solid #334155',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Printer size={14} /> <span className="hidden sm:inline">Imprimir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    style={{ background: 'transparent', border: 'none', boxShadow: 'none', marginBottom: 0, padding: '6px' }}
                    className="text-slate-400 hover:text-white rounded-md cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-2 sm:p-5 bg-[#0B0D10] flex justify-center items-start">
              <div
                style={{
                  zoom: previewZoom,
                  transformOrigin: 'top center'
                }}
                className="w-full max-w-[210mm] bg-white rounded overflow-hidden border border-slate-300"
              >
                <ErgonomicsPdfGenerator
                  data={previewItem}
                  customId="ergonomics-preview-modal"
                />
              </div>
            </div>

            <div className="px-4 sm:px-5 py-2.5 border-t border-[#232830] bg-[#13161B] flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono text-[11px] truncate">RES. SRT 886/15 · PLANILLAS 1, 2 Y 3</span>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                style={{ backgroundColor: '#1E293B', color: '#F8FAFC', border: '1px solid #334155', boxShadow: 'none', marginBottom: 0 }}
                className="px-3 py-1 text-xs font-bold rounded-md cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contenedor Offscreen para Impresión Directa */}
      {directPrintItem && (
        <div className="ats-pdf-offscreen" aria-hidden="true">
          <ErgonomicsPdfGenerator
            data={directPrintItem}
            customId="ergonomics-direct-print"
          />
        </div>
      )}
    </div>
  );
}