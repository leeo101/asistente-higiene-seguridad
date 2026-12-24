import React, { useState, useEffect, useMemo } from 'react';
import { doc, setDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { usePaywall } from '../hooks/usePaywall';
import { useNavigate } from 'react-router-dom';
import ModuleHeader from '../components/ModuleHeader';
import { safeJsonParse } from '../utils/storageHelper';
import {
  FolderKanban,
  Copy,
  Check,
  ExternalLink,
  Share2,
  RefreshCw,
  Trash2,
  Building2,
  ClipboardCheck,
  Map as MapIcon,
  Flame,
  ShieldCheck,
  GraduationCap
} from 'lucide-react';
import toast from 'react-hot-toast';

interface PortalItem {
  id: string;
  title: string;
  subtitle?: string;
  date?: string;
  status?: string;
  publicUrl?: string;
}

interface ClientPortalDoc {
  portalId: string;
  ownerUid: string;
  companyName: string;
  note: string;
  updatedAt: string;
  professional: {
    name: string;
    license: string;
    profession: string;
    logo?: string | null;
  };
  sections: {
    checklists: PortalItem[];
    riskMaps: PortalItem[];
    extinguishers: PortalItem[];
    ats: PortalItem[];
    trainings: PortalItem[];
  };
  summary: {
    totalDocs: number;
    extOk: number;
    extWarn: number;
    extExpired: number;
  };
}

function slugifyPortal(_uid: string, company: string): string {
  const clean = company
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const entropy =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${clean || 'cliente'}-${entropy}`;
}

function readLsArray(keys: string[]): any[] {
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = safeJsonParse(raw, null);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore
    }
  }
  return [];
}

function getExtStatus(ext: any): 'VIGENTE' | 'POR VENCER' | 'VENCIDO' {
  const rawDate = ext.vencimientoCarga || ext.vtoCarga || ext.nextRecharge || ext.vencimiento || '';
  if (!rawDate) return 'VIGENTE';
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return 'VIGENTE';
  const diffDays = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'VENCIDO';
  if (diffDays <= 30) return 'POR VENCER';
  return 'VIGENTE';
}

export default function ClientPortalManager(): React.ReactElement {
  useDocumentTitle('Carpeta de Clientes (Link Único)');
  const { currentUser } = useAuth();
  const { requirePro } = usePaywall();
  const navigate = useNavigate();

  const [selectedCompany, setSelectedCompany] = useState('');
  const [customCompany, setCustomCompany] = useState('');
  const [welcomeNote, setWelcomeNote] = useState(
    'Documentación actualizada de Higiene y Seguridad lista para auditorías y control interno.'
  );
  const [includeFlags, setIncludeFlags] = useState({
    checklists: true,
    riskMaps: true,
    extinguishers: true,
    ats: true,
    trainings: true
  });
  const [publishing, setPublishing] = useState(false);
  const [savedPortals, setSavedPortals] = useState<ClientPortalDoc[]>([]);
  const [loadingPortals, setLoadingPortals] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allSources = useMemo(() => {
    const checklists = readLsArray(['checklists_history', 'ehs_checklists']);
    const riskMaps = readLsArray(['risk_maps_history', 'ehs_risk_maps']);
    const extinguishers = readLsArray(['extintores_list', 'ehs_extintores', 'extinguishers_db']);
    const ats = readLsArray(['ats_history', 'ehs_ats']);
    const trainings = readLsArray(['training_history', 'ehs_trainings', 'capacitaciones_history']);
    return { checklists, riskMaps, extinguishers, ats, trainings };
  }, []);

  const discoveredCompanies = useMemo(() => {
    const set = new Set<string>();
    const add = (val?: string) => {
      const clean = (val || '').trim();
      if (clean && clean.length > 1) set.add(clean);
    };
    allSources.checklists.forEach((x) => add(x.empresa || x.companyInfo?.name));
    allSources.riskMaps.forEach((x) => add(x.empresa));
    allSources.extinguishers.forEach((x) => add(x.empresa || x.cliente));
    allSources.ats.forEach((x) => add(x.empresa || x.cliente));
    allSources.trainings.forEach((x) => add(x.empresa || x.cliente));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allSources]);

  useEffect(() => {
    if (!selectedCompany && discoveredCompanies.length > 0) {
      setSelectedCompany(discoveredCompanies[0]);
    }
  }, [discoveredCompanies, selectedCompany]);

  const loadPortals = async () => {
    if (!currentUser?.uid) {
      setLoadingPortals(false);
      return;
    }
    setLoadingPortals(true);
    try {
      const q = query(collection(db, 'client_portals'), where('ownerUid', '==', currentUser.uid));
      const snap = await getDocs(q);
      const list: ClientPortalDoc[] = [];
      snap.forEach((d) => list.push(d.data() as ClientPortalDoc));
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      setSavedPortals(list);
    } catch (err) {
      console.error('Error loading client portals:', err);
    } finally {
      setLoadingPortals(false);
    }
  };

  useEffect(() => {
    loadPortals();
  }, [currentUser?.uid]);

  const activeCompanyName = (selectedCompany === '__custom__' ? customCompany : selectedCompany).trim();

  const previewData = useMemo(() => {
    const target = activeCompanyName.toLowerCase();
    const match = (val?: string) => !target || (val || '').trim().toLowerCase() === target;
    const uid = currentUser?.uid || 'guest';
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://asistentehs.com';

    const checklists: PortalItem[] = includeFlags.checklists
      ? allSources.checklists
          .filter((x) => match(x.empresa || x.companyInfo?.name))
          .slice(0, 30)
          .map((x) => ({
            id: String(x.id || Math.random()),
            title: x.checklistTitle || x.equipo || 'Checklist de Inspección',
            subtitle: x.ubicacion || x.sector || x.marca || '',
            date: x.fecha || x.updatedAt || '',
            status: x.status || 'COMPLETADO',
            publicUrl: x.id ? `${origin}/v/${uid}/checklist/${x.id}` : undefined
          }))
      : [];

    const riskMaps: PortalItem[] = includeFlags.riskMaps
      ? allSources.riskMaps
          .filter((x) => match(x.empresa))
          .slice(0, 20)
          .map((x) => ({
            id: String(x.id || Math.random()),
            title: `Plano de Evacuación — ${x.sector || 'Planta'}`,
            subtitle: `${Array.isArray(x.elements) ? x.elements.length : 0} elementos CAD`,
            date: x.fecha || x.updatedAt || '',
            status: 'VIGENTE',
            publicUrl: x.id ? `${origin}/v/${uid}/riskmap/${x.id}` : undefined
          }))
      : [];

    let extOk = 0;
    let extWarn = 0;
    let extExpired = 0;
    const extinguishers: PortalItem[] = includeFlags.extinguishers
      ? allSources.extinguishers
          .filter((x) => match(x.empresa || x.cliente))
          .slice(0, 60)
          .map((x) => {
            const st = getExtStatus(x);
            if (st === 'VIGENTE') extOk++;
            else if (st === 'POR VENCER') extWarn++;
            else extExpired++;
            return {
              id: String(x.id || x.nro || Math.random()),
              title: `${x.nro || x.codigo || 'EXT'} · ${x.agente || x.tipo || 'ABC'} ${x.capacidad || ''}`.trim(),
              subtitle: x.ubicacion || x.sector || '',
              date: x.vencimientoCarga || x.vtoCarga || '',
              status: st
            };
          })
      : [];

    const ats: PortalItem[] = includeFlags.ats
      ? allSources.ats
          .filter((x) => match(x.empresa || x.cliente))
          .slice(0, 25)
          .map((x) => ({
            id: String(x.id || Math.random()),
            title: x.tarea || x.titulo || 'Análisis de Trabajo Seguro (ATS)',
            subtitle: x.sector || x.ubicacion || '',
            date: x.fecha || x.createdAt || '',
            status: 'FIRMADO',
            publicUrl: x.id ? `${origin}/v/${uid}/ats/${x.id}` : undefined
          }))
      : [];

    const trainings: PortalItem[] = includeFlags.trainings
      ? allSources.trainings
          .filter((x) => match(x.empresa || x.cliente))
          .slice(0, 25)
          .map((x) => ({
            id: String(x.id || Math.random()),
            title: x.tema || x.titulo || 'Capacitación de Seguridad',
            subtitle: `${Array.isArray(x.asistentes) ? x.asistentes.length : 0} asistentes`,
            date: x.fecha || x.createdAt || '',
            status: 'DICTADA',
            publicUrl: x.id ? `${origin}/v/${uid}/training/${x.id}` : undefined
          }))
      : [];

    return {
      sections: { checklists, riskMaps, extinguishers, ats, trainings },
      summary: {
        totalDocs: checklists.length + riskMaps.length + extinguishers.length + ats.length + trainings.length,
        extOk,
        extWarn,
        extExpired
      }
    };
  }, [activeCompanyName, allSources, includeFlags, currentUser?.uid]);

  const handlePublishPortal = async () => {
    if (!currentUser?.uid) {
      toast.error('Iniciá sesión para generar una carpeta compartida.');
      return;
    }
    if (!activeCompanyName) {
      toast.error('Seleccioná o escribí el nombre de la empresa cliente.');
      return;
    }

    setPublishing(true);
    try {
      const personal = safeJsonParse(localStorage.getItem('personalData') || '{}', {} as any);
      const logo = localStorage.getItem('companyLogo') || null;
      const portalId = slugifyPortal(currentUser.uid, activeCompanyName);

      const payload: ClientPortalDoc = {
        portalId,
        ownerUid: currentUser.uid,
        companyName: activeCompanyName,
        note: welcomeNote.trim(),
        updatedAt: new Date().toISOString(),
        professional: {
          name: personal.name || personal.fullName || currentUser.displayName || 'Profesional HYS',
          license: personal.license || personal.matricula || '',
          profession: personal.profession || 'Profesional en Higiene y Seguridad',
          logo: logo && logo.length < 180000 ? logo : null
        },
        sections: previewData.sections,
        summary: previewData.summary
      };

      await setDoc(doc(db, 'client_portals', portalId), payload);
      toast.success(`¡Carpeta de "${activeCompanyName}" publicada y lista para compartir!`);
      await loadPortals();
    } catch (err: any) {
      console.error('Publish portal error:', err);
      toast.error('No se pudo publicar la carpeta. Verificá tu conexión.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePortal = async (portalId: string) => {
    try {
      await deleteDoc(doc(db, 'client_portals', portalId));
      setSavedPortals((prev) => prev.filter((p) => p.portalId !== portalId));
      toast.success('Carpeta eliminada.');
    } catch {
      toast.error('No se pudo eliminar la carpeta.');
    }
  };

  const copyLink = (portalId: string) => {
    const url = `${window.location.origin}/portal/${portalId}`;
    navigator.clipboard.writeText(url);
    setCopiedId(portalId);
    toast.success('Link copiado al portapapeles');
    setTimeout(() => setCopiedId(null), 2500);
  };

  const shareWhatsApp = (portal: ClientPortalDoc) => {
    const url = `${window.location.origin}/portal/${portal.portalId}`;
    const msg = `Hola! Te comparto la Carpeta Digital de Higiene y Seguridad de *${portal.companyName}* actualizada:\n${url}\n\nGenerado con Asistente HYS`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="container max-w-6xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
      <ModuleHeader
        title="Carpeta Digital de Clientes"
        subtitle="Generá un link único por empresa con planos, checklists, extintores y vencimientos actualizados."
        onBack={() => navigate('/')}
      />

      {/* Generator Card */}
      <div className="rounded-lg p-5 sm:p-6 flex flex-col gap-5 bg-[var(--color-surface)] border border-[var(--color-border)]">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">
              Empresa Cliente *
            </label>
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-md text-sm font-bold outline-none bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] focus:border-[#F59E0B]"
            >
              {discoveredCompanies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="__custom__">+ Escribir otra empresa...</option>
            </select>
            {selectedCompany === '__custom__' && (
              <input
                type="text"
                value={customCompany}
                onChange={(e) => setCustomCompany(e.target.value)}
                placeholder="Ej. Metalúrgica del Sur S.A."
                className="mt-2 w-full px-3.5 py-2.5 rounded-md text-sm font-semibold outline-none bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] focus:border-[#F59E0B]"
              />
            )}
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">
              Mensaje de portada para el cliente
            </label>
            <input
              type="text"
              value={welcomeNote}
              onChange={(e) => setWelcomeNote(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-md text-sm font-semibold outline-none bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] focus:border-[#F59E0B]"
            />
          </div>
        </div>

        {/* Section toggles */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            Módulos incluidos en el link (<span className="font-mono text-[var(--color-text)]">{previewData.summary.totalDocs}</span> registros encontrados)
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'checklists', label: `Checklists (${previewData.sections.checklists.length})`, icon: <ClipboardCheck size={14} /> },
              { key: 'riskMaps', label: `Planos (${previewData.sections.riskMaps.length})`, icon: <MapIcon size={14} /> },
              { key: 'extinguishers', label: `Extintores (${previewData.sections.extinguishers.length})`, icon: <Flame size={14} /> },
              { key: 'ats', label: `ATS (${previewData.sections.ats.length})`, icon: <ShieldCheck size={14} /> },
              { key: 'trainings', label: `Capacitaciones (${previewData.sections.trainings.length})`, icon: <GraduationCap size={14} /> }
            ].map((item) => {
              const active = (includeFlags as any)[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setIncludeFlags((prev) => ({ ...prev, [item.key]: !active }))}
                  className={`px-3.5 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                      : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {item.icon} {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-[var(--color-border)]">
          <button
            type="button"
            disabled={publishing}
            onClick={() => requirePro(() => handlePublishPortal())}
            className="px-5 py-2.5 rounded-md font-black text-xs uppercase tracking-wider text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 border-none flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RefreshCw size={15} className={publishing ? 'animate-spin' : ''} />
            {publishing ? 'Publicando carpeta...' : 'Generar / Actualizar Link de Carpeta'}
          </button>
        </div>
      </div>

      {/* Published Portals List */}
      <div className="space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2 m-0">
          <Building2 size={16} className="text-[#F59E0B]" /> Carpetas Activas (<span className="font-mono">{savedPortals.length}</span>)
        </h2>

        {loadingPortals ? (
          <div className="text-xs font-mono text-[var(--color-text-muted)] p-6 text-center">Cargando carpetas publicadas...</div>
        ) : savedPortals.length === 0 ? (
          <div className="rounded-lg p-6 text-center text-sm bg-[var(--color-surface)] border border-dashed border-[var(--color-border)] text-[var(--color-text-muted)]">
            Todavía no generaste ninguna Carpeta Digital. Elegí una empresa arriba y creá tu primer link único para compartir por WhatsApp.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedPortals.map((portal) => (
              <div
                key={portal.portalId}
                className="rounded-lg p-4 flex flex-col justify-between gap-3 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B]/50 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm sm:text-base font-black text-[var(--color-text)]">
                        {portal.companyName}
                      </div>
                      <div className="text-xs font-mono mt-0.5 text-[var(--color-text-muted)]">
                        Actualizado: {new Date(portal.updatedAt).toLocaleDateString('es-AR')} · {portal.summary?.totalDocs || 0} docs
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePortal(portal.portalId)}
                      title="Eliminar carpeta"
                      className="p-2 rounded-md text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626]/20 border border-[#DC2626]/20 cursor-pointer transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="mt-3 px-3 py-2 rounded-md text-xs font-mono truncate bg-[var(--color-background)] text-[#F59E0B] border border-[var(--color-border)]">
                    {window.location.origin}/portal/{portal.portalId}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyLink(portal.portalId)}
                    className="flex-1 px-3 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors"
                  >
                    {copiedId === portal.portalId ? <Check size={14} className="text-[#16A34A]" /> : <Copy size={14} />}
                    {copiedId === portal.portalId ? 'Copiado' : 'Copiar Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => shareWhatsApp(portal)}
                    className="flex-1 px-3 py-2 rounded-md text-xs font-bold text-[#16A34A] bg-[#16A34A]/10 hover:bg-[#16A34A]/20 border border-[#16A34A]/30 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Share2 size={14} /> WhatsApp
                  </button>
                  <a
                    href={`/portal/${portal.portalId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-md text-xs font-black flex items-center justify-center gap-1 no-underline bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
                  >
                    <ExternalLink size={14} /> Ver
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
