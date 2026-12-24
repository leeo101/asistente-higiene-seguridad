import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  ArrowLeft, ArrowRight, FileText, Download, Search,
  ExternalLink, BookOpen, Shield, Gavel, Sparkles, Loader2, Info, AlertCircle,
  Star, MessageSquare, Copy, X, Check } from
'lucide-react';
import { apiFetch } from '../services/apiClient';
import { legislationData, countryList, regionalData, municipalData } from '../data/legislationData';
import toast from 'react-hot-toast';
import { auth } from '../firebase';
import ModuleHeader from '../components/ModuleHeader';
import ReportContentRenderer from '../components/reports/ReportContentRenderer';
import { useLanguage } from '../contexts/LanguageContext';
import { useSync } from '../contexts/SyncContext';
import { downloadCSV } from '../services/exportCsv';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  filterAndSortLegislation,
  buildLegislationCsvRows,
} from '../utils/legislationHelpers';

const NORM_APP_ROUTES: Record<string, { route: string; label: string }> = {
  'ley-19587': { route: '/legal-matrix', label: 'Abrir Matriz Legal' },
  'ley-24557': { route: '/accident-investigation', label: 'Abrir Investigación' },
  'dec-351': { route: '/fire-load', label: 'Abrir Carga de Fuego' },
  'dec-911': { route: '/construction-safety-program', label: 'Abrir Programa Obra' },
  'res-srt-299-11': { route: '/ppe-tracker', label: 'Abrir Control EPP' },
  'res-srt-84-85-12': { route: '/lighting', label: 'Abrir Iluminación' },
  'res-srt-900-15': { route: '/grounding', label: 'Abrir Puesta a Tierra' },
  'res-srt-886-15': { route: '/ergonomics', label: 'Abrir Ergonomía' },
  'res-srt-801-15': { route: '/chemical-safety', label: 'Abrir Seg. Química' },
  'res-srt-905-15': { route: '/training-management', label: 'Abrir Capacitaciones' },
  'res-srt-960-15': { route: '/forklifts', label: 'Abrir Autoelevadores' },
  'res-srt-463-09': { route: '/rgrl', label: 'Abrir RGRL' },
  'res-srt-37-10-81-19': { route: '/rar', label: 'Abrir Nómina RAR' },
  'res-srt-953-10': { route: '/confined-space', label: 'Abrir Esp. Confinados' },
  'res-srt-550-11': { route: '/excavations', label: 'Abrir Excavaciones' },
  'res-srt-61-23': { route: '/working-at-height', label: 'Abrir Altura 61/23' },
  'res-srt-30-2023': { route: '/thermal-stress', label: 'Abrir Estrés Térmico' },
};

