import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Headphones, Gauge, Ear, Plus, Search,
  FileText, Eye, Edit3, Trash2, CheckCircle2,
  Calendar, Zap, Shield, AlertTriangle, BarChart3,
  Activity, Share2, Volume2, Download, User, MapPin, Clock,
  ArrowLeft, Printer, ShieldAlert
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import NoiseAssessmentPdf from '../components/NoiseAssessmentPdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  getNoiseLocalTodayIso,
  formatNoiseLocalDate,
  getEffectiveNoiseLevel,
  isNoiseProtocolCritical,
  isNoiseProtocolInvalid,
  countUniqueExposedWorkers,
  filterNoiseByCompany,
  buildNoiseCapaPayload,
} from '../utils/noiseHelpers';

// Límites según Res. MTEySS 295/03 y Res. SRT 85/12
const NOISE_LIMITS = {
  actionLevel: 80, // Nivel de acción (dBA)
  actionLevelHigh: 85, // Nivel máximo permisible 8h (dBA)
  limitValue: 85, // Límite máximo permisible Res. 295/03 (dBA)
  peakAction: 135, // Pico de acción (dBC)
  peakLimit: 140 // Pico límite (dBC)
};

const MEASUREMENT_TYPES = [
  { id: 'personal', name: 'Dosimetría Personal', icon: '👤' },
  { id: 'area', name: 'Medición de Área', icon: '📍' },
  { id: 'peak', name: 'Ruido de Impacto', icon: '💥' },
  { id: 'octave', name: 'Análisis Octavas', icon: '🎵' }
];

const HEARING_PROTECTION = [
  { id: 'earplugs', name: 'Tapones de espuma', nrr: 29 },
  { id: 'earmuffs', name: 'Orejeras', nrr: 25 },
  { id: 'dual', name: 'Protección dual', nrr: 35 }
];

