import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Stethoscope, Plus, Search, FileText, Eye, Edit3, Trash2,
  Users, BarChart3, Download, Copy,
  Printer, X, ShieldAlert, ClipboardList
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import RARPdf from '../components/RARPdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import AnimatedPage from '../components/AnimatedPage';
import { downloadCSV } from '../services/exportCsv';
import { printElementAsDocument } from '../utils/pdfHelper';
import toast from 'react-hot-toast';
import type { RARSurvey } from '../types/rar';
import { calculateRARStats } from '../utils/rarCatalog';
import { exportRARToOfficialExcel } from '../services/artExcelExporter';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import {
  evaluateRarValidity,
  filterRarByCompany,
  formatRarLocalDate,
  getLocalDatePlusYears,
  hasRarCriticalFindings,
  buildRarCapaPayload,
} from '../utils/rarHelpers';

const INITIAL_RAR_SAMPLE: RARSurvey = {
  id: 'RAR-SAMPLE-01',
  razonSocial: 'Mecánica de Precisión Andina S.R.L.',
  cuit: '30-71629481-2',
  establecimientoNombre: 'Planta de Fabricación y Armado',
  direccion: 'Parque Industrial Pilar, Lote 42',
  localidad: 'Pilar',
  provincia: 'Buenos Aires',
  artNombre: 'Prevención ART',
  nroPoliza: 'POL-394810',
  ciiuActividad: '281100 - Fabricación de maquinaria industrial',
  fechaRelevamiento: getLocalTodayIso(),
  fechaVigenciaHasta: getLocalDatePlusYears(1),
  profesionalNombre: 'Lic. Gonzalo Valenzuela',
  profesionalMatricula: 'Mat. HyS COPIME N° 9924',
  empleadorResponsable: 'Ing. Carlos Rossi (Director)',
  trabajadores: [
    {
      id: '1',
      cuil: '20-34981204-5',
      nombre: 'Álvarez, Roberto',
      puesto: 'Soldador / Armador Metálico',
      sector: 'Taller de Soldadura',
      fechaIngreso: '2020-05-10',
      agentesCodigos: ['80001', '80003', '40001', '90001'],
      horasExposicionDiaria: 8,
      diasExposicionSemanal: 5,
      eppAdecuado: true,
      observaciones: 'Soldadura MIG/MAG, protección auditiva'
    },
    {
      id: '2',
      cuil: '20-37419823-1',
      nombre: 'Giménez, Mario',
      puesto: 'Operario de Pintura / Soplete',
      sector: 'Cabina de Pintura',
      fechaIngreso: '2021-09-01',
      agentesCodigos: ['40002', '90001'],
      horasExposicionDiaria: 6,
      diasExposicionSemanal: 5,
      eppAdecuado: true,
      observaciones: 'Semimáscara c/filtros orgánicos'
    },
    {
      id: '3',
      cuil: '20-31940182-9',
      nombre: 'Páez, Cristian',
      puesto: 'Conductor de Autoelevador',
      sector: 'Almacén Central',
      fechaIngreso: '2019-03-15',
      agentesCodigos: ['80001', '80005'],
      horasExposicionDiaria: 8,
      diasExposicionSemanal: 5,
      eppAdecuado: true,
      observaciones: 'Vibraciones de cuerpo entero y ruido'
    },
    {
      id: '4',
      cuil: '27-36192834-2',
      nombre: 'Romero, Lucía',
      puesto: 'Personal Administrativo / Oficina',
      sector: 'Administración',
      fechaIngreso: '2022-02-10',
      agentesCodigos: [],
      horasExposicionDiaria: 8,
      diasExposicionSemanal: 5,
      eppAdecuado: true,
      observaciones: 'Sin agentes de riesgo declarados'
    }
  ],
  observaciones: 'Relevamiento anual para exámenes periódicos de la ART.',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
};

