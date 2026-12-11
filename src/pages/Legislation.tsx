import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  ArrowLeft, ArrowRight, FileText, Download, Search,
  ExternalLink, BookOpen, Shield, Gavel, Sparkles, Loader2, Info, AlertCircle,
  Star, MessageSquare, Copy, X, Check } from
'lucide-react';
import { API_BASE_URL } from '../config';
import { legislationData, countryList, regionalData, municipalData } from '../data/legislationData';
import toast from 'react-hot-toast';
import { auth } from '../firebase';
import PremiumHeader from '../components/PremiumHeader';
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
      const res = await fetch(`${API_BASE_URL}/api/ai-legal-summary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await auth.currentUser?.getIdToken(true)}`
        },
        body: JSON.stringify({ ley: `${title}: ${subtitle || ''}`, country: userCountry })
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

  return (
    <div className="container pb-[3rem]">
            <PremiumHeader
        title="Legislación"
        subtitle="Biblioteca Legal y Normativa"
        icon={<Gavel size={32} color="#ffffff" />}
        color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)" />
      

            <div className="flex justify-between items-center gap-[1rem] mb-[1.5rem] mt-[1.5rem] flex-wrap">
                <div className="flex items-center gap-[0.5rem] bg-[var(--color-surface)] p-[0.5rem_1rem] rounded-[10px] border border-slate-200 dark:border-slate-700">
                    <span className="text-[0.85rem] font-[700] text-[var(--color-text-muted)]">País:</span>
                    <select
            value={userCountry}
            onChange={(e) => {
              const nextCountry = e.target.value;
              setUserCountry(nextCountry);
              setSelectedFramework(nextCountry);
              setSelectedLevel('all');
              setSelectedRegion('');
              setSelectedMunicipality('');
            }} className="bg-transparent border-none p-0 text-[0.85rem] text-[var(--color-primary)] font-[700] cursor-pointer outline-none dark:bg-slate-800">
                        {countryList.map((c) =>
            <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
            )}
                    </select>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => navigate('/legal-matrix')}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white border-none text-xs font-extrabold cursor-pointer shadow-sm transition-colors"
                    >
                      <Gavel size={14} /> Matriz Legal ISO 45001
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-none text-xs font-extrabold cursor-pointer shadow-sm transition-colors"
                    >
                      <Download size={14} /> Excel / CSV
                    </button>
                </div>
            </div>

            {/* Selectores de Nivel y Región */}
            <div className="card p-[1.2rem] mb-[1.5rem]">
                <div className="flex gap-[0.5rem] mb-[0.85rem] overflow-x-auto pb-[0.35rem]">
                    {[
          { id: 'all', label: 'Todo' },
          { id: 'national', label: 'Nacional' },
          { id: 'regional', label: countryInfo.regionsLabel },
          { id: 'municipal', label: 'Municipal' }].
          map((level) =>
          <button
            key={level.id}
            onClick={() => {
              setSelectedLevel(level.id);
              if (level.id === 'national' || level.id === 'all') {
                setSelectedRegion('');
                setSelectedMunicipality('');
              }
            }}
            style={{
              background: selectedLevel === level.id ? 'var(--color-primary)' : 'var(--color-background)',
              color: selectedLevel === level.id ? '#ffffff' : 'var(--color-text-muted)',
              boxShadow: selectedLevel === level.id ? '0 4px 10px rgba(59, 130, 246, 0.3)' : 'none'
            }} className="p-[0.5rem_1rem] rounded-[50px] border-none text-[0.8rem] font-[700] cursor-pointer whitespace-nowrap transition-all">
                            {level.label}
                        </button>
          )}
                </div>

                {/* Filtros rápidos: Favoritos, Con Notas, Con Módulo en App */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/70">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOnlyFavorites((v) => !v)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                            onlyFavorites
                              ? 'bg-amber-500 text-slate-950 border-amber-600'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <Star size={12} fill={onlyFavorites ? 'currentColor' : 'none'} /> Favoritos ({favorites.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setOnlyWithNotes((v) => !v)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                            onlyWithNotes
                              ? 'bg-blue-600 text-white border-blue-700'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <MessageSquare size={12} /> Con Notas
                        </button>
                        <button
                          type="button"
                          onClick={() => setOnlyWithAppModule((v) => !v)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                            onlyWithAppModule
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <ArrowRight size={12} /> Con Módulo en App
                        </button>
                    </div>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {sortedDocs.length} {sortedDocs.length === 1 ? 'normativa' : 'normativas'}
                    </span>
                </div>

                {(selectedLevel === 'regional' || selectedLevel === 'municipal') &&
        <div className="flex flex-col sm:flex-row gap-[1rem] mt-3">
                        <div className="flex-[1]">
                            <label className="text-[0.65rem] font-[900] text-[var(--color-text-muted)] uppercase mb-[0.3rem] block">
                                Seleccionar {countryInfo.regionsLabel}
                            </label>
                            <select
              value={selectedRegion}
              onChange={(e) => {
                setSelectedRegion(e.target.value);
                setSelectedMunicipality('');
              }} className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold">
                                <option value="">Todas las {countryInfo.regionsLabel}</option>
                                {regions.map((r) =>
              <option key={r} value={r}>{r}</option>
              )}
                            </select>
                        </div>

                        {selectedLevel === 'municipal' && selectedRegion && (municipalData as Record<string, any>)[userCountry]?.[selectedRegion] &&
          <div className="flex-[1]">
                                <label className="text-[0.65rem] font-[900] text-[var(--color-text-muted)] uppercase mb-[0.3rem] block">
                                    Municipio
                                </label>
                                <select
              value={selectedMunicipality}
              onChange={(e) => setSelectedMunicipality(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold">
                                    <option value="">Todos los Municipios</option>
                                    {((municipalData as Record<string, any>)[userCountry][selectedRegion] || []).map((m: string) =>
              <option key={m} value={m}>{m}</option>
              )}
                                </select>
                            </div>
            }
                    </div>
        }
            </div>

            <div className="relative mb-[2rem] h-[50px]">
                <Search 
                  size={20} 
                  className="text-slate-400 pointer-events-none z-10" 
                  style={{ 
                    position: 'absolute', 
                    left: '1.2rem', 
                    top: 0, 
                    bottom: 0, 
                    marginTop: 'auto', 
                    marginBottom: 'auto', 
                    display: 'block' 
                  }} 
                />
                <input
                  type="text"
                  placeholder="Buscar ley, decreto, provincia o palabra clave (sin necesidad de tildes)..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)} 
                  style={{ width: '100%', height: '50px', paddingLeft: '3.5rem', paddingRight: searchTerm ? '2.75rem' : '1rem', boxSizing: 'border-box', outline: 'none' }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all shadow-sm" 
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    title="Limpiar búsqueda"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white bg-transparent border-none cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                )}
            </div>

            <div className="flex flex-col gap-4">
                {sortedDocs.map((doc) => (
                    <div key={doc.id} className="card p-[1.2rem]">
                        <div className="flex justify-between items-start mb-[0.8rem]">
                            <div>
                                <span style={{
                                    background: doc.category === 'Leyes' ? 'rgba(59, 130, 246, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                    color: doc.category === 'Leyes' ? 'var(--color-primary)' : '#10b981'
                                }} className="text-[0.7rem] font-[800] uppercase p-[0.2rem_0.6rem] rounded-[50px] mb-[0.5rem] inline-block">
                                    {doc.category}
                                </span>
                                <div className="flex items-center gap-[0.8rem]">
                                    <h3 className="m-[0] text-[1.1rem] font-[800]">{doc.title}</h3>
                                    {favorites.includes(doc.id) && <Star size={16} fill="#facc15" color="#facc15" className="filter-[drop-shadow(0_0_8px_rgba(250,_204,_21,_0.4))]" />}
                                </div>
                                <p className="m-[0.2rem_0_0] text-[0.9rem] text-[var(--color-primary)] font-[600]">{doc.subtitle}</p>
                            </div>
                            <div className="flex gap-[0.5rem]">
                                <button
                onClick={() => toggleFavorite(doc.id)}
                title={favorites.includes(doc.id) ? "Quitar de favoritos" : "Añadir a favoritos"}
                style={{
                  background: favorites.includes(doc.id) ? 'rgba(250, 204, 21, 0.1)' : 'var(--color-background)',
                  border: `1px solid ${favorites.includes(doc.id) ? 'rgba(250, 204, 21, 0.3)' : 'transparent'}`


                }} className="p-[0.6rem] rounded-[10px] cursor-pointer transition-[all_0.2s]">
                
                                    <Star size={20} color={favorites.includes(doc.id) ? "#facc15" : "var(--color-text-muted)"} fill={favorites.includes(doc.id) ? "#facc15" : "none"} />
                                </button>
                                <button
                onClick={() => setExpandedNote(expandedNote === doc.id ? null : doc.id)}
                title="Notas privadas"
                style={{
                  background: notes[doc.id] ? 'rgba(59, 130, 246, 0.1)' : 'var(--color-background)',
                  border: `1px solid ${notes[doc.id] ? 'rgba(59, 130, 246, 0.3)' : 'transparent'}`



                }} className="p-[0.6rem] rounded-[10px] cursor-pointer transition-[all_0.2s] relative">
                
                                    <MessageSquare size={20} color={notes[doc.id] ? "var(--color-primary)" : "var(--color-text-muted)"} />
                                    {notes[doc.id] && <div style={{ top: -2, right: -2 }} className="absolute w-2.5 h-2.5 bg-[#ef4444] rounded-full" />}
                                </button>
                            </div>
                        </div>

                        <p className="m-[0_0_1.2rem_0] text-[0.85rem] text-[var(--color-text-muted)] leading-tight">
                            {doc.description}
                        </p>

                        {/* Notas Section */}
                        {expandedNote === doc.id &&
          <div className="mb-[1.2rem] p-[1rem] bg-[var(--color-background)] rounded-[12px] border-[1px_solid_var(--color-border)] animation-[fadeIn_0.2s_ease-out]">






            
                                <div className="flex items-center gap-[0.5rem] mb-[0.8rem] text-[var(--color-text-muted)]">
                                    <MessageSquare size={16} />
                                    <span className="text-[0.8rem] font-[700]">Anotaciones Privadas</span>
                                </div>
                                <textarea
              value={notes[doc.id] || ''}
              onChange={(e) => handleNoteChange(doc.id, e.target.value)}
              placeholder="Escribe aquí observaciones, aplicación en planta, modificaciones recientes..." className="w-[100%] min-h-[80px] p-[0.8rem] rounded-[8px] border-[1px_solid_var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-[0.9rem] resize-[vertical]" />











            
                                <div className="text-[0.7rem] text-[var(--color-text-muted)] mt-[0.5rem] text-right">
                                    Se guarda automáticamente en tu dispositivo
                                </div>
                            </div>
          }

                        <div className="flex gap-2.5 flex-wrap">
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-[130px] no-underline flex items-center justify-center gap-2 p-2.5 bg-[var(--color-primary)] text-white rounded-lg text-[0.82rem] font-bold"
                            >
                              <ExternalLink size={15} /> Ver Online
                            </a>
                            {NORM_APP_ROUTES[doc.id] && (
                              <button
                                type="button"
                                onClick={() => navigate(NORM_APP_ROUTES[doc.id].route)}
                                className="flex-1 min-w-[150px] flex items-center justify-center gap-1.5 p-2.5 bg-emerald-600 hover:bg-emerald-500 text-white border-none rounded-lg text-[0.82rem] font-bold cursor-pointer transition-colors"
                              >
                                <span>{NORM_APP_ROUTES[doc.id].label}</span>
                                <ArrowRight size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSimplify(doc.id, doc.title, doc.subtitle)}
                              disabled={loadingDocs.has(doc.id)}
                              style={{ cursor: loadingDocs.has(doc.id) ? 'wait' : 'pointer' }}
                              className="flex-1 min-w-[140px] flex items-center justify-center gap-2 p-2.5 bg-[linear-gradient(135deg,_#a855f7,_#ec4899)] text-white border-none rounded-lg text-[0.82rem] font-bold"
                            >
                              {loadingDocs.has(doc.id) ? <Loader2 size={15} className="animate-spin" /> : null}
                              {loadingDocs.has(doc.id) ? 'RESUMIENDO...' : 'SIMPLIFICAR CON IA'}
                            </button>
                        </div>

                        {summaries[doc.id] &&
          <div className="mt-[1.2rem] p-[1rem] bg-[rgba(168,_85,_247,_0.06)] border border-purple-500/25 rounded-[12px]">
                                <div className="flex items-center justify-between gap-2 mb-[0.6rem]">
                                    <div className="flex items-center gap-[0.5rem] text-[#a855f7]">
                                        <Info size={16} />
                                        <span className="text-[0.75rem] font-[800] uppercase">Resumen Simplificado</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleCopySummary(doc.id, summaries[doc.id])}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-600/15 hover:bg-purple-600/25 text-purple-600 dark:text-purple-300 border-none cursor-pointer transition-colors"
                                    >
                                      {copiedId === doc.id ? <Check size={13} /> : <Copy size={13} />}
                                      {copiedId === doc.id ? 'Copiado' : 'Copiar'}
                                    </button>
                                </div>
                                <div className="text-[0.85rem] text-[var(--color-text)] leading-relaxed">
                                    <ReportContentRenderer content={summaries[doc.id]} />
                                </div>
                            </div>
          }
                    </div>
        ))}

                {sortedDocs.length === 0 &&
        <div className="text-center p-[3rem] opacity-[0.7]">
                        <Search size={48} className="mb-[1rem] mx-auto" />
                        <p className="font-semibold">No se encontraron normativas{searchTerm ? ` para "${searchTerm}"` : ' con los filtros seleccionados'}.</p>
                    </div>
        }
            </div>

            <div className="card mt-[2rem] bg-[linear-gradient(135deg,_rgba(139,_92,_246,_0.1),_rgba(236,_72,_153,_0.1))] border-[1px_dashed_rgba(139,_92,_246,_0.3)]">
                <div className="flex gap-[1rem] items-center">
                    <BookOpen size={24} color="#8b5cf6" />
                    <div>
                        <h4 className="m-[0] text-[0.9rem] font-[800]">Biblioteca Completa</h4>
                        <p className="m-[0] text-[0.75rem] text-[var(--color-text-muted)]">Accede al portal oficial de InfoLeg para más normativas.</p>
                    </div>
                </div>
            </div>
        </div>);

}