export default function NoiseAssessment(): React.ReactElement | null {
  useDocumentTitle('Evaluación de Ruido Laboral (Res. SRT 85/12)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [measurements, setMeasurements] = useState<any[]>([]);
  const [workers, setWorkers] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [selectedMeasurement, setSelectedMeasurement] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('measurements'); // measurements, workers, statistics
  const [shareItem, setShareItem] = useState<any>(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadData = () => {
      const savedMeasurements = safeGetLocalStorage<any[]>('noise_assessments_db', []);
      const savedWorkers = safeGetLocalStorage<any[]>('noise_workers_db', []);
      setMeasurements(Array.isArray(savedMeasurements) ? savedMeasurements : []);
      setWorkers(Array.isArray(savedWorkers) ? savedWorkers : []);
    };

    loadData();

    const handleStorageChange = (e: any) => {
      if (!e.key || e.key === 'noise_assessments_db' || e.key === 'noise_workers_db') {
        loadData();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [syncPulse]);

  const companyMeasurements = useMemo(
    () => filterNoiseByCompany(measurements, activeCompany),
    [measurements, activeCompany]
  );

  const calculateRiskLevel = (lavg: number) => {
    if (lavg >= NOISE_LIMITS.actionLevelHigh) {
      return { level: 'critical', color: '#dc2626', label: 'Crítico (>85 dB)' };
    }
    if (lavg >= NOISE_LIMITS.actionLevel) {
      return { level: 'warning', color: '#d97706', label: 'Precaución (80-85 dB)' };
    }
    return { level: 'normal', color: '#16a34a', label: 'Aceptable (<80 dB)' };
  };

  const calculateAttenuatedLevel = (lavg: number, nrr: number) => {
    if (!nrr) return lavg;
    const deratingFactor = 0.7;
    const effectiveAttenuated = (nrr - 7) * deratingFactor;
    return Math.max(0, Math.round((lavg - effectiveAttenuated) * 10) / 10);
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = measurements.filter((m) => m.id !== confirmModal.payload);
      setMeasurements(updated);
      localStorage.setItem('noise_assessments_db', JSON.stringify(updated));
      syncCollection('noise_assessments_db', updated);
      toast.success('Medición de ruido eliminada correctamente');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildNoiseCapaPayload(item);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) creada por desvío de Ruido Res. SRT 85/12');
  };

  const filteredMeasurements = useMemo(() => {
    return companyMeasurements.filter((m) => {
      const worker = String(m.workerName || m.trabajadorNombre || '').toLowerCase();
      const location = String(m.sector || m.location || '').toLowerCase();
      const task = String(m.puestoTrabajo || m.task || m.tarea || '').toLowerCase();
      const empresa = String(m.empresa || m.razonSocial || '').toLowerCase();
      const term = String(searchTerm || '').toLowerCase();

      const matchesSearch =
        worker.includes(term) ||
        location.includes(term) ||
        task.includes(term) ||
        empresa.includes(term);
      if (!matchesSearch) return false;

      if (filterType === 'critical') {
        return isNoiseProtocolCritical(m) || isNoiseProtocolInvalid(m);
      }
      if (filterType !== 'all') {
        return m.type === filterType;
      }
      return true;
    });
  }, [companyMeasurements, searchTerm, filterType]);

  const stats = useMemo(() => {
    const total = companyMeasurements.length;
    const critical = companyMeasurements.filter(
      (m) => isNoiseProtocolCritical(m) || isNoiseProtocolInvalid(m)
    ).length;
    const sumLevel = companyMeasurements.reduce((acc, curr) => acc + getEffectiveNoiseLevel(curr), 0);
    const avgLevel = total > 0 ? Math.round((sumLevel / total) * 10) / 10 : 0;
    const workersExposed = countUniqueExposedWorkers(companyMeasurements);
    return { total, critical, avgLevel, workersExposed };
  }, [companyMeasurements]);

  const handleExportCSV = () => {
    if (filteredMeasurements.length === 0) {
      toast.error('No hay protocolos de ruido para exportar');
      return;
    }
    const rows = filteredMeasurements.map(item => ({
      'Empresa': item.empresa || item.razonSocial || '',
      'CUIT': item.cuit || '',
      'Sector': item.sector || item.location || '',
      'Puesto': item.puestoTrabajo || item.task || '',
      'Trabajador': item.workerName || item.trabajadorNombre || '',
      'CUIL': item.trabajadorCuil || '',
      'Fecha': formatNoiseLocalDate(item.date || item.fecha),
      'Tipo Medición': item.type || 'personal',
      'Nivel LAeq dB(A)': item.levels?.lavg || item.levels?.laeq || 0,
      'Nivel LEX 8h dB(A)': getEffectiveNoiseLevel(item),
      'Dosis %': item.levels?.dose || 0,
      'EPP Auditivo': typeof item.hearingProtection === 'object' ? item.hearingProtection?.tipoEPP : (item.hearingProtection || 'Sin EPP'),
      'Dictamen Res. SRT 85/12': item.dictamen || (isNoiseProtocolCritical(item) ? 'SUPERA LMPE (>85 dBA)' : 'CONFORME'),
      'Técnico Evaluador': item.technician || ''
    }));
    downloadCSV(rows, `Protocolos_Ruido_SRT85_${getNoiseLocalTodayIso()}.csv`);
    toast.success('📊 Protocolos de ruido exportados correctamente');
  };

  const columns = [
    {
      header: 'Fecha Medición',
      accessor: 'date',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-text)] whitespace-nowrap">
          <Calendar size={13} className="text-[#F59E0B] shrink-0" />
          {formatNoiseLocalDate(item.date || item.fecha)}
        </span>
      )
    },
    {
      header: 'Empresa / Sector',
      accessor: 'empresa',
      sortable: true,
      render: (item: any) => (
        <div>
          <div className="font-bold text-sm text-[var(--color-text)] leading-tight">
            {item.empresa || item.razonSocial || 'Empresa sin especificar'}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] mt-0.5 flex items-center gap-1">
            <MapPin size={11} className="shrink-0" />
            <span>{item.sector || item.location || 'General'}</span>
            {item.cuit && <span className="font-mono opacity-80">· CUIT {item.cuit}</span>}
          </div>
        </div>
      )
    },
    {
      header: 'Trabajador / Puesto',
      accessor: 'workerName',
      sortable: true,
      render: (item: any) => (
        <div>
          <div className="font-semibold text-xs text-[var(--color-text)] leading-tight flex items-center gap-1">
            <User size={12} className="text-[var(--color-text-muted)] shrink-0" />
            <span>{item.workerName || item.trabajadorNombre || 'Trabajador del Puesto'}</span>
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
            Puesto: {item.puestoTrabajo || item.task || item.tarea || 'Operativo'}
          </div>
        </div>
      )
    },
    {
      header: 'Nivel Sonoro LAeq',
      accessor: 'levels',
      sortable: true,
      render: (item: any) => {
        const lavgVal = parseFloat(item.levels?.lavg || item.levels?.laeq || 0);
        const dosis = item.levels?.dose || Math.round((8 / (8 / Math.pow(2, (lavgVal - 85) / 3))) * 100);
        const isCritical = lavgVal > 85;
        const isAction = !isCritical && lavgVal >= 80;
        const badgeClass = isCritical
          ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
          : isAction
          ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
          : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30';
        return (
          <div>
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono text-xs font-bold ${badgeClass}`}>
              <Volume2 size={12} /> {lavgVal} dB(A)
            </span>
            <span className="block font-mono text-[11px] text-[var(--color-text-muted)] mt-1">
              Dosis: {dosis}% · {item.duracionJornadaHoras || item.duration || 8}h
            </span>
          </div>
        );
      }
    },
    {
      header: 'EPP Auditivo',
      accessor: 'hearingProtection',
      render: (item: any) => {
        const eppText = typeof item.hearingProtection === 'object'
          ? (item.hearingProtection?.tipoEPP || item.hearingProtection?.marcaModelo || 'Sin EPP')
          : (item.hearingProtection || 'Sin EPP');
        const nrr = typeof item.hearingProtection === 'object' ? item.hearingProtection?.nrr_snr : null;
        return (
          <div>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold">
              <Headphones size={12} className="text-[#F59E0B] shrink-0" /> {eppText}
            </span>
            {nrr && (
              <span className="block font-mono text-[10px] text-[var(--color-text-muted)] mt-0.5">
                NRR: {nrr} dB
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Dictamen Res. 85/12',
      accessor: 'dictamen',
      render: (item: any) => {
        const levelVal = getEffectiveNoiseLevel(item);
        const isInvalid = isNoiseProtocolInvalid(item);
        const isCritical = isNoiseProtocolCritical(item);
        const isAction = !isCritical && levelVal >= 80 && levelVal <= 85;
        if (isInvalid) {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626] font-mono text-[11px] font-bold uppercase whitespace-nowrap">
              <AlertTriangle size={12} /> INVÁLIDA (CAL/FONDO)
            </span>
          );
        }
        if (isCritical) {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626] font-mono text-[11px] font-bold uppercase whitespace-nowrap">
              <AlertTriangle size={12} /> SUPERA LMPE
            </span>
          );
        }
        if (isAction) {
          return (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#D97706]/30 bg-[#D97706]/10 text-[#D97706] font-mono text-[11px] font-bold uppercase whitespace-nowrap">
              <Activity size={12} /> ALERTA (80-85)
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#16A34A]/30 bg-[#16A34A]/10 text-[#16A34A] font-mono text-[11px] font-bold uppercase whitespace-nowrap">
            <CheckCircle2 size={12} /> CONFORME
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const needsCapa = isNoiseProtocolCritical(item) || isNoiseProtocolInvalid(item);
        return (
          <div className="flex items-center gap-1.5 justify-end">
            {needsCapa && (
              <button
                type="button"
                onClick={() => handleCreateCapa(item)}
                title="Generar Acción Correctiva (CAPA) por desvío Res. SRT 85/12"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer transition-colors"
              >
                <ShieldAlert size={13} /> CAPA
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedMeasurement(item)}
              title="Ver Protocolo Oficial Anexo I"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileText size={13} /> Ver PDF
            </button>
            <TableActions
              actions={[
                {
                  id: 'edit',
                  label: 'Editar medición',
                  icon: <Edit3 size={14} />,
                  onClick: () => navigate('/noise-assessment/new', { state: { editData: item } })
                },
                {
                  id: 'share',
                  label: 'Compartir / Exportar',
                  icon: <Share2 size={14} />,
                  onClick: () => setShareItem(item)
                },
                {
                  id: 'delete',
                  label: 'Eliminar medición',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onClick: () => setConfirmModal({ isOpen: true, payload: item.id })
                }
              ]}
            />
          </div>
        );
      }
    }
  ];

  if (selectedMeasurement) {
    return (
      <div className="print-only-wrapper min-h-screen bg-[#0B0D10] pb-12 pt-6">
        <div className="no-print flex items-center justify-between max-w-[210mm] mx-auto mb-5 px-4">
          <button
            type="button"
            onClick={() => setSelectedMeasurement(null)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#161B22] hover:bg-[#1F2630] text-slate-200 rounded-md font-semibold text-xs cursor-pointer border border-slate-700 transition-colors">
            <ArrowLeft size={15} /> Volver al Historial
          </button>
          <button
            type="button"
            onClick={() =>
              printElementAsDocument(
                'noise-pdf-document',
                `Protocolo_Ruido_SRT85_${selectedMeasurement.workerName || selectedMeasurement.trabajadorNombre || 'SRT'}`
              )
            }
            className="inline-flex items-center gap-2 px-5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-md font-bold text-xs cursor-pointer transition-colors">
            <Printer size={15} /> Imprimir / Guardar PDF
          </button>
        </div>
        <NoiseAssessmentPdf data={selectedMeasurement} />
      </div>
    );
  }

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">

        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Protocolo Ruido - ${shareItem?.workerName || shareItem?.trabajadorNombre || ''}`}
          text={shareItem ? `🔊 Protocolo de Medición de Ruido (Res. 85/12)\n👤 Trabajador: ${shareItem.workerName || shareItem.trabajadorNombre}\n📈 Nivel: ${getEffectiveNoiseLevel(shareItem)} dB(A)\n📅 Fecha: ${formatNoiseLocalDate(shareItem.date || shareItem.fecha)}` : ''}
          rawMessage={shareItem ? `🔊 Protocolo de Medición de Ruido (Res. 85/12)\n👤 Trabajador: ${shareItem.workerName || shareItem.trabajadorNombre}\n📈 Nivel: ${getEffectiveNoiseLevel(shareItem)} dB(A)\n📅 Fecha: ${formatNoiseLocalDate(shareItem.date || shareItem.fecha)}` : ''}
          elementIdToPrint="noise-pdf-document"
          fileName={`Ruido_${shareItem?.workerName || shareItem?.trabajadorNombre || 'Protocolo'}.pdf`}
        />

        <div className="fixed left-0 opacity-0 top-0 pointer-events-none">
          {shareItem && <NoiseAssessmentPdf data={shareItem} />}
        </div>

        <ModuleHeader
          title="Evaluación de Ruido Laboral"
          subtitle="Mediciones de Nivel Sonoro Continuo Equivalente · Res. SRT 85/12 y Res. 295/03"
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
                onClick={() => navigate('/noise-assessment/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} /> Nueva Medición
              </button>
            </div>
          }
        />

        {/* KPIs Industrial Técnico */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Mediciones</span>
              <Activity size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{stats.total}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('critical')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'critical'
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30'
                : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Críticas (&gt;85 dB)</span>
              <AlertTriangle size={15} className="text-[#DC2626]" />
            </div>
            <div className={`font-mono text-2xl font-bold ${stats.critical > 0 ? 'text-[#DC2626]' : 'text-[var(--color-text)]'}`}>
              {stats.critical}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('all')}
            className="text-left p-4 rounded-lg border border-[var(--color-border)] hover:border-[#F59E0B]/50 transition-colors cursor-pointer bg-[var(--color-surface)]"
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Promedio LAeq</span>
              <Gauge size={15} className="text-[#D97706]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">
              {stats.avgLevel} <span className="text-xs font-semibold text-[var(--color-text-muted)]">dB(A)</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('personal')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterType === 'personal'
                ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30'
                : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Trabajadores Evaluados</span>
              <User size={15} className="text-[#16A34A]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{stats.workersExposed}</div>
          </button>
        </div>

        {/* Filtros por Tipo / Estado */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'Todas las mediciones' },
            { id: 'personal', label: 'Dosimetría Personal' },
            { id: 'area', label: 'Medición de Área' },
            { id: 'peak', label: 'Ruido de Impacto' },
            { id: 'critical', label: 'Exposición Crítica' }
          ].map((tab) => {
            const isSelected = filterType === tab.id;
            const isCriticalTab = tab.id === 'critical';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3.5 py-2 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                  isSelected
                    ? isCriticalTab
                      ? 'bg-[#DC2626] text-white border-[#DC2626]'
                      : 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tabla de Protocolos */}
        {filteredMeasurements.length === 0 ? (
          <EmptyStateIllustrated
            title="Sin Mediciones de Ruido"
            description="Comenzá a evaluar la exposición al ruido según Res. SRT 85/12 e ISO 9612 para proteger la salud auditiva."
            icon={<Volume2 />}
          />
        ) : (
          <DataTable
            data={filteredMeasurements}
            columns={columns}
            searchPlaceholder="Buscar por empresa, sector, trabajador o puesto..."
          />
        )}

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar medición de ruido?"
          message="Esta acción eliminará la medición del registro permanentemente."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}