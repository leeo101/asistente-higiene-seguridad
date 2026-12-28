import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, FileText, Eye, Edit3, Trash2,
  AlertTriangle, BarChart3, Share2, Download, Copy,
  Printer, X, ShieldCheck, ShieldAlert
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import RGRLPdf from '../components/RGRLPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import AnimatedPage from '../components/AnimatedPage';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import type { RGRLSurvey } from '../types/rgrl';
import { getDefaultQuestionsForAnnex, calculateRGRLMetrics, generatePlanRegularizacion } from '../utils/rgrlEngine';
import { exportRGRLToOfficialExcel } from '../services/artExcelExporter';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  getRgrlLocalTodayIso,
  formatRgrlLocalDate,
  evaluateRgrlAnnualValidity,
  filterRgrlByCompany,
  buildRgrlCapaPayload,
} from '../utils/rgrlHelpers';

const INITIAL_RGRL_SAMPLE: RGRLSurvey = (() => {
  const baseItems = getDefaultQuestionsForAnnex('anexo1_351');
  // Marcamos 2 ítems como no cumple para ilustrar el plan de regularización
  const items = baseItems.map(it => {
    if (it.codigo === '5.1') {
      return {
        ...it,
        estado: 'NO_CUMPLE' as const,
        observacion: 'Protocolo de puesta a tierra vencido, programar medición anual.'
      };
    }
    if (it.codigo === '8.3') {
      return {
        ...it,
        estado: 'NO_CUMPLE' as const,
        observacion: 'Completar Planilla 2 de Ergonomía s/Res. 886/15 en puesto de empaque.'
      };
    }
    return it;
  });

  const metrics = calculateRGRLMetrics(items);
  const plan = generatePlanRegularizacion(metrics.itemsNoCumple);

  return {
    id: 'RGRL-SAMPLE-01',
    razonSocial: 'Manufacturas del Plata S.A.',
    cuit: '30-70984512-8',
    establecimientoNombre: 'Planta Industrial Central',
    direccion: 'Av. Juan B. Justo 7800',
    localidad: 'Córdoba Capital',
    provincia: 'Córdoba',
    artNombre: 'Prevención ART',
    nroPoliza: 'ART-889410',
    ciiuActividad: '281100 - Fabricación de motores y turbinas',
    cantidadTrabajadores: 42,
    superficieM2: 2500,
    anexo: 'anexo1_351',
    fechaRelevamiento: getRgrlLocalTodayIso(),
    profesionalHySNombre: 'Lic. Mariano Benítez',
    profesionalHySMatricula: 'Mat. HyS N° 4190',
    empleadorResponsable: 'Roberto Gómez (Apoderado)',
    items,
    planRegularizacion: plan,
    porcentajeCumplimiento: metrics.porcentajeCumplimiento,
    estadoGeneral: metrics.estadoGeneral,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
})();

export default function RGRLManager(): React.ReactElement | null {
  useDocumentTitle('Relevamiento General de Riesgos (RGRL)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [surveys, setSurveys] = useState<RGRLSurvey[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'optimo' | 'critico'>('all');
  const [selectedSurvey, setSelectedSurvey] = useState<RGRLSurvey | null>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id: string | null }>({
    isOpen: false,
    id: null
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadSurveys = () => {
      const saved = localStorage.getItem('rgrl_surveys_db');
      if (saved) {
        const parsed = safeGetLocalStorage<RGRLSurvey[]>('rgrl_surveys_db', []);
        setSurveys(Array.isArray(parsed) ? parsed : []);
      } else {
        setSurveys([INITIAL_RGRL_SAMPLE]);
        localStorage.setItem('rgrl_surveys_db', JSON.stringify([INITIAL_RGRL_SAMPLE]));
      }
    };

    loadSurveys();
    window.addEventListener('storage', loadSurveys);
    return () => window.removeEventListener('storage', loadSurveys);
  }, [syncPulse]);

  const saveSurveys = (newList: RGRLSurvey[]) => {
    setSurveys(newList);
    localStorage.setItem('rgrl_surveys_db', JSON.stringify(newList));
    syncCollection('rgrl_surveys_db', newList);
  };

  const companySurveys = useMemo(
    () => filterRgrlByCompany(surveys, activeCompany),
    [surveys, activeCompany]
  );

  const handleCreateCapa = (survey: RGRLSurvey) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildRgrlCapaPayload(survey);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) generada desde Plan de Regularización RGRL');
  };

  const handleDelete = () => {
    if (!deleteConfirm.id) return;
    const updated = surveys.filter(s => s.id !== deleteConfirm.id);
    saveSurveys(updated);
    setDeleteConfirm({ isOpen: false, id: null });
    toast.success('Relevamiento RGRL eliminado');
  };

  const handleDuplicate = (survey: RGRLSurvey) => {
    const duplicated: RGRLSurvey = {
      ...survey,
      id: `RGRL-${Date.now()}`,
      companyId: survey.companyId || activeCompany?.id,
      razonSocial: `${survey.razonSocial} (Copia)`,
      fechaRelevamiento: getRgrlLocalTodayIso(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    saveSurveys([duplicated, ...surveys]);
    toast.success('Relevamiento duplicado como borrador');
  };

  const handleExportCSV = () => {
    if (companySurveys.length === 0) {
      toast.error('No hay relevamientos para exportar');
      return;
    }
    const data = companySurveys.map(s => {
      const m = calculateRGRLMetrics(s.items);
      return {
        ID: s.id,
        'Razón Social': s.razonSocial,
        CUIT: s.cuit,
        ART: s.artNombre,
        Póliza: s.nroPoliza || 'S/N',
        Anexo: s.anexo === 'anexo2_911' ? 'Construcción (911)' : s.anexo === 'anexo3_617' ? 'Agro (617)' : 'Industria (351)',
        'Fecha Relevamiento': s.fechaRelevamiento,
        'Trabajadores': s.cantidadTrabajadores,
        'Cumple': m.cumpleCount,
        'No Cumple': m.noCumpleCount,
        'No Aplica': m.noAplicaCount,
        '% Cumplimiento': `${m.porcentajeCumplimiento}%`,
        'Diagnóstico': m.estadoGeneral
      };
    });
    downloadCSV(data, `rgrl_res463_declaraciones_${getRgrlLocalTodayIso()}.csv`);
    toast.success('Archivo CSV descargado');
  };

  const handleExportExcelArt = async (survey?: RGRLSurvey) => {
    const target = survey || companySurveys[0];
    if (!target) {
      toast.error('No hay relevamiento para exportar');
      return;
    }
    const tId = toast.loading('Generando planilla oficial Excel SRT...');
    try {
      await exportRGRLToOfficialExcel(target);
      toast.success('Planilla oficial Excel (.xlsx) descargada ✨', { id: tId });
    } catch (err: any) {
      console.error(err);
      toast.error('Error al generar el archivo Excel', { id: tId });
    }
  };

  const filteredSurveys = useMemo(() => {
    return companySurveys.filter(s => {
      const matchesSearch =
        s.razonSocial?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.cuit?.includes(searchTerm) ||
        s.artNombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.id?.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;
      const m = calculateRGRLMetrics(s.items);
      if (filterStatus === 'optimo') return m.porcentajeCumplimiento >= 90;
      if (filterStatus === 'critico') return m.porcentajeCumplimiento < 75;
      return true;
    });
  }, [companySurveys, searchTerm, filterStatus]);

  const stats = useMemo(() => {
    let sumPct = 0;
    let optimos = 0;
    let criticos = 0;
    let conDesvios = 0;

    companySurveys.forEach(s => {
      const m = calculateRGRLMetrics(s.items);
      sumPct += m.porcentajeCumplimiento;
      if (m.porcentajeCumplimiento >= 90) optimos++;
      if (m.porcentajeCumplimiento < 75) criticos++;
      if (m.noCumpleCount > 0) conDesvios++;
    });

    return {
      total: companySurveys.length,
      promedio: companySurveys.length > 0 ? Math.round(sumPct / companySurveys.length) : 0,
      optimos,
      criticos,
      conDesvios
    };
  }, [companySurveys]);

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title="Relevamiento General de Riesgos (RGRL)"
          subtitle="Declaración Jurada Anual obligatoria ante ART · Res. S.R.T. N° 463/09, 529/09 y 74/10."
          onBack={() => navigate('/')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                title="Exportar listado a CSV"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] transition-colors"
              >
                <Download size={14} className="text-[var(--color-text-muted)]" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcelArt()}
                title="Exportar a Planilla Excel Oficial ART (.xlsx)"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors"
              >
                <Download size={14} className="text-[#F59E0B]" />
                <span>Excel ART</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/rgrl/new')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus size={15} />
                <span>Nuevo Relevamiento</span>
              </button>
            </div>
          }
        />

        {/* Métricas KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'all' ? 'border-[#F59E0B]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">DDJJ Registradas</span>
              <span className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1 block">{stats.total}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
          </button>

          <div className="bg-[var(--color-surface)] p-4 rounded-lg border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Promedio Cumple</span>
              <span className={`text-2xl font-bold font-mono mt-1 block ${
                stats.promedio >= 90 ? 'text-[#16A34A]' : stats.promedio >= 75 ? 'text-[#D97706]' : 'text-[#DC2626]'
              }`}>{stats.promedio}%</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[#F59E0B] flex items-center justify-center shrink-0">
              <BarChart3 size={20} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'optimo' ? 'all' : 'optimo')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'optimo' ? 'border-[#16A34A]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Óptimos (≥ 90%)</span>
              <span className="text-2xl font-bold font-mono text-[#16A34A] mt-1 block">{stats.optimos}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 text-[#16A34A] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'critico' ? 'all' : 'critico')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'critico' ? 'border-[#DC2626]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Con Adecuación</span>
              <span className={`text-2xl font-bold font-mono mt-1 block ${stats.conDesvios > 0 ? 'text-[#D97706]' : 'text-[var(--color-text)]'}`}>{stats.conDesvios}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#D97706]/10 border border-[#D97706]/25 text-[#D97706] flex items-center justify-center shrink-0">
              <AlertTriangle size={20} />
            </div>
          </button>
        </div>

        {/* Barra de Búsqueda y Filtros */}
        <div className="bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por Empresa, CUIT, ART..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex gap-1.5 flex-wrap">
            {[
              { id: 'all' as const, label: `Todos (${stats.total})` },
              { id: 'optimo' as const, label: `Óptimos ≥ 90% (${stats.optimos})` },
              { id: 'critico' as const, label: `Críticos < 75% (${stats.criticos})` },
            ].map(tab => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors border ${
                    active
                      ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B] font-bold'
                      : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Listado */}
        {filteredSurveys.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-8 text-center">
            <EmptyStateIllustrated
              title="No se encontraron relevamientos RGRL"
              description="Comience creando una nueva declaración jurada para presentar ante la aseguradora."
              actionLabel="Nuevo Relevamiento RGRL"
              onAction={() => navigate('/rgrl/new')}
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSurveys.map(s => {
              const m = calculateRGRLMetrics(s.items);
              const isOptimo = m.porcentajeCumplimiento >= 90;
              const isCritico = m.porcentajeCumplimiento < 75;
              const validity = evaluateRgrlAnnualValidity(s.fechaRelevamiento);
              const needsCapa = m.noCumpleCount > 0 || validity.status === 'expired';

              const leftBorderClass = isCritico || validity.status === 'expired'
                ? 'border-l-[#DC2626]'
                : !isOptimo || validity.status === 'expiring'
                ? 'border-l-[#D97706]'
                : 'border-l-[#16A34A]';

              return (
                <div
                  key={s.id}
                  className={`bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] border-l-4 ${leftBorderClass} p-4 hover:border-[var(--color-text-muted)] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--color-text)]">
                        {s.razonSocial || 'Sin Razón Social'}
                      </h3>
                      <span className="text-[11px] font-mono font-semibold text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border)] px-2 py-0.5 rounded">
                        CUIT: {s.cuit}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-[10px] font-bold uppercase">
                        {s.anexo === 'anexo2_911' ? 'Construcción Dec. 911' : s.anexo === 'anexo3_617' ? 'Agro Dec. 617' : 'Industria Dec. 351'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-[10px] font-semibold">
                        ART: {s.artNombre}
                      </span>
                      {validity.status === 'expired' && (
                        <span className="px-2 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-bold uppercase">
                          DDJJ Vencida
                        </span>
                      )}
                      {validity.status === 'expiring' && (
                        <span className="px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B0D10] text-[10px] font-bold uppercase">
                          Vence en {validity.daysRemaining}d
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
                      <span>{s.direccion}</span>
                      <span className="font-mono">{s.cantidadTrabajadores} trabajadores</span>
                      <span className="font-mono">Relevado: {formatRgrlLocalDate(s.fechaRelevamiento)}</span>
                    </div>
                  </div>

                  {/* Porcentaje y Desvíos */}
                  <div className="flex items-center gap-4 py-2 lg:py-0 border-y lg:border-y-0 lg:border-x border-[var(--color-border)] px-0 lg:px-4 shrink-0">
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">Cumplimiento</span>
                      <span className={`text-lg font-bold font-mono ${
                        isOptimo ? 'text-[#16A34A]' : isCritico ? 'text-[#DC2626]' : 'text-[#D97706]'
                      }`}>
                        {m.porcentajeCumplimiento}%
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">Adecuación</span>
                      <span className="text-sm font-bold font-mono text-[var(--color-text)]">
                        {m.noCumpleCount} ítems
                      </span>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex items-center gap-1.5 self-end lg:self-center shrink-0">
                    {needsCapa && (
                      <button
                        type="button"
                        onClick={() => handleCreateCapa(s)}
                        title="Generar Acción Correctiva (CAPA) desde Plan de Regularización RGRL"
                        className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 font-bold text-xs inline-flex items-center gap-1 transition-colors"
                      >
                        <ShieldAlert size={13} />
                        <span>CAPA</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedSurvey(s)}
                      title="Ver Planilla Oficial PDF"
                      className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Eye size={14} className="text-[#F59E0B]" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportExcelArt(s)}
                      title="Descargar Planilla Oficial Excel SRT / ART (.xlsx)"
                      className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] border border-[var(--color-border)] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download size={14} className="text-[#16A34A]" />
                      <span>Excel</span>
                    </button>

                    <TableActions
                      actions={[
                        {
                          id: 'edit',
                          label: 'Editar relevamiento',
                          icon: <Edit3 size={14} />,
                          onClick: () => navigate('/rgrl/new', { state: { editData: s } }),
                        },
                        {
                          id: 'duplicate',
                          label: 'Duplicar como borrador',
                          icon: <Copy size={14} />,
                          onClick: () => handleDuplicate(s),
                        },
                        {
                          id: 'share',
                          label: 'Compartir resumen',
                          icon: <Share2 size={14} />,
                          onClick: () => setShareItem({ title: `RGRL Res. SRT 463/09 - ${s.razonSocial}`, text: `Cumplimiento: ${m.porcentajeCumplimiento}%. ART: ${s.artNombre}. Desvíos: ${m.noCumpleCount}` }),
                        },
                        {
                          id: 'delete',
                          label: 'Eliminar relevamiento',
                          icon: <Trash2 size={14} />,
                          onClick: () => setDeleteConfirm({ isOpen: true, id: s.id }),
                          danger: true,
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal Vista Previa PDF */}
        {selectedSurvey && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
            <div className="bg-[#11151B] rounded-xl w-full max-w-[960px] h-[92dvh] flex flex-col shadow-2xl border border-[#262C36] overflow-hidden">
              <div className="px-4 sm:px-6 py-3.5 border-b border-[#262C36] flex items-center justify-between gap-3 bg-[#0B0D10]">
                <div className="min-w-0">
                  <h3 className="font-bold text-white text-sm truncate">
                    Planilla Oficial RGRL · Res. S.R.T. N° 463/09
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {selectedSurvey.razonSocial} · ART: {selectedSurvey.artNombre}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      printElementAsDocument(
                        'pdf-content',
                        `RGRL_SRT463_${selectedSurvey.razonSocial || 'DDJJ'}`
                      )
                    }
                    className="px-3.5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Printer size={14} /> Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSurvey(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#262C36] transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-3 sm:p-6 overflow-y-auto flex-1 flex justify-center items-start bg-[#0B0D10]">
                <RGRLPdf data={selectedSurvey} />
              </div>
            </div>
          </div>
        )}

        {/* Modal de Confirmación de Borrado */}
        {deleteConfirm.isOpen && (
          <ConfirmModal
            isOpen={true}
            title="¿Eliminar Relevamiento RGRL?"
            message="Esta acción no se puede deshacer. Se eliminarán todas las respuestas y el plan de regularización."
            confirmText="Eliminar"
            cancelText="Cancelar"
            iconEmoji="📋"
            onConfirm={handleDelete}
            onClose={() => setDeleteConfirm({ isOpen: false, id: null })}
          />
        )}

        {/* Modal Compartir */}
        {shareItem && (
          <ShareModal
            isOpen={true}
            onClose={() => setShareItem(null)}
            title={shareItem.title}
            text={shareItem.text}
          />
        )}
      </div>
    </AnimatedPage>
  );
}
