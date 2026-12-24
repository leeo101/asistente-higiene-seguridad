import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Leaf, Plus, Search, FileText, Eye, Edit3, Trash2, ArrowLeft,
  AlertTriangle, Camera, CheckCircle2, XCircle, Droplets, Wind, Share2,
  Link as LinkIcon } from
'lucide-react';
import Breadcrumbs from '../components/Breadcrumbs';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import ShareModal from '../components/ShareModal';
import EnvironmentalIncidentPdf from '../components/EnvironmentalIncidentPdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import {
  filterEnvByCompany,
  formatLocalDateAr,
  buildEnvIncidentCapaPayload,
} from '../utils/environmentalHelpers';

const INCIDENT_TYPES = ['Derrame / Fuga', 'Emisión a la Atmósfera', 'Gestión Inadecuada de Residuos', 'Queja de la Comunidad', 'Ruido Ambiental', 'Incendio / Explosión', 'Otro'];
const SEVERITIES = [
  { label: 'Leve', color: 'text-[#16A34A]', bg: 'bg-[#16A34A]/10 border-[#16A34A]/30' },
  { label: 'Moderado', color: 'text-[#D97706]', bg: 'bg-[#D97706]/10 border-[#D97706]/30' },
  { label: 'Grave', color: 'text-[#DC2626]', bg: 'bg-[#DC2626]/10 border-[#DC2626]/30' },
  { label: 'Crítico', color: 'text-[#DC2626]', bg: 'bg-[#DC2626]/15 border-[#DC2626]/40' }
];

const STATUSES = ['Reportado', 'En Investigación', 'Cerrado'];