export default function RARManager(): React.ReactElement | null {
  useDocumentTitle('Nómina de Expuestos (RAR) — Res. SRT 37/10');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [surveys, setSurveys] = useState<RARSurvey[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'con_expuestos' | 'sin_expuestos'>('all');
  const [selectedSurvey, setSelectedSurvey] = useState<RARSurvey | null>(null);
  const [directPrintSurvey, setDirectPrintSurvey] = useState<RARSurvey | null>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id: string | null }>({
    isOpen: false,
    id: null
  });

  const handleDirectPrint = (s: RARSurvey) => {
    setDirectPrintSurvey(s);
    setTimeout(() => {
      printElementAsDocument(
        'rar-direct-print',
        `Nomina_RAR_${s.razonSocial || 'SRT37'}`,
        false
      ).catch(() => {
        toast.error('No se pudo abrir la ventana de impresión PDF');
      });
    }, 140);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadSurveys = () => {
      const saved = localStorage.getItem('rar_surveys_db');
      if (saved !== null) {
        const parsed = safeJsonParse<RARSurvey[]>(saved, []);
        setSurveys(Array.isArray(parsed) ? parsed : []);
      } else {
        setSurveys([INITIAL_RAR_SAMPLE]);
        localStorage.setItem('rar_surveys_db', JSON.stringify([INITIAL_RAR_SAMPLE]));
      }
    };

    loadSurveys();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'rar_surveys_db') loadSurveys();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const saveSurveys = (newList: RARSurvey[]) => {
    setSurveys(newList);
    localStorage.setItem('rar_surveys_db', JSON.stringify(newList));
    syncCollection('rar_surveys_db', newList);
  };

  const handleCreateCapa = (survey: RARSurvey) => {
    const payload = buildRarCapaPayload(survey);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) generada para esta nómina RAR');
  };

  const handleDelete = () => {
    if (!deleteConfirm.id) return;
    const updated = surveys.filter(s => s.id !== deleteConfirm.id);
    saveSurveys(updated);
    setDeleteConfirm({ isOpen: false, id: null });
    toast.success('Nómina RAR eliminada');
  };

  const handleDuplicate = (survey: RARSurvey) => {
    const duplicated: RARSurvey = {
      ...survey,
      id: `RAR-${Date.now()}`,
      companyId: survey.companyId || activeCompany?.id,
      razonSocial: `${survey.razonSocial} (Copia)`,
      fechaRelevamiento: getLocalTodayIso(),
      fechaVigenciaHasta: getLocalDatePlusYears(1),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    saveSurveys([duplicated, ...surveys]);
    toast.success('Nómina duplicada como borrador');
  };

  const companySurveys = useMemo(
    () => filterRarByCompany(surveys, activeCompany),
    [surveys, activeCompany]
  );

  const handleExportCSV = () => {
    if (companySurveys.length === 0) {
      toast.error('No hay nóminas para exportar');
      return;
    }

    const rows: any[] = [];
    companySurveys.forEach(s => {
      s.trabajadores.forEach(w => {
        const codigosStr = (w.agentesCodigos || []).join('; ');
        rows.push({
          'Razón Social': s.razonSocial,
          CUIT: s.cuit,
          ART: s.artNombre,
          Póliza: s.nroPoliza,
          CUIL: w.cuil,
          'Apellido y Nombre': w.nombre,
          Puesto: w.puesto,
          Sector: w.sector,
          'Fecha Ingreso': w.fechaIngreso,
          'Códigos Agentes SRT': codigosStr,
          'Horas Exposición Diaria': w.horasExposicionDiaria,
          'EPP Res. 299/11': w.eppAdecuado ? 'SÍ' : 'NO'
        });
      });
    });

    downloadCSV(rows, `rar_nomina_expuestos_res37_${getLocalTodayIso()}.csv`);
    toast.success('Archivo CSV con nómina consolidada descargado');
  };

  const handleExportOfficialExcel = async (survey?: RARSurvey) => {
    const target = survey || companySurveys[0];
    if (!target) {
      toast.error('No hay nómina para exportar');
      return;
    }
    const tId = toast.loading('Generando planilla oficial Excel RAR (Res. 37/10)...');
    try {
      await exportRARToOfficialExcel(target);
      toast.success('Planilla oficial Excel (.xlsx) descargada', { id: tId });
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
        s.trabajadores?.some(w => w.nombre.toLowerCase().includes(searchTerm.toLowerCase()) || w.cuil.includes(searchTerm));

      if (!matchesSearch) return false;
      const stats = calculateRARStats(s.trabajadores || []);
      if (filterStatus === 'con_expuestos') return stats.trabajadoresExpuestos > 0;
      if (filterStatus === 'sin_expuestos') return stats.trabajadoresExpuestos === 0;
      return true;
    });
  }, [companySurveys, searchTerm, filterStatus]);

  const totalStats = useMemo(() => {
    let totalTrab = 0;
    let totalExp = 0;

    companySurveys.forEach(s => {
      const stats = calculateRARStats(s.trabajadores || []);
      totalTrab += stats.totalTrabajadores;
      totalExp += stats.trabajadoresExpuestos;
    });

    return {
      totalNominas: companySurveys.length,
      totalTrabajadores: totalTrab,
      totalExpuestos: totalExp,
      porcentajeExpuestos: totalTrab > 0 ? Math.round((totalExp / totalTrab) * 100) : 0
    };
  }, [companySurveys]);

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col">
        <ModuleHeader
          title="Nómina de Expuestos (RAR)"
          subtitle="Relevamiento de Agentes de Riesgo · Res. S.R.T. N° 37/10, Res. 81/19 y Dec. 658/96"
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Nómina RAR' },
          ]}
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <Download size={14} /> CSV ART
              </button>
              <button
                type="button"
                onClick={() => handleExportOfficialExcel()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <FileText size={14} /> Excel Oficial
              </button>
              <button
                type="button"
                onClick={() => navigate('/rar/new')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
              >
                <Plus size={15} /> Nueva Nómina RAR
              </button>
            </div>
          }
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Nóminas Creadas</span>
              <FileText size={16} className="text-[#F59E0B]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{totalStats.totalNominas}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Relevamientos cargados</span>
          </button>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Empleados</span>
              <Users size={16} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[var(--color-text)]">{totalStats.totalTrabajadores}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Personal en nóminas</span>
          </div>

          <button
            type="button"
            onClick={() => setFilterStatus('con_expuestos')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterStatus === 'con_expuestos'
                ? 'border-[#D97706] ring-1 ring-[#D97706]/30'
                : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Expuestos a Riesgos</span>
              <ShieldAlert size={16} className="text-[#D97706]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#D97706]">{totalStats.totalExpuestos}</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Agentes declarados</span>
          </button>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Tasa de Exposición</span>
              <BarChart3 size={16} className="text-[#16A34A]" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#16A34A]">{totalStats.porcentajeExpuestos}%</div>
            <span className="text-[11px] text-[var(--color-text-muted)]">Proporción general</span>
          </div>
        </div>

        {/* Search & Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por Empresa, CUIT, ART o CUIL..."
              className="w-full h-9 pl-9 pr-3 rounded-md text-xs font-medium bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
            {[
              { id: 'all', label: `Todas (${companySurveys.length})` },
              { id: 'con_expuestos', label: 'Con Expuestos' },
              { id: 'sin_expuestos', label: 'Sin Expuestos' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterStatus(tab.id as any)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer border transition-colors whitespace-nowrap ${
                  filterStatus === tab.id
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Listado de Nóminas */}
        {filteredSurveys.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-8 text-center">
            <EmptyStateIllustrated
              title="No se encontraron nóminas RAR"
              description="Comience creando una nueva declaración de trabajadores expuestos para la ART."
              actionLabel="Nueva Nómina RAR"
              onAction={() => navigate('/rar/new')}
              icon={<Stethoscope />}
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSurveys.map(s => {
              const stats = calculateRARStats(s.trabajadores || []);
              const validity = evaluateRarValidity(s.fechaVigenciaHasta);
              const critical = hasRarCriticalFindings(s);

              const borderAccent =
                validity.status === 'expired' || stats.trabajadoresConCancerigenos > 0
                  ? '#DC2626'
                  : validity.status === 'expiring'
                  ? '#D97706'
                  : '#F59E0B';

              return (
                <div
                  key={s.id}
                  className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 hover:border-[var(--color-text-muted)]/40 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  style={{ borderLeft: `3px solid ${borderAccent}` }}
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] m-0">
                        {s.razonSocial || 'Sin Razón Social'}
                      </h3>
                      <span className="text-[11px] font-mono font-semibold text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border)] px-2 py-0.5 rounded">
                        CUIT: {s.cuit}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/30 text-[10px] font-bold uppercase">
                        ART: {s.artNombre}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-[10px] font-mono">
                        Póliza: {s.nroPoliza || 'S/N'}
                      </span>
                      {validity.status === 'expired' && (
                        <span className="px-2 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-bold uppercase">
                          RAR {validity.label}
                        </span>
                      )}
                      {validity.status === 'expiring' && (
                        <span className="px-2 py-0.5 rounded bg-[#D97706]/15 text-[#D97706] border border-[#D97706]/30 text-[10px] font-bold uppercase">
                          RAR {validity.label}
                        </span>
                      )}
                      {stats.trabajadoresConCancerigenos > 0 && (
                        <span className="px-2 py-0.5 rounded bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 text-[10px] font-bold uppercase">
                          ☣️ {stats.trabajadoresConCancerigenos} Cancerígenos (Res. 81/19)
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
                      <span>{s.direccion || 'Sin dirección'}</span>
                      <span className="font-mono"><strong className="text-[var(--color-text)]">{stats.totalTrabajadores}</strong> trabajadores</span>
                      <span className="font-mono">Relevado: {formatRarLocalDate(s.fechaRelevamiento)}</span>
                      {s.fechaVigenciaHasta && <span className="font-mono">Vigencia: {formatRarLocalDate(s.fechaVigenciaHasta)}</span>}
                    </div>
                  </div>

                  {/* Métricas rápidas */}
                  <div className="flex items-center gap-5 py-2 lg:py-0 border-y lg:border-y-0 lg:border-x border-[var(--color-border)] px-0 lg:px-5 shrink-0">
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-bold text-[var(--color-text-muted)] block">Expuestos</span>
                      <span className="text-sm font-bold font-mono text-[#D97706]">
                        {stats.trabajadoresExpuestos} ({stats.porcentajeExpuestos}%)
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-bold text-[var(--color-text-muted)] block">Sin Riesgo</span>
                      <span className="text-sm font-bold font-mono text-[var(--color-text)]">
                        {stats.trabajadoresNoExpuestos}
                      </span>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex items-center gap-2 self-end lg:self-center shrink-0">
                    {critical.shouldTriggerCapa && (
                      <button
                        type="button"
                        onClick={() => handleCreateCapa(s)}
                        title="Generar Acción Correctiva (CAPA) por cancerígenos Res. 81/19 o falta de EPP"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 cursor-pointer transition-colors"
                      >
                        <ClipboardList size={13} /> CAPA
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedSurvey(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
                    >
                      <Eye size={14} /> Ver PDF
                    </button>

                    <TableActions
                      actions={[
                        { id: 'print', label: 'Imprimir PDF A4', icon: <Printer size={14} />, onClick: () => handleDirectPrint(s) },
                        { id: 'excel', label: 'Descargar Excel Oficial', icon: <Download size={14} />, onClick: () => handleExportOfficialExcel(s) },
                        { id: 'edit', label: 'Editar nómina', icon: <Edit3 size={14} />, onClick: () => navigate('/rar/new', { state: { editData: s } }) },
                        { id: 'duplicate', label: 'Duplicar como borrador', icon: <Copy size={14} />, onClick: () => handleDuplicate(s) },
                        { id: 'delete', label: 'Eliminar nómina', icon: <Trash2 size={14} />, onClick: () => setDeleteConfirm({ isOpen: true, id: s.id }), danger: true },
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
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto backdrop-blur-sm">
            <div className="bg-[var(--color-surface)] rounded-lg w-full max-w-5xl max-h-[92dvh] flex flex-col shadow-2xl border border-[var(--color-border)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#232830] flex items-center justify-between bg-[#0B0D10]">
                <div>
                  <h3 className="font-bold text-white text-sm sm:text-base m-0">
                    Nómina Oficial RAR · Res. S.R.T. N° 37/10
                  </h3>
                  <p className="text-xs font-mono text-slate-400 m-0 mt-0.5">
                    {selectedSurvey.razonSocial} · ART: {selectedSurvey.artNombre}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportOfficialExcel(selectedSurvey)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#161B22] hover:bg-[#1E242E] text-slate-200 border border-[#2A313D] cursor-pointer transition-colors"
                  >
                    <Download size={14} /> Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      printElementAsDocument(
                        'rar-preview-print',
                        `Nomina_RAR_${selectedSurvey.razonSocial || 'SRT37'}`,
                        false
                      ).catch(() => {
                        toast.error('No se pudo abrir la ventana de impresión PDF');
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer transition-colors"
                  >
                    <Printer size={14} /> Imprimir PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSurvey(null)}
                    aria-label="Cerrar vista previa"
                    className="p-1.5 rounded-md text-slate-400 hover:text-white bg-transparent border-none cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 bg-[#11151B] flex justify-center rar-pdf-container">
                <div className="bg-white text-slate-900 p-4 shadow-xl rounded max-w-4xl w-full my-auto">
                  <RARPdf data={selectedSurvey} customId="rar-preview-print" />
                </div>
              </div>
            </div>
          </div>
        )}

        {directPrintSurvey && (
          <div className="ats-pdf-offscreen" aria-hidden="true">
            <RARPdf data={directPrintSurvey} customId="rar-direct-print" />
          </div>
        )}

        <ConfirmModal
          isOpen={deleteConfirm.isOpen}
          title="Eliminar Nómina RAR"
          message="¿Está seguro de que desea eliminar este relevamiento de agentes de riesgo? Esta acción eliminará permanentemente la declaración de expuestos."
          confirmText="Sí, eliminar"
          cancelText="Cancelar"
          type="danger"
          onConfirm={handleDelete}
          onClose={() => setDeleteConfirm({ isOpen: false, id: null })}
        />

        {shareItem && (
          <ShareModal
            isOpen={!!shareItem}
            onClose={() => setShareItem(null)}
            title={shareItem.title}
            text={shareItem.text}
          />
        )}
      </div>
    </AnimatedPage>
  );
}
