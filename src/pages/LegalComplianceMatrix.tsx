import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, Trash2, AlertTriangle, CheckCircle2,
  Clock, FileSpreadsheet, X, Printer, Ban, Edit3,
  AlertOctagon, ClipboardList
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import toast from 'react-hot-toast';
import {
  LegalRequirement,
  ComplianceStatus,
  LegalRequirementCategory,
  CATEGORY_LABELS,
  DEFAULT_LEGAL_REQUIREMENTS
} from '../data/legalMatrixData';
import { generateLegalCompliancePdf } from '../utils/legalMatrixPdfGenerator';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import {
  evaluateDeadlineStatus,
  computeLegalMatrixMetrics,
  buildLegalMatrixCsv,
  buildLegalCapaPayload,
} from '../utils/legalMatrixHelpers';
import SignatureCanvas from '../components/SignatureCanvas';

const INITIAL_NEW_REQ_FORM: Partial<LegalRequirement> = {
  category: 'instalaciones_edilicia',
  normative: '',
  articles: '',
  jurisdiction: 'nacional',
  title: '',
  obligationDescription: '',
  requiredEvidence: '',
  periodicity: 'anual',
  status: 'conforme',
  evidenceNotes: '',
  actionPlan: '',
  deadlineDate: '',
  responsiblePerson: ''
};