export default function EnvironmentalIncidents() {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [view, setView] = useState<'list' | 'form' | 'detail'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentIncident, setCurrentIncident] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [shareItem, setShareItem] = useState<any>(null);

  // Form states
  const [formData, setFormData] = useState<any>({
    date: getLocalTodayIso(),
    time: '',
    location: '',
    area: '',
    type: 'Derrame / Fuga',
    severity: 'Leve',
    agent: '',
    volume: '',
    description: '',
    immediateActions: '',
    affectedMedia: [],
    status: 'Reportado',
    photos: []
  });

  // File input ref
  const fileRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadData = () => {
      setIncidents(safeGetLocalStorage<any[]>('environmental_incidents_db', []));
    };
    loadData();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'environmental_incidents_db') loadData();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const saveIncidents = (data: any[]) => {
    localStorage.setItem('environmental_incidents_db', JSON.stringify(data));
    setIncidents(data);
    syncCollection('environmental_incidents_db', data);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setFormData((prev) => ({ ...prev, photos: [...(prev.photos || []), reader.result] }));
        }
      };
      reader.readAsDataURL(file);
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleRemovePhoto = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      photos: prev.photos.filter((_: any, i: number) => i !== index)
    }));
  };

  const handleMediaChange = (media: string) => {
    setFormData((prev) => {
      const list = prev.affectedMedia || [];
      if (list.includes(media)) return { ...prev, affectedMedia: list.filter((m: string) => m !== media) };
      return { ...prev, affectedMedia: [...list, media] };
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const companyMeta = {
      companyId: formData.companyId || activeCompany?.id,
      companyName: formData.companyName || activeCompany?.name || '',
    };

    let newIncidents = [...incidents];
    if (currentIncident && currentIncident.id) {
      newIncidents = newIncidents.map((inc) => inc.id === currentIncident.id ? { ...formData, ...companyMeta, id: currentIncident.id, updatedAt: new Date().toISOString() } : inc);
      toast.success('Incidente actualizado');
    } else {
      const newIncident = {
        ...formData,
        ...companyMeta,
        id: `E-INC-${Date.now().toString().slice(-6)}`,
        createdAt: new Date().toISOString(),
        capaId: null
      };
      newIncidents.unshift(newIncident);
      toast.success('Incidente registrado');
    }

    saveIncidents(newIncidents);
    setView('list');
  };

  const handleDelete = () => {
    if (confirmDelete) {
      saveIncidents(incidents.filter((inc) => inc.id !== confirmDelete));
      toast.success('Incidente eliminado');
      setConfirmDelete(null);
      setView('list');
    }
  };

  const createCapa = (incident: any) => {
    try {
      const savedCapa = safeGetLocalStorage<any[]>('ehs_capa_db', []);
      const newCapaItem = buildEnvIncidentCapaPayload(incident, activeCompany?.name);
      const updatedCapa = [newCapaItem, ...savedCapa];

      localStorage.setItem('ehs_capa_db', JSON.stringify(updatedCapa));
      syncCollection('ehs_capa_db', updatedCapa);

      const linkedIncidents = incidents.map((inc) =>
        inc.id === incident.id ? { ...inc, capaId: newCapaItem.id } : inc
      );
      saveIncidents(linkedIncidents);

      toast.success('Acción Correctiva (CAPA) creada y vinculada al incidente');
      navigate('/capa');
    } catch (e) {
      console.error('Error al derivar a CAPA', e);
      toast.error('No se pudo derivar la acción a CAPA');
    }
  };

  const companyIncidents = filterEnvByCompany(incidents, activeCompany);

  const filteredIncidents = companyIncidents.filter((inc) =>
  inc.location?.toLowerCase().includes(searchTerm.toLowerCase()) ||
  inc.id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
  inc.type?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const stats = {
    total: companyIncidents.length,
    open: companyIncidents.filter((i) => i.status !== 'Cerrado').length,
    critical: companyIncidents.filter((i) => i.severity === 'Crítico' || i.severity === 'Grave').length,
    closed: companyIncidents.filter((i) => i.status === 'Cerrado').length
  };

  // --- Render List View ---
  if (view === 'list') {
    return (
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title="Incidente Ambiental"
          text={`Incidente ${shareItem?.id} - ${shareItem?.type}`}
          rawMessage={`Incidente ${shareItem?.id} - ${shareItem?.type}`}
          elementIdToPrint="pdf-content-env-inc"
          fileName={`Incidente_${shareItem?.id || 'Env'}.pdf`}
        />

        <div id="pdf-content-env-inc" className="ats-pdf-offscreen">
          {shareItem && <EnvironmentalIncidentPdf report={shareItem} />}
        </div>

        <Breadcrumbs />

        <ModuleHeader
          title="Incidentes Ambientales"
          subtitle="Registro, contención y trazabilidad ISO 14001 · Ley 25.675"
          onBack={() => navigate('/environmental')}
          action={
            <button
              onClick={() => {
                setFormData({
                  date: getLocalTodayIso(),
                  time: '',
                  location: '',
                  area: '',
                  type: 'Derrame / Fuga',
                  severity: 'Leve',
                  agent: '',
                  volume: '',
                  description: '',
                  immediateActions: '',
                  affectedMedia: [],
                  status: 'Reportado',
                  photos: []
                });
                setCurrentIncident(null);
                setView('form');
              }}
              className="inline-flex items-center gap-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] px-4 py-2 rounded-md text-xs font-black uppercase tracking-wider transition-colors cursor-pointer border-none"
            >
              <Plus size={16} /> Nuevo Incidente
            </button>
          }
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Total</div>
              <div className="text-2xl font-mono font-black text-[var(--color-text)] mt-0.5">{stats.total}</div>
            </div>
            <div className="w-10 h-10 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)]">
              <Leaf size={18} />
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Abiertos</div>
              <div className="text-2xl font-mono font-black text-[#D97706] mt-0.5">{stats.open}</div>
            </div>
            <div className="w-10 h-10 rounded-md bg-[#D97706]/10 border border-[#D97706]/30 flex items-center justify-center text-[#D97706]">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Críticos / Graves</div>
              <div className="text-2xl font-mono font-black text-[#DC2626] mt-0.5">{stats.critical}</div>
            </div>
            <div className="w-10 h-10 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 flex items-center justify-center text-[#DC2626]">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Cerrados</div>
              <div className="text-2xl font-mono font-black text-[#16A34A] mt-0.5">{stats.closed}</div>
            </div>
            <div className="w-10 h-10 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 flex items-center justify-center text-[#16A34A]">
              <CheckCircle2 size={18} />
            </div>
          </div>
        </div>

        {/* Buscador */}
        <div className="relative">
          <Search
            className="text-[var(--color-text-muted)] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
            size={16}
          />
          <input
            type="text"
            placeholder="Buscar incidentes por ubicación, tipo o ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[#F59E0B] outline-none transition-colors"
          />
        </div>

        {filteredIncidents.length === 0 ? (
          <EmptyStateIllustrated
            icon={<Leaf size={48} />}
            title="Sin Incidentes Ambientales"
            description="No se encontraron registros. Podés reportar un nuevo incidente arriba."
            onAction={() => setView('form')}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {filteredIncidents.map((inc) => {
              const sevConfig = SEVERITIES.find((s) => s.label === inc.severity) || SEVERITIES[0];
              const isClosed = inc.status === 'Cerrado';
              return (
                <div
                  key={inc.id}
                  className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 hover:border-[#F59E0B]/50 transition-colors"
                >
                  <div className="flex items-start gap-3.5 flex-1 min-w-0">
                    <div className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${sevConfig.bg} ${sevConfig.color}`}>
                      {inc.type.includes('Derrame') ? <Droplets size={18} /> : inc.type.includes('Emisión') ? <Wind size={18} /> : <AlertTriangle size={18} />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h3 className="font-bold text-[var(--color-text)] m-0 text-sm sm:text-base">{inc.type}</h3>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider ${sevConfig.bg} ${sevConfig.color}`}>
                          {inc.severity}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider ${
                            isClosed
                              ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                              : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                          }`}
                        >
                          {inc.status || 'Reportado'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] flex items-center gap-2.5 flex-wrap font-mono">
                        <span>ID: <strong className="text-[var(--color-text)]">{inc.id}</strong></span>
                        <span>·</span>
                        <span className="font-sans"><strong className="text-[var(--color-text)]">Ubicación:</strong> {inc.location}</span>
                        <span>·</span>
                        <span>{formatLocalDateAr(inc.date)}</span>
                      </div>
                      {inc.capaId && (
                        <div className="mt-1.5 text-[11px] font-mono font-bold text-[#F59E0B] flex items-center gap-1">
                          <LinkIcon size={12} /> CAPA vinculada: {inc.capaId}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!inc.capaId && (inc.severity === 'Grave' || inc.severity === 'Crítico') && (
                      <button
                        type="button"
                        onClick={() => createCapa(inc)}
                        className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
                      >
                        <LinkIcon size={12} /> CAPA
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShareItem(inc)}
                      className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-black cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                    >
                      <FileText size={13} /> PDF
                    </button>
                    <TableActions
                      actions={[
                        {
                          id: 'edit',
                          label: 'Ver / Editar',
                          icon: <Edit3 size={14} />,
                          onClick: () => {
                            setCurrentIncident(inc);
                            setFormData(inc);
                            setView('form');
                          }
                        },
                        ...(!inc.capaId
                          ? [
                              {
                                id: 'capa',
                                label: 'Derivar a CAPA',
                                icon: <LinkIcon size={14} />,
                                onClick: () => createCapa(inc)
                              }
                            ]
                          : []),
                        {
                          id: 'delete',
                          label: 'Eliminar',
                          icon: <Trash2 size={14} />,
                          danger: true,
                          onClick: () => setConfirmDelete(inc.id)
                        }
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <ConfirmModal
          isOpen={!!confirmDelete}
          onClose={() => setConfirmDelete(null)}
          onConfirm={handleDelete}
          title="¿Eliminar registro?"
          message="Se borrará permanentemente este reporte de incidente."
          iconEmoji="🗑️"
        />
      </div>
    );
  }

  // --- Render Form View ---
  return (
    <div className="container max-w-4xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
      <ModuleHeader
        title={currentIncident ? 'Editar Incidente Ambiental' : 'Reportar Incidente Ambiental'}
        subtitle="Registro de derrames, emisiones y contención inmediata · ISO 14001"
        onBack={() => setView('list')}
      />

      <form onSubmit={handleSave} className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Fecha</label>
            <input type="date" required value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Hora</label>
            <input type="time" required value={formData.time} onChange={(e) => setFormData({ ...formData, time: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Ubicación / Sector</label>
            <input type="text" required placeholder="Ej. Depósito de Químicos" value={formData.location} onChange={(e) => setFormData({ ...formData, location: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Área Responsable</label>
            <input type="text" placeholder="Ej. Mantenimiento" value={formData.area} onChange={(e) => setFormData({ ...formData, area: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none" />
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] space-y-4">
          <h3 className="text-sm font-black uppercase tracking-wider text-[var(--color-text)] m-0 flex items-center gap-2">
            <AlertTriangle size={16} className="text-[#F59E0B]" /> Clasificación del Incidente
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Tipo de Incidente</label>
              <select value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none">
                {INCIDENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Gravedad Estimada</label>
              <select value={formData.severity} onChange={(e) => setFormData({ ...formData, severity: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none">
                {SEVERITIES.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Sustancia / Agente</label>
              <input type="text" placeholder="Ej. Aceite Hidráulico" value={formData.agent} onChange={(e) => setFormData({ ...formData, agent: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Volumen Estimado</label>
              <input type="text" placeholder="Ej. 50 Litros" value={formData.volume} onChange={(e) => setFormData({ ...formData, volume: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text)] font-mono focus:border-[#F59E0B] outline-none" />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-2">Medio Afectado (Seleccionar múltiples)</label>
            <div className="flex gap-2 flex-wrap">
              {['Aire', 'Agua (Superficial/Subterránea)', 'Suelo', 'Flora/Fauna'].map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => handleMediaChange(m)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold border transition-colors cursor-pointer ${
                    formData.affectedMedia.includes(m)
                      ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B0D10]'
                      : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Descripción Detallada</label>
          <textarea required rows={4} placeholder="¿Qué sucedió? ¿Cómo se detectó?" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none resize-none" />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-1.5">Acciones Inmediatas de Contención</label>
          <textarea rows={3} placeholder="¿Qué se hizo inmediatamente para contener el impacto?" value={formData.immediateActions} onChange={(e) => setFormData({ ...formData, immediateActions: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none resize-none" />
        </div>

        {/* Evidencia Fotográfica */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="block text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Registro Fotográfico</label>
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 text-xs font-bold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] px-3 py-1.5 rounded-md transition-colors cursor-pointer">
              <Camera size={14} className="text-[#F59E0B]" /> Agregar Foto
            </button>
          </div>
          <input type="file" accept="image/*" multiple ref={fileRef} onChange={handlePhotoUpload} className="hidden" />

          {formData.photos?.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-3">
              {formData.photos.map((photo: string, idx: number) => (
                <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-[var(--color-border)] group">
                  <img src={photo} alt="Evidencia" className="w-full h-full object-cover" />
                  <button type="button" onClick={() => handleRemovePhoto(idx)} className="absolute top-2 right-2 p-1 bg-[#DC2626] text-white rounded-md opacity-90 hover:opacity-100 transition-opacity cursor-pointer border-none">
                    <XCircle size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center p-6 border border-dashed border-[var(--color-border)] rounded-lg bg-[var(--color-background)] mt-2">
              <Camera size={26} className="mx-auto text-[var(--color-text-muted)] mb-1.5" />
              <p className="text-xs text-[var(--color-text-muted)] m-0">Sin fotos adjuntas. Hacé click en "Agregar Foto" para subir evidencia.</p>
            </div>
          )}
        </div>

        <hr className="border-[var(--color-border)]" />

        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Estado:</label>
            <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-sm text-[var(--color-text)] focus:border-[#F59E0B] outline-none">
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="flex gap-2.5 w-full md:w-auto">
            {currentIncident && !currentIncident.capaId && (
              <button type="button" onClick={() => createCapa(currentIncident)} className="flex-1 md:flex-none px-4 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <LinkIcon size={15} className="text-[#F59E0B]" /> Derivar a CAPA
              </button>
            )}
            <button type="submit" className="flex-1 md:flex-none px-6 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-black uppercase tracking-wider transition-colors inline-flex items-center justify-center cursor-pointer border-none">
              Guardar Registro
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}