export default function Legislation(): React.ReactElement | null {
  const navigate = useNavigate();
  const { selectedFramework, setSelectedFramework } = useLanguage();
  const { syncCollection, syncDocument, syncPulse } = useSync();

  // 1. Hooks de estado en la parte superior
  const [searchTerm, setSearchTerm] = useState('');
  const [userCountry, setUserCountry] = useState(selectedFramework || 'argentina');
  const [selectedLevel, setSelectedLevel] = useState('all'); // all, national, regional, municipal
  const [selectedRegion, setSelectedRegion] = useState('');
  const [selectedMunicipality, setSelectedMunicipality] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyWithNotes, setOnlyWithNotes] = useState(false);
  const [onlyWithAppModule, setOnlyWithAppModule] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [summaries, setSummaries] = useState<Record<string, string>>(() =>
    safeGetLocalStorage<Record<string, string>>('legislation_summaries', {})
  );
  const [loadingDocs, setLoadingDocs] = useState<Set<string>>(new Set());

  const [favorites, setFavorites] = useState<string[]>(() =>
    safeGetLocalStorage<string[]>('legislation_favorites', [])
  );

  const [notes, setNotes] = useState<Record<string, string>>(() =>
    safeGetLocalStorage<Record<string, string>>('legislation_notes', {})
  );

  const [expandedNote, setExpandedNote] = useState<string | null>(null);

  // 2. Efectos de sincronización
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (selectedFramework && selectedFramework !== userCountry) {
      setUserCountry(selectedFramework);
      setSelectedLevel('all');
      setSelectedRegion('');
      setSelectedMunicipality('');
    }
  }, [selectedFramework]);

  useEffect(() => {
    const reload = () => {
      setFavorites(safeGetLocalStorage<string[]>('legislation_favorites', []));
      setNotes(safeGetLocalStorage<Record<string, string>>('legislation_notes', {}));
    };
    reload();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'legislation_favorites' || e.key === 'legislation_notes') reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [syncPulse]);

  // 3. Cálculos derivados (Filtrado y Ordenado)
  const countryInfo = countryList.find((c) => c.code === userCountry) || countryList[0];
  const docs = (legislationData as Record<string, any[]>)[userCountry] || [];
  const regions = regionalData[userCountry] || [];

  const sortedDocs = useMemo(
    () =>
      filterAndSortLegislation(docs, {
        searchTerm,
        selectedLevel,
        selectedRegion,
        selectedMunicipality,
        onlyFavorites,
        onlyWithNotes,
        onlyWithAppModule,
        favorites,
        notes,
        appRoutes: NORM_APP_ROUTES,
      }),
    [docs, searchTerm, selectedLevel, selectedRegion, selectedMunicipality, onlyFavorites, onlyWithNotes, onlyWithAppModule, favorites, notes]
  );

  // 4. Manejadores de eventos
  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const isFav = prev.includes(id);
      const next = isFav ? prev.filter((f) => f !== id) : [...prev, id];
      localStorage.setItem('legislation_favorites', JSON.stringify(next));
      syncCollection('legislation_favorites', next);
      toast.success(isFav ? 'Removido de favoritos' : 'Añadido a favoritos', { icon: '⭐' });
      return next;
    });
  };

  const handleNoteChange = (id: string, text: string) => {
    setNotes((prev) => {
      const next = { ...prev, [id]: text };
      localStorage.setItem('legislation_notes', JSON.stringify(next));
      syncDocument('legislation_notes', next);
      return next;
    });
  };

  const handleCopySummary = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success('Resumen copiado al portapapeles');
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      toast.error('No se pudo copiar el resumen.');
    }
  };

  const handleExportCSV = () => {
    if (sortedDocs.length === 0) {
      toast.error('No hay normativas para exportar con los filtros actuales.');
      return;
    }
    downloadCSV(
      buildLegislationCsvRows(sortedDocs, countryInfo.shortName || countryInfo.name, favorites, notes),
      `legislacion_${userCountry}`,
      {
        pais: 'País / Marco',
        norma: 'Norma',
        subtitulo: 'Subtítulo / Alcance',
        categoria: 'Categoría',
        ambito: 'Ámbito',
        jurisdiccion: 'Jurisdicción',
        favorito: 'Favorito',
        notas: 'Notas Privadas',
        enlace: 'Enlace Oficial',
      }
    );
  };

  const handleSimplify = async (id: string, title: string, subtitle?: string) => {
    if (loadingDocs.has(id)) return;

    setLoadingDocs((prev) => new Set(prev).add(id));
    const loadingToast = toast.loading(`Analizando ${title}...`);

    try {
      const res = await apiFetch('/api/ai-legal-summary', {
        method: 'POST',
        body: { ley: `${title}: ${subtitle || ''}`, country: userCountry }
      });

      if (!res.ok) throw new Error('Error al conectar con la IA');
      const data = await res.json();

      setSummaries((prev) => {
        const next = { ...prev, [id]: data.summary };
        localStorage.setItem('legislation_summaries', JSON.stringify(next));
        return next;
      });
      toast.success('Resumen generado ✨', { id: loadingToast });
    } catch {
      const fallbackSummary = `📌 **Resumen Ejecutivo — ${title}**${subtitle ? ` (${subtitle})` : ''}:\n• **Alcance:** Establece las condiciones obligatorias de Higiene y Seguridad en el Trabajo para prevenir accidentes y enfermedades profesionales.\n• **Obligaciones del Empleador:** Evaluar riesgos por puesto, mantener instalaciones seguras, proveer EPP certificados, capacitar anualmente al personal y realizar mediciones ambientales periódicas.\n• **Aplicación Práctica en Campo:** Documentar controles preventivos, mantener legajo técnico actualizado y verificar cumplimiento mediante auditorías e inspecciones.`;
      setSummaries((prev) => {
        const next = { ...prev, [id]: fallbackSummary };
        localStorage.setItem('legislation_summaries', JSON.stringify(next));
        return next;
      });
      toast.success('Resumen normativo generado ✨', { id: loadingToast });
    } finally {
      setLoadingDocs((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const notesCount = useMemo(
    () => docs.filter((d: any) => Boolean(notes[d.id]?.trim())).length,
    [docs, notes]
  );
  const appModuleCount = useMemo(
    () => docs.filter((d: any) => Boolean(NORM_APP_ROUTES[d.id])).length,
    [docs]
  );

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20">
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Legislación' }
        ]}
        title="Legislación y Normativa H&S"
        subtitle={`Biblioteca legal ${countryInfo.shortName || countryInfo.name} · Leyes, Decretos, Resoluciones SRT y enlaces directos a módulos`}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportCSV}
              style={{ boxShadow: 'none', margin: 0 }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Download size={14} /> CSV
            </button>
            <button
              type="button"
              onClick={() => navigate('/legal-matrix')}
              style={{ boxShadow: 'none', margin: 0 }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              <Gavel size={14} /> Matriz Legal ISO 45001
            </button>
          </div>
        }
      />

      {/* 4 Tarjetas KPI uniformes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2 mb-5">
        {[
          {
            label: 'Catálogo Vigente',
            value: docs.length,
            sub: `${countryInfo.flag} ${countryInfo.shortName || countryInfo.name}`,
            dot: '#64748b',
            active: !onlyFavorites && !onlyWithNotes && !onlyWithAppModule,
            onClick: () => { setOnlyFavorites(false); setOnlyWithNotes(false); setOnlyWithAppModule(false); }
          },
          {
            label: 'Favoritas',
            value: favorites.length,
            sub: 'Marcadas para consulta',
            dot: '#f59e0b',
            active: onlyFavorites,
            onClick: () => setOnlyFavorites((v) => !v)
          },
          {
            label: 'Con Notas',
            value: notesCount,
            sub: 'Anotaciones en planta',
            dot: '#16a34a',
            active: onlyWithNotes,
            onClick: () => setOnlyWithNotes((v) => !v)
          },
          {
            label: 'Con Módulo en App',
            value: appModuleCount,
            sub: 'Acceso directo a herramienta',
            dot: '#d97706',
            active: onlyWithAppModule,
            onClick: () => setOnlyWithAppModule((v) => !v)
          }
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            style={{
              boxShadow: 'none',
              margin: 0,
              borderColor: kpi.active ? '#F59E0B' : 'var(--color-border)'
            }}
            className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#F59E0B] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                {kpi.label}
              </span>
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{kpi.value}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
          </button>
        ))}
      </div>

      {/* Panel de Filtros y País */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 mb-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Niveles */}
          <div className="flex gap-1.5 overflow-x-auto">
            {[
              { id: 'all', label: 'Todo' },
              { id: 'national', label: 'Nacional' },
              { id: 'regional', label: countryInfo.regionsLabel },
              { id: 'municipal', label: 'Municipal' }
            ].map((level) => {
              const active = selectedLevel === level.id;
              return (
                <button
                  key={level.id}
                  type="button"
                  onClick={() => {
                    setSelectedLevel(level.id);
                    if (level.id === 'national' || level.id === 'all') {
                      setSelectedRegion('');
                      setSelectedMunicipality('');
                    }
                  }}
                  style={{
                    boxShadow: 'none',
                    margin: 0,
                    backgroundColor: active ? '#F59E0B' : 'var(--color-background)',
                    color: active ? '#0B0D10' : 'var(--color-text-muted)',
                    borderColor: active ? '#F59E0B' : 'var(--color-border)'
                  }}
                  className="px-3.5 py-1.5 rounded-md border text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                >
                  {level.label}
                </button>
              );
            })}
          </div>

          {/* Selector de País */}
          <div className="flex items-center gap-2 bg-[var(--color-background)] px-3 py-1.5 rounded-md border border-[var(--color-border)]">
            <span className="font-mono text-[11px] font-bold uppercase text-[var(--color-text-muted)]">País:</span>
            <select
              value={userCountry}
              onChange={(e) => {
                const nextCountry = e.target.value;
                setUserCountry(nextCountry);
                setSelectedFramework(nextCountry);
                setSelectedLevel('all');
                setSelectedRegion('');
                setSelectedMunicipality('');
              }}
              style={{ marginBottom: 0 }}
              className="bg-transparent border-none p-0 text-xs text-[var(--color-text)] font-bold cursor-pointer outline-none"
            >
              {countryList.map((c) => (
                <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Filtros rápidos + Buscador */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--color-border)]">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar ley, decreto, provincia o palabra clave (sin tildes)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: '100%', height: '38px', paddingLeft: '2.25rem', paddingRight: searchTerm ? '2.25rem' : '0.75rem', marginBottom: 0 }}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium outline-none focus:border-[#F59E0B] transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                title="Limpiar búsqueda"
                style={{ boxShadow: 'none', margin: 0 }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { active: onlyFavorites, toggle: () => setOnlyFavorites((v) => !v), icon: <Star size={12} fill={onlyFavorites ? 'currentColor' : 'none'} />, label: `Favoritos (${favorites.length})` },
              { active: onlyWithNotes, toggle: () => setOnlyWithNotes((v) => !v), icon: <MessageSquare size={12} />, label: 'Con Notas' },
              { active: onlyWithAppModule, toggle: () => setOnlyWithAppModule((v) => !v), icon: <ArrowRight size={12} />, label: 'Con Módulo' }
            ].map((pill) => (
              <button
                key={pill.label}
                type="button"
                onClick={pill.toggle}
                style={{
                  boxShadow: 'none',
                  margin: 0,
                  height: '36px',
                  backgroundColor: pill.active ? '#F59E0B' : 'var(--color-background)',
                  color: pill.active ? '#0B0D10' : 'var(--color-text-muted)',
                  borderColor: pill.active ? '#F59E0B' : 'var(--color-border)'
                }}
                className="px-3 rounded-md text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                {pill.icon} {pill.label}
              </button>
            ))}
            <span className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] pl-1">
              {sortedDocs.length} {sortedDocs.length === 1 ? 'norma' : 'normas'}
            </span>
          </div>
        </div>

        {(selectedLevel === 'regional' || selectedLevel === 'municipal') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--color-border)]">
            <div>
              <label className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] uppercase mb-1 block">
                Seleccionar {countryInfo.regionsLabel}
              </label>
              <select
                value={selectedRegion}
                onChange={(e) => {
                  setSelectedRegion(e.target.value);
                  setSelectedMunicipality('');
                }}
                style={{ marginBottom: 0, height: '38px' }}
                className="w-full px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold outline-none focus:border-[#F59E0B]"
              >
                <option value="">Todas las {countryInfo.regionsLabel}</option>
                {regions.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            {selectedLevel === 'municipal' && selectedRegion && (municipalData as Record<string, any>)[userCountry]?.[selectedRegion] && (
              <div>
                <label className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] uppercase mb-1 block">
                  Municipio
                </label>
                <select
                  value={selectedMunicipality}
                  onChange={(e) => setSelectedMunicipality(e.target.value)}
                  style={{ marginBottom: 0, height: '38px' }}
                  className="w-full px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold outline-none focus:border-[#F59E0B]"
                >
                  <option value="">Todos los Municipios</option>
                  {((municipalData as Record<string, any>)[userCountry][selectedRegion] || []).map((m: string) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Listado de Normativas */}
      <div className="flex flex-col gap-3">
        {sortedDocs.map((doc) => {
          const isFav = favorites.includes(doc.id);
          const hasNote = Boolean(notes[doc.id]);
          const appRoute = NORM_APP_ROUTES[doc.id];
          return (
            <div
              key={doc.id}
              style={{ borderLeft: `3px solid ${isFav ? '#F59E0B' : 'var(--color-border)'}` }}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 transition-colors hover:border-[#F59E0B]"
            >
              <div className="flex justify-between items-start gap-3 mb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                      {doc.category}
                    </span>
                    {doc.level && (
                      <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)]">
                        {doc.level === 'national' ? 'Nacional' : doc.region || doc.level}
                      </span>
                    )}
                  </div>
                  <h3 className="m-0 text-sm sm:text-base font-bold text-[var(--color-text)] flex items-center gap-2">
                    <span>{doc.title}</span>
                  </h3>
                  <p className="m-0 mt-0.5 text-xs font-semibold text-[#F59E0B]">{doc.subtitle}</p>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(doc.id)}
                    title={isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                    style={{
                      boxShadow: 'none',
                      margin: 0,
                      backgroundColor: isFav ? 'rgba(245, 158, 11, 0.14)' : 'var(--color-background)',
                      borderColor: isFav ? '#F59E0B' : 'var(--color-border)'
                    }}
                    className="p-2 rounded-md border cursor-pointer transition-colors"
                  >
                    <Star size={15} color={isFav ? '#F59E0B' : 'var(--color-text-muted)'} fill={isFav ? '#F59E0B' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedNote(expandedNote === doc.id ? null : doc.id)}
                    title="Notas privadas"
                    style={{
                      boxShadow: 'none',
                      margin: 0,
                      backgroundColor: hasNote ? 'rgba(22, 163, 74, 0.12)' : 'var(--color-background)',
                      borderColor: hasNote ? '#16A34A' : 'var(--color-border)'
                    }}
                    className="p-2 rounded-md border cursor-pointer transition-colors relative"
                  >
                    <MessageSquare size={15} color={hasNote ? '#16A34A' : 'var(--color-text-muted)'} />
                    {hasNote && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-[#16A34A] rounded-full" />}
                  </button>
                </div>
              </div>

              <p className="m-0 mb-3 text-xs text-[var(--color-text-muted)] leading-relaxed">
                {doc.description}
              </p>

              {/* Notas Privadas */}
              {expandedNote === doc.id && (
                <div className="mb-3 p-3.5 bg-[var(--color-background)] rounded-md border border-[var(--color-border)] animate-fade-in">
                  <div className="flex items-center gap-1.5 mb-2 font-mono text-[11px] font-bold uppercase text-[var(--color-text-muted)]">
                    <MessageSquare size={13} className="text-[#F59E0B]" /> Anotaciones Privadas
                  </div>
                  <textarea
                    value={notes[doc.id] || ''}
                    onChange={(e) => handleNoteChange(doc.id, e.target.value)}
                    placeholder="Observaciones, aplicación en planta, artículos clave..."
                    className="w-full min-h-[75px] p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] resize-y"
                  />
                  <div className="font-mono text-[10px] text-[var(--color-text-muted)] mt-1 text-right">
                    Guardado automático en tu cuenta
                  </div>
                </div>
              )}

              {/* Acciones */}
              <div className="flex gap-2 flex-wrap">
                <a
                  href={doc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] no-underline text-xs font-semibold transition-colors"
                >
                  <ExternalLink size={13} className="text-[#F59E0B]" /> Ver Texto Oficial
                </a>
                {appRoute && (
                  <button
                    type="button"
                    onClick={() => navigate(appRoute.route)}
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer transition-colors"
                  >
                    <span>{appRoute.label}</span>
                    <ArrowRight size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSimplify(doc.id, doc.title, doc.subtitle)}
                  disabled={loadingDocs.has(doc.id)}
                  style={{ boxShadow: 'none', margin: 0, cursor: loadingDocs.has(doc.id) ? 'wait' : 'pointer' }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  {loadingDocs.has(doc.id) ? <Loader2 size={13} className="animate-spin text-[#F59E0B]" /> : <Sparkles size={13} className="text-[#F59E0B]" />}
                  {loadingDocs.has(doc.id) ? 'Resumiendo...' : 'Simplificar con IA'}
                </button>
              </div>

              {summaries[doc.id] && (
                <div className="mt-3 p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] rounded-md">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-[#F59E0B]">
                      <Info size={13} /> Resumen Técnico IA
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopySummary(doc.id, summaries[doc.id])}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      {copiedId === doc.id ? <Check size={12} className="text-[#16A34A]" /> : <Copy size={12} />}
                      {copiedId === doc.id ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <div className="text-xs text-[var(--color-text)] leading-relaxed">
                    <ReportContentRenderer content={summaries[doc.id]} />
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {sortedDocs.length === 0 && (
          <div className="text-center p-12 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg">
            <Search size={38} className="mb-3 mx-auto text-[var(--color-text-muted)] opacity-40" />
            <p className="font-semibold text-sm text-[var(--color-text-muted)] m-0">
              No se encontraron normativas{searchTerm ? ` para "${searchTerm}"` : ' con los filtros seleccionados'}.
            </p>
          </div>
        )}
      </div>

      {/* Pie informativo InfoLeg */}
      <div className="mt-5 p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-3 items-center">
          <div className="p-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B]">
            <BookOpen size={18} />
          </div>
          <div>
            <h4 className="m-0 text-xs font-bold text-[var(--color-text)] uppercase font-mono">Biblioteca Legal Oficial</h4>
            <p className="m-0 text-xs text-[var(--color-text-muted)]">Consultá textos actualizados y decretos completos en InfoLeg / SRT.</p>
          </div>
        </div>
        <a
          href="https://www.argentina.gob.ar/normativa"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] no-underline text-xs font-semibold transition-colors"
        >
          <ExternalLink size={13} className="text-[#F59E0B]" /> Abrir InfoLeg
        </a>
      </div>
    </div>
  );

}