export default function LegalComplianceMatrix(): React.ReactElement | null {
  useDocumentTitle('Matriz de Cumplimiento Legal');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { countryNorms, adaptText } = useLanguage();
  const { syncCollection, syncPulse } = useSync();

  const [requirements, setRequirements] = useState<LegalRequirement[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingReq, setEditingReq] = useState<LegalRequirement | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [newReqForm, setNewReqForm] = useState<Partial<LegalRequirement>>(INITIAL_NEW_REQ_FORM);

  const [showPdfModal, setShowPdfModal] = useState(false);
  const [auditorSignature, setAuditorSignature] = useState<string | null>(null);
  const [representativeSignature, setRepresentativeSignature] = useState<string | null>(null);
  const [pdfForm, setPdfForm] = useState(() => {
    const pro = getSavedProfessionalData();
    return {
      auditorTitle: pro.profession || 'RESPONSABLE HIGIENE Y SEGURIDAD',
      auditorName: pro.name || 'Lic. / Especialista en Higiene y Seguridad',
      auditorLicense: pro.license || 'Matrícula Vigente',
      establishmentName: 'Planta Principal - Sector Operativo'
    };
  });

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const storageKey = useMemo(() => {
    return activeCompany ? `legal_matrix_db_${activeCompany.id}` : 'legal_matrix_db_default';
  }, [activeCompany]);

  useEffect(() => {
    if (activeCompany?.name) {
      setPdfForm((prev) => ({
        ...prev,
        establishmentName: activeCompany.address
          ? `${activeCompany.name} — ${activeCompany.address}`
          : activeCompany.name,
      }));
    }
  }, [activeCompany]);

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadFromStorage = () => {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = safeJsonParse<LegalRequirement[]>(raw, DEFAULT_LEGAL_REQUIREMENTS);
        setRequirements(Array.isArray(parsed) ? parsed : DEFAULT_LEGAL_REQUIREMENTS);
      } else {
        setRequirements(DEFAULT_LEGAL_REQUIREMENTS);
        localStorage.setItem(storageKey, JSON.stringify(DEFAULT_LEGAL_REQUIREMENTS));
      }
    };

    loadFromStorage();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === storageKey) loadFromStorage();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [storageKey, syncPulse]);

  const saveRequirements = (data: LegalRequirement[]) => {
    setRequirements(data);
    localStorage.setItem(storageKey, JSON.stringify(data));
    syncCollection(storageKey, data);
  };

  const metrics = useMemo(() => computeLegalMatrixMetrics(requirements), [requirements]);

  const filteredRequirements = useMemo(() => {
    return requirements.filter(req => {
      if (selectedCategory !== 'all' && req.category !== selectedCategory) return false;
      if (selectedStatus === 'vencidos') {
        if (evaluateDeadlineStatus(req.deadlineDate, req.status).status !== 'overdue') return false;
      } else if (selectedStatus !== 'all' && req.status !== selectedStatus) {
        return false;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          req.title.toLowerCase().includes(q) ||
          req.normative.toLowerCase().includes(q) ||
          req.articles.toLowerCase().includes(q) ||
          req.obligationDescription.toLowerCase().includes(q) ||
          (req.evidenceNotes && req.evidenceNotes.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [requirements, selectedCategory, selectedStatus, searchTerm]);

  const handleQuickStatusChange = (reqId: string, nextStatus: ComplianceStatus) => {
    const updated = requirements.map(r => (r.id === reqId ? { ...r, status: nextStatus } : r));
    saveRequirements(updated);
    toast.success(`Estado actualizado a: ${nextStatus.replace('_', ' ').toUpperCase()}`, {
      id: 'quick-status'
    });
  };

  const handleOpenEdit = (req: LegalRequirement) => {
    setEditingReq({ ...req });
    setShowEditModal(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReq) return;

    const updated = requirements.map(r => (r.id === editingReq.id ? editingReq : r));
    saveRequirements(updated);
    toast.success('Requisito legal actualizado');
    setShowEditModal(false);
  };

  const handleSaveNewReq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReqForm.title || !newReqForm.normative) {
      toast.error('Complete el título y la norma de referencia');
      return;
    }

    const catKey = (newReqForm.category || 'instalaciones_edilicia') as LegalRequirementCategory;
    const catLabel = CATEGORY_LABELS[catKey]?.label || 'General';

    const newReq: LegalRequirement = {
      ...newReqForm,
      id: `req-custom-${Date.now()}`,
      category: catKey,
      categoryLabel: catLabel,
      articles: newReqForm.articles || 'Art. General',
      jurisdiction: newReqForm.jurisdiction || 'nacional',
      title: newReqForm.title,
      obligationDescription: newReqForm.obligationDescription || '',
      requiredEvidence: newReqForm.requiredEvidence || '',
      periodicity: newReqForm.periodicity || 'anual',
      status: newReqForm.status || 'conforme',
      custom: true
    } as LegalRequirement;

    saveRequirements([newReq, ...requirements]);
    toast.success('Requisito legal incorporado a la matriz');
    setNewReqForm(INITIAL_NEW_REQ_FORM);
    setShowNewModal(false);
  };

  const handleCreateCapa = (items: LegalRequirement[]) => {
    if (items.length === 0) {
      toast('No hay requisitos no conformes para generar CAPA');
      return;
    }
    const payload = buildLegalCapaPayload(items, activeCompany?.name);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(
      items.length === 1
        ? 'Acción Correctiva (CAPA) generada para este requisito'
        : `Acción Correctiva (CAPA) generada para ${items.length} incumplimiento(s)`
    );
  };

  const confirmDelete = () => {
    if (!deleteTargetId) return;
    saveRequirements(requirements.filter(r => r.id !== deleteTargetId));
    toast.success('Requisito eliminado de la matriz');
    setDeleteTargetId(null);
  };

  const handleDownloadPdf = () => {
    const adaptedReqs = requirements.map((r) => ({
      ...r,
      normative: adaptText(r.normative),
      obligationDescription: adaptText(r.obligationDescription),
      requiredEvidence: adaptText(r.requiredEvidence),
      evidenceNotes: r.evidenceNotes ? adaptText(r.evidenceNotes) : r.evidenceNotes
    }));
    generateLegalCompliancePdf({
      companyName: activeCompany?.name || 'Establecimiento Industrial',
      companyCuit: activeCompany?.cuit || '30-XXXXXXXX-X',
      establishmentName: pdfForm.establishmentName,
      auditorTitle: pdfForm.auditorTitle,
      auditorName: pdfForm.auditorName,
      auditorLicense: pdfForm.auditorLicense,
      auditorSignature: auditorSignature || undefined,
      representativeSignature: representativeSignature || undefined,
      auditDate: getLocalTodayIso(),
      requirements: adaptedReqs
    });
    toast.success('Informe Oficial de Conformidad Legal generado en PDF');
    setShowPdfModal(false);
  };

  const handleExportCsv = () => {
    const csvContent = buildLegalMatrixCsv(requirements);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Matriz_Cumplimiento_Legal_${getLocalTodayIso()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Matriz exportada a archivo CSV');
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col">
        <ModuleHeader
          title="Matriz de Cumplimiento Legal"
          subtitle={`Evaluación Periódica de Conformidad Legal — ISO 45001:2018 (Cláusula 9.1.2) & ${countryNorms.general} (${countryNorms.decree})`}
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Matriz Legal' },
          ]}
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
              <button
                onClick={() => setShowPdfModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#11151B] hover:bg-[#1E242E] text-white border border-[#2A313D] transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Informe PDF
              </button>
              <button
                onClick={() => setShowNewModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nuevo Requisito
              </button>
            </div>
          }
        />

        <div className="space-y-5">
          {/* Score Global de Conformidad */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
              <div className="flex items-center gap-5">
                <div
                  className={`w-24 h-24 rounded-lg flex flex-col items-center justify-center border-2 shrink-0 ${
                    metrics.isHighRisk
                      ? 'border-[#DC2626] bg-[#DC2626]/10 text-[#DC2626]'
                      : metrics.isModerateRisk
                      ? 'border-[#D97706] bg-[#D97706]/10 text-[#D97706]'
                      : 'border-[#16A34A] bg-[#16A34A]/10 text-[#16A34A]'
                  }`}
                >
                  <span className="text-3xl font-bold font-mono tracking-tight">{metrics.complianceRate}%</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Conforme</span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                      Índice Global de Cumplimiento Legal
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                        metrics.isHighRisk
                          ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                          : metrics.isModerateRisk
                          ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                          : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                      }`}
                    >
                      {metrics.isHighRisk ? 'Riesgo Legal Crítico' : metrics.isModerateRisk ? 'Riesgo Medio' : 'Conformidad Satisfactoria'}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--color-text-muted)] max-w-xl m-0">
                    Evaluación sistemática de obligaciones legales según {countryNorms.general}, {countryNorms.decree}, resoluciones de {countryNorms.authority} y Cláusula 9.1.2 de ISO 45001:2018.
                  </p>

                  <div className="flex items-center gap-3 flex-wrap pt-1 text-xs font-mono font-semibold">
                    <button
                      type="button"
                      onClick={() => setSelectedStatus(selectedStatus === 'conforme' ? 'all' : 'conforme')}
                      className="text-[#16A34A] inline-flex items-center gap-1 bg-transparent border-none p-0 cursor-pointer hover:underline"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> {metrics.conformes} Conformes
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStatus(selectedStatus === 'en_proceso' ? 'all' : 'en_proceso')}
                      className="text-[#D97706] inline-flex items-center gap-1 bg-transparent border-none p-0 cursor-pointer hover:underline"
                    >
                      <Clock className="w-3.5 h-3.5" /> {metrics.enProceso} En Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStatus(selectedStatus === 'no_conforme' ? 'all' : 'no_conforme')}
                      className="text-[#DC2626] inline-flex items-center gap-1 bg-transparent border-none p-0 cursor-pointer hover:underline"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" /> {metrics.noConformes} No Conformes
                    </button>
                    {metrics.overdueCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedStatus('vencidos')}
                        className="text-[#DC2626] bg-[#DC2626]/10 border border-[#DC2626]/30 px-2 py-0.5 rounded inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                      >
                        <AlertOctagon className="w-3 h-3" /> {metrics.overdueCount} Plazo(s) Vencido(s)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedStatus(selectedStatus === 'no_aplica' ? 'all' : 'no_aplica')}
                      className="text-[var(--color-text-muted)] inline-flex items-center gap-1 bg-transparent border-none p-0 cursor-pointer hover:underline"
                    >
                      <Ban className="w-3.5 h-3.5" /> {metrics.noAplica} N/A
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {metrics.noConformes > 0 && (
                  <button
                    onClick={() => handleCreateCapa(requirements.filter((r) => r.status === 'no_conforme'))}
                    className="px-3.5 py-2 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs inline-flex items-center gap-1.5 border-none transition-colors cursor-pointer"
                  >
                    <ClipboardList className="w-4 h-4" />
                    Generar CAPA ({metrics.noConformes})
                  </button>
                )}
                <button
                  onClick={() => setShowPdfModal(true)}
                  className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs inline-flex items-center gap-1.5 border-none transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Dictamen de Auditoría
                </button>
              </div>
            </div>
          </div>

          {/* Barra de Filtros y Búsqueda */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar por norma, ley, artículo o requisito..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-9 pl-9 pr-3 text-xs rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="h-9 px-3 text-xs rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-medium focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="all">Todas las Categorías</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-9 px-3 text-xs rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-medium focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="all">Todos los Estados</option>
                <option value="conforme">Conformes (Cumple)</option>
                <option value="en_proceso">En Proceso (Con Plan)</option>
                <option value="no_conforme">No Conformes (Desvío)</option>
                <option value="vencidos">Plazos Vencidos ({metrics.overdueCount})</option>
                <option value="no_aplica">No Aplica</option>
              </select>

              {(searchTerm || selectedCategory !== 'all' || selectedStatus !== 'all') && (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedCategory('all');
                    setSelectedStatus('all');
                  }}
                  className="h-9 px-3 text-xs rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {/* Lista de Requisitos Legales */}
          {filteredRequirements.length === 0 ? (
            <EmptyStateIllustrated
              title="No se encontraron requisitos legales"
              description="No hay requisitos que coincidan con los filtros seleccionados o la búsqueda."
              actionLabel="Ver Todos los Requisitos"
              onAction={() => {
                setSearchTerm('');
                setSelectedCategory('all');
                setSelectedStatus('all');
              }}
            />
          ) : (
            <div className="space-y-3">
              {filteredRequirements.map((req) => {
                const isConforme = req.status === 'conforme';
                const isNoConforme = req.status === 'no_conforme';
                const isEnProceso = req.status === 'en_proceso';
                const isNoAplica = req.status === 'no_aplica';
                const deadlineEval = evaluateDeadlineStatus(req.deadlineDate, req.status);

                const borderAccent = isNoConforme
                  ? '#DC2626'
                  : isEnProceso
                  ? '#D97706'
                  : isConforme
                  ? '#16A34A'
                  : '#64748B';

                return (
                  <div
                    key={req.id}
                    className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 transition-colors"
                    style={{ borderLeft: `3px solid ${borderAccent}` }}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      {/* Información Principal */}
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                            {req.categoryLabel}
                          </span>
                          <span className="font-mono font-bold text-xs text-[#D97706] dark:text-[#F59E0B]">
                            {adaptText(req.normative)}
                          </span>
                          <span className="text-xs font-mono text-[var(--color-text-muted)]">
                            ({adaptText(req.articles)})
                          </span>
                          <span className="text-[10px] font-mono uppercase text-[var(--color-text-muted)]">
                            · {req.periodicity}
                          </span>
                          {deadlineEval.status === 'overdue' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 inline-flex items-center gap-1">
                              <AlertOctagon className="w-3 h-3" /> Plazo vencido ({Math.abs(deadlineEval.diffDays || 0)}d)
                            </span>
                          )}
                          {deadlineEval.status === 'due_soon' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Vence en {deadlineEval.diffDays}d
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-[var(--color-text)] m-0">
                          {adaptText(req.title)}
                        </h4>

                        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed m-0">
                          {adaptText(req.obligationDescription)}
                        </p>

                        {/* Evidencia y Notas cargadas */}
                        <div className="pt-1.5 text-xs space-y-1.5">
                          <div className="flex items-start gap-1.5 text-[var(--color-text-muted)]">
                            <span className="font-semibold text-[var(--color-text)] shrink-0">Prueba Exigida:</span>
                            <span className="italic">{adaptText(req.requiredEvidence)}</span>
                          </div>

                          {req.evidenceNotes && (
                            <div className="flex items-start gap-1.5 text-[#16A34A] bg-[#16A34A]/10 p-2 rounded-md border border-[#16A34A]/25">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <div>
                                <span className="font-bold">Evidencia:</span>{' '}
                                <span className="text-[var(--color-text)]">{adaptText(req.evidenceNotes)}</span>
                              </div>
                            </div>
                          )}

                          {(isNoConforme || isEnProceso) && req.actionPlan && (
                            <div className="flex items-start gap-1.5 text-[#D97706] bg-[#D97706]/10 p-2 rounded-md border border-[#D97706]/25">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <div>
                                <span className="font-bold">Plan de Adecuación:</span>{' '}
                                <span className="text-[var(--color-text)]">{req.actionPlan}</span>
                                {req.deadlineDate && <span className="ml-2 font-mono font-bold">(Plazo: {req.deadlineDate})</span>}
                                {req.responsiblePerson && <span className="ml-2 text-[var(--color-text-muted)]">· Resp: {req.responsiblePerson}</span>}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Selectores de Estado y Acciones */}
                      <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--color-border)]">
                        <div className="flex items-center gap-1 p-1 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md">
                          <button
                            type="button"
                            onClick={() => handleQuickStatusChange(req.id, 'conforme')}
                            title="Marcar Conforme"
                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors border-none cursor-pointer ${
                              isConforme
                                ? 'bg-[#16A34A] text-white'
                                : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                            }`}
                          >
                            Cumple
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickStatusChange(req.id, 'en_proceso')}
                            title="Marcar En Plan de Adecuación"
                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors border-none cursor-pointer ${
                              isEnProceso
                                ? 'bg-[#D97706] text-white'
                                : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                            }`}
                          >
                            En Plan
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickStatusChange(req.id, 'no_conforme')}
                            title="Marcar No Conforme"
                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors border-none cursor-pointer ${
                              isNoConforme
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                            }`}
                          >
                            No Cumple
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickStatusChange(req.id, 'no_aplica')}
                            title="Marcar No Aplica"
                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors border-none cursor-pointer ${
                              isNoAplica
                                ? 'bg-slate-600 text-white'
                                : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                            }`}
                          >
                            N/A
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            onClick={() => handleOpenEdit(req)}
                            className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Evidencia / Plan
                          </button>

                          {isNoConforme && (
                            <button
                              onClick={() => handleCreateCapa([req])}
                              title="Crear Acción Correctiva (CAPA) para este incumplimiento"
                              className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <ClipboardList className="w-3.5 h-3.5" />
                              CAPA
                            </button>
                          )}

                          {req.custom && (
                            <button
                              onClick={() => setDeleteTargetId(req.id)}
                              className="p-1.5 rounded-md bg-transparent border border-transparent hover:border-[#DC2626]/40 text-[var(--color-text-muted)] hover:text-[#DC2626] transition-colors cursor-pointer"
                              title="Eliminar requisito personalizado"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* MODAL: EDITAR EVIDENCIA Y PLAN DE ACCIÓN */}
        {showEditModal && editingReq && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] shadow-2xl max-w-xl w-full p-5 my-8 space-y-4 max-h-[90dvh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div>
                  <h3 className="font-bold text-base text-[var(--color-text)] m-0">
                    Evidencia y Plan de Acción
                  </h3>
                  <p className="text-[11px] font-mono text-[var(--color-text-muted)] mt-0.5 mb-0">
                    {editingReq.normative} — {editingReq.title}
                  </p>
                </div>
                <button onClick={() => setShowEditModal(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-3.5">
                <div>
                  <label className="font-semibold text-[var(--color-text)] block mb-1">
                    Estado de Conformidad
                  </label>
                  <select
                    value={editingReq.status}
                    onChange={(e) => setEditingReq({ ...editingReq, status: e.target.value as ComplianceStatus })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold focus:outline-none focus:border-[#F59E0B]"
                  >
                    <option value="conforme">CONFORME (Cumple con la exigencia legal)</option>
                    <option value="en_proceso">EN PROCESO (Plan de adecuación en ejecución)</option>
                    <option value="no_conforme">NO CONFORME (Incumplimiento / Falta documental)</option>
                    <option value="no_aplica">NO APLICA (Actividad o instalación no alcanzada)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-[var(--color-text)] block mb-1">
                    Evidencia Objetiva / Número de Protocolo / Documento de Respaldo
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ej: Protocolo Res. SRT 900/15 N° 451/26 con certificado de calibración vigente del telurímetro."
                    value={editingReq.evidenceNotes || ''}
                    onChange={(e) => setEditingReq({ ...editingReq, evidenceNotes: e.target.value })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                {editingReq.status !== 'conforme' && editingReq.status !== 'no_aplica' && (
                  <div className="bg-[#D97706]/10 p-3.5 rounded-lg border border-[#D97706]/30 space-y-3">
                    <span className="font-bold text-[#D97706] block">
                      Plan de Adecuación Correctivo (ISO 45001):
                    </span>

                    <div>
                      <label className="font-semibold text-[var(--color-text)] block mb-1">
                        Acción Correctiva Propuesta
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Ej: Gestionar presupuesto para instalación de sistema de detección y alarma contra incendios..."
                        value={editingReq.actionPlan || ''}
                        onChange={(e) => setEditingReq({ ...editingReq, actionPlan: e.target.value })}
                        className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-semibold text-[var(--color-text)] block mb-1">
                          Fecha Límite de Regularización
                        </label>
                        <input
                          type="date"
                          value={editingReq.deadlineDate || ''}
                          onChange={(e) => setEditingReq({ ...editingReq, deadlineDate: e.target.value })}
                          className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-[var(--color-text)] block mb-1">
                          Responsable de Ejecución
                        </label>
                        <input
                          type="text"
                          placeholder="Ej: Mantenimiento / RRHH"
                          value={editingReq.responsiblePerson || ''}
                          onChange={(e) => setEditingReq({ ...editingReq, responsiblePerson: e.target.value })}
                          className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold border-none cursor-pointer transition-colors"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ALTA DE REQUISITO LEGAL PERSONALIZADO */}
        {showNewModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] shadow-2xl max-w-xl w-full p-5 my-8 space-y-4 max-h-[90dvh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <h3 className="font-bold text-base text-[var(--color-text)] flex items-center gap-2 m-0">
                  <Plus className="w-4 h-4 text-[#F59E0B]" />
                  Agregar Requisito Legal a la Matriz
                </h3>
                <button onClick={() => setShowNewModal(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveNewReq} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">Categoría Temática</label>
                    <select
                      value={newReqForm.category}
                      onChange={(e) => setNewReqForm({ ...newReqForm, category: e.target.value as any })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">Jurisdicción</label>
                    <select
                      value={newReqForm.jurisdiction}
                      onChange={(e) => setNewReqForm({ ...newReqForm, jurisdiction: e.target.value as any })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    >
                      <option value="nacional">Nacional (Leyes, Decretos, Res. SRT)</option>
                      <option value="provincial">Provincial (OPDS, Ley 5920 CABA, etc.)</option>
                      <option value="municipal">Municipal / Ordenanza Local</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">Normativa (*)</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Ley 5920 CABA / Ordenanza N° 451"
                      value={newReqForm.normative}
                      onChange={(e) => setNewReqForm({ ...newReqForm, normative: e.target.value })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">Artículos</label>
                    <input
                      type="text"
                      placeholder="Ej: Arts. 4 a 9"
                      value={newReqForm.articles}
                      onChange={(e) => setNewReqForm({ ...newReqForm, articles: e.target.value })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-[var(--color-text)] block mb-1">Título del Requisito (*)</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Sistema de Autoprotección y Plan de Evacuación Obligatorio"
                    value={newReqForm.title}
                    onChange={(e) => setNewReqForm({ ...newReqForm, title: e.target.value })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[var(--color-text)] block mb-1">Descripción de la Obligación Legal</label>
                  <textarea
                    rows={2}
                    placeholder="Detalle exactamente qué exige la ley al empleador..."
                    value={newReqForm.obligationDescription}
                    onChange={(e) => setNewReqForm({ ...newReqForm, obligationDescription: e.target.value })}
                    className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">Prueba o Evidencia Exigida</label>
                    <input
                      type="text"
                      placeholder="Ej: Disposición de aprobación de Defensa Civil"
                      value={newReqForm.requiredEvidence}
                      onChange={(e) => setNewReqForm({ ...newReqForm, requiredEvidence: e.target.value })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">Frecuencia</label>
                    <select
                      value={newReqForm.periodicity}
                      onChange={(e) => setNewReqForm({ ...newReqForm, periodicity: e.target.value as any })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    >
                      <option value="anual">Anual</option>
                      <option value="semestral">Semestral</option>
                      <option value="mensual">Mensual</option>
                      <option value="por_evento">Por evento / Cada ingreso</option>
                      <option value="permanente">Permanente</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setShowNewModal(false)}
                    className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold border-none cursor-pointer transition-colors"
                  >
                    Guardar Requisito
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: DESCARGAR INFORME OFICIAL PDF */}
        {showPdfModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] shadow-2xl max-w-2xl w-full p-5 text-xs space-y-4 max-h-[90dvh] overflow-y-auto">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--color-border)]">
                <h3 className="font-bold text-sm text-[var(--color-text)] flex items-center gap-2 m-0">
                  <Printer className="w-4 h-4 text-[#F59E0B]" />
                  Emitir Dictamen Oficial de Auditoría Legal (PDF)
                </h3>
                <button onClick={() => setShowPdfModal(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">
                      Título / Rama Profesional
                    </label>
                    <input
                      type="text"
                      value={pdfForm.auditorTitle}
                      onChange={(e) => setPdfForm({ ...pdfForm, auditorTitle: e.target.value })}
                      placeholder="Ej: Lic. en Higiene y Seguridad"
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">
                      Auditor / Responsable HyS
                    </label>
                    <input
                      type="text"
                      value={pdfForm.auditorName}
                      onChange={(e) => setPdfForm({ ...pdfForm, auditorName: e.target.value })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">
                      Matrícula y Colegio Profesional
                    </label>
                    <input
                      type="text"
                      value={pdfForm.auditorLicense}
                      onChange={(e) => setPdfForm({ ...pdfForm, auditorLicense: e.target.value })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-[var(--color-text)] block mb-1">
                      Establecimiento / Planta Auditada
                    </label>
                    <input
                      type="text"
                      value={pdfForm.establishmentName}
                      onChange={(e) => setPdfForm({ ...pdfForm, establishmentName: e.target.value })}
                      className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--color-border)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                    <span className="font-semibold text-[var(--color-text)]">
                      Firmas del Dictamen (Digital o Convencional)
                    </span>
                    <span className="text-[10px] text-[var(--color-text-muted)]">
                      Opcional: Si no firma en pantalla, saldrán los recuadros para firma física
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-[var(--color-background)] p-2.5 rounded-lg border border-[var(--color-border)]">
                      <SignatureCanvas
                        label="Firma Auditor HyS"
                        initialImage={auditorSignature}
                        onSave={(sig) => setAuditorSignature(sig)}
                        height={110}
                      />
                    </div>
                    <div className="bg-[var(--color-background)] p-2.5 rounded-lg border border-[var(--color-border)]">
                      <SignatureCanvas
                        label="Firma Representante Legal"
                        initialImage={representativeSignature}
                        onSave={(sig) => setRepresentativeSignature(sig)}
                        height={110}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowPdfModal(false)}
                  className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold inline-flex items-center gap-1.5 border-none cursor-pointer transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  Descargar PDF Oficial
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={!!deleteTargetId}
          title="¿Eliminar requisito de la matriz?"
          message="Esta acción quitará el requisito de las evaluaciones futuras."
          onConfirm={confirmDelete}
          onClose={() => setDeleteTargetId(null)}
        />
      </div>
    </AnimatedPage>
  );
}
