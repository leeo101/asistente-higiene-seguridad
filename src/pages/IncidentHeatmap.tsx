import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Map, Upload, Save, Trash2, PlusCircle, AlertTriangle, Calendar,
  MapPin, Printer, Download, ShieldAlert, Plus
} from 'lucide-react';
import toast from 'react-hot-toast';
import PremiumHeader from '../components/PremiumHeader';
import ConfirmModal from '../components/ConfirmModal';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { compressImage } from '../utils/imageCompressor';
import { printElementAsDocument } from '../utils/pdfHelper';
import { downloadCSV } from '../services/exportCsv';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  type HeatPoint,
  type HeatmapData,
  filterHeatmapsByCompany,
  summarizeHeatPoints,
  buildHeatmapCapaPayload,
  buildHeatmapCsvRows,
} from '../utils/heatmapHelpers';

const STORAGE_KEY = 'incident_heatmap_db';

export default function IncidentHeatmap() {
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  const [editingMapId, setEditingMapId] = useState<string | null>(null);
  const [mapImage, setMapImage] = useState<string | null>(null);
  const [points, setPoints] = useState<HeatPoint[]>([]);
  const [title, setTitle] = useState('');
  const [savedMaps, setSavedMaps] = useState<HeatmapData[]>([]);
  const [activeSeverity, setActiveSeverity] = useState<'baja' | 'media' | 'alta'>('alta');
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);
  const [editingPointId, setEditingPointId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type: 'discard' | 'delete' | '';
    targetId?: string;
  }>({ isOpen: false, type: '' });

  const containerRef = useRef<HTMLDivElement>(null);

  const loadSavedMaps = () => {
    setSavedMaps(safeGetLocalStorage<HeatmapData[]>(STORAGE_KEY, []));
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    loadSavedMaps();
  }, [syncPulse]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === STORAGE_KEY) loadSavedMaps();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const companyMaps = useMemo(
    () => filterHeatmapsByCompany(savedMaps, activeCompany),
    [savedMaps, activeCompany]
  );

  const pointsSummary = useMemo(() => summarizeHeatPoints(points), [points]);

  const persistMaps = (updated: HeatmapData[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      syncCollection(STORAGE_KEY, updated);
      setSavedMaps(updated);
      return true;
    } catch (err) {
      console.error('[IncidentHeatmap] Error saving maps:', err);
      toast.error('Espacio local insuficiente para guardar el plano. Probá con una imagen más liviana.');
      return false;
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const toastId = toast.loading('Optimizando plano base...');
    try {
      const compressed = await compressImage(file, { maxDimension: 1400, quality: 0.8 });
      if (!compressed) throw new Error('No se pudo procesar la imagen');
      setEditingMapId(null);
      setMapImage(compressed);
      setPoints([]);
      setTitle(activeCompany?.name ? `${activeCompany.name} — Plano de Incidentes` : '');
      toast.success('Plano cargado y optimizado', { id: toastId });
    } catch {
      const reader = new FileReader();
      reader.onload = (event) => {
        setEditingMapId(null);
        setMapImage(event.target?.result as string);
        setPoints([]);
        setTitle(activeCompany?.name ? `${activeCompany.name} — Plano de Incidentes` : '');
        toast.success('Plano cargado', { id: toastId });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!mapImage || !containerRef.current) return;
    if ((e.target as HTMLElement).closest('.hotspot-marker')) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const newPoint: HeatPoint = {
      id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      severity: activeSeverity,
      description: `Incidente de severidad ${activeSeverity}`,
    };

    setPoints((prev) => [...prev, newPoint]);
    setEditingPointId(newPoint.id);
    toast.success('Foco agregado. Podés editar su descripción en el panel lateral.');
  };

  const handleRemovePoint = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPoints((prev) => prev.filter((p) => p.id !== id));
    if (editingPointId === id) setEditingPointId(null);
  };

  const handleSave = () => {
    if (!mapImage) {
      toast.error('Subí un plano base primero');
      return;
    }
    if (!title.trim()) {
      toast.error('Agregá un título al mapa');
      return;
    }

    const nowIso = new Date().toISOString();
    let updated: HeatmapData[];
    let isUpdate = false;

    if (editingMapId && savedMaps.some((m) => m.id === editingMapId)) {
      isUpdate = true;
      updated = savedMaps.map((m) =>
        m.id === editingMapId
          ? {
              ...m,
              companyId: m.companyId || activeCompany?.id || undefined,
              companyName: m.companyName || activeCompany?.name || undefined,
              title: title.trim(),
              image: mapImage,
              points,
              updatedAt: nowIso,
            }
          : m
      );
    } else {
      const newMap: HeatmapData = {
        id: `hm-${Date.now()}`,
        companyId: activeCompany?.id || undefined,
        companyName: activeCompany?.name || undefined,
        title: title.trim(),
        image: mapImage,
        points,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setEditingMapId(newMap.id);
      updated = [newMap, ...savedMaps];
    }

    if (persistMaps(updated)) {
      toast.success(isUpdate ? 'Mapa de calor actualizado correctamente' : 'Mapa de calor guardado correctamente');
    }
  };

  const loadMap = (m: HeatmapData) => {
    setEditingMapId(m.id);
    setMapImage(m.image);
    setPoints(Array.isArray(m.points) ? m.points : []);
    setTitle(m.title);
    setEditingPointId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetEditor = () => {
    setEditingMapId(null);
    setMapImage(null);
    setPoints([]);
    setTitle('');
    setEditingPointId(null);
  };

  const handleConfirmModal = () => {
    if (confirmState.type === 'discard') {
      handleResetEditor();
      toast.success('Plano descartado');
    } else if (confirmState.type === 'delete' && confirmState.targetId) {
      const updated = savedMaps.filter((m) => m.id !== confirmState.targetId);
      if (persistMaps(updated)) {
        toast.success('Mapa eliminado');
        if (editingMapId === confirmState.targetId) {
          handleResetEditor();
        }
      }
    }
    setConfirmState({ isOpen: false, type: '' });
  };

  const handleCreateCapaForPoint = async (point: HeatPoint, index: number) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildHeatmapCapaPayload(title || 'Mapa de Calor', point, index, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    await syncCollection('ehs_capa_db', updated);
    toast.success(`Acción CAPA generada para el Foco #${index}`);
  };

  const handleExportCSV = () => {
    if (points.length === 0) {
      toast.error('No hay focos marcados en el plano para exportar.');
      return;
    }
    downloadCSV(
      buildHeatmapCsvRows(title || 'Mapa de Calor', points, activeCompany?.name || ''),
      `mapa_calor_${(title || 'planta').replace(/[^a-zA-Z0-9_-]+/g, '_')}`,
      {
        numero: 'N° Foco',
        mapa: 'Mapa / Plano',
        empresa: 'Empresa',
        severidad: 'Severidad',
        coordX: 'Coord. X',
        coordY: 'Coord. Y',
        descripcion: 'Descripción del Incidente',
      }
    );
  };

  const handlePrintPdf = async () => {
    if (!mapImage) {
      toast.error('Cargá un plano primero para imprimir.');
      return;
    }
    const toastId = toast.loading('Preparando impresión del Mapa de Calor...');
    try {
      await printElementAsDocument('heatmap-printable-area', `Mapa_Calor_${title || 'Planta'}`, true);
      toast.dismiss(toastId);
    } catch {
      toast.dismiss(toastId);
      window.print();
    }
  };

  const getSeverityColor = (sev: string) => {
    if (sev === 'alta') return '#ef4444';
    if (sev === 'media') return '#f59e0b';
    return '#3b82f6';
  };

  const getSeverityLabel = (sev: string) => {
    if (sev === 'alta') return 'Alta (Crítica)';
    if (sev === 'media') return 'Media (Moderada)';
    return 'Baja (Leve)';
  };

  return (
    <div className="container max-w-[1200px] mx-auto px-4 pb-32 animate-fade-in">
      <style>{`
        @keyframes pulse-ring {
          0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0.85; }
          50% { transform: translate(-50%, -50%) scale(1.15); opacity: 0.35; }
          100% { transform: translate(-50%, -50%) scale(0.5); opacity: 0.85; }
        }
        @keyframes pulse-center {
          0% { transform: translate(-50%, -50%) scale(0.95); }
          50% { transform: translate(-50%, -50%) scale(1.1); }
          100% { transform: translate(-50%, -50%) scale(0.95); }
        }
        .ring-pulse { animation: pulse-ring 2s infinite ease-in-out; }
        .center-pulse { animation: pulse-center 1.8s infinite ease-in-out; }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: #475569; }
      `}</style>

      <PremiumHeader
        title="Mapa de Calor de Incidentes"
        subtitle="Identificá visualmente zonas críticas y focos de riesgo en tu planta"
        icon={<AlertTriangle size={32} color="#ffffff" />}
        logoSrc="/logos/mapa-calor.png"
        color="linear-gradient(135deg, #f97316 0%, #ea580c 50%, #c2410c 100%)"
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mt-6">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Focos en Plano</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{pointsSummary.total}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/50 shadow-sm">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400">Alta (Crítica)</span>
          <div className="text-2xl font-black text-red-600 dark:text-red-400 mt-1">{pointsSummary.alta}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-900/50 shadow-sm">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">Media (Moderada)</span>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pointsSummary.media}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-900/50 shadow-sm">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">Baja (Leve)</span>
          <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{pointsSummary.baja}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 mt-6">
        {/* Left Panel: Map Editor */}
        <div className="flex flex-col gap-4">
          {!mapImage ? (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-10 md:p-16 text-center border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all hover:scale-[1.01] shadow-sm">
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" id="upload-base-map" />
              <label htmlFor="upload-base-map" className="cursor-pointer flex flex-col items-center">
                <div className="w-16 h-16 bg-orange-100 dark:bg-orange-950/50 text-orange-600 rounded-2xl flex items-center justify-center mb-6">
                  <Upload size={32} />
                </div>
                <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 mb-2">Subir Plano Base</h3>
                <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm">
                  Subí una imagen (JPG, PNG) del croquis o planta para mapear los puntos calientes de incidentes. Se optimiza automáticamente.
                </p>
              </label>
            </div>
          ) : (
            <div id="heatmap-printable-area" className="bg-white dark:bg-slate-800 rounded-3xl p-4 md:p-6 flex flex-col gap-4 shadow-sm border border-slate-200 dark:border-slate-700">
              <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-2.5 no-print">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título del Mapa (Ej: Planta Baja - Incidentes 2026)"
                  className="w-full md:flex-1 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-extrabold text-base outline-none focus:border-orange-500 transition-colors"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="px-3 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white border-none text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
                    title="Imprimir / Guardar PDF"
                  >
                    <Printer size={16} /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-none text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
                    title="Exportar focos a Excel / CSV"
                  >
                    <Download size={16} /> Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmState({ isOpen: true, type: 'discard' })}
                    style={{ backgroundColor: '#fee2e2', color: '#dc2626', border: 'none' }}
                    className="p-2.5 rounded-xl cursor-pointer hover:bg-red-200 transition-colors flex items-center justify-center"
                    title="Descartar plano actual"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>

              <div className="hidden print:block mb-2">
                <h2 className="text-lg font-black text-slate-900 m-0">{title || 'Mapa de Calor de Incidentes'}</h2>
                <p className="text-xs text-slate-600 m-0">
                  {activeCompany?.name ? `${activeCompany.name} • ` : ''}Total focos: {pointsSummary.total} (Alta: {pointsSummary.alta} | Media: {pointsSummary.media} | Baja: {pointsSummary.baja})
                </p>
              </div>

              <div
                ref={containerRef}
                onClick={handleMapClick}
                className="relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-crosshair bg-slate-950 shadow-inner"
              >
                <img
                  src={mapImage}
                  alt="Plano Base"
                  className="w-full h-auto block select-none pointer-events-none"
                />

                {points.map((p, idx) => {
                  const color = getSeverityColor(p.severity);
                  const isHovered = hoveredPointId === p.id || editingPointId === p.id;

                  return (
                    <div
                      key={p.id}
                      className="absolute hotspot-marker"
                      style={{
                        left: `${p.x}%`,
                        top: `${p.y}%`,
                        zIndex: isHovered ? 30 : 10,
                        transform: 'translate(-50%, -50%)',
                        pointerEvents: 'auto',
                      }}
                    >
                      <div
                        className="absolute rounded-full ring-pulse"
                        style={{
                          width: isHovered ? '70px' : '45px',
                          height: isHovered ? '70px' : '45px',
                          background: `radial-gradient(circle, ${color}35 0%, transparent 75%)`,
                          transform: 'translate(-50%, -50%)',
                          transition: 'all 0.2s',
                        }}
                      />
                      <div
                        className="absolute rounded-full ring-pulse"
                        style={{
                          width: isHovered ? '50px' : '30px',
                          height: isHovered ? '50px' : '30px',
                          background: `radial-gradient(circle, ${color}70 0%, transparent 70%)`,
                          transform: 'translate(-50%, -50%)',
                          animationDelay: '0.5s',
                          transition: 'all 0.2s',
                        }}
                      />
                      <div
                        className="absolute w-6 h-6 rounded-full bg-white border-2 shadow-md center-pulse cursor-pointer flex items-center justify-center hover:scale-125 transition-transform text-[10px] font-black"
                        style={{
                          borderColor: color,
                          color,
                          transform: 'translate(-50%, -50%)',
                        }}
                        title={`#${idx + 1} (${getSeverityLabel(p.severity)}): ${p.description}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingPointId(editingPointId === p.id ? null : p.id);
                        }}
                        onMouseEnter={() => setHoveredPointId(p.id)}
                        onMouseLeave={() => setHoveredPointId(null)}
                      >
                        {idx + 1}
                      </div>

                      {isHovered && p.description && (
                        <div className="no-print absolute left-1/2 -translate-x-1/2 bottom-5 whitespace-nowrap max-w-[220px] truncate bg-slate-900/95 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-xl border border-white/15 pointer-events-none">
                          #{idx + 1}: {p.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 no-print">
                <span className="flex items-center gap-1.5">
                  <MapPin size={14} className="text-orange-500" /> Focos en plano: {points.length}
                </span>
                <span>Hacé clic sobre el plano para posicionar un foco numerado.</span>
              </div>

              {/* Tabla de focos visible al imprimir */}
              {points.length > 0 && (
                <div className="hidden print:block mt-3 border-t border-slate-300 pt-2">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="p-1.5 text-left border border-slate-300">#</th>
                        <th className="p-1.5 text-left border border-slate-300">Severidad</th>
                        <th className="p-1.5 text-left border border-slate-300">Descripción del Foco</th>
                      </tr>
                    </thead>
                    <tbody>
                      {points.map((p, idx) => (
                        <tr key={p.id}>
                          <td className="p-1.5 border border-slate-300 font-bold">{idx + 1}</td>
                          <td className="p-1.5 border border-slate-300 font-bold">{getSeverityLabel(p.severity)}</td>
                          <td className="p-1.5 border border-slate-300">{p.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Side Tools */}
        <div className="flex flex-col gap-6 no-print">
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col gap-4">
            <h3 className="m-0 text-base font-black flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
              <PlusCircle size={20} className="text-orange-500" /> Opciones de Foco
            </h3>

            <div>
              <label className="text-[0.7rem] font-extrabold text-slate-400 block mb-2 uppercase tracking-wider">Gravedad del Foco</label>
              <div className="flex flex-col gap-2">
                {[
                  { id: 'alta', label: 'Alta (Crítica)', color: '#ef4444', emoji: '🔴' },
                  { id: 'media', label: 'Media (Moderada)', color: '#f59e0b', emoji: '🟠' },
                  { id: 'baja', label: 'Baja (Leve)', color: '#3b82f6', emoji: '🔵' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setActiveSeverity(s.id as any)}
                    style={{
                      borderColor: activeSeverity === s.id ? s.color : 'transparent',
                      background: activeSeverity === s.id ? `${s.color}15` : 'transparent',
                      color: activeSeverity === s.id ? s.color : 'var(--color-text)',
                    }}
                    className="p-3 rounded-2xl text-sm font-extrabold text-left border-2 cursor-pointer transition-all flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-900/50"
                  >
                    <span>{s.emoji}</span>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={handleSave}
                style={{
                  background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                  color: '#ffffff',
                  opacity: mapImage ? 1 : 0.5,
                  border: 'none',
                }}
                className="w-full p-3.5 rounded-2xl font-black text-sm cursor-pointer flex items-center justify-center gap-2 shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all"
              >
                <Save size={18} /> {editingMapId ? 'Actualizar Mapa de Calor' : 'Guardar Mapa de Calor'}
              </button>

              {editingMapId && (
                <button
                  type="button"
                  onClick={handleResetEditor}
                  className="w-full p-2.5 rounded-xl font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-none hover:opacity-90"
                >
                  <Plus size={15} /> Crear Nuevo Plano
                </button>
              )}
            </div>
          </div>

          {/* Incident Points List Panel */}
          {mapImage && points.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col gap-4">
              <h3 className="m-0 text-base font-black flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
                <MapPin size={20} className="text-orange-500" /> Focos Registrados ({points.length})
              </h3>

              <div className="flex flex-col gap-3 max-h-[320px] overflow-y-auto custom-scrollbar pr-1">
                {points.map((p, idx) => {
                  const color = getSeverityColor(p.severity);
                  const isEditing = editingPointId === p.id;

                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl border-2 transition-all flex flex-col gap-2 relative bg-slate-50 dark:bg-slate-900"
                      style={{
                        borderColor: isEditing ? color : 'var(--color-input-border, #e2e8f0)',
                        boxShadow: isEditing ? `${color}15 0px 4px 12px` : 'none',
                      }}
                      onMouseEnter={() => setHoveredPointId(p.id)}
                      onMouseLeave={() => setHoveredPointId(null)}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center text-white"
                            style={{ backgroundColor: color }}
                          >
                            {idx + 1}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[0.6rem] font-extrabold uppercase"
                            style={{ background: `${color}15`, color }}
                          >
                            {getSeverityLabel(p.severity)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleCreateCapaForPoint(p, idx + 1)}
                            title="Derivar este foco a CAPA"
                            className="px-1.5 py-0.5 rounded-md bg-orange-600/15 text-orange-600 dark:text-orange-400 border-none cursor-pointer font-bold text-[10px] flex items-center gap-0.5"
                          >
                            <ShieldAlert size={11} /> CAPA
                          </button>
                          <button
                            onClick={() => setEditingPointId(isEditing ? null : p.id)}
                            style={{ color: isEditing ? '#10b981' : '#3b82f6', border: 'none', background: 'transparent' }}
                            className="p-1 cursor-pointer font-bold text-xs"
                          >
                            {isEditing ? 'Listo' : 'Editar'}
                          </button>
                          <button
                            onClick={(e) => handleRemovePoint(p.id, e)}
                            style={{ color: '#ef4444', border: 'none', background: 'transparent' }}
                            className="p-1 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="flex flex-col gap-2 mt-1">
                          <textarea
                            value={p.description}
                            onChange={(e) => {
                              setPoints((prev) =>
                                prev.map((item) => (item.id === p.id ? { ...item, description: e.target.value } : item))
                              );
                            }}
                            className="p-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold focus:border-orange-500 outline-none resize-none h-16"
                            placeholder="Describa el incidente..."
                          />
                          <div className="flex gap-1">
                            {(['alta', 'media', 'baja'] as const).map((s) => (
                              <button
                                key={s}
                                onClick={() => {
                                  setPoints((prev) =>
                                    prev.map((item) => (item.id === p.id ? { ...item, severity: s } : item))
                                  );
                                }}
                                className="flex-1 py-1 text-[0.65rem] font-bold rounded-lg cursor-pointer border"
                                style={{
                                  backgroundColor: p.severity === s ? getSeverityColor(s) : 'transparent',
                                  color: p.severity === s ? '#ffffff' : 'var(--color-text)',
                                  borderColor: getSeverityColor(s),
                                }}
                              >
                                {s === 'alta' ? 'Alta' : s === 'media' ? 'Media' : 'Baja'}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="m-0 text-xs font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                          {p.description || 'Sin descripción'}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Saved Maps Gallery */}
          {companyMaps.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col gap-4">
              <h3 className="m-0 text-base font-black flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
                <Map size={20} className="text-orange-500" /> Mapas Guardados ({companyMaps.length})
              </h3>
              <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto custom-scrollbar pr-1">
                {companyMaps.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => loadMap(m)}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col gap-2 group relative overflow-hidden ${
                      editingMapId === m.id
                        ? 'bg-orange-50 dark:bg-orange-950/30 border-orange-500'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-orange-300 dark:hover:border-orange-800'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="m-0 text-sm font-black text-slate-800 dark:text-slate-100 flex-1 truncate pr-6">{m.title}</h4>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmState({ isOpen: true, type: 'delete', targetId: m.id });
                        }}
                        className="absolute right-3 top-3 text-slate-400 hover:text-red-500 bg-transparent border-none cursor-pointer p-1"
                        title="Eliminar Mapa"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="text-[0.7rem] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-between mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar size={12} /> {new Date(m.updatedAt || m.createdAt).toLocaleDateString('es-AR')}
                      </span>
                      <span className="bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-md">
                        {m.points.length} focos
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState({ isOpen: false, type: '' })}
        onConfirm={handleConfirmModal}
        title={confirmState.type === 'discard' ? '¿Descartar plano actual?' : '¿Eliminar Mapa de Calor?'}
        message={
          confirmState.type === 'discard'
            ? 'Se limpiarán el plano y los focos no guardados en pantalla.'
            : 'Esta acción no se puede deshacer y eliminará el mapa del registro.'
        }
        iconEmoji="🗑️"
      />
    </div>
  );
}
