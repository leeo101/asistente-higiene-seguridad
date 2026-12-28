import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap, Plus, Search, FileText, Eye, Edit3, Trash2, CheckCircle2,
  ShieldAlert, Share2, Download, Copy,
  AlertTriangle, Printer, X, TrendingUp, ZoomIn, ZoomOut, RotateCcw
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import GroundingProtocolPdf from '../components/GroundingProtocolPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import AnimatedPage from '../components/AnimatedPage';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import type { GroundingProtocol } from '../types/grounding';
import { evaluateFullGroundingProtocol } from '../utils/srtProtocols';
import MeasurementTrendChart from '../components/MeasurementTrendChart';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  getLocalTodayIso,
  getLocalDatePlusOneYear,
  formatGroundingLocalDate,
  evaluateGroundingValidity,
  filterGroundingByCompany,
  buildGroundingCapaPayload,
} from '../utils/groundingHelpers';

const INITIAL_SAMPLE: GroundingProtocol = {
  id: 'PAT-SAMPLE-01',
  razonSocial: 'Logística & Almacenes Centrales S.A.',
  cuit: '30-71458920-4',
  artNombre: 'Provincia ART',
  establecimiento: 'Centro Logístico Tortuguitas',
  tipoInstalacion: 'Industrial',
  direccion: 'Ruta Panamericana Km 38.5, Tortuguitas',
  localidad: 'Malvinas Argentinas',
  provincia: 'Buenos Aires',
  actividadPrincipal: 'Depósito y distribución de mercaderías generales',
  fechaMedicion: getLocalTodayIso(),
  fechaVencimiento: getLocalDatePlusOneYear(),
  profesionalNombre: 'Ing. Alejandro Gómez',
  profesionalMatricula: 'COPIME N° 8492',
  profesionalTitulo: 'Especialista en Higiene y Seguridad Laboral',
  instrumentoMarca: 'Megger',
  instrumentoModelo: 'DET-4TD2',
  instrumentoNroSerie: 'MG-992144',
  instrumentoFechaCalibracion: '2025-11-10',
  instrumentoCertificadoNro: 'INTI-CAL-9942',
  instrumentoLaboratorio: 'Laboratorio Trazable INTI / SAC',
  tensionSuministro: '380 V Trifásico + N / 220 V',
  esquemaConexionTierra: 'TT',
  tipoAcometida: 'Subterránea',
  potenciaContratadaKw: '50 kW',
  transformadorPropio: false,
  estadoSuelo: 'Húmedo',
  tensionSeguridadContacto: 50,
  jabalinas: [
    {
      id: '1',
      codigo: 'PAT-01',
      ubicacion: 'Tablero General Acometida',
      tipoElectrodo: 'Jabalina Cobre/Acero (Hincada)',
      resistenciaMedida: 3.2,
      resistenciaMaximaAdmisible: 10,
      camaraInspeccion: true,
      borneDesconexion: true,
      estadoFisico: 'Bueno',
      conforme: true,
      observaciones: 'Jabalina normalizada IRAM 2309'
    },
    {
      id: '2',
      codigo: 'PAT-02',
      ubicacion: 'Sala de Baterías y Autoelevadores',
      tipoElectrodo: 'Jabalina Cobre/Acero (Hincada)',
      resistenciaMedida: 4.1,
      resistenciaMaximaAdmisible: 10,
      camaraInspeccion: true,
      borneDesconexion: true,
      estadoFisico: 'Bueno',
      conforme: true,
      observaciones: 'Cámara con tapa de hierro fundido'
    }
  ],
  continuidadMasas: [
    {
      id: '1',
      codigo: 'CM-01',
      elemento: 'Chasis Tablero General y Puerta',
      ubicacion: 'Sala Eléctrica',
      resistenciaContinuidad: 0.12,
      continuidadConforme: true,
      observaciones: 'Colilla de puesta a tierra flexible instalada'
    },
    {
      id: '2',
      codigo: 'CM-02',
      elemento: 'Cargadores de Batería de Autoelevadores',
      ubicacion: 'Sector Carga',
      resistenciaContinuidad: 0.25,
      continuidadConforme: true,
      observaciones: 'Continuidad correcta'
    },
    {
      id: '3',
      codigo: 'CM-03',
      elemento: 'Racks Metálicos de Almacenamiento',
      ubicacion: 'Nave Principal',
      resistenciaContinuidad: 0.38,
      continuidadConforme: true,
      observaciones: 'Equipotencialidad general garantizada'
    }
  ],
  diferenciales: [
    {
      id: '1',
      codigo: 'ID-01',
      tableroUbicacion: 'Tablero General',
      circuitoProtegido: 'Circuito de Iluminación y Tomas',
      corrienteSensibilidadMa: 30,
      tiempoDisparoMs: 25,
      pulsadorTestFunciona: true,
      conforme: true,
      observaciones: 'Disparo en tiempo reglamentario'
    }
  ],
  fotos: [],
  cumpleNormativa: true,
  conclusiones: 'La instalación eléctrica inspeccionada CUMPLE satisfactoriamente con los requisitos del Anexo I de la Resolución S.R.T. N° 900/15 y la Reglamentación AEA 90364.',
  recomendaciones: [
    'Mantener despejadas las cámaras de inspección de las tomas de tierra.',
    'Reiterar la verificación con periodicidad anual según Res. SRT 900/15.'
  ],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
};

