import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap, Plus, Search, FileText, Download,
  Trash2, AlertTriangle, ShieldAlert, Cpu, Activity,
  FileSpreadsheet, Eye, X, Layers, Printer, Edit3
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ATEXPdfGenerator from '../components/ATEXPdfGenerator';
import ATEXSignModal from '../components/ATEXSignModal';
import {
  ATEXZoneAssessment,
  VENTILATION_TYPE_ES,
  VENTILATION_DEGREE_ES,
  evaluateATEXAssessmentStatus
} from '../data/atexData';
import { generatePdfBlob, printElementAsDocument } from '../utils/pdfHelper';
import toast from 'react-hot-toast';

export default function ATEXManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const [assessments, setAssessments] = useState<ATEXZoneAssessment[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterZone, setFilterZone] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewAssessment, setViewAssessment] = useState<ATEXZoneAssessment | null>(null);
  const [pdfTargetAssessment, setPdfTargetAssessment] = useState<ATEXZoneAssessment | null>(null);
  const [signTarget, setSignTarget] = useState<ATEXZoneAssessment | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const raw = localStorage.getItem('atex_assessments_db');
    if (raw) {
      try {
        setAssessments(JSON.parse(raw));
      } catch (e) {
        console.error('Error loading ATEX assessments', e);
      }
    }
  }, []);

  // Métricas para las 4 KPI cards superiores
  const metrics = useMemo(() => {
    const total = assessments.length;
    const gasZones = assessments.filter(a => ['0', '1', '2'].includes(String(a.assignedZone))).length;
    const dustZones = assessments.filter(a => ['20', '21', '22'].includes(String(a.assignedZone))).length;
    const totalExEquip = assessments.reduce((acc, a) => acc + (a.equipmentList?.length || 0), 0);

    return { total, gasZones, dustZones, totalExEquip };
  }, [assessments]);

  const filtered = useMemo(() => {
    return assessments.filter(a => {
      if (activeCompany && a.companyId && a.companyId !== activeCompany.id) return false;
      if (filterZone === 'gas') {
        if (!['0', '1', '2'].includes(String(a.assignedZone))) return false;
      } else if (filterZone === 'dust') {
        if (!['20', '21', '22'].includes(String(a.assignedZone))) return false;
      } else if (filterZone !== 'all') {
        if (String(a.assignedZone) !== filterZone) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          a.assessmentNumber.toLowerCase().includes(q) ||
          a.areaName.toLowerCase().includes(q) ||
          a.substanceName.toLowerCase().includes(q) ||
          a.auditorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assessments, activeCompany, filterZone, searchTerm]);

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = assessments.filter(a => a.id !== deleteId);
    setAssessments(updated);
    localStorage.setItem('atex_assessments_db', JSON.stringify(updated));
    setDeleteId(null);
    toast.success('Clasificación ATEX eliminada');
  };

  const exportToCsv = () => {
    if (assessments.length === 0) {
      toast.error('No hay evaluaciones ATEX registradas para exportar.');
      return;
    }

    const headers = [
      'Nro Evaluacion',
      'Fecha',
      'Sector / Instalacion',
      'Sustancia Inflamable',
      'Tipo Sustancia',
      'Punto Inflamacion (C)',
      'LEL (%)',
      'Zona Asignada',
      'Tipo Ventilacion',
      'Grado Ventilacion',
      'Auditor HyS',
      'Matricula Auditor',
      'Equipos Ex Cantidad'
    ];

    const rows = assessments.map(a => [
      `"${a.assessmentNumber || ''}"`,
      `"${a.date || ''}"`,
      `"${(a.areaName || '').replace(/"/g, '""')}"`,
      `"${(a.substanceName || '').replace(/"/g, '""')}"`,
      `"${a.substanceType || ''}"`,
      a.flashPointC ?? '',
      a.lelPercent ?? '',
      `"ZONA ${a.assignedZone}"`,
      `"${a.ventilationType || ''}"`,
      `"${a.ventilationDegree || ''}"`,
      `"${(a.auditorName || '').replace(/"/g, '""')}"`,
      `"${a.auditorEnrollment || ''}"`,
      a.equipmentList?.length || 0
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Clasificaciones_ATEX_IEC60079_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Padrón de clasificaciones ATEX exportado en CSV.');
  };

  const exportPDF = async (item: ATEXZoneAssessment, downloadOnly: boolean = false) => {
    setPdfTargetAssessment(item);
    await new Promise(resolve => setTimeout(resolve, 120));

    const sanitizedArea = (item.areaName || 'Sector_ATEX').replace(/\s+/g, '_');
    const fileName = `Estudio_ATEX_${item.assessmentNumber}_${sanitizedArea}.pdf`;
    const targetId = viewAssessment && !downloadOnly ? 'pdf-content-atex-modal' : 'pdf-content-atex-manager';

    if (downloadOnly) {
      const loadingToast = toast.loading('Generando estudio ATEX en PDF oficial...');
      try {
        const blob = await generatePdfBlob('pdf-content-atex-manager', false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        toast.success('Estudio ATEX descargado en PDF correctamente', { id: loadingToast });
      } catch (e) {
        console.error(e);
        toast.error('Error al generar PDF', { id: loadingToast });
      }
    } else {
      await printElementAsDocument(targetId, `Estudio ATEX ${item.assessmentNumber}`, false);
    }
  };

  return (
    <AnimatedPage>
      <div className="container max-w-[1200px] pb-24 min-h-[100vh] flex flex-col">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Atmósferas Explosivas (ATEX)' }
          ]}
          title="Atmósferas Explosivas (ATEX)"
          subtitle="Zonificación por gases, vapores y polvos combustibles · IEC 60079 · Dec. 351/79"
          action={
            <button
              type="button"
              onClick={() => navigate('/atex/new')}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} />
              <span>Nueva Evaluación ATEX</span>
            </button>
          }
        />

        {/* 4 Tarjetas KPI uniformes */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mt-2">
          <button
            type="button"
            onClick={() => setFilterZone('all')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              filterZone === 'all'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                Total Estudios
              </span>
              <Layers size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold text-[var(--color-text)] font-mono">{metrics.total}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Áreas clasificadas</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterZone('gas')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              filterZone === 'gas'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                Zonas Gases
              </span>
              <AlertTriangle size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold text-[#D97706] dark:text-[#F59E0B] font-mono">{metrics.gasZones}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Zonas 0, 1 y 2</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterZone('dust')}
            style={{ boxShadow: 'none' }}
            className={`text-left p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
              filterZone === 'dust'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                Zonas Polvo
              </span>
              <Activity size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold text-[var(--color-text)] font-mono">{metrics.dustZones}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Zonas 20, 21 y 22</span>
          </button>

          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                Equipos Ex
              </span>
              <Cpu size={15} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-extrabold text-[#16A34A] font-mono">{metrics.totalExEquip}</div>
            <span className="text-xs text-[var(--color-text-muted)]">Auditados IEC 60079</span>
          </div>
        </div>

        {/* Toolbar de Búsqueda y Filtros */}
        <div className="mt-6 space-y-3.5">
          <div className="flex flex-row items-center justify-between gap-2.5 flex-wrap">
            <div className="relative flex-1 min-w-[220px] max-w-md h-[40px]">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar por N°, sector, sustancia o auditor..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0 }}
                className="w-full h-[40px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-sm text-[var(--color-text)] outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={exportToCsv}
              title="Exportar listado de estudios ATEX en formato CSV"
              style={{ boxShadow: 'none' }}
              className="h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet size={14} />
              <span>Exportar CSV</span>
            </button>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all', label: `Todas (${metrics.total})` },
              { id: 'gas', label: `Gases Z0-Z2 (${metrics.gasZones})` },
              { id: 'dust', label: `Polvos Z20-Z22 (${metrics.dustZones})` },
              { id: '0', label: 'Zona 0' },
              { id: '1', label: 'Zona 1' },
              { id: '2', label: 'Zona 2' }
            ].map((tab) => {
              const active = filterZone === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterZone(tab.id)}
                  style={{ boxShadow: 'none' }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Listado de Evaluaciones */}
          {filtered.length === 0 ? (
            <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
              <EmptyStateIllustrated
                title="No hay estudios de áreas clasificadas ATEX"
                description="Registrá una nueva evaluación de zonificación (Zonas 0, 1, 2 o 20, 21, 22) e inventario de equipos eléctricos con protección Ex bajo norma IEC 60079."
                actionLabel="Nueva Evaluación ATEX"
                onAction={() => navigate('/atex/new')}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map(item => {
                const evalInfo = evaluateATEXAssessmentStatus(
                  item.equipmentList || [],
                  item.safetyControls || ({} as any),
                  item.assignedZone,
                  item.ignitionTempC
                );
                const needsAction = item.status === 'action_required' || evalInfo.nonCompliantCount > 0;
                return (
                  <div
                    key={item.id}
                    className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 pb-3 border-b border-[var(--color-border)]">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="p-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] shrink-0">
                            <Zap size={16} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-bold text-[var(--color-text)] text-sm m-0 truncate">
                              {item.areaName}
                            </h3>
                            <p className="text-[11px] text-[var(--color-text-muted)] font-mono m-0 mt-0.5">
                              {item.assessmentNumber} · {item.date}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]">
                            ZONA {item.assignedZone}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${
                              needsAction
                                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                                : 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/30'
                            }`}
                          >
                            {needsAction ? 'Acción Req.' : 'Vigente'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-[var(--color-text-muted)]">
                        <div className="flex items-center gap-2">
                          <ShieldAlert size={13} className="shrink-0" />
                          <span className="truncate">
                            Sustancia: <strong className="text-[var(--color-text)]">{item.substanceName}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Activity size={13} className="shrink-0" />
                          <span className="truncate">
                            Ventilación: {VENTILATION_TYPE_ES[item.ventilationType] || item.ventilationType} (
                            {VENTILATION_DEGREE_ES[item.ventilationDegree] || item.ventilationDegree})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Cpu size={13} className="shrink-0" />
                          <span>
                            Equipos Ex:{' '}
                            <strong className="text-[var(--color-text)] font-mono">
                              {item.equipmentList?.length || 0}
                            </strong>
                            {evalInfo.nonCompliantCount > 0 && (
                              <span className="ml-1.5 text-red-600 dark:text-red-400 font-mono font-bold">
                                ({evalInfo.nonCompliantCount} no conf.)
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Acciones compactas monocromáticas */}
                    <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex justify-between items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                        {item.auditorName || 'Auditor H&S'}
                      </span>
                      <TableActions
                        actions={[
                          {
                            id: 'view',
                            icon: <Eye size={15} />,
                            label: 'Vista previa A4',
                            onClick: () => setViewAssessment(item)
                          },
                          {
                            id: 'pdf',
                            icon: <FileText size={15} />,
                            label: 'Descargar PDF',
                            onClick: () => exportPDF(item, true)
                          },
                          {
                            id: 'print',
                            icon: <Printer size={15} />,
                            label: 'Imprimir ficha A4',
                            onClick: () => exportPDF(item, false)
                          },
                          {
                            id: 'sign',
                            icon: <Zap size={15} />,
                            label: 'Cartel EX imprimible',
                            onClick: () => setSignTarget(item)
                          },
                          {
                            id: 'edit',
                            icon: <Edit3 size={15} />,
                            label: 'Editar estudio',
                            onClick: () => navigate('/atex/new', { state: { editAssessment: item } })
                          },
                          {
                            id: 'delete',
                            icon: <Trash2 size={15} />,
                            label: 'Eliminar estudio',
                            onClick: () => setDeleteId(item.id),
                            danger: true
                          }
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CONTENEDOR OFFSCREEN PARA IMPRESIÓN Y DESCARGA PDF */}
        {pdfTargetAssessment && (
          <div
            className="ats-pdf-offscreen"
            style={{
              position: 'fixed',
              left: '-9999px',
              top: 0,
              width: '210mm',
              backgroundColor: '#ffffff',
              zIndex: -1
            }}
          >
            <ATEXPdfGenerator
              assessment={pdfTargetAssessment}
              companyName={activeCompany?.name}
              pdfElementId="pdf-content-atex-manager"
            />
          </div>
        )}

        {/* MODAL DE VISTA PREVIA A4 OFICIAL */}
        {viewAssessment && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(11, 13, 16, 0.85)',
              zIndex: 9999,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '1.25rem',
              overflowY: 'auto'
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '210mm',
                background: '#13161B',
                color: '#F8FAFC',
                padding: '0.75rem 1.1rem',
                borderRadius: '8px 8px 0 0',
                border: '1px solid #232830',
                borderBottom: 'none',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Zap size={16} color="#F59E0B" />
                <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                  Estudio ATEX {viewAssessment.assessmentNumber} — {viewAssessment.areaName}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => exportPDF(viewAssessment, false)}
                  style={{
                    background: '#1E242D',
                    color: '#F8FAFC',
                    border: '1px solid #2D3542',
                    borderRadius: '6px',
                    padding: '0.4rem 0.8rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Printer size={14} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => exportPDF(viewAssessment, true)}
                  style={{
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.4rem 0.85rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Download size={14} /> Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setViewAssessment(null)}
                  style={{
                    background: '#1E242D',
                    color: '#F8FAFC',
                    border: '1px solid #2D3542',
                    borderRadius: '6px',
                    padding: 0,
                    width: '30px',
                    height: '30px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: 'none'
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div
              style={{
                width: '100%',
                maxWidth: '210mm',
                background: '#ffffff',
                border: '1px solid #232830',
                borderTop: 'none',
                borderRadius: '0 0 8px 8px',
                overflow: 'hidden'
              }}
            >
              <ATEXPdfGenerator
                assessment={viewAssessment}
                companyName={activeCompany?.name}
                pdfElementId="pdf-content-atex-modal"
              />
            </div>
          </div>
        )}

        {/* Modal de Cartel EX Imprimible */}
        {signTarget && (
          <ATEXSignModal assessment={signTarget} onClose={() => setSignTarget(null)} />
        )}

        {/* Modal de confirmación de eliminación */}
        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Estudio ATEX"
          message="¿Estás seguro de que deseas eliminar esta evaluación de área clasificada? Esta acción no se puede deshacer."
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
