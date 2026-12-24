import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Map, Upload, Save, Trash2, PlusCircle, AlertTriangle, Calendar,
  MapPin, Printer, Download, ShieldAlert, Plus
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModuleHeader from '../components/ModuleHeader';
import ConfirmModal from '../components/ConfirmModal';
import CompanyLogo from '../components/CompanyLogo';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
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
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 animate-fade-in">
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

      <div className="no-print">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Mapa de Calor' }
          ]}
          title="Mapa de Calor de Incidentes"
          subtitle="Mapeo georreferenciado de focos críticos, recurrencia de siniestros y derivación directa a CAPA"
          action={mapImage ? (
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
                onClick={handlePrintPdf}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Printer size={14} /> Imprimir PDF
              </button>
              <button
                type="button"
                onClick={handleSave}
                style={{ boxShadow: 'none', margin: 0 }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer transition-colors"
              >
                <Save size={14} /> {editingMapId ? 'Actualizar Mapa' : 'Guardar Mapa'}
              </button>
            </div>
          ) : undefined}
        />
      </div>

      {/* 4 Tarjetas KPI uniformes Industrial Técnico */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
        {[
          { label: 'Focos en Plano', value: pointsSummary.total, sub: `${companyMaps.length} mapa(s) guardado(s)`, dot: '#64748b', color: undefined },
          { label: 'Alta (Crítica)', value: pointsSummary.alta, sub: 'Intervención inmediata', dot: '#dc2626', color: pointsSummary.alta > 0 ? '#dc2626' : undefined },
          { label: 'Media (Moderada)', value: pointsSummary.media, sub: 'Control preventivo', dot: '#d97706', color: pointsSummary.media > 0 ? '#d97706' : undefined },
          { label: 'Baja (Leve)', value: pointsSummary.baja, sub: 'Seguimiento rutinario', dot: '#3b82f6', color: undefined }
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                {kpi.label}
              </span>
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]" style={kpi.color ? { color: kpi.color } : undefined}>
              {kpi.value}
            </div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 mt-5">
        {/* Left Panel: Map Editor */}
        <div className="flex flex-col gap-4">
          {!mapImage ? (
            <div className="bg-[var(--color-surface)] rounded-lg p-10 md:p-16 text-center border-2 border-dashed border-[var(--color-border)] hover:border-[#F59E0B] flex flex-col items-center justify-center cursor-pointer transition-colors">
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" id="upload-base-map" />
              <label htmlFor="upload-base-map" className="cursor-pointer flex flex-col items-center">
                <div className="w-14 h-14 bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] rounded-lg flex items-center justify-center mb-4">
                  <Upload size={26} />
                </div>
                <h3 className="text-base font-bold text-[var(--color-text)] mb-1.5 m-0">Subir Plano Base de Planta</h3>
                <p className="text-[var(--color-text-muted)] text-xs max-w-sm m-0 leading-relaxed">
                  Cargá una imagen (JPG, PNG) del croquis o lay-out de planta para posicionar focos de incidentes y generar el mapa de calor.
                </p>
              </label>
            </div>
          ) : (
            <div id="heatmap-printable-area" className="bg-[var(--color-surface)] rounded-lg p-4 md:p-5 flex flex-col gap-4 border border-[var(--color-border)] print:bg-white print:border-none print:p-0">
              <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-2.5 no-print">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título del Mapa (Ej: Planta Baja - Incidentes 2026)"
                  style={{ marginBottom: 0, height: '40px' }}
                  className="w-full md:flex-1 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-bold text-sm outline-none focus:border-[#F59E0B] transition-colors"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmState({ isOpen: true, type: 'discard' })}
                    style={{ boxShadow: 'none', margin: 0, height: '40px' }}
                    className="px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#DC2626] text-[var(--color-text-muted)] hover:text-[#DC2626] cursor-pointer transition-colors inline-flex items-center gap-1.5 text-xs font-semibold"
                    title="Descartar plano actual"
                  >
                    <Trash2 size={14} /> Descartar
                  </button>
                </div>
              </div>

              {/* Encabezado Institucional visible al imprimir PDF */}
              <div className="hidden print:block mb-3">
                <div style={{ backgroundColor: '#0f172a', borderBottom: '4px solid #f59e0b' }} className="p-3.5 rounded-md text-white flex justify-between items-center gap-4">
                  <div>
                    <span style={{ color: '#f59e0b' }} className="font-mono text-[9px] font-bold uppercase tracking-widest block">
                      MAPA DE CALOR DE INCIDENTES Y FOCOS DE RIESGO · LEY 19.587 · ISO 45001
                    </span>
                    <h2 className="text-base font-black text-white m-0 mt-0.5 uppercase">{title || 'Mapa de Calor de Incidentes'}</h2>
                    <p className="font-mono text-[10px] text-slate-300 m-0 mt-0.5">
                      {activeCompany?.name ? `${activeCompany.name} · ` : ''}Emitido: {new Date().toLocaleDateString('es-AR')} · Focos: {pointsSummary.total} (Alta: {pointsSummary.alta} | Media: {pointsSummary.media} | Baja: {pointsSummary.baja})
                    </p>
                  </div>
                  <div className="bg-white px-2 py-1 rounded">
                    <CompanyLogo style={{ maxHeight: '30px', maxWidth: '100px', objectFit: 'contain' }} />
                  </div>
                </div>
              </div>

              <div
                ref={containerRef}
                onClick={handleMapClick}
                className="relative w-full rounded-md overflow-hidden border border-[var(--color-border)] cursor-crosshair bg-[#0B0D10]"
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
                        className="absolute w-6 h-6 rounded-full bg-white border-2 shadow-md center-pulse cursor-pointer flex items-center justify-center hover:scale-125 transition-transform font-mono text-[10px] font-black"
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
                        <div className="no-print absolute left-1/2 -translate-x-1/2 bottom-5 whitespace-nowrap max-w-[220px] truncate bg-[#0B0D10]/95 text-[#F3F4F6] text-[11px] font-semibold px-2.5 py-1 rounded shadow-xl border border-[#232830] pointer-events-none">
                          #{idx + 1}: {p.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs text-[var(--color-text-muted)] no-print">
                <span className="font-mono font-bold flex items-center gap-1.5">
                  <MapPin size={13} className="text-[#F59E0B]" /> Focos en plano: {points.length}
                </span>
                <span>Hacé clic sobre el plano para posicionar un foco numerado.</span>
              </div>

              {/* Tabla de focos visible al imprimir */}
              {points.length > 0 && (
                <div className="hidden print:block mt-3">
                  <div style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }} className="px-3 py-1.5 text-white font-bold text-[10px] uppercase tracking-wider rounded-t">
                    Detalle de Focos Relevados ({points.length})
                  </div>
                  <table className="w-full text-[10px] border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="p-1.5 text-left font-mono border border-slate-300 w-10">N°</th>
                        <th className="p-1.5 text-left font-mono border border-slate-300 w-32">Severidad</th>
                        <th className="p-1.5 text-left font-mono border border-slate-300 w-24">Coordenadas</th>
                        <th className="p-1.5 text-left font-mono border border-slate-300">Descripción del Foco</th>
                      </tr>
                    </thead>
                    <tbody>
                      {points.map((p, idx) => (
                        <tr key={p.id}>
                          <td className="p-1.5 border border-slate-300 font-mono font-bold">{idx + 1}</td>
                          <td className="p-1.5 border border-slate-300 font-bold" style={{ color: getSeverityColor(p.severity) }}>{getSeverityLabel(p.severity)}</td>
                          <td className="p-1.5 border border-slate-300 font-mono text-slate-600">X:{p.x.toFixed(0)}% Y:{p.y.toFixed(0)}%</td>
                          <td className="p-1.5 border border-slate-300 text-slate-800">{p.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-4">
                    <PdfBrandingFooter />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Side Tools */}
        <div className="flex flex-col gap-4 no-print">
          <div className="bg-[var(--color-surface)] rounded-lg p-4 border border-[var(--color-border)] flex flex-col gap-3.5">
            <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 text-[var(--color-text)]">
              <PlusCircle size={15} className="text-[#F59E0B]" /> Opciones de Foco
            </h3>

            <div>
              <label className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] block mb-2 uppercase tracking-wider">
                Gravedad del Nuevo Foco
              </label>
              <div className="flex flex-col gap-1.5">
                {[
                  { id: 'alta', label: 'Alta (Crítica)', color: '#dc2626' },
                  { id: 'media', label: 'Media (Moderada)', color: '#d97706' },
                  { id: 'baja', label: 'Baja (Leve)', color: '#3b82f6' },
                ].map((s) => {
                  const active = activeSeverity === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveSeverity(s.id as any)}
                      style={{
                        boxShadow: 'none',
                        margin: 0,
                        borderColor: active ? s.color : 'var(--color-border)',
                        backgroundColor: active ? `${s.color}15` : 'var(--color-background)',
                        color: active ? s.color : 'var(--color-text)',
                      }}
                      className="p-2.5 rounded-md text-xs font-bold text-left border cursor-pointer transition-colors flex items-center gap-2"
                    >
                      <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={!mapImage}
                style={{ boxShadow: 'none', margin: 0 }}
                className="w-full py-2.5 px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 text-[#0B0D10] border-none font-bold text-xs cursor-pointer flex items-center justify-center gap-2 transition-colors"
              >
                <Save size={15} /> {editingMapId ? 'Actualizar Mapa de Calor' : 'Guardar Mapa de Calor'}
              </button>

              {editingMapId && (
                <button
                  type="button"
                  onClick={handleResetEditor}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="w-full py-2 px-3 rounded-md font-semibold text-xs cursor-pointer flex items-center justify-center gap-1.5 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] transition-colors"
                >
                  <Plus size={14} /> Crear Nuevo Plano
                </button>
              )}
            </div>
          </div>

          {/* Incident Points List Panel */}
          {mapImage && points.length > 0 && (
            <div className="bg-[var(--color-surface)] rounded-lg p-4 border border-[var(--color-border)] flex flex-col gap-3">
              <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 text-[var(--color-text)]">
                <MapPin size={15} className="text-[#F59E0B]" /> Focos Registrados ({points.length})
              </h3>

              <div className="flex flex-col gap-2.5 max-h-[320px] overflow-y-auto custom-scrollbar pr-1">
                {points.map((p, idx) => {
                  const color = getSeverityColor(p.severity);
                  const isEditing = editingPointId === p.id;

                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-md border transition-colors flex flex-col gap-2 bg-[var(--color-background)]"
                      style={{
                        borderColor: isEditing ? color : 'var(--color-border)',
                        borderLeft: `3px solid ${color}`
                      }}
                      onMouseEnter={() => setHoveredPointId(p.id)}
                      onMouseLeave={() => setHoveredPointId(null)}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-5 h-5 rounded font-mono text-[10px] font-bold flex items-center justify-center text-white"
                            style={{ backgroundColor: color }}
                          >
                            {idx + 1}
                          </span>
                          <span
                            className="font-mono px-1.5 py-0.5 rounded text-[10px] font-bold uppercase"
                            style={{ background: `${color}15`, color }}
                          >
                            {getSeverityLabel(p.severity)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCreateCapaForPoint(p, idx + 1)}
                            title="Derivar este foco a CAPA"
                            style={{ boxShadow: 'none', margin: 0 }}
                            className="px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[#F59E0B] cursor-pointer font-mono font-bold text-[10px] inline-flex items-center gap-0.5 transition-colors"
                          >
                            <ShieldAlert size={11} /> CAPA
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPointId(isEditing ? null : p.id)}
                            style={{ boxShadow: 'none', margin: 0, color: isEditing ? '#16A34A' : 'var(--color-text-muted)' }}
                            className="p-1 cursor-pointer font-semibold text-xs bg-transparent border-none hover:text-[var(--color-text)]"
                          >
                            {isEditing ? 'Listo' : 'Editar'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleRemovePoint(p.id, e)}
                            style={{ boxShadow: 'none', margin: 0 }}
                            className="p-1 cursor-pointer bg-transparent border-none text-[var(--color-text-muted)] hover:text-[#DC2626]"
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
                            className="p-2 text-xs rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-medium focus:border-[#F59E0B] outline-none resize-none h-16"
                            placeholder="Describa el incidente..."
                          />
                          <div className="flex gap-1">
                            {(['alta', 'media', 'baja'] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => {
                                  setPoints((prev) =>
                                    prev.map((item) => (item.id === p.id ? { ...item, severity: s } : item))
                                  );
                                }}
                                className="flex-1 py-1 text-[10px] font-mono font-bold uppercase rounded cursor-pointer border"
                                style={{
                                  boxShadow: 'none',
                                  margin: 0,
                                  backgroundColor: p.severity === s ? getSeverityColor(s) : 'transparent',
                                  color: p.severity === s ? '#ffffff' : 'var(--color-text)',
                                  borderColor: getSeverityColor(s),
                                }}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="m-0 text-xs text-[var(--color-text)] leading-relaxed">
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
            <div className="bg-[var(--color-surface)] rounded-lg p-4 border border-[var(--color-border)] flex flex-col gap-3">
              <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 text-[var(--color-text)]">
                <Map size={15} className="text-[#F59E0B]" /> Mapas Guardados ({companyMaps.length})
              </h3>
              <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
                {companyMaps.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => loadMap(m)}
                    style={{
                      borderColor: editingMapId === m.id ? '#F59E0B' : 'var(--color-border)'
                    }}
                    className="p-3 rounded-md border bg-[var(--color-background)] hover:border-[#F59E0B] cursor-pointer transition-colors flex flex-col gap-1.5 relative"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="m-0 text-xs font-bold text-[var(--color-text)] flex-1 truncate pr-6">{m.title}</h4>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmState({ isOpen: true, type: 'delete', targetId: m.id });
                        }}
                        style={{ boxShadow: 'none', margin: 0 }}
                        className="absolute right-2.5 top-2.5 text-[var(--color-text-muted)] hover:text-[#DC2626] bg-transparent border-none cursor-pointer p-1"
                        title="Eliminar Mapa"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="font-mono text-[10px] font-semibold text-[var(--color-text-muted)] flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Calendar size={11} /> {new Date(m.updatedAt || m.createdAt).toLocaleDateString('es-AR')}
                      </span>
                      <span className="bg-[var(--color-surface)] border border-[var(--color-border)] text-[#F59E0B] px-1.5 py-0.5 rounded">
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