export default function GroundingProtocol(): React.ReactElement | null {
  useDocumentTitle('Puesta a Tierra y Continuidad (Res. SRT 900/15)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [protocols, setProtocols] = useState<GroundingProtocol[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'conforme' | 'no_conforme'>('all');
  const [selectedProtocol, setSelectedProtocol] = useState<GroundingProtocol | null>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id: string | null }>({
    isOpen: false,
    id: null
  });
  const [showTrendChart, setShowTrendChart] = useState(false);
  const [directPrintProtocol, setDirectPrintProtocol] = useState<GroundingProtocol | null>(null);
  const [previewZoom, setPreviewZoom] = useState(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1);

  const handleDirectPrint = (p: GroundingProtocol) => {
    setDirectPrintProtocol(p);
    setTimeout(() => {
      printElementAsDocument('grounding-direct-print', `Protocolo_PAT_SRT900_${p.razonSocial || 'SRT'}`);
    }, 120);
  };

  const companyProtocols = useMemo(
    () => filterGroundingByCompany(protocols, activeCompany),
    [protocols, activeCompany]
  );

  const patTrendData = useMemo(() => {
    const points: { date: string; value: number; label: string }[] = [];
    companyProtocols.forEach(p => {
      (p.jabalinas || []).forEach(j => {
        if (j.resistenciaMedida !== undefined && j.resistenciaMedida !== null) {
          points.push({
            date: p.fechaMedicion,
            value: Number(j.resistenciaMedida),
            label: `${j.codigo || 'PAT'} - ${j.ubicacion || ''}`
          });
        }
      });
    });
    return points;
  }, [companyProtocols]);

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadProtocols = () => {
      const saved = localStorage.getItem('grounding_protocols_db');
      if (saved) {
        const parsed = safeGetLocalStorage<GroundingProtocol[]>('grounding_protocols_db', []);
        setProtocols(Array.isArray(parsed) ? parsed : []);
      } else {
        // Inicializar con un ejemplo ilustrativo para que la pantalla no esté vacía
        setProtocols([INITIAL_SAMPLE]);
        localStorage.setItem('grounding_protocols_db', JSON.stringify([INITIAL_SAMPLE]));
      }
    };

    loadProtocols();
    window.addEventListener('storage', loadProtocols);
    return () => window.removeEventListener('storage', loadProtocols);
  }, [syncPulse]);

  const saveProtocols = (newList: GroundingProtocol[]) => {
    setProtocols(newList);
    localStorage.setItem('grounding_protocols_db', JSON.stringify(newList));
    syncCollection('grounding_protocols_db', newList);
  };

  const handleCreateCapa = (proto: GroundingProtocol) => {
    const evalData = evaluateFullGroundingProtocol(proto);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildGroundingCapaPayload(proto, evalData);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada por desvío en Puesta a Tierra');
  };

  const handleDelete = () => {
    if (!deleteConfirm.id) return;
    const updated = protocols.filter(p => p.id !== deleteConfirm.id);
    saveProtocols(updated);
    setDeleteConfirm({ isOpen: false, id: null });
    toast.success('Protocolo eliminado correctamente');
  };

  const handleDuplicate = (proto: GroundingProtocol) => {
    const duplicated: GroundingProtocol = {
      ...proto,
      id: `PAT-${Date.now()}`,
      companyId: proto.companyId || activeCompany?.id,
      razonSocial: `${proto.razonSocial} (Copia)`,
      fechaMedicion: getLocalTodayIso(),
      fechaVencimiento: getLocalDatePlusOneYear(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    saveProtocols([duplicated, ...protocols]);
    toast.success('Protocolo duplicado como borrador');
  };

  const handleExportCSV = () => {
    if (companyProtocols.length === 0) {
      toast.error('No hay protocolos para exportar');
      return;
    }
    const data = companyProtocols.map(p => {
      const evalData = evaluateFullGroundingProtocol(p);
      return {
        ID: p.id,
        'Razón Social': p.razonSocial,
        CUIT: p.cuit,
        Establecimiento: p.establecimiento || 'Planta Principal',
        ART: p.artNombre || '-',
        'Tipo Instalación': p.tipoInstalacion || 'Industrial',
        Dirección: p.direccion,
        'Fecha Medición': p.fechaMedicion,
        'Fecha Vencimiento': p.fechaVencimiento,
        Régimen: p.esquemaConexionTierra,
        'Total Jabalinas': p.jabalinas.length,
        'Promedio PAT (Ohms)': evalData.promedioResistenciaOhms,
        'Máxima PAT (Ohms)': evalData.maxResistenciaMedida,
        'Continuidad Masas': `${evalData.masasConformes}/${evalData.totalMasas}`,
        'Diferenciales OK': `${evalData.diferencialesConformes}/${evalData.totalDiferenciales}`,
        'Tensión Contacto Uc (V)': evalData.tensionContactoPresuntaMaxVolts,
        'Tensión Seguridad UL (V)': p.tensionSeguridadContacto || 50,
        'Calibración Vencida': evalData.calibracionVencida ? 'SÍ' : 'NO',
        Dictamen: evalData.dictamenGeneral,
        'Estado Instalación': evalData.estadoInstalacion,
        Resultado: evalData.isFullyCompliant ? 'CONFORME' : 'NO CONFORME'
      };
    });
    downloadCSV(data, `protocolos_pat_res900_${getLocalTodayIso()}.csv`);
    toast.success('Archivo CSV descargado con éxito');
  };

  // Filtrado y búsqueda
  const filteredProtocols = useMemo(() => {
    return companyProtocols.filter(p => {
      const evalData = evaluateFullGroundingProtocol(p);
      const matchesSearch =
        p.razonSocial?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.cuit?.includes(searchTerm) ||
        p.direccion?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.id?.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;
      if (filterStatus === 'conforme') return evalData.isFullyCompliant;
      if (filterStatus === 'no_conforme') return !evalData.isFullyCompliant;
      return true;
    });
  }, [companyProtocols, searchTerm, filterStatus]);

  // Estadísticas globales
  const stats = useMemo(() => {
    let totalJabalinas = 0;
    let conformes = 0;
    let conDesvios = 0;

    companyProtocols.forEach(p => {
      totalJabalinas += p.jabalinas?.length || 0;
      const evalData = evaluateFullGroundingProtocol(p);
      if (evalData.isFullyCompliant) conformes++;
      else conDesvios++;
    });

    return {
      total: companyProtocols.length,
      conformes,
      conDesvios,
      totalJabalinas
    };
  }, [companyProtocols]);

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title="Puesta a Tierra y Continuidad de Masas"
          subtitle="Protocolo oficial conforme a Resolución S.R.T. N° 900/15 y Reglamentación AEA 90364."
          onBack={() => navigate('/')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTrendChart(prev => !prev)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  showTrendChart
                    ? 'bg-[#F59E0B]/15 text-[#D97706] border-[#F59E0B]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[#F59E0B]'
                }`}
              >
                <TrendingUp size={15} className="text-[#F59E0B]" />
                <span>{showTrendChart ? 'Ocultar Tendencias' : 'Tendencias'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] transition-colors"
              >
                <Download size={15} className="text-[var(--color-text-muted)]" />
                <span>Exportar CSV</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/grounding/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus size={15} />
                <span>Nueva Medición</span>
              </button>
            </div>
          }
        />

        {/* Tarjetas de Métricas KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'all' ? 'border-[#F59E0B]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Protocolos</span>
              <span className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1 block">{stats.total}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
              <FileText size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'conforme' ? 'all' : 'conforme')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'conforme' ? 'border-[#16A34A]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Conformes</span>
              <span className="text-2xl font-bold font-mono text-[#16A34A] mt-1 block">{stats.conformes}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 flex items-center justify-center text-[#16A34A] shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'no_conforme' ? 'all' : 'no_conforme')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'no_conforme' ? 'border-[#DC2626]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Con Desvíos</span>
              <span className={`text-2xl font-bold font-mono mt-1 block ${stats.conDesvios > 0 ? 'text-[#DC2626]' : 'text-[var(--color-text)]'}`}>{stats.conDesvios}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/25 flex items-center justify-center text-[#DC2626] shrink-0">
              <AlertTriangle size={20} />
            </div>
          </button>

          <div className="bg-[var(--color-surface)] p-4 rounded-lg border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Jabalinas / PAT</span>
              <span className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1 block">{stats.totalJabalinas}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/25 flex items-center justify-center text-[#F59E0B] shrink-0">
              <Zap size={20} />
            </div>
          </div>
        </div>

        {/* Gráfico de Tendencias Comparativas PAT */}
        {showTrendChart && (
          <MeasurementTrendChart
            title="Evolución Histórica de Resistencia de Puesta a Tierra"
            subtitle="Res. S.R.T. 900/15 & Reglamentación AEA 90364 (Máximo admisible: 10 Ω)"
            unit="Ω"
            legalLimit={10}
            limitLabel="Máx. reglamentario (10 Ω)"
            limitType="max"
            data={patTrendData}
          />
        )}

        {/* Barra de Filtros y Búsqueda */}
        <div className="bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-96 flex items-center">
            <Search size={15} className="absolute left-3 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por Razón Social, CUIT, Dirección..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
            {[
              { id: 'all' as const, label: `Todos (${stats.total})` },
              { id: 'conforme' as const, label: `Conformes (${stats.conformes})` },
              { id: 'no_conforme' as const, label: `Con Desvíos (${stats.conDesvios})` },
            ].map(tab => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap border ${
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

        {/* Listado de Protocolos */}
        {filteredProtocols.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-8 text-center">
            <EmptyStateIllustrated
              title="No se encontraron protocolos de puesta a tierra"
              description="Comience creando una nueva medición para generar el informe oficial según Res. SRT 900/15."
              actionLabel="Nueva Medición Res. 900/15"
              onAction={() => navigate('/grounding/new')}
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredProtocols.map(p => {
              const evalData = evaluateFullGroundingProtocol(p);
              const isConforme = evalData.isFullyCompliant;

              const validity = evaluateGroundingValidity(p.fechaVencimiento);
              const estaVencido = validity.status === 'expired';
              const proximoAVencer = validity.status === 'expiring';
              const diasRestantes = validity.daysRemaining ?? 0;
              const needsCapa = !isConforme || evalData.calibracionVencida || estaVencido;

              const leftBorderClass = !isConforme || estaVencido || evalData.calibracionVencida
                ? 'border-l-[#DC2626]'
                : proximoAVencer
                ? 'border-l-[#D97706]'
                : 'border-l-[#16A34A]';

              return (
                <div
                  key={p.id}
                  className={`bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] border-l-4 ${leftBorderClass} p-4 hover:border-[var(--color-text-muted)] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
                >
                  {/* Info de la Empresa */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--color-text)]">
                        {p.razonSocial || 'Sin Razón Social'}
                      </h3>
                      <span className="text-[11px] font-mono font-semibold text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border)] px-2 py-0.5 rounded">
                        CUIT: {p.cuit || 'S/D'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                        isConforme
                          ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                          : 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                      }`}>
                        {isConforme ? 'Conforme SRT 900' : 'No Conforme'}
                      </span>

                      {estaVencido ? (
                        <span className="px-2 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-bold uppercase">
                          Vencido
                        </span>
                      ) : proximoAVencer ? (
                        <span className="px-2 py-0.5 rounded bg-[#D97706]/15 text-[#D97706] border border-[#D97706]/30 text-[10px] font-bold uppercase">
                          Vence en {diasRestantes} días
                        </span>
                      ) : null}

                      {evalData.calibracionVencida && (
                        <span className="px-2 py-0.5 rounded bg-[#DC2626]/15 text-[#DC2626] border border-[#DC2626]/30 text-[10px] font-bold uppercase">
                          Calibración vencida
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
                      <span>{p.establecimiento || 'Planta Principal'} ({p.tipoInstalacion || 'Industrial'})</span>
                      {p.artNombre && <span>ART: {p.artNombre}</span>}
                      <span>{p.direccion}</span>
                      <span className="font-mono">Esquema {p.esquemaConexionTierra} · {p.tensionSuministro}</span>
                      <span className="font-mono">Ensayo: {formatGroundingLocalDate(p.fechaMedicion)}</span>
                      <span className="font-mono text-[#D97706] font-semibold">
                        Vence: {formatGroundingLocalDate(p.fechaVencimiento)}
                      </span>
                    </div>
                  </div>

                  {/* Métricas rápidas */}
                  <div className="flex items-center gap-4 py-2 lg:py-0 border-y lg:border-y-0 lg:border-x border-[var(--color-border)] px-0 lg:px-4 shrink-0">
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">Jabalinas</span>
                      <span className="text-sm font-bold font-mono text-[var(--color-text)]">
                        {evalData.jabalinasConformes}/{evalData.totalJabalinas}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">Prom. PAT</span>
                      <span className="text-sm font-bold font-mono text-[#F59E0B]">
                        {evalData.promedioResistenciaOhms} Ω
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">Masas</span>
                      <span className="text-sm font-bold font-mono text-[var(--color-text)]">
                        {evalData.masasConformes}/{evalData.totalMasas}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">Tensión Uc</span>
                      <span className={`text-sm font-bold font-mono ${evalData.tensionContactoExcedida ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                        {evalData.tensionContactoPresuntaMaxVolts} V
                      </span>
                    </div>
                  </div>

                  {/* Acciones sobrias + TableActions */}
                  <div className="flex items-center gap-1.5 self-end lg:self-center shrink-0">
                    {needsCapa && (
                      <button
                        type="button"
                        onClick={() => handleCreateCapa(p)}
                        title="Generar Acción Correctiva (CAPA) por desvío o vencimiento"
                        className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 font-bold text-xs inline-flex items-center gap-1 transition-colors"
                      >
                        <ShieldAlert size={13} />
                        <span>CAPA</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setSelectedProtocol(p); setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1); }}
                      title="Vista Previa A4 Protocolo Oficial"
                      className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Eye size={14} className="text-[#F59E0B]" />
                      <span>Previa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDirectPrint(p)}
                      title="Imprimir / Exportar PDF Oficial Directo"
                      className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] border border-[var(--color-border)] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Printer size={14} className="text-[var(--color-text-muted)]" />
                      <span>PDF</span>
                    </button>

                    <TableActions
                      actions={[
                        {
                          id: 'edit',
                          label: 'Editar protocolo',
                          icon: <Edit3 size={14} />,
                          onClick: () => navigate('/grounding/new', { state: { editData: p } }),
                        },
                        {
                          id: 'duplicate',
                          label: 'Duplicar como borrador',
                          icon: <Copy size={14} />,
                          onClick: () => handleDuplicate(p),
                        },
                        {
                          id: 'share',
                          label: 'Compartir resumen',
                          icon: <Share2 size={14} />,
                          onClick: () => setShareItem({ title: `Protocolo Res. SRT 900/15 - ${p.razonSocial}`, text: `Medición de PAT: ${evalData.promedioResistenciaOhms} Ω. Estado: ${isConforme ? 'Conforme' : 'Con desvíos'}` }),
                        },
                        {
                          id: 'delete',
                          label: 'Eliminar protocolo',
                          icon: <Trash2 size={14} />,
                          onClick: () => setDeleteConfirm({ isOpen: true, id: p.id }),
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

        {/* Modal para Vista Previa e Impresión del PDF */}
        {selectedProtocol && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
            <div className="bg-[#11151B] rounded-xl w-full max-w-[960px] h-[92dvh] flex flex-col shadow-2xl border border-[#262C36] overflow-hidden">
              <div className="px-4 sm:px-6 py-3.5 border-b border-[#262C36] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0B0D10]">
                <div className="min-w-0">
                  <h3 className="font-bold text-white text-sm truncate">
                    Protocolo Oficial Res. SRT 900/15
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {selectedProtocol.razonSocial} · Medición: {formatGroundingLocalDate(selectedProtocol.fechaMedicion)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-[#161B22] border border-[#262C36] rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.max(0.35, z - 0.1))}
                      className="p-1 rounded hover:bg-[#262C36] text-slate-300 hover:text-white transition-colors"
                      title="Reducir Zoom"
                    >
                      <ZoomOut size={15} />
                    </button>
                    <span className="text-[11px] font-mono font-bold px-1.5 min-w-[40px] text-center text-slate-200">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.min(1.5, z + 0.1))}
                      className="p-1 rounded hover:bg-[#262C36] text-slate-300 hover:text-white transition-colors"
                      title="Aumentar Zoom"
                    >
                      <ZoomIn size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1)}
                      className="p-1 rounded hover:bg-[#262C36] text-slate-300 hover:text-white transition-colors"
                      title="Restablecer Zoom"
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      printElementAsDocument('grounding-preview-modal', `Protocolo_PAT_SRT900_${selectedProtocol.razonSocial || 'SRT'}`);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Printer size={14} /> <span className="hidden sm:inline">Imprimir / </span>Guardar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProtocol(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#262C36] transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-3 sm:p-6 overflow-auto flex-1 flex justify-center items-start bg-[#0B0D10]">
                <div style={{ zoom: previewZoom, transformOrigin: 'top center' }} className="w-full max-w-[210mm]">
                  <GroundingProtocolPdf data={selectedProtocol} customId="grounding-preview-modal" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contenedor offscreen para impresión aislada directa */}
        {directPrintProtocol && (
          <div className="ats-pdf-offscreen" id="grounding-direct-print" aria-hidden="true">
            <GroundingProtocolPdf data={directPrintProtocol} customId="grounding-direct-print" />
          </div>
        )}

        {/* Modal de Confirmación de Borrado */}
        {deleteConfirm.isOpen && (
          <ConfirmModal
            isOpen={true}
            title="¿Eliminar Protocolo?"
            message="Esta acción no se puede deshacer. Se eliminarán todas las mediciones de jabalinas y registros de este protocolo."
            confirmText="Eliminar"
            cancelText="Cancelar"
            iconEmoji="⚡"
            onConfirm={handleDelete}
            onClose={() => setDeleteConfirm({ isOpen: false, id: null })}
          />
        )}

        {/* Modal de Compartir */}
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
