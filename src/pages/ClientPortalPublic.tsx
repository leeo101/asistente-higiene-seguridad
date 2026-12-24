import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  Building2,
  ClipboardCheck,
  Map as MapIcon,
  Flame,
  ShieldCheck,
  GraduationCap,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Clock
} from 'lucide-react';

export default function ClientPortalPublic(): React.ReactElement {
  const { portalId } = useParams();
  const [portal, setPortal] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'checklists' | 'riskMaps' | 'extinguishers' | 'ats' | 'trainings'>('all');

  useEffect(() => {
    const fetchPortal = async () => {
      if (!portalId) {
        setError('Enlace de carpeta inválido.');
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'client_portals', portalId));
        if (!snap.exists()) {
          setError('Esta carpeta digital no existe o fue eliminada por el profesional.');
        } else {
          setPortal(snap.data());
        }
      } catch {
        setError('No se pudo cargar la carpeta digital. Intentá nuevamente.');
      } finally {
        setLoading(false);
      }
    };
    fetchPortal();
  }, [portalId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0D10] text-white p-6">
        <div className="text-center">
          <div className="text-base font-black uppercase tracking-wider">Cargando Carpeta Digital...</div>
          <div className="text-xs font-mono text-slate-400 mt-1">Asistente HYS</div>
        </div>
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0D10] text-white p-6">
        <div className="max-w-md w-full rounded-lg bg-[#14181F] border border-white/10 p-6 text-center">
          <AlertTriangle size={34} className="mx-auto text-[#F59E0B] mb-3" />
          <h1 className="text-lg font-black mb-2">Carpeta no disponible</h1>
          <p className="text-sm text-slate-400">{error}</p>
        </div>
      </div>
    );
  }

  const sections = portal.sections || {};
  const summary = portal.summary || {};

  const renderGroup = (
    title: string,
    icon: React.ReactNode,
    items: any[] = [],
    accent: string
  ) => {
    if (!items.length) return null;
    return (
      <div className="rounded-lg bg-[#14181F] border border-white/10 p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-black text-sm text-white uppercase tracking-wider">
            <span style={{ color: accent }}>{icon}</span>
            <span>{title}</span>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">
            {items.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {items.map((it: any) => {
            const st = String(it.status || '').toUpperCase();
            const badgeStyle =
              st === 'VENCIDO' || st === 'NO APTO'
                ? 'bg-[#DC2626]/15 text-[#DC2626] border-[#DC2626]/35'
                : st === 'POR VENCER'
                ? 'bg-[#D97706]/15 text-[#F59E0B] border-[#F59E0B]/35'
                : 'bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]/35';

            return (
              <div
                key={it.id}
                className="rounded-md bg-[#0B0D10] border border-white/10 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-white truncate">{it.title}</div>
                  <div className="text-xs font-mono text-slate-400 truncate mt-0.5">
                    {it.subtitle || 'Registro oficial'}
                    {it.date ? ` · ${new Date(it.date).toLocaleDateString('es-AR')}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {it.status && (
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${badgeStyle}`}>
                      {it.status}
                    </span>
                  )}
                  {it.publicUrl && (() => {
                    try {
                      const parsed = new URL(it.publicUrl, window.location.origin);
                      return parsed.protocol === 'https:' || parsed.origin === window.location.origin;
                    } catch {
                      return false;
                    }
                  })() && (
                    <a
                      href={it.publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-black flex items-center gap-1 no-underline transition-colors"
                    >
                      PDF <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0D10] text-white pb-16">
      {/* Header Industrial Técnico */}
      <div className="border-b border-white/10 bg-[#14181F]">
        <div className="h-1 bg-[#F59E0B] w-full" />
        <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {portal.professional?.logo ? (
              <img
                src={portal.professional.logo}
                alt="Logo"
                className="h-14 w-auto max-w-[120px] rounded-md bg-white p-1.5 object-contain"
              />
            ) : (
              <div className="w-12 h-12 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center shrink-0 text-[#F59E0B]">
                <Building2 size={22} />
              </div>
            )}
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#F59E0B]">
                Carpeta Digital de Higiene y Seguridad
              </div>
              <h1 className="text-xl sm:text-2xl font-black m-0 leading-tight">{portal.companyName}</h1>
              {portal.note && <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-0">{portal.note}</p>}
            </div>
          </div>

          <div className="text-xs bg-[#0B0D10] border border-white/10 rounded-md px-3.5 py-2.5 shrink-0">
            <div className="font-black text-white">{portal.professional?.name}</div>
            <div className="text-slate-300">{portal.professional?.profession}</div>
            {portal.professional?.license && (
              <div className="text-[#F59E0B] font-mono font-bold mt-0.5">Mat. {portal.professional.license}</div>
            )}
            <div className="text-[11px] font-mono text-slate-400 mt-1">
              Actualizado: {new Date(portal.updatedAt).toLocaleDateString('es-AR')}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 mt-6 flex flex-col gap-5">
        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-[#14181F] border border-white/10 p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Total Documentos</div>
            <div className="text-2xl font-mono font-black text-white mt-1">{summary.totalDocs || 0}</div>
          </div>
          <div className="rounded-lg bg-[#14181F] border border-[#16A34A]/30 p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#16A34A] font-bold flex items-center gap-1">
              <CheckCircle2 size={13} /> Extintores Vigentes
            </div>
            <div className="text-2xl font-mono font-black text-[#16A34A] mt-1">{summary.extOk || 0}</div>
          </div>
          <div className="rounded-lg bg-[#14181F] border border-[#F59E0B]/30 p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#F59E0B] font-bold flex items-center gap-1">
              <Clock size={13} /> Por Vencer
            </div>
            <div className="text-2xl font-mono font-black text-[#F59E0B] mt-1">{summary.extWarn || 0}</div>
          </div>
          <div className="rounded-lg bg-[#14181F] border border-[#DC2626]/30 p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#DC2626] font-bold flex items-center gap-1">
              <AlertTriangle size={13} /> Vencidos
            </div>
            <div className="text-2xl font-mono font-black text-[#DC2626] mt-1">{summary.extExpired || 0}</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Todo' },
            { id: 'checklists', label: `Checklists (${(sections.checklists || []).length})` },
            { id: 'riskMaps', label: `Planos (${(sections.riskMaps || []).length})` },
            { id: 'extinguishers', label: `Extintores (${(sections.extinguishers || []).length})` },
            { id: 'ats', label: `ATS (${(sections.ats || []).length})` },
            { id: 'trainings', label: `Capacitaciones (${(sections.trainings || []).length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3.5 py-2 rounded-md text-xs font-bold cursor-pointer border transition-colors ${
                activeTab === t.id
                  ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                  : 'bg-[#14181F] text-slate-300 border-white/10 hover:border-[#F59E0B]/50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Sections */}
        {(activeTab === 'all' || activeTab === 'checklists') &&
          renderGroup('Checklists e Inspecciones', <ClipboardCheck size={16} />, sections.checklists, '#F59E0B')}
        {(activeTab === 'all' || activeTab === 'riskMaps') &&
          renderGroup('Planos de Evacuación y Mapas de Riesgo', <MapIcon size={16} />, sections.riskMaps, '#16A34A')}
        {(activeTab === 'all' || activeTab === 'extinguishers') &&
          renderGroup('Dotación de Extintores / Matafuegos', <Flame size={16} />, sections.extinguishers, '#DC2626')}
        {(activeTab === 'all' || activeTab === 'ats') &&
          renderGroup('Análisis de Trabajo Seguro (ATS)', <ShieldCheck size={16} />, sections.ats, '#F59E0B')}
        {(activeTab === 'all' || activeTab === 'trainings') &&
          renderGroup('Capacitaciones Dictadas', <GraduationCap size={16} />, sections.trainings, '#94A3B8')}

        {/* Organic Branding Footer */}
        <div className="mt-6 text-center text-xs text-slate-500 border-t border-white/10 pt-5">
          Carpeta Digital generada con{' '}
          <a href="https://asistentehs.com" target="_blank" rel="noreferrer" className="text-[#F59E0B] font-bold no-underline">
            Asistente HYS
          </a>{' '}
          — Plataforma profesional de Higiene y Seguridad.
        </div>
      </div>
    </div>
  );
}
