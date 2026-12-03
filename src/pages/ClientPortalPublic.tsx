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
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
        <div className="text-center">
          <div className="text-lg font-black">Cargando Carpeta Digital...</div>
          <div className="text-xs text-slate-400 mt-1">Asistente HYS</div>
        </div>
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
        <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center">
          <AlertTriangle size={36} className="mx-auto text-amber-400 mb-3" />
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
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2 font-black text-sm sm:text-base text-white">
            <span style={{ color: accent }}>{icon}</span>
            <span>{title}</span>
          </div>
          <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
            {items.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {items.map((it: any) => {
            const st = String(it.status || '').toUpperCase();
            const badgeStyle =
              st === 'VENCIDO' || st === 'NO APTO'
                ? 'bg-red-500/20 text-red-300 border-red-500/40'
                : st === 'POR VENCER'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

            return (
              <div
                key={it.id}
                className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-white truncate">{it.title}</div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {it.subtitle || 'Registro oficial'}
                    {it.date ? ` · ${new Date(it.date).toLocaleDateString('es-AR')}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {it.status && (
                    <span className={`text-[10px] font-black px-2 py-1 rounded-lg border ${badgeStyle}`}>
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
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center gap-1 no-underline"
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
    <div className="min-h-screen bg-slate-950 text-white pb-16">
      {/* Header */}
      <div
        className="border-b border-slate-800"
        style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #064e3b 100%)' }}
      >
        <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {portal.professional?.logo ? (
              <img
                src={portal.professional.logo}
                alt="Logo"
                className="h-14 w-auto max-w-[120px] rounded-xl bg-white p-1.5 object-contain"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center shrink-0">
                <Building2 size={24} color="#fff" />
              </div>
            )}
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
                Carpeta Digital de Higiene y Seguridad
              </div>
              <h1 className="text-xl sm:text-2xl font-black m-0 leading-tight">{portal.companyName}</h1>
              {portal.note && <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-0">{portal.note}</p>}
            </div>
          </div>

          <div className="text-xs bg-slate-900/70 border border-slate-700 rounded-xl px-3.5 py-2.5 shrink-0">
            <div className="font-black text-white">{portal.professional?.name}</div>
            <div className="text-slate-300">{portal.professional?.profession}</div>
            {portal.professional?.license && (
              <div className="text-emerald-400 font-bold mt-0.5">Mat. {portal.professional.license}</div>
            )}
            <div className="text-[11px] text-slate-400 mt-1">
              Actualizado: {new Date(portal.updatedAt).toLocaleDateString('es-AR')}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 mt-6 flex flex-col gap-5">
        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="text-xs text-slate-400 font-bold">Total Documentos</div>
            <div className="text-2xl font-black text-white mt-1">{summary.totalDocs || 0}</div>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-4">
            <div className="text-xs text-emerald-300 font-bold flex items-center gap-1">
              <CheckCircle2 size={13} /> Extintores Vigentes
            </div>
            <div className="text-2xl font-black text-emerald-400 mt-1">{summary.extOk || 0}</div>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-amber-500/30 p-4">
            <div className="text-xs text-amber-300 font-bold flex items-center gap-1">
              <Clock size={13} /> Por Vencer
            </div>
            <div className="text-2xl font-black text-amber-400 mt-1">{summary.extWarn || 0}</div>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-red-500/30 p-4">
            <div className="text-xs text-red-300 font-bold flex items-center gap-1">
              <AlertTriangle size={13} /> Vencidos
            </div>
            <div className="text-2xl font-black text-red-400 mt-1">{summary.extExpired || 0}</div>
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
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer border ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-900 text-slate-300 border-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Sections */}
        {(activeTab === 'all' || activeTab === 'checklists') &&
          renderGroup('Checklists e Inspecciones', <ClipboardCheck size={18} />, sections.checklists, '#38bdf8')}
        {(activeTab === 'all' || activeTab === 'riskMaps') &&
          renderGroup('Planos de Evacuación y Mapas de Riesgo', <MapIcon size={18} />, sections.riskMaps, '#34d399')}
        {(activeTab === 'all' || activeTab === 'extinguishers') &&
          renderGroup('Dotación de Extintores / Matafuegos', <Flame size={18} />, sections.extinguishers, '#f87171')}
        {(activeTab === 'all' || activeTab === 'ats') &&
          renderGroup('Análisis de Trabajo Seguro (ATS)', <ShieldCheck size={18} />, sections.ats, '#fbbf24')}
        {(activeTab === 'all' || activeTab === 'trainings') &&
          renderGroup('Capacitaciones Dictadas', <GraduationCap size={18} />, sections.trainings, '#a78bfa')}

        {/* Organic Branding Footer */}
        <div className="mt-6 text-center text-xs text-slate-500 border-t border-slate-800 pt-5">
          Carpeta Digital generada con{' '}
          <a href="https://asistentehs.com" target="_blank" rel="noreferrer" className="text-emerald-400 font-bold no-underline">
            Asistente HYS
          </a>{' '}
          — Plataforma profesional de Higiene y Seguridad.
        </div>
      </div>
    </div>
  );
}
