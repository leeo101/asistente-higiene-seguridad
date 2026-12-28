import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HardHat, Plus, Search, Building, Calendar, Users, FileText,
  Trash2, CheckCircle2, Clock, AlertCircle, MapPin,
  FileSpreadsheet, Eye, X, Printer,
  ZoomIn, ZoomOut, RotateCcw, Edit3, ClipboardList
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import { ConstructionProgramData } from '../data/constructionSafetyData';
import { printElementAsDocument } from '../utils/pdfHelper';
import ConstructionSafetyProgramPdf from '../components/ConstructionSafetyProgramPdf';
import toast from 'react-hot-toast';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  evaluateConstructionProgramCompliance,
  filterConstructionProgramsByCompany,
  buildConstructionCapaPayload,
} from '../utils/constructionProgramHelpers';

export default function ConstructionSafetyProgram(): React.ReactElement | null {
  useDocumentTitle('Programas de Seguridad para Construcción');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [programs, setPrograms] = useState<ConstructionProgramData[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewProgram, setViewProgram] = useState<ConstructionProgramData | null>(null);
  const [previewProgram, setPreviewProgram] = useState<ConstructionProgramData | null>(null);
  const [previewZoom, setPreviewZoom] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 0.45 : 1));
  const [directPrintProgram, setDirectPrintProgram] = useState<ConstructionProgramData | null>(null);

  const handleDirectPrint = (prog: ConstructionProgramData) => {
    setDirectPrintProgram(prog);
    setTimeout(() => {
      printElementAsDocument('pdf-construction-program-direct', `Programa_Seguridad_${prog.contractorName || 'Obra'}`);
    }, 200);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadPrograms = () => {
      setPrograms(safeGetLocalStorage<ConstructionProgramData[]>('construction_safety_programs_db', []));
    };
    loadPrograms();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'construction_safety_programs_db') loadPrograms();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const companyPrograms = useMemo(
    () => filterConstructionProgramsByCompany(programs, activeCompany),
    [programs, activeCompany]
  );

  // Métricas para las 4 KPI cards (filtradas por empresa activa)
  const metrics = useMemo(() => {
    const total = companyPrograms.length;
    const approved = companyPrograms.filter(p => p.status === 'approved_by_art').length;
    const submitted = companyPrograms.filter(p => p.status === 'submitted_to_art').length;
    const draft = companyPrograms.filter(p => p.status === 'draft').length;

    return { total, approved, submitted, draft };
  }, [companyPrograms]);

  const filteredPrograms = useMemo(() => {
    return companyPrograms.filter(p => {
      if (filterStatus !== 'all' && p.status !== filterStatus) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          p.programNumber.toLowerCase().includes(q) ||
          p.contractorName.toLowerCase().includes(q) ||
          p.siteAddress.toLowerCase().includes(q) ||
          p.comitenteName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companyPrograms, filterStatus, searchTerm]);

  const handleStatusChange = (id: string, nextStatus: ConstructionProgramData['status']) => {
    const updated = programs.map(p => (p.id === id ? { ...p, status: nextStatus } : p));
    setPrograms(updated);
    localStorage.setItem('construction_safety_programs_db', JSON.stringify(updated));
    syncCollection('construction_safety_programs_db', updated);
    toast.success(
      nextStatus === 'approved_by_art'
        ? 'Programa marcado como Aprobado por ART'
        : nextStatus === 'submitted_to_art'
        ? 'Programa marcado como Presentado ante ART'
        : 'Programa pasado a Borrador'
    );
  };

  const handleCreateCapa = (prog: ConstructionProgramData) => {
    const payload = buildConstructionCapaPayload(prog);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada para ${prog.programNumber}`);
  };

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = programs.filter(p => p.id !== deleteId);
    setPrograms(updated);
    localStorage.setItem('construction_safety_programs_db', JSON.stringify(updated));
    syncCollection('construction_safety_programs_db', updated);
    setDeleteId(null);
    toast.success('Programa de seguridad eliminado');
  };

  // Exportar CSV (filtrado por empresa activa y con fecha local)
  const exportToCsv = () => {
    if (companyPrograms.length === 0) {
      toast.error('No hay programas de seguridad para exportar.');
      return;
    }
    const headers = [
      'Nro Programa',
      'Contratista',
      'CUIT Contratista',
      'ART',
      'Comitente',
      'Direccion Obra',
      'Ciudad',
      'Provincia',
      'Tipo de Obra',
      'Superficie (m2)',
      'Personal Pico',
      'Fecha Inicio',
      'Duracion (Meses)',
      'Profesional HyS',
      'Matricula HyS',
      'Clinica ART',
      'Estado',
      'Fecha Confeccion'
    ];

    const rows = companyPrograms.map(p => [
      `"${p.programNumber}"`,
      `"${p.contractorName}"`,
      `"${p.contractorCuit}"`,
      `"${p.artName || ''}"`,
      `"${p.comitenteName}"`,
      `"${p.siteAddress}"`,
      `"${p.city}"`,
      `"${p.province}"`,
      `"${p.workType}"`,
      p.siteSurfaceM2,
      p.estimatedWorkers,
      `"${p.startDate}"`,
      p.estimatedDurationMonths,
      `"${p.hygieneService.professionalName}"`,
      `"${p.hygieneService.enrollmentNumber}"`,
      `"${p.hygieneService.emergencyClinic}"`,
      `"${p.status}"`,
      `"${p.createdAt}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Programas_Seguridad_Obra_${getLocalTodayIso()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('CSV de Programas de Seguridad exportado con éxito');
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title="Programas de Seguridad para Construcción"
          subtitle="Confección y presentación formal ante la ART conforme a Dec. 911/96 y Res. SRT 51/97, 35/98 y 319/99."
          onBack={() => navigate('/')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportToCsv}
                title="Exportar listado de programas de seguridad a CSV"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] transition-colors"
              >
                <FileSpreadsheet size={15} className="text-[var(--color-text-muted)]" />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => navigate('/construction-safety-program/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus size={15} />
                Nuevo Programa
              </button>
            </div>
          }
        />

        {/* 4 Tarjetas KPI interactivas */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'all'
                ? 'border-[#F59E0B]'
                : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Total Programas</p>
              <p className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1">{metrics.total}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Planes de obra</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/25 flex items-center justify-center text-[#F59E0B] shrink-0">
              <HardHat size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'approved_by_art' ? 'all' : 'approved_by_art')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'approved_by_art'
                ? 'border-[#16A34A]'
                : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Aprobados ART</p>
              <p className="text-2xl font-bold font-mono text-[#16A34A] mt-1">{metrics.approved}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Validados oficialmente</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 flex items-center justify-center text-[#16A34A] shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'submitted_to_art' ? 'all' : 'submitted_to_art')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'submitted_to_art'
                ? 'border-[#0284C7]'
                : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Presentados</p>
              <p className="text-2xl font-bold font-mono text-[#0284C7] mt-1">{metrics.submitted}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">En revisión ART</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#0284C7]/10 border border-[#0284C7]/25 flex items-center justify-center text-[#0284C7] shrink-0">
              <Clock size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'draft' ? 'all' : 'draft')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'draft'
                ? 'border-[#D97706]'
                : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Borradores</p>
              <p className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1">{metrics.draft}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">En confección</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
              <AlertCircle size={20} />
            </div>
          </button>
        </div>

        {/* Barra de Búsqueda y Filtros */}
        <div className="bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 md:max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por N°, constructor, obra o comitente..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: 'all', label: `Todos (${metrics.total})` },
              { id: 'approved_by_art', label: `Aprobados (${metrics.approved})` },
              { id: 'submitted_to_art', label: `Presentados (${metrics.submitted})` },
              { id: 'draft', label: `Borradores (${metrics.draft})` },
            ].map(tab => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors border ${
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

        {/* Listado de Programas */}
        {filteredPrograms.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)]">
            <EmptyStateIllustrated
              title="No hay programas de seguridad de obra registrados"
              description="Inicia el asistente para confeccionar el Programa de Seguridad reglamentario con matriz de riesgos por etapas constructivas y horas profesionales de HyS."
              actionLabel="Confeccionar Programa"
              onAction={() => navigate('/construction-safety-program/new')}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPrograms.map(prog => {
              const compliance = evaluateConstructionProgramCompliance(prog);
              const leftBorderClass = compliance.hoursDeficit
                ? 'border-l-[#DC2626]'
                : prog.status === 'approved_by_art'
                ? 'border-l-[#16A34A]'
                : prog.status === 'submitted_to_art'
                ? 'border-l-[#0284C7]'
                : 'border-l-[#D97706]';

              return (
                <div
                  key={prog.id}
                  className={`bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] border-l-4 ${leftBorderClass} p-4 flex flex-col justify-between hover:border-[var(--color-text-muted)] transition-colors`}
                >
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="p-2 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] shrink-0">
                          <HardHat size={18} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-mono font-bold text-[var(--color-text)] text-xs truncate">
                            {prog.programNumber}
                          </h3>
                          <p className="text-xs font-semibold text-[var(--color-text-muted)] truncate">
                            {prog.contractorName}
                          </p>
                        </div>
                      </div>
                      <select
                        value={prog.status}
                        onChange={e => handleStatusChange(prog.id, e.target.value as ConstructionProgramData['status'])}
                        aria-label="Estado ART"
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider cursor-pointer border outline-none shrink-0 ${
                          prog.status === 'approved_by_art'
                            ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                            : prog.status === 'submitted_to_art'
                            ? 'bg-[#0284C7]/10 text-[#0284C7] border-[#0284C7]/30'
                            : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                        }`}
                      >
                        <option value="draft">Borrador</option>
                        <option value="submitted_to_art">Presentado</option>
                        <option value="approved_by_art">Aprobado ART</option>
                      </select>
                    </div>

                    <div className="space-y-1.5 text-xs text-[var(--color-text-muted)] bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)]">
                      <div className="flex items-center gap-2">
                        <MapPin size={13} className="shrink-0" />
                        <span className="truncate text-[var(--color-text)] font-medium">{prog.siteAddress}{prog.city ? ` (${prog.city})` : ''}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building size={13} className="shrink-0" />
                        <span className="truncate">Comitente: <strong className="text-[var(--color-text)]">{prog.comitenteName || '—'}</strong></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar size={13} className="shrink-0" />
                        <span className="font-mono">Inicio: {prog.startDate} · {prog.estimatedDurationMonths} meses</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users size={13} className="shrink-0" />
                        <span className="font-mono">{prog.estimatedWorkers} operarios · {prog.siteSurfaceM2} m²</span>
                      </div>
                    </div>

                    {compliance.hoursDeficit && (
                      <div className="mt-2.5 text-[11px] font-semibold text-[#DC2626] bg-[#DC2626]/10 px-2.5 py-1.5 rounded-md border border-[#DC2626]/30 font-mono">
                        Hs HyS: {compliance.assignedHours}h/sem (Mín. Res. 231/96: {compliance.minRequiredHours}h)
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                      <span>Etapas constructivas activas</span>
                      <span className="font-mono font-bold text-[var(--color-text)]">
                        {prog.stages.filter(s => s.included).length} / {prog.stages.length}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewProgram(prog)}
                        title="Vista Previa A4 Realista"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors"
                      >
                        <Eye size={13} className="text-[#F59E0B]" />
                        Previa A4
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDirectPrint(prog)}
                        title="Imprimir Programa Oficial a PDF"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[var(--color-background)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors"
                      >
                        <Printer size={13} className="text-[var(--color-text-muted)]" />
                        PDF
                      </button>

                      {compliance.needsCapa && (
                        <button
                          type="button"
                          onClick={() => handleCreateCapa(prog)}
                          title="Generar Acción Correctiva (CAPA)"
                          className="px-2 py-1.5 rounded-md bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 hover:bg-[#DC2626]/20 text-[10px] font-bold inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                          <ClipboardList size={12} /> CAPA
                        </button>
                      )}
                    </div>

                    <TableActions
                      actions={[
                        {
                          id: 'detail',
                          label: 'Ver resumen de datos',
                          icon: <FileText size={14} />,
                          onClick: () => setViewProgram(prog),
                        },
                        {
                          id: 'edit',
                          label: 'Editar programa',
                          icon: <Edit3 size={14} />,
                          onClick: () => navigate('/construction-safety-program/new', { state: { editData: prog } }),
                        },
                        {
                          id: 'delete',
                          label: 'Eliminar programa',
                          icon: <Trash2 size={14} />,
                          onClick: () => setDeleteId(prog.id),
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

        {/* MODAL VER DETALLE COMPLETO DEL PROGRAMA */}
        {viewProgram && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] rounded-xl max-w-2xl w-full shadow-2xl border border-[var(--color-border)] max-h-[90dvh] flex flex-col overflow-hidden">
              <div className="px-6 py-4 bg-[var(--color-background)] border-b border-[var(--color-border)] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <HardHat size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold font-mono text-[var(--color-text)] text-sm">
                      {viewProgram.programNumber}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)]">{viewProgram.contractorName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewProgram(null)}
                  className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 text-xs text-[var(--color-text)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3.5 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)]">
                  <div><span className="text-[var(--color-text-muted)]">Contratista:</span> <strong>{viewProgram.contractorName}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">CUIT:</span> <strong className="font-mono">{viewProgram.contractorCuit || '—'}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">ART:</span> <strong>{viewProgram.artName || 'A designar'}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Comitente:</span> <strong>{viewProgram.comitenteName || '—'}</strong></div>
                  <div className="sm:col-span-2"><span className="text-[var(--color-text-muted)]">Ubicación:</span> <strong>{viewProgram.siteAddress}{viewProgram.city ? `, ${viewProgram.city}` : ''}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Tipo de Obra:</span> <strong className="uppercase">{viewProgram.workType.replace('_', ' ')}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Superficie:</span> <strong className="font-mono">{viewProgram.siteSurfaceM2} m²</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Personal Pico:</span> <strong className="font-mono">{viewProgram.estimatedWorkers} operarios</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Inicio / Plazo:</span> <strong className="font-mono">{viewProgram.startDate} ({viewProgram.estimatedDurationMonths} meses)</strong></div>
                </div>

                <div className="p-3.5 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] space-y-1.5">
                  <h4 className="font-bold text-[#F59E0B] uppercase tracking-wider text-[11px] mb-1">Servicio de Higiene y Seguridad</h4>
                  <div><span className="text-[var(--color-text-muted)]">Profesional:</span> <strong>{viewProgram.hygieneService.professionalName}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Matrícula:</span> <strong className="font-mono">{viewProgram.hygieneService.enrollmentNumber || '—'}</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Horas Asignadas:</span> <strong className="font-mono">{viewProgram.hygieneService.weeklyVisitHours} hs/semana</strong></div>
                  <div><span className="text-[var(--color-text-muted)]">Clínica ART:</span> <strong>{viewProgram.hygieneService.emergencyClinic || '—'} ({viewProgram.hygieneService.emergencyPhone})</strong></div>
                </div>

                <div>
                  <h4 className="font-bold text-[var(--color-text)] uppercase tracking-wider text-[11px] mb-2">
                    Etapas Constructivas Incluidas (<span className="font-mono">{viewProgram.stages.filter(s => s.included).length}</span>)
                  </h4>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {viewProgram.stages.filter(s => s.included).map((st, idx) => (
                      <div key={idx} className="p-2.5 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)]">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-[var(--color-text)] text-xs">{st.name}</span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">{st.applicableStandards}</span>
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)]"><strong className="text-[#DC2626]">Riesgos:</strong> {st.risks.join(', ')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 py-3.5 bg-[var(--color-background)] border-t border-[var(--color-border)] flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewProgram(null)}
                  className="px-3.5 py-2 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold hover:border-[var(--color-text-muted)] transition-colors"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewProgram(viewProgram);
                    setViewProgram(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold hover:border-[#F59E0B] transition-colors"
                >
                  <Eye size={14} className="text-[#F59E0B]" />
                  Previa A4
                </button>
                <button
                  type="button"
                  onClick={() => handleDirectPrint(viewProgram)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors"
                >
                  <Printer size={14} />
                  Imprimir PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Previsualización A4 Realista */}
        {previewProgram && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
            <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#11151B] border border-[#262C36] rounded-xl shadow-2xl overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#262C36] bg-[#0B0D10] select-none">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[#F59E0B]/15 text-[#F59E0B] rounded-lg border border-[#F59E0B]/30 shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-white leading-tight truncate">
                      Vista Previa A4 · Programa de Seguridad de Obra
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate font-mono">
                      {previewProgram.programNumber} · {previewProgram.contractorName || 'Constructora'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                  <div className="flex items-center gap-1 bg-[#161B22] border border-[#262C36] rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.max(0.35, z - 0.1))}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-[#262C36] transition-colors"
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
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-[#262C36] transition-colors"
                      title="Aumentar Zoom"
                    >
                      <ZoomIn size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1)}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-[#262C36] transition-colors"
                      title="Restablecer Zoom"
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => printElementAsDocument('pdf-construction-program-list-preview', `Programa_Seguridad_${previewProgram.contractorName || 'Obra'}`)}
                      className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Printer size={14} /> <span className="hidden sm:inline">Imprimir / </span>Guardar PDF
                    </button>
                    <button
                      onClick={() => setPreviewProgram(null)}
                      className="p-2 text-slate-400 hover:text-white hover:bg-[#262C36] rounded-lg transition-colors"
                      title="Cerrar vista previa"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center items-start">
                <div
                  style={{
                    zoom: previewZoom,
                    transformOrigin: 'top center'
                  }}
                  className="w-full max-w-[210mm] bg-white rounded shadow-2xl overflow-hidden border border-slate-300"
                >
                  <ConstructionSafetyProgramPdf
                    data={previewProgram}
                    customId="pdf-construction-program-list-preview"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-6 py-3 border-t border-[#262C36] bg-[#0B0D10] flex items-center justify-between text-xs text-slate-400">
                <span className="truncate">Normativa Oficial SRT · Dec. 911/96, Res. 51/97, Res. 35/98 & Res. 319/99</span>
                <button
                  onClick={() => setPreviewProgram(null)}
                  className="px-3 py-1.5 text-slate-300 hover:text-white hover:bg-[#262C36] rounded-lg transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contenedor Offscreen para Impresión Directa */}
        {directPrintProgram && (
          <div className="ats-pdf-offscreen">
            <ConstructionSafetyProgramPdf
              data={directPrintProgram}
              customId="pdf-construction-program-direct"
            />
          </div>
        )}

        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Programa de Seguridad"
          message="¿Estás seguro de que deseas eliminar este programa de seguridad de obra? Esta acción no se puede deshacer."
          confirmText="Eliminar"
          cancelText="Cancelar"
          onConfirm={handleDelete}
          onClose={() => setDeleteId(null)}
        />
      </div>
    </AnimatedPage>
  );
}
