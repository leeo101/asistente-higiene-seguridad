import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

import {
  ArrowLeft, Save, Trash2, Printer, Image as ImageIcon,
  ZoomIn, ZoomOut, Download, Share2, Eye, EyeOff,
  Maximize2, HelpCircle, Layers, MousePointer2, Move, Map as MapIcon, Sparkles } from
'lucide-react';
import ShareModal from '../components/ShareModal';
import RiskMapPdfGenerator from '../components/RiskMapPdfGenerator';
import ConfirmModal from '../components/ConfirmModal';
import MapPropertiesPanel from '../components/MapPropertiesPanel';
import MapHelpPanel from '../components/MapHelpPanel';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { getLocalTodayIso } from '../utils/dateHelper';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import toast from 'react-hot-toast';
import { usePaywall } from '../hooks/usePaywall';
import AdBanner from '../components/AdBanner';
import { SAFETY_ICONS } from '../data/mapIcons';
import RiskMapTemplateSelectorModal, { PlanElement } from '../components/RiskMapTemplateSelectorModal';
import ErrorBoundary from '../components/ErrorBoundary';

// ─── Layer helpers ─────────────────────────────────────────────────────────
const getLayer = (el) => {
  if (['line', 'rect', 'circle', 'arrow', 'polyline', 'door', 'stairs', 'window', 'column', 'dimension', 'chair', 'table', 'sink', 'cabinet'].includes(el.type)) return 'structure';
  if (el.type === 'icon') return 'signage';
  return 'annotations';
};

export default function RiskMapGenerator(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  useDocumentTitle('Creador de Mapas de Riesgo');
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { syncCollection } = useSync();
  const { activeCompany } = useCompany();
  const editData = location.state?.editData;
  const containerRef = useRef(null);

  // ─── Meta ───────────────────────────────────────────────────────────────
  const [meta, setMeta] = useState({
    empresa: editData?.empresa || activeCompany?.name || '',
    sector: editData?.sector || '',
    fecha: editData?.fecha || getLocalTodayIso()
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // ─── Canvas state ───────────────────────────────────────────────────────
  const [elements, setElements] = useState<any[]>(editData?.elements || []);
  const [backgroundImage, setBackgroundImage] = useState<string | null>(editData?.backgroundImage || null);
  const [history, setHistory] = useState<any[][]>([editData?.elements || []]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // ─── Editor state ───────────────────────────────────────────────────────
  const [selectedTool, setSelectedTool] = useState('select');
  const [selectedElementId, setSelectedElementId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isOrthoMode, setIsOrthoMode] = useState(false);
  const [isSnapToGrid, setIsSnapToGrid] = useState(true);
  const [isOsnap, setIsOsnap] = useState(true);
  const [activeSnapPoint, setActiveSnapPoint] = useState<{ x: number; y: number; label: string } | null>(null);
  const [activeGrip, setActiveGrip] = useState<{ elementId: any; handle: string } | null>(null);
  const [shapeDragStart, setShapeDragStart] = useState<{ x: number; y: number; origStartX?: number; origStartY?: number; origEndX?: number; origEndY?: number; origX?: number; origY?: number } | null>(null);
  const [drawingShape, setDrawingShape] = useState<any>(null);
  const [polylinePoints, setPolylinePoints] = useState([]);
  const [polylinePreview, setPolylinePreview] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);
  const [textInputValue, setTextInputValue] = useState('');
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });
  const [showShareModal, setShowShareModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);

  // ─── Panning state ───────────────────────────────────────────────────────
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // ─── View settings ──────────────────────────────────────────────────────
  const [lineStyle, setLineStyle] = useState('solid');
  const [isBlueprintMode, setIsBlueprintMode] = useState(false);
  const [showDimensions, setShowDimensions] = useState(true);
  const [layers, setLayers] = useState({ structure: true, signage: true, annotations: true });
  const [activeLeftTab, setActiveLeftTab] = useState('icons'); // 'icons' | 'layers' | 'help'
  const [iconCatFilter, setIconCatFilter] = useState<string>('Escape (Verdes)');
  const [showEmergencyPhones, setShowEmergencyPhones] = useState(true);

  // ─── Categories ─────────────────────────────────────────────────────────
  const categories = {
    'Arquitectura': [
      SAFETY_ICONS.DOOR_SINGLE,
      SAFETY_ICONS.DOOR_DOUBLE,
      SAFETY_ICONS.DOOR_SLIDING,
      SAFETY_ICONS.DOOR_EMERGENCY,
      SAFETY_ICONS.STAIRS_STRAIGHT,
      SAFETY_ICONS.STAIRS_SPIRAL,
      SAFETY_ICONS.RAMP,
      SAFETY_ICONS.WINDOW,
      SAFETY_ICONS.COLUMN_SQUARE,
      SAFETY_ICONS.DIMENSION
    ],
    'Estructura': [SAFETY_ICONS.LINE, SAFETY_ICONS.RECTANGLE],
    'Rutas': [SAFETY_ICONS.YOU_ARE_HERE, SAFETY_ICONS.ARROW_LINE, SAFETY_ICONS.TEXT_LABEL],
    'Fuego (Rojos)': Object.values(SAFETY_ICONS).filter((i) => i.type === 'fire'),
    'Riesgos (Amarillos)': Object.values(SAFETY_ICONS).filter((i) => i.type === 'warning'),
    'Escape (Verdes)': Object.values(SAFETY_ICONS).filter((i) => i.type === 'escape')
  };

  // ─── Helpers ─────────────────────────────────────────────────────────────
  const snap = (v) => isSnapToGrid ? Math.round(v / 2) * 2 : Math.round(v);

  const findOsnapPoint = (rawX: number, rawY: number, threshold = 14) => {
    let closest: { x: number; y: number; label: string } | null = null;
    let minDist = threshold / zoom;

    for (const el of elements) {
      if (el.locked || !layers[getLayer(el)]) continue;
      const pts: Array<{ x: number; y: number; label: string }> = [];

      if (['line', 'arrow', 'dimension'].includes(el.type)) {
        pts.push({ x: el.startX, y: el.startY, label: 'Extremo' });
        pts.push({ x: el.endX, y: el.endY, label: 'Extremo' });
        pts.push({ x: (el.startX + el.endX) / 2, y: (el.startY + el.endY) / 2, label: 'Punto Medio' });
      } else if (el.type === 'rect') {
        const rx = Math.min(el.startX, el.endX);
        const ry = Math.min(el.startY, el.endY);
        const rw = Math.abs(el.endX - el.startX);
        const rh = Math.abs(el.endY - el.startY);
        pts.push({ x: rx, y: ry, label: 'Esquina' });
        pts.push({ x: rx + rw, y: ry, label: 'Esquina' });
        pts.push({ x: rx, y: ry + rh, label: 'Esquina' });
        pts.push({ x: rx + rw, y: ry + rh, label: 'Esquina' });
        pts.push({ x: rx + rw / 2, y: ry, label: 'Punto Medio' });
        pts.push({ x: rx + rw / 2, y: ry + rh, label: 'Punto Medio' });
        pts.push({ x: rx, y: ry + rh / 2, label: 'Punto Medio' });
        pts.push({ x: rx + rw, y: ry + rh / 2, label: 'Punto Medio' });
      } else if (['door', 'stairs', 'window', 'column', 'chair', 'table', 'sink', 'cabinet'].includes(el.type)) {
        pts.push({ x: el.x, y: el.y, label: 'Inserción' });
      }

      for (const p of pts) {
        const dist = Math.sqrt(Math.pow(p.x - rawX, 2) + Math.pow(p.y - rawY, 2));
        if (dist < minDist) {
          minDist = dist;
          closest = p;
        }
      }
    }
    return closest;
  };

  const getCoords = (e) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = (containerRef.current as any).getBoundingClientRect();
    let clientX = e.clientX;
    let clientY = e.clientY;
    if (e.changedTouches && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    } else if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }
    const rawX = (clientX - rect.left - panOffset.x) / zoom;
    const rawY = (clientY - rect.top - panOffset.y) / zoom;

    if (isOsnap) {
      const snapTarget = findOsnapPoint(rawX, rawY);
      if (snapTarget) {
        setActiveSnapPoint(snapTarget);
        return { x: snapTarget.x, y: snapTarget.y };
      }
    }
    setActiveSnapPoint(null);
    return { x: snap(rawX), y: snap(rawY) };
  };

  const addToHistory = (newEls) => {
    const h = history.slice(0, historyIndex + 1);
    h.push(newEls);
    if (h.length > 50) h.shift();
    setHistory(h);
    setHistoryIndex(h.length - 1);
    setElements(newEls);
  };

  const undo = () => {if (historyIndex > 0) {const i = historyIndex - 1;setHistoryIndex(i);setElements(history[i]);}};
  const redo = () => {if (historyIndex < history.length - 1) {const i = historyIndex + 1;setHistoryIndex(i);setElements(history[i]);}};

  const selectedElement = elements.find((e) => e.id === selectedElementId) || null;
  const visibleElements = elements.filter((el) => layers[getLayer(el)]);

  // ─── Zoom on wheel ───────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      setZoom((z) => Math.min(3, Math.max(0.2, z + (e.deltaY < 0 ? 0.1 : -0.1))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ─── Keyboard ────────────────────────────────────────────────────────────
  useEffect(() => {
    const down = (e) => {
      if (e.shiftKey) setIsOrthoMode(true);
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') {e.preventDefault();undo();}
        if (e.key === 'y') {e.preventDefault();redo();}
        return;
      }
      if (e.key === 's' && !editingTextId) setSelectedTool('select');
      if (e.key === 'h' && !editingTextId) setSelectedTool('pan');
      if (e.key === '=' || e.key === '+') setZoom((z) => Math.min(3, z + 0.1));
      if (e.key === '-') setZoom((z) => Math.max(0.2, z - 0.1));
      if (editingTextId) return;
      if (selectedElementId) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          addToHistory(elements.filter((el) => el.id !== selectedElementId));
          setSelectedElementId(null);
        }
        if (e.key === 'r' || e.key === 'R') {
          addToHistory(elements.map((el) => el.id === selectedElementId ? { ...el, rotation: ((el.rotation || 0) + 45) % 360 } : el));
        }
      }
      if (e.key === 'Escape') {
        if (polylinePoints.length > 0) {
          if (polylinePoints.length >= 2) commitPolyline(polylinePoints);
          setPolylinePoints([]);
          setPolylinePreview(null);
        }
        setSelectedTool('select');
      }
    };
    const up = (e) => {if (!e.shiftKey) setIsOrthoMode(false);};
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {window.removeEventListener('keydown', down);window.removeEventListener('keyup', up);};
  }, [selectedElementId, elements, editingTextId, historyIndex, history, polylinePoints]);

  // ─── Mouse handlers ──────────────────────────────────────────────────────
  // ─── Mouse / Pointer handlers ────────────────────────────────────────────
  const handleCanvasMouseDown = (e: React.PointerEvent) => {
    // Si la herramienta activa es 'pan' o es el botón del medio, paneamos
    if (selectedTool === 'pan' || e.button === 1) {
      setIsPanning(true);
      setPanStart({ x: e.clientX, y: e.clientY });
      return;
    }

    const { x, y } = getCoords(e);
    const drawTools = ['ARROW_LINE', 'LINE', 'RECTANGLE', 'CIRCLE', 'DIMENSION'];
    if (drawTools.includes(selectedTool)) {
      setDrawingShape({ type: selectedTool, startX: x, startY: y, endX: x, endY: y });
    }
  };

  const handleElementMouseDown = (e: React.MouseEvent, id: any, elX: number, elY: number) => {
    if (selectedTool !== 'select') return;
    e.stopPropagation();
    if (elements.find((el) => el.id === id)?.locked) return;
    setSelectedElementId(id);
    setIsDragging(true);
    const { x, y } = getCoords(e);
    setDragOffset({ x: x - elX, y: y - elY });
  };

  const handleSvgElementPointerDown = (e: React.PointerEvent, el: any) => {
    if (selectedTool !== 'select') return;
    e.stopPropagation();
    if (el.locked) return;
    setSelectedElementId(el.id);
    setIsDragging(true);
    const { x, y } = getCoords(e);
    setShapeDragStart({
      x,
      y,
      origStartX: el.startX,
      origStartY: el.startY,
      origEndX: el.endX,
      origEndY: el.endY,
      origX: el.x,
      origY: el.y,
    });
  };

  const handleCanvasMouseMove = (e: React.PointerEvent) => {
    if (isPanning) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setPanOffset((p) => ({ x: p.x + dx, y: p.y + dy }));
      setPanStart({ x: e.clientX, y: e.clientY });
      return;
    }

    let { x, y } = getCoords(e);
    setCursorPos({ x: Math.round(x), y: Math.round(y) });

    // 1. Redimensionamiento interactivo por grips CAD
    if (activeGrip) {
      setElements((els) => els.map((el) => {
        if (el.id !== activeGrip.elementId) return el;
        if (el.type === 'rect') {
          if (activeGrip.handle === 'tl') return { ...el, startX: x, startY: y };
          if (activeGrip.handle === 'tr') return { ...el, endX: x, startY: y };
          if (activeGrip.handle === 'bl') return { ...el, startX: x, endY: y };
          if (activeGrip.handle === 'br') return { ...el, endX: x, endY: y };
          if (activeGrip.handle === 'mt') return { ...el, startY: y };
          if (activeGrip.handle === 'mb') return { ...el, endY: y };
          if (activeGrip.handle === 'ml') return { ...el, startX: x };
          if (activeGrip.handle === 'mr') return { ...el, endX: x };
        }
        if (['line', 'arrow', 'dimension'].includes(el.type)) {
          if (activeGrip.handle === 'start') {
            const nextEl = { ...el, startX: x, startY: y };
            if (el.type === 'dimension') {
              const dM = (Math.sqrt(Math.pow(el.endX - x, 2) + Math.pow(el.endY - y, 2)) / 40).toFixed(2);
              nextEl.text = `${dM} m`;
            }
            return nextEl;
          }
          if (activeGrip.handle === 'end') {
            const nextEl = { ...el, endX: x, endY: y };
            if (el.type === 'dimension') {
              const dM = (Math.sqrt(Math.pow(x - el.startX, 2) + Math.pow(y - el.startY, 2)) / 40).toFixed(2);
              nextEl.text = `${dM} m`;
            }
            return nextEl;
          }
        }
        return el;
      }));
      return;
    }

    // 2. Previsualización de dibujo de figuras
    if (drawingShape) {
      const ortho = isOrthoMode || e.shiftKey;
      if (ortho) {
        const dx = Math.abs(x - drawingShape.startX);
        const dy = Math.abs(y - drawingShape.startY);
        if (dx > dy) y = drawingShape.startY;
        else x = drawingShape.startX;
      }
      setDrawingShape((p: any) => ({ ...p, endX: x, endY: y }));
      return;
    }

    // 3. Previsualización de polilínea
    if (polylinePoints.length > 0) {
      setPolylinePreview({ x, y });
    }

    // 4. Mover figuras completas (rectángulos, líneas, cotas, arquitectura)
    if (isDragging && shapeDragStart && selectedElementId) {
      const dx = x - shapeDragStart.x;
      const dy = y - shapeDragStart.y;
      setElements((els) => els.map((el) => {
        if (el.id !== selectedElementId) return el;
        if (['rect', 'line', 'arrow', 'dimension', 'circle'].includes(el.type)) {
          return {
            ...el,
            startX: (shapeDragStart.origStartX ?? el.startX) + dx,
            startY: (shapeDragStart.origStartY ?? el.startY) + dy,
            endX: (shapeDragStart.origEndX ?? el.endX) + dx,
            endY: (shapeDragStart.origEndY ?? el.endY) + dy,
          };
        }
        if (['door', 'stairs', 'window', 'column', 'chair', 'table', 'sink', 'cabinet', 'icon', 'text'].includes(el.type)) {
          return {
            ...el,
            x: (shapeDragStart.origX ?? el.x) + dx,
            y: (shapeDragStart.origY ?? el.y) + dy,
          };
        }
        return el;
      }));
      return;
    }

    // 5. Mover íconos y textos HTML
    if (isDragging && selectedElementId) {
      setElements((els) => els.map((el) =>
        el.id === selectedElementId && ['icon', 'text'].includes(el.type) ?
        { ...el, x: x - dragOffset.x, y: y - dragOffset.y } : el
      ));
    }
  };

  const handleCanvasMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
      return;
    }

    if (activeGrip) {
      addToHistory(elements);
      setActiveGrip(null);
      return;
    }

    if (isDragging && shapeDragStart) {
      addToHistory(elements);
      setShapeDragStart(null);
      setIsDragging(false);
    }

    if (drawingShape) {
      const dx = drawingShape.endX - drawingShape.startX;
      const dy = drawingShape.endY - drawingShape.startY;
      let startX = drawingShape.startX;
      let startY = drawingShape.startY;
      let endX = drawingShape.endX;
      let endY = drawingShape.endY;

      // Si fue solo un clic sin arrastre (<= 5px)
      if (Math.abs(dx) <= 5 && Math.abs(dy) <= 5) {
        if (drawingShape.type === 'ARROW_LINE' || drawingShape.type === 'LINE') {
          startX = drawingShape.startX;
          startY = drawingShape.startY;
          endX = drawingShape.startX + 80;
          endY = drawingShape.startY;
        } else if (drawingShape.type === 'RECTANGLE') {
          // Requisito clave del usuario: comenzar en el punto de clic,
          // desplazado 2-3 mm (~10px) hacia abajo y hacia la derecha, extendiendo el cuadrante
          const offset = 10;
          startX = drawingShape.startX + offset;
          startY = drawingShape.startY + offset;
          endX = startX + 160; // 4.0 metros
          endY = startY + 120; // 3.0 metros
        } else if (drawingShape.type === 'CIRCLE') {
          startX = drawingShape.startX - 40;
          startY = drawingShape.startY - 40;
          endX = drawingShape.startX + 40;
          endY = drawingShape.startY + 40;
        } else if (drawingShape.type === 'DIMENSION') {
          startX = drawingShape.startX;
          startY = drawingShape.startY;
          endX = drawingShape.startX + 120;
          endY = drawingShape.startY;
        }
      }

      let type = 'arrow';
      if (drawingShape.type === 'LINE') type = 'line';
      if (drawingShape.type === 'RECTANGLE') type = 'rect';
      if (drawingShape.type === 'CIRCLE') type = 'circle';
      if (drawingShape.type === 'DIMENSION') type = 'dimension';

      const color = SAFETY_ICONS[drawingShape.type]?.color || '#374151';
      const distM = (Math.sqrt(Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2)) / 40).toFixed(2);
      const newEl: any = {
        id: Date.now(),
        type,
        color,
        strokeWidth: type === 'dimension' ? 2 : type === 'arrow' ? 2 : 3,
        lineStyle,
        opacity: 1,
        startX,
        startY,
        endX,
        endY,
      };
      if (type === 'dimension') {
        newEl.text = `${distM} m`;
      }
      addToHistory([...elements, newEl]);
      setSelectedElementId(newEl.id);
      setDrawingShape(null);
    }
    setIsDragging(false);
  };

  const commitPolyline = (pts: any[]) => {
    if (pts.length < 2) return;
    addToHistory([...elements, { id: Date.now(), type: 'polyline', points: [...pts], color: '#374151', strokeWidth: 3, lineStyle, opacity: 1 }]);
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (isDragging) {
      setIsDragging(false);
      return;
    }
    const { x, y } = getCoords(e);

    // Polyline tool
    if (selectedTool === 'POLYLINE') {
      setPolylinePoints((pts: any) => [...pts, { x, y }]);
      return;
    }

    // Architectural tools insertion on click
    if (['DOOR_SINGLE', 'DOOR_DOUBLE', 'DOOR_SLIDING', 'DOOR_EMERGENCY'].includes(selectedTool)) {
      const doorType = selectedTool === 'DOOR_DOUBLE' ? 'double' : selectedTool === 'DOOR_SLIDING' ? 'sliding' : selectedTool === 'DOOR_EMERGENCY' ? 'emergency' : 'single';
      const id = Date.now();
      const newEl = {
        id,
        type: 'door',
        doorType,
        x,
        y,
        width: selectedTool === 'DOOR_DOUBLE' ? 60 : selectedTool === 'DOOR_SLIDING' ? 50 : 40,
        height: 40,
        rotation: 0,
        flipX: false,
        flipY: false,
        color: selectedTool === 'DOOR_EMERGENCY' ? '#16a34a' : '#0284c7',
        strokeWidth: 2.5,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (['STAIRS_STRAIGHT', 'STAIRS_SPIRAL', 'RAMP'].includes(selectedTool)) {
      const stairType = selectedTool === 'STAIRS_SPIRAL' ? 'spiral' : selectedTool === 'RAMP' ? 'ramp' : 'straight';
      const id = Date.now();
      const newEl = {
        id,
        type: 'stairs',
        stairType,
        x,
        y,
        width: stairType === 'spiral' ? 70 : 50,
        height: stairType === 'spiral' ? 70 : 100,
        steps: stairType === 'spiral' ? 12 : 8,
        direction: 'UP',
        rotation: 0,
        color: stairType === 'ramp' ? '#0284c7' : '#475569',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'WINDOW') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'window',
        x,
        y,
        width: 50,
        height: 14,
        rotation: 0,
        color: '#0284c7',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'COLUMN_SQUARE') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'column',
        x,
        y,
        width: 24,
        height: 24,
        rotation: 0,
        color: '#1e293b',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'FURNITURE_CHAIR') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'chair',
        label: 'Silla',
        x,
        y,
        width: 28,
        height: 28,
        rotation: 0,
        color: '#334155',
        fillColor: '#f1f5f9',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'FURNITURE_TABLE_RECT') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'table',
        tableShape: 'rect',
        label: 'Mesa',
        x,
        y,
        width: 70,
        height: 40,
        rotation: 0,
        color: '#334155',
        fillColor: '#ffffff',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'FURNITURE_TABLE_ROUND') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'table',
        tableShape: 'round',
        label: 'Mesa',
        x,
        y,
        width: 48,
        height: 48,
        rotation: 0,
        color: '#334155',
        fillColor: '#ffffff',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'FURNITURE_SINK') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'sink',
        label: 'Bacha',
        x,
        y,
        width: 36,
        height: 30,
        rotation: 0,
        color: '#0284c7',
        fillColor: '#f8fafc',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    if (selectedTool === 'FURNITURE_CABINET') {
      const id = Date.now();
      const newEl = {
        id,
        type: 'cabinet',
        label: 'Archivador',
        x,
        y,
        width: 44,
        height: 28,
        rotation: 0,
        color: '#475569',
        fillColor: '#f1f5f9',
        strokeWidth: 2,
        opacity: 1
      };
      addToHistory([...elements, newEl]);
      setSelectedElementId(id);
      setSelectedTool('select');
      return;
    }

    // Check hit elements (only when select tool is active)
    if (selectedTool === 'select') {
      let clicked = null;
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (!layers[getLayer(el)]) continue;
        if (['line', 'rect', 'circle', 'arrow', 'polyline', 'dimension'].includes(el.type)) continue;
        const szX = (el.width ? el.width / 2 : 14) + 4;
        const szY = (el.height ? el.height / 2 : 14) + 4;
        if (x >= el.x - szX && x <= el.x + szX && y >= el.y - szY && y <= el.y + szY) {
          clicked = el;
          break;
        }
      }

      if (clicked) {
        setSelectedElementId(clicked.id);
        return;
      }
      setSelectedElementId(null);
      setEditingTextId(null);
      return;
    }

    if (!selectedTool || selectedTool === 'pan') return;
    if (['ARROW_LINE', 'LINE', 'RECTANGLE', 'CIRCLE', 'POLYLINE', 'DIMENSION'].includes(selectedTool)) return;
    if (selectedTool === 'TEXT_LABEL') {
      const id = Date.now();
      addToHistory([...elements, { id, type: 'text', text: 'Doble clic para editar', x, y, color: '#0f172a', rotation: 0, opacity: 1 }]);
      setSelectedElementId(id);
      setSelectedTool('select');
    } else {
            const icon = SAFETY_ICONS[selectedTool];
      if (icon) {
        const id = Date.now();
        addToHistory([...elements, { id, type: 'icon', iconId: icon.id, x, y, width: 22, height: 22, color: icon.color, rotation: 0, opacity: 1 }]);
        setSelectedElementId(id);
        setSelectedTool('select');
      }
    }
  };

  const handleCanvasDoubleClick = (e) => {
    if (selectedTool === 'POLYLINE' && polylinePoints.length >= 2) {
      commitPolyline(polylinePoints);
      setPolylinePoints([]);
      setPolylinePreview(null);
      setSelectedTool('select');
      return;
    }
  };

  const handleLineStyleChange = (style: string) => {
    setLineStyle(style);
    if (selectedElementId) {
      handleUpdateSelected({ lineStyle: style });
    }
  };

  // ─── Properties panel updates ────────────────────────────────────────────
  const handleUpdateSelected = (patch) => {
    addToHistory(elements.map((el) => el.id === selectedElementId ? { ...el, ...patch } : el));
  };
  const handleDeleteSelected = () => {
    addToHistory(elements.filter((el) => el.id !== selectedElementId));
    setSelectedElementId(null);
  };
  const handleDuplicateSelected = () => {
    if (!selectedElement) return;
    const newEl = { ...selectedElement, id: Date.now(), x: (selectedElement.x || 0) + 30, y: (selectedElement.y || 0) + 30 };
    if (newEl.startX !== undefined) {newEl.startX += 30;newEl.startY += 30;newEl.endX += 30;newEl.endY += 30;}
    addToHistory([...elements, newEl]);
    setSelectedElementId(newEl.id);
  };

  // ─── Other actions ───────────────────────────────────────────────────────
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const res = ev.target?.result;
      if (typeof res === 'string') {
        setBackgroundImage(res);
      }
    };
    reader.readAsDataURL(file);
  };

  const clearCanvas = () => {
    setShowClearConfirm(true);
  };

  const confirmClearCanvas = () => {
    setElements([]);
    setBackgroundImage(null);
    setSelectedElementId(null);
    setShowClearConfirm(false);
  };

  const fitToScreen = () => {setZoom(0.6);};

  const handleTextDoubleClick = (id, text) => {
    if (selectedTool !== 'select') return;
    setEditingTextId(id);setTextInputValue(text);
  };
  const handleTextSave = () => {
    if (editingTextId) {setElements((els) => els.map((el) => el.id === editingTextId ? { ...el, text: textInputValue || 'Texto vacío' } : el));setEditingTextId(null);}
  };

  const doSave = () => {
    if (!meta.empresa || !meta.sector) {toast.error('Completá Empresa y Sector antes de guardar.');return;}

    // ID más robusto (randomUUID o fallback aleatorio)
    const generateId = () => {
      if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
      return `map_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    };

    const mapData = {
      id: editData?.id || generateId(),
      companyId: editData?.companyId || activeCompany?.id || undefined,
      ...meta,
      elements,
      backgroundImage,
      createdAt: editData?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    let hist: any[] = [];
    try {
      const raw = localStorage.getItem('risk_map_history');
      if (raw && !raw.startsWith('data:')) hist = JSON.parse(raw);
    } catch {
      hist = [];
    }
    hist = editData ? hist.map((it) => it.id === editData.id ? mapData : it) : [mapData, ...hist];
    try {
      localStorage.setItem('risk_map_history', JSON.stringify(hist));
    } catch (e) {
      console.warn('[RiskMapGenerator] Fallo al guardar en localStorage:', e);
      toast.error('Espacio local insuficiente para guardar el plano con imagen pesada.');
      return;
    }
    syncCollection('risk_map_history', hist);

    if (!currentUser) {
      toast('Mapa guardado localmente (Inicie sesión para respaldar en la nube)', {
        icon: '⚠️',
        duration: 4000
      });
    } else {
      toast.success(editData ? 'Mapa actualizado y sincronizado.' : 'Mapa guardado y sincronizado.');
    }

    navigate('/risk-maps-history');
  };


  const handleSave = () => doSave();

  const handleExportPNG = () => requirePro(async () => {
    toast.loading('Generando plano en alta resolución...', { id: 'exp' });
    const wrapper = document.getElementById('risk-map-pdf-wrapper');
    const wasPrintOnly = wrapper?.classList.contains('print-only');

    try {
      if (wrapper) {
        wrapper.classList.remove('print-only');
        wrapper.style.display = 'block';
        wrapper.style.visibility = 'visible';
        wrapper.style.opacity = '1';
        // Breve pausa para asegurar el layout completo en el DOM
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      const targetEl = document.getElementById('pdf-content') || wrapper;
      if (!targetEl) {
        throw new Error('No se encontró el lienzo del plano.');
      }

      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(targetEl, {
        useCORS: true,
        allowTaint: true,
        scale: 2.5,
        backgroundColor: '#ffffff',
        logging: false
      });

      const a = document.createElement('a');
      const safeCompany = (meta.empresa || 'HYS').replace(/[/\\?%*:|"<>]/g, '_');
      const safeSector = (meta.sector || 'General').replace(/[/\\?%*:|"<>]/g, '_');
      a.download = `Plano_${safeCompany}_${safeSector}_${new Date().toISOString().split('T')[0]}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast.success('¡Plano PNG exportado exitosamente!', { id: 'exp' });
    } catch (err) {
      console.error('[Export PNG Error]:', err);
      toast.error('Error al exportar el plano. Intenta imprimir como PDF o reintenta.', { id: 'exp' });
    } finally {
      if (wrapper && wasPrintOnly) {
        wrapper.classList.add('print-only');
        wrapper.style.display = '';
        wrapper.style.visibility = '';
        wrapper.style.opacity = '';
      }
    }
  });

  // ─── SVG element rendering ───────────────────────────────────────────────
  const renderSvgElement = (el: any) => {
    const isSel = el.id === selectedElementId;
    const dashArr = el.lineStyle === 'dashed' ? '10,5' : 'none';
    const stroke = isSel ? '#3b82f6' : el.color;
    const sw = el.strokeWidth || 3;

    if (el.type === 'rect') {
      const rx = Math.min(el.startX, el.endX);
      const ry = Math.min(el.startY, el.endY);
      const rw = Math.abs(el.endX - el.startX);
      const rh = Math.abs(el.endY - el.startY);
      return (
        <g key={el.id} onPointerDown={(e) => handleSvgElementPointerDown(e, el)} style={{ cursor: isSel ? 'move' : 'pointer' }}>
          <rect
            x={rx} y={ry} width={rw} height={rh}
            stroke={stroke} strokeWidth={isSel ? sw + 2 : sw} strokeDasharray={dashArr}
            fill={el.fillColor || 'transparent'} opacity={el.opacity ?? 1}
          />
        </g>
      );
    }
    if (el.type === 'circle') {
      const cx = (el.startX + el.endX) / 2;
      const cy = (el.startY + el.endY) / 2;
      const rx = Math.abs(el.endX - el.startX) / 2;
      const ry = Math.abs(el.endY - el.startY) / 2;
      return (
        <g key={el.id} onPointerDown={(e) => handleSvgElementPointerDown(e, el)} style={{ cursor: isSel ? 'move' : 'pointer' }}>
          <ellipse
            cx={cx} cy={cy} rx={rx || 1} ry={ry || 1}
            stroke={stroke} strokeWidth={isSel ? sw + 2 : sw} strokeDasharray={dashArr}
            fill={el.fillColor || 'transparent'} opacity={el.opacity ?? 1}
          />
        </g>
      );
    }
    if (el.type === 'polyline') {
      const pts = el.points.map((p: any) => `${p.x},${p.y}`).join(' ');
      return (
        <polyline
          key={el.id} points={pts} stroke={stroke} strokeWidth={isSel ? sw + 2 : sw}
          strokeDasharray={dashArr} fill="none" opacity={el.opacity ?? 1}
          onPointerDown={(e) => { e.stopPropagation(); setSelectedElementId(el.id); }}
          style={{ cursor: 'pointer' }}
        />
      );
    }
    if (el.type === 'dimension') {
      const dx = el.endX - el.startX;
      const dy = el.endY - el.startY;
      const angle = Math.atan2(dy, dx) * (180 / Math.PI);
      const length = Math.sqrt(dx * dx + dy * dy);
      const midX = (el.startX + el.endX) / 2;
      const midY = (el.startY + el.endY) / 2;
      const distM = (length / 40).toFixed(2);
      const txt = el.text || `${distM} m`;

      return (
        <g key={el.id} onPointerDown={(e) => handleSvgElementPointerDown(e, el)} style={{ cursor: isSel ? 'move' : 'pointer' }}>
          {/* Main dimension line */}
          <line x1={el.startX} y1={el.startY} x2={el.endX} y2={el.endY} stroke={stroke} strokeWidth={sw} />
          {/* Architectural 45-degree ticks */}
          <line x1={el.startX - 6} y1={el.startY - 6} x2={el.startX + 6} y2={el.startY + 6} stroke={stroke} strokeWidth={sw + 1} />
          <line x1={el.endX - 6} y1={el.endY - 6} x2={el.endX + 6} y2={el.endY + 6} stroke={stroke} strokeWidth={sw + 1} />
          {/* Dimension text badge */}
          <g transform={`translate(${midX}, ${midY}) rotate(${Math.abs(angle) > 90 ? angle + 180 : angle})`}>
            <rect x="-28" y="-18" width="56" height="15" rx="3" fill={isBlueprintMode ? '#0f172a' : '#ffffff'} stroke={stroke} strokeWidth="1" />
            <text x="0" y="-7" textAnchor="middle" fill={stroke} fontSize="10" fontWeight="bold">{txt}</text>
          </g>
        </g>
      );
    }
    if (el.type === 'door') {
      const w = el.width || 40;
      const isOutward = !!el.flipY;
      const isHingeRight = !!el.flipX;

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          {isSel && (
            <rect 
              x={-4} 
              y={isOutward ? -w - 4 : -4} 
              width={w + 8} 
              height={w + 8} 
              fill="none" 
              stroke="#3b82f6" 
              strokeWidth="1.5" 
              strokeDasharray="3,3" 
            />
          )}

          {/* Umbral / Línea de pared */}
          <line x1={0} y1={0} x2={w} y2={0} stroke="#94a3b8" strokeWidth="2" strokeDasharray="3,3" />

          {el.doorType === 'double' ? (
            <>
              <circle cx={0} cy={0} r={3} fill={stroke} />
              <circle cx={w} cy={0} r={3} fill={stroke} />
              {!isOutward ? (
                <>
                  <line x1={0} y1={0} x2={0} y2={w / 2} stroke={stroke} strokeWidth={sw} />
                  <path d={`M 0 ${w / 2} A ${w / 2} ${w / 2} 0 0 0 ${w / 2} 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="3,3" />
                  <line x1={w} y1={0} x2={w} y2={w / 2} stroke={stroke} strokeWidth={sw} />
                  <path d={`M ${w} ${w / 2} A ${w / 2} ${w / 2} 0 0 1 ${w / 2} 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="3,3" />
                </>
              ) : (
                <>
                  <line x1={0} y1={0} x2={0} y2={-w / 2} stroke={stroke} strokeWidth={sw} />
                  <path d={`M 0 ${-w / 2} A ${w / 2} ${w / 2} 0 0 1 ${w / 2} 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="3,3" />
                  <line x1={w} y1={0} x2={w} y2={-w / 2} stroke={stroke} strokeWidth={sw} />
                  <path d={`M ${w} ${-w / 2} A ${w / 2} ${w / 2} 0 0 0 ${w / 2} 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="3,3" />
                </>
              )}
            </>
          ) : el.doorType === 'sliding' ? (
            <>
              <line x1={0} y1={0} x2={w} y2={0} stroke="#94a3b8" strokeWidth="3" />
              <line x1={4} y1={isOutward ? -4 : 4} x2={w / 2 + 4} y2={isOutward ? -4 : 4} stroke={stroke} strokeWidth={sw + 1} />
              <line x1={w / 2 - 4} y1={isOutward ? 4 : -4} x2={w - 4} y2={isOutward ? 4 : -4} stroke={stroke} strokeWidth={sw + 1} />
            </>
          ) : (
            <>
              {!isHingeRight ? (
                <>
                  <circle cx={0} cy={0} r={3} fill={stroke} />
                  {!isOutward ? (
                    <>
                      <line x1={0} y1={0} x2={0} y2={w} stroke={stroke} strokeWidth={sw} />
                      <path d={`M 0 ${w} A ${w} ${w} 0 0 0 ${w} 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="4,3" />
                      {el.doorType === 'emergency' && (
                        <rect x={-3} y={w * 0.3} width={6} height={w * 0.4} rx="2" fill="#16a34a" />
                      )}
                    </>
                  ) : (
                    <>
                      <line x1={0} y1={0} x2={0} y2={-w} stroke={stroke} strokeWidth={sw} />
                      <path d={`M 0 ${-w} A ${w} ${w} 0 0 1 ${w} 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="4,3" />
                      {el.doorType === 'emergency' && (
                        <rect x={-3} y={-w * 0.7} width={6} height={w * 0.4} rx="2" fill="#16a34a" />
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  <circle cx={w} cy={0} r={3} fill={stroke} />
                  {!isOutward ? (
                    <>
                      <line x1={w} y1={0} x2={w} y2={w} stroke={stroke} strokeWidth={sw} />
                      <path d={`M ${w} ${w} A ${w} ${w} 0 0 1 0 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="4,3" />
                      {el.doorType === 'emergency' && (
                        <rect x={w - 3} y={w * 0.3} width={6} height={w * 0.4} rx="2" fill="#16a34a" />
                      )}
                    </>
                  ) : (
                    <>
                      <line x1={w} y1={0} x2={w} y2={-w} stroke={stroke} strokeWidth={sw} />
                      <path d={`M ${w} ${-w} A ${w} ${w} 0 0 0 0 0`} fill="none" stroke={stroke} strokeWidth={sw * 0.75} strokeDasharray="4,3" />
                      {el.doorType === 'emergency' && (
                        <rect x={w - 3} y={-w * 0.7} width={6} height={w * 0.4} rx="2" fill="#16a34a" />
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </g>
      );
    }
    if (el.type === 'stairs') {
      const w = el.width || 50;
      const h = el.height || 100;
      const numSteps = el.steps || 8;
      const isUp = el.direction !== 'DOWN';

      return (
        <g key={el.id}
          transform={`translate(${el.x - w / 2}, ${el.y - h / 2}) rotate(${el.rotation || 0} ${w / 2} ${h / 2})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          {el.stairType === 'spiral' ? (
            <>
              <circle cx={w / 2} cy={h / 2} r={w / 2} fill={isBlueprintMode ? '#1e293b' : '#f8fafc'} stroke={stroke} strokeWidth={sw} />
              <circle cx={w / 2} cy={h / 2} r={6} fill={stroke} />
              {Array.from({ length: numSteps }).map((_, i) => {
                const ang = (i * 360 / numSteps) * (Math.PI / 180);
                const x2 = w / 2 + (w / 2) * Math.cos(ang);
                const y2 = h / 2 + (h / 2) * Math.sin(ang);
                return <line key={i} x1={w / 2} y1={h / 2} x2={x2} y2={y2} stroke={stroke} strokeWidth="1.5" />;
              })}
            </>
          ) : (
            <>
              <rect x={0} y={0} width={w} height={h} fill={isBlueprintMode ? '#1e293b' : '#f8fafc'} stroke={stroke} strokeWidth={sw} />
              {Array.from({ length: numSteps - 1 }).map((_, i) => {
                const stepY = ((i + 1) * h) / numSteps;
                return <line key={i} x1={0} y1={stepY} x2={w} y2={stepY} stroke={stroke} strokeWidth="1.5" strokeDasharray={el.stairType === 'ramp' ? '4,4' : 'none'} />;
              })}
              <line x1={w / 2} y1={isUp ? h - 10 : 10} x2={w / 2} y2={isUp ? 15 : h - 15} stroke="#2563eb" strokeWidth="2.5" />
              <polygon
                points={isUp ? `${w / 2 - 5},18 ${w / 2 + 5},18 ${w / 2},8` : `${w / 2 - 5},${h - 18} ${w / 2 + 5},${h - 18} ${w / 2},${h - 8}`}
                fill="#2563eb"
              />
              <text x={w / 2} y={h / 2} textAnchor="middle" fill="#2563eb" fontSize="10" fontWeight="900">
                {el.stairType === 'ramp' ? 'RAMPA' : isUp ? 'SUBE' : 'BAJA'}
              </text>
            </>
          )}
          {isSel && <rect x={-3} y={-3} width={w + 6} height={h + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
        </g>
      );
    }
    if (el.type === 'window') {
      const w = el.width || 50;
      const h = el.height || 14;

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={isBlueprintMode ? '#0369a120' : '#e0f2fe'} stroke={stroke} strokeWidth={sw} />
          <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke={stroke} strokeWidth={sw * 0.8} />
          <line x1={-w / 2} y1={-h / 2} x2={-w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw + 1} />
          <line x1={w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw + 1} />
          {isSel && <rect x={-w / 2 - 3} y={-h / 2 - 3} width={w + 6} height={h + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
        </g>
      );
    }
    if (el.type === 'column') {
      const w = el.width || 24;
      const h = el.height || 24;

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={isBlueprintMode ? '#334155' : '#cbd5e1'} stroke={stroke} strokeWidth={sw} />
          <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw * 0.75} />
          <line x1={w / 2} y1={-h / 2} x2={-w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw * 0.75} />
          {isSel && <rect x={-w / 2 - 3} y={-h / 2 - 3} width={w + 6} height={h + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
        </g>
      );
    }

    if (el.type === 'chair') {
      const w = el.width || 28;
      const h = el.height || 28;

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          {/* Asiento de silla CAD */}
          <rect x={-w / 2} y={-h / 2 + 4} width={w} height={h - 4} rx={4} fill={el.fillColor || (isBlueprintMode ? '#1e293b' : '#f1f5f9')} stroke={stroke} strokeWidth={sw} />
          {/* Respaldo curvado */}
          <path d={`M ${-w / 2 + 2} ${-h / 2 + 4} Q 0 ${-h / 2 - 2} ${w / 2 - 2} ${-h / 2 + 4}`} fill="none" stroke={stroke} strokeWidth={sw + 0.8} strokeLinecap="round" />
          {/* Apoyabrazos */}
          <line x1={-w / 2} y1={-h / 2 + 6} x2={-w / 2} y2={h / 2 - 2} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={w / 2} y1={-h / 2 + 6} x2={w / 2} y2={h / 2 - 2} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          {/* Nombre en chiquito en el interior */}
          <text
            x={0}
            y={2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={Math.max(5, Math.min(8, w * 0.25))}
            fontWeight="bold"
            fill={el.color || (isBlueprintMode ? '#94a3b8' : '#475569')}
            pointerEvents="none"
            style={{ userSelect: 'none' }}
          >
            {el.label || 'Silla'}
          </text>
          {isSel && <rect x={-w / 2 - 3} y={-h / 2 - 5} width={w + 6} height={h + 8} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
        </g>
      );
    }

    if (el.type === 'table') {
      const w = el.width || 70;
      const h = el.height || 40;
      const isRound = el.tableShape === 'round';

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          {isRound ? (
            <>
              <circle cx={0} cy={0} r={w / 2} fill={el.fillColor || (isBlueprintMode ? '#1e293b' : '#ffffff')} stroke={stroke} strokeWidth={sw} />
              <circle cx={0} cy={0} r={w / 2 - 4} fill="none" stroke={stroke} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
              <text
                x={0}
                y={0}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(6, Math.min(9, w * 0.18))}
                fontWeight="bold"
                fill={el.color || (isBlueprintMode ? '#94a3b8' : '#475569')}
                pointerEvents="none"
                style={{ userSelect: 'none' }}
              >
                {el.label || 'Mesa'}
              </text>
              {isSel && <rect x={-w / 2 - 3} y={-w / 2 - 3} width={w + 6} height={w + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
            </>
          ) : (
            <>
              <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} fill={el.fillColor || (isBlueprintMode ? '#1e293b' : '#ffffff')} stroke={stroke} strokeWidth={sw} />
              <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} rx={2} fill="none" stroke={stroke} strokeWidth={0.8} opacity={0.4} />
              <text
                x={0}
                y={0}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(6, Math.min(9, h * 0.25))}
                fontWeight="bold"
                fill={el.color || (isBlueprintMode ? '#94a3b8' : '#475569')}
                pointerEvents="none"
                style={{ userSelect: 'none' }}
              >
                {el.label || 'Mesa'}
              </text>
              {isSel && <rect x={-w / 2 - 3} y={-h / 2 - 3} width={w + 6} height={h + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
            </>
          )}
        </g>
      );
    }

    if (el.type === 'sink') {
      const w = el.width || 36;
      const h = el.height || 30;

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} fill={el.fillColor || (isBlueprintMode ? '#1e293b' : '#f8fafc')} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={0} cy={1} rx={w * 0.35} ry={h * 0.28} fill={isBlueprintMode ? '#0f172a' : '#ffffff'} stroke={stroke} strokeWidth={sw * 0.75} />
          <circle cx={0} cy={-h / 2 + 4} r={2} fill={stroke} />
          <line x1={0} y1={-h / 2 + 4} x2={0} y2={-h / 2 + 7} stroke={stroke} strokeWidth={sw * 0.8} strokeLinecap="round" />
          <circle cx={0} cy={2} r={1.5} fill={stroke} />
          <text
            x={0}
            y={h / 2 - 5}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={6}
            fontWeight="bold"
            fill={el.color || (isBlueprintMode ? '#94a3b8' : '#475569')}
            pointerEvents="none"
            style={{ userSelect: 'none' }}
          >
            {el.label || 'Bacha'}
          </text>
          {isSel && <rect x={-w / 2 - 3} y={-h / 2 - 3} width={w + 6} height={h + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
        </g>
      );
    }

    if (el.type === 'cabinet') {
      const w = el.width || 44;
      const h = el.height || 28;

      return (
        <g key={el.id}
          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
          onPointerDown={(e) => handleSvgElementPointerDown(e, el)}
          style={{ cursor: isSel ? 'move' : 'pointer' }}
        >
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={2} fill={el.fillColor || (isBlueprintMode ? '#1e293b' : '#f1f5f9')} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={-h / 2} x2={0} y2={h / 2} stroke={stroke} strokeWidth={sw * 0.6} strokeDasharray="3,2" />
          <rect x={-w / 4 - 3} y={-h / 2 + 4} width={6} height={2.5} rx={1} fill={stroke} />
          <rect x={w / 4 - 3} y={-h / 2 + 4} width={6} height={2.5} rx={1} fill={stroke} />
          <text
            x={0}
            y={h / 2 - 6}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={6.5}
            fontWeight="bold"
            fill={el.color || (isBlueprintMode ? '#94a3b8' : '#475569')}
            pointerEvents="none"
            style={{ userSelect: 'none' }}
          >
            {el.label || 'Archivador'}
          </text>
          {isSel && <rect x={-w / 2 - 3} y={-h / 2 - 3} width={w + 6} height={h + 6} fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="3,3" />}
        </g>
      );
    }

    // line / arrow
    return (
      <g key={el.id} onPointerDown={(e) => handleSvgElementPointerDown(e, el)} style={{ cursor: isSel ? 'move' : 'pointer' }}>
        <line
          x1={el.startX} y1={el.startY} x2={el.endX} y2={el.endY}
          stroke={stroke} strokeWidth={isSel ? sw + 2 : sw} strokeDasharray={dashArr}
          markerEnd={el.type === 'arrow' ? 'url(#arrowhead)' : ''}
          opacity={el.opacity ?? 1}
        />
      </g>
    );
  };

  // ─── CAD Grips rendering ─────────────────────────────────────────────────
  const renderCadGrips = () => {
    if (!selectedElement) return null;
    const gripStyle = { stroke: '#ffffff', strokeWidth: 1.5, fill: '#3b82f6' };
    const G_SIZE = 8;
    const H_SIZE = G_SIZE / 2;

    if (selectedElement.type === 'rect') {
      const rx = Math.min(selectedElement.startX, selectedElement.endX);
      const ry = Math.min(selectedElement.startY, selectedElement.endY);
      const rw = Math.abs(selectedElement.endX - selectedElement.startX);
      const rh = Math.abs(selectedElement.endY - selectedElement.startY);

      const grips = [
        { handle: 'tl', x: rx, y: ry, cursor: 'nwse-resize' },
        { handle: 'tr', x: rx + rw, y: ry, cursor: 'nesw-resize' },
        { handle: 'br', x: rx + rw, y: ry + rh, cursor: 'nwse-resize' },
        { handle: 'bl', x: rx, y: ry + rh, cursor: 'nesw-resize' },
        { handle: 'mt', x: rx + rw / 2, y: ry, cursor: 'ns-resize' },
        { handle: 'mr', x: rx + rw, y: ry + rh / 2, cursor: 'ew-resize' },
        { handle: 'mb', x: rx + rw / 2, y: ry + rh, cursor: 'ns-resize' },
        { handle: 'ml', x: rx, y: ry + rh / 2, cursor: 'ew-resize' },
      ];

      return (
        <g className="cad-grips">
          {grips.map((g) => (
            <rect
              key={g.handle}
              x={g.x - H_SIZE}
              y={g.y - H_SIZE}
              width={G_SIZE}
              height={G_SIZE}
              {...gripStyle}
              style={{ ...gripStyle, cursor: g.cursor }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setActiveGrip({ elementId: selectedElement.id, handle: g.handle });
              }}
            />
          ))}
        </g>
      );
    }

    if (['line', 'arrow', 'dimension'].includes(selectedElement.type)) {
      const grips = [
        { handle: 'start', x: selectedElement.startX, y: selectedElement.startY, cursor: 'crosshair' },
        { handle: 'end', x: selectedElement.endX, y: selectedElement.endY, cursor: 'crosshair' },
      ];

      return (
        <g className="cad-grips">
          {grips.map((g) => (
            <rect
              key={g.handle}
              x={g.x - H_SIZE}
              y={g.y - H_SIZE}
              width={G_SIZE}
              height={G_SIZE}
              {...gripStyle}
              style={{ ...gripStyle, cursor: g.cursor }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setActiveGrip({ elementId: selectedElement.id, handle: g.handle });
              }}
            />
          ))}
        </g>
      );
    }

    return null;
  };

  // ─── CAD OSNAP marker rendering ──────────────────────────────────────────
  const renderOsnapMarker = () => {
    if (!activeSnapPoint) return null;
    return (
      <g transform={`translate(${activeSnapPoint.x}, ${activeSnapPoint.y})`} className="osnap-marker">
        <polygon points="-6,0 0,-6 6,0 0,6" fill="none" stroke="#06b6d4" strokeWidth="2.5" />
        <rect x="10" y="-12" width="76" height="18" rx="3" fill="#0f172a" fillOpacity="0.85" />
        <text x="14" y="1" fill="#38bdf8" fontSize="10" fontWeight="bold">
          {activeSnapPoint.label}
        </text>
      </g>
    );
  };

  // ─── Drawing preview dimension ────────────────────────────────────────────
  const getDimLabel = () => {
    if (!drawingShape) return null;
    const dx = drawingShape.endX - drawingShape.startX,dy = drawingShape.endY - drawingShape.startY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (drawingShape.type === 'RECTANGLE') {
      return `${(Math.abs(dx) / 40).toFixed(1)}m × ${(Math.abs(dy) / 40).toFixed(1)}m`;
    }
    if (drawingShape.type === 'CIRCLE') {
      return `r=${((Math.abs(dx) + Math.abs(dy)) / 2 / 40).toFixed(1)}m`;
    }
    return `${(dist / 40).toFixed(2)}m`;
  };

  // ─── Toolbar buttons & CAD helpers ────────────────────────────────────────
  const toolBtnStyle = (active: boolean, color = '#3b82f6'): React.CSSProperties => ({
    padding: '6px 10px',
    borderRadius: 8,
    border: active ? `1.5px solid ${color}` : '1px solid var(--color-border)',
    background: active
      ? `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`
      : 'var(--color-surface)',
    color: active ? '#fff' : 'var(--color-text)',
    cursor: 'pointer',
    fontSize: '0.72rem',
    fontWeight: 700,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    transition: 'all 0.16s',
    boxShadow: active ? `0 2px 8px ${color}44` : 'none',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
  });

  const cadTileStyle = (active: boolean, color = '#3b82f6'): React.CSSProperties => ({
    padding: '7px 4px',
    borderRadius: 9,
    border: active ? `1.5px solid ${color}` : '1px solid var(--color-border)',
    background: active
      ? `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`
      : 'var(--color-surface)',
    color: active ? '#fff' : 'var(--color-text)',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 54,
    width: '100%',
    minWidth: 0,
    overflow: 'hidden',
    textAlign: 'center',
    transition: 'all 0.15s',
    boxShadow: active ? `0 3px 10px ${color}40` : 'none',
    boxSizing: 'border-box',
  });

  const TOOL_LABELS: Record<string, string> = {
    select: 'Seleccionar (S)',
    pan: 'Paneo / Mover vista (H)',
    LINE: 'Pared / Línea',
    RECTANGLE: 'Ambiente / Rectángulo',
    CIRCLE: 'Círculo / Zona',
    POLYLINE: 'Polilínea CAD',
    DOOR_SINGLE: 'Puerta Simple',
    DOOR_EMERGENCY: 'Puerta de Emergencia',
    WINDOW: 'Ventana / Vano',
    STAIRS_STRAIGHT: 'Escalera',
    COLUMN_SQUARE: 'Columna Estructural',
    FURNITURE_SINK: 'Bacha / Lavamanos',
    FURNITURE_CABINET: 'Archivador',
    FURNITURE_CHAIR: 'Silla',
    FURNITURE_TABLE_RECT: 'Mesa Rectangular',
    FURNITURE_TABLE_ROUND: 'Mesa Redonda',
    DIMENSION: 'Cota de Medida (m)',
    ARROW_LINE: 'Ruta de Evacuación (→)',
    TEXT_LABEL: 'Texto / Etiqueta',
  };

  const activeToolLabel =
    TOOL_LABELS[selectedTool] ||
    SAFETY_ICONS[selectedTool]?.label ||
    selectedTool;

  const QUICK_EVAC_IDS = [
    { id: 'EXIT', short: 'Salida Emerg.' },
    { id: 'MEETING_POINT', short: 'Pto. Encuentro' },
    { id: 'EXTINGUISHER', short: 'Matafuego' },
    { id: 'YOU_ARE_HERE', short: 'Usted Aquí' },
    { id: 'FIRST_AID', short: 'Botiquín' },
    { id: 'ALARM', short: 'Alarma Fuego' },
  ];

  const gridBg = isBlueprintMode
    ? 'linear-gradient(to right,#1e3a5f 1px,transparent 1px),linear-gradient(to bottom,#1e3a5f 1px,transparent 1px)'
    : 'linear-gradient(to right,#e2e8f0 1px,transparent 1px),linear-gradient(to bottom,#e2e8f0 1px,transparent 1px)';

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      className="w-full max-w-[1720px] mx-auto px-3 sm:px-5 pb-16 min-h-screen flex flex-col"
      style={{ paddingTop: '5.75rem' }}
    >
      <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="Compartir Plano de Evacuación / Mapa de Riesgos"
        text={`🗺️ Plano: ${meta.empresa}\n📍 Sector: ${meta.sector}\n⚠️ Elementos: ${elements.length}\n\nAsistente HYS`}
        rawMessage={`🗺️ Plano: ${meta.empresa}\n📍 Sector: ${meta.sector}\n⚠️ Elementos: ${elements.length}\n\nAsistente HYS`}
        elementIdToPrint="pdf-content"
        fileName={`Plano_${meta.empresa || 'Evacuacion'}.pdf`}
      />

      <ConfirmModal
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        onConfirm={confirmClearCanvas}
        title="¿Borrar todo el plano?"
        message="Esta acción eliminará todos los elementos y el plano base. No se puede deshacer."
        iconEmoji="🗑️"
      />

      <div className="no-print flex flex-col gap-3">
        {/* ─── Compact AutoCAD Studio Header + Metadata Ribbon ─── */}
        <div
          className="rounded-lg p-3.5 sm:p-4 flex flex-col gap-3"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => navigate('/risk-maps-history')}
                title="Volver al historial de mapas"
                className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft size={16} />
              </button>
              <div
                className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                style={{ background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)', color: '#F59E0B' }}
              >
                <MapIcon size={19} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight m-0 leading-tight" style={{ color: 'var(--color-text)' }}>
                    {editData ? 'Editar Plano de Evacuación' : 'Estudio CAD · Planos de Evacuación y Riesgos'}
                  </h1>
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                    style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#D97706', border: '1px solid rgba(245, 158, 11, 0.3)' }}
                  >
                    IRAM 10005 / ISO 7010
                  </span>
                </div>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                  Dibujá paredes, rutas de escape, matafuegos y señalética reglamentaria con precisión CAD.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowTemplateModal(true)}
                className="px-3 py-2 rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors"
              >
                <Layers size={14} className="text-[#F59E0B]" /> Plantillas
              </button>

              <button
                onClick={() => document.getElementById('bg-upload')?.click()}
                className="px-3 py-2 rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors"
              >
                <ImageIcon size={14} /> Subir Plano Base
              </button>
              <input type="file" id="bg-upload" accept="image/*" onChange={handleImageUpload} className="hidden" />

              {backgroundImage && (
                <button
                  onClick={() => setBackgroundImage(null)}
                  className="px-3 py-2 rounded-md font-semibold text-xs cursor-pointer border border-[#DC2626]/30 text-[#DC2626] bg-[#DC2626]/10"
                >
                  ✕ Quitar Base
                </button>
              )}

              <button
                onClick={clearCanvas}
                className="px-3 py-2 rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer bg-transparent text-[#DC2626] border border-[#DC2626]/35 hover:bg-[#DC2626]/10 transition-colors"
                title="Limpiar todo el lienzo"
              >
                <Trash2 size={14} /> Limpiar
              </button>
            </div>
          </div>

          {/* Inline Metadata & Quick Export Row */}
          <div
            className="flex flex-wrap items-center gap-2.5 pt-2.5"
            style={{ borderTop: '1px solid var(--color-border)' }}
          >
            <div className="flex-1 min-w-[180px]">
              <input
                type="text"
                value={meta.empresa}
                onChange={(e) => setMeta({ ...meta, empresa: e.target.value })}
                placeholder="Empresa / Cliente * (Ej. Planta Industrial Sur)"
                className="px-3 py-2 w-full rounded-md text-xs font-medium outline-none box-border focus:border-[#F59E0B] transition-colors"
                style={{
                  background: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                }}
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <input
                type="text"
                value={meta.sector}
                onChange={(e) => setMeta({ ...meta, sector: e.target.value })}
                placeholder="Sector / Planta * (Ej. Planta Baja - Evacuación)"
                className="px-3 py-2 w-full rounded-md text-xs font-medium outline-none box-border focus:border-[#F59E0B] transition-colors"
                style={{
                  background: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={(e) => { e.preventDefault(); requirePro(() => handleSave()); }}
                className="px-3.5 py-2 rounded-md font-bold text-xs flex items-center gap-1.5 cursor-pointer bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors"
              >
                <Save size={14} /> Guardar
              </button>
              <button
                onClick={() => requirePro(() => window.print())}
                className="px-3 py-2 rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer bg-[#11151B] hover:bg-[#1E242E] text-white border border-[#2A313D] transition-colors"
              >
                <Printer size={14} /> PDF A4
              </button>
              <button
                onClick={handleExportPNG}
                style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)' }}
                className="px-3 py-2 rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer hover:border-[#F59E0B] transition-colors"
              >
                <Download size={14} /> PNG
              </button>
              <button
                onClick={() => requirePro(() => setShowShareModal(true))}
                style={{ background: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)' }}
                className="px-3 py-2 rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer hover:border-[#F59E0B] transition-colors"
              >
                <Share2 size={14} /> Compartir
              </button>
            </div>
          </div>
        </div>

        {/* ─── Main 3-Column AutoCAD Workspace ─── */}
        <div className="flex gap-3 min-h-[720px] flex-col lg:flex-row w-full items-stretch">

          {/* ── LEFT SIDEBAR (CAD Tools & ISO 7010 Library — 300px, zero overflow) ── */}
          <div
            className="flex-none w-full lg:w-[300px] lg:min-w-[300px] lg:max-w-[300px] rounded-lg flex flex-col overflow-hidden"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              maxHeight: 'calc(100vh - 140px)',
            }}
          >
            {/* Tab bar */}
            <div className="flex p-2 gap-1.5 shrink-0" style={{ background: 'var(--color-background)', borderBottom: '1px solid var(--color-border)' }}>
              {([['icons', '🛠️ Dibujo'], ['layers', '☰ Capas'], ['help', '❓ Ayuda']] as [string, string][]).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setActiveLeftTab(id)}
                  style={{
                    flex: 1,
                    padding: '7px 6px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    borderRadius: 6,
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'all 0.16s',
                    background: activeLeftTab === id
                      ? '#F59E0B'
                      : 'transparent',
                    color: activeLeftTab === id ? '#0B0D10' : 'var(--color-text-muted)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3.5">
              {/* ── TOOLS & ICONS TAB ── */}
              {activeLeftTab === 'icons' && (
                <>
                  {/* 1. Navegación & Dibujo CAD */}
                  <div
                    className="rounded-xl p-2.5"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                  >
                    <div className="flex items-center justify-between mb-2 px-0.5">
                      <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
                        📐 Dibujo CAD
                      </span>
                      <span className="text-[10px] font-semibold" style={{ color: 'var(--color-text-muted)' }}>
                        Precisión
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button onClick={() => setSelectedTool('select')} style={cadTileStyle(selectedTool === 'select', '#2563eb')} title="Seleccionar y mover objetos (Tecla S)">
                        <MousePointer2 size={16} />
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Selec. (S)</span>
                      </button>
                      <button onClick={() => setSelectedTool('pan')} style={cadTileStyle(selectedTool === 'pan', '#0284c7')} title="Mover la vista del plano (Tecla H)">
                        <Move size={16} />
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Paneo (H)</span>
                      </button>
                      <button onClick={() => setSelectedTool('ARROW_LINE')} style={cadTileStyle(selectedTool === 'ARROW_LINE', '#16a34a')} title="Dibujar flecha de Ruta de Escape">
                        <span className="text-base leading-none font-black">➔</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Ruta Escape</span>
                      </button>
                      <button onClick={() => setSelectedTool('LINE')} style={cadTileStyle(selectedTool === 'LINE', '#334155')} title="Dibujar Pared / Muro">
                        <span className="text-base leading-none">╱</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Pared</span>
                      </button>
                      <button onClick={() => setSelectedTool('RECTANGLE')} style={cadTileStyle(selectedTool === 'RECTANGLE', '#334155')} title="Dibujar Ambiente / Sala rectangular">
                        <span className="text-base leading-none">▭</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Ambiente</span>
                      </button>
                      <button onClick={() => setSelectedTool('CIRCLE')} style={cadTileStyle(selectedTool === 'CIRCLE', '#334155')} title="Dibujar Círculo / Zona">
                        <span className="text-base leading-none">○</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Círculo</span>
                      </button>
                      <button onClick={() => { setSelectedTool('POLYLINE'); setPolylinePoints([]); }} style={cadTileStyle(selectedTool === 'POLYLINE', '#334155')} title="Dibujar Polilínea continua">
                        <span className="text-base leading-none">⟍</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Polilínea</span>
                      </button>
                      <button onClick={() => setSelectedTool('DIMENSION')} style={cadTileStyle(selectedTool === 'DIMENSION', '#6366f1')} title="Medir y acotar distancia en metros">
                        <span className="text-sm leading-none">📏</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Cota (m)</span>
                      </button>
                      <button onClick={() => setSelectedTool('TEXT_LABEL')} style={cadTileStyle(selectedTool === 'TEXT_LABEL', '#7c3aed')} title="Insertar etiqueta de texto">
                        <span className="text-sm leading-none font-black">T</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Texto</span>
                      </button>
                    </div>
                    {selectedTool === 'POLYLINE' && polylinePoints.length > 0 && (
                      <div
                        className="mt-2 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                        style={{ color: '#2563eb', background: 'rgba(37,99,235,0.08)', border: '1px solid rgba(37,99,235,0.2)' }}
                      >
                        ✏️ {polylinePoints.length} nodo(s) — doble clic o Esc para cerrar
                      </div>
                    )}
                  </div>

                  {/* 2. Evacuación Rápida (1 Clic) */}
                  <div
                    className="rounded-xl p-2.5"
                    style={{
                      background: 'linear-gradient(135deg, rgba(22,163,74,0.06) 0%, rgba(16,185,129,0.03) 100%)',
                      border: '1px solid rgba(22,163,74,0.25)',
                    }}
                  >
                    <div className="flex items-center justify-between mb-2 px-0.5">
                      <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: '#15803d' }}>
                        🏃 Evacuación Rápida
                      </span>
                      <span className="text-[10px] font-bold" style={{ color: '#16a34a' }}>
                        1 clic
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {QUICK_EVAC_IDS.map(({ id, short }) => {
                        const icon = SAFETY_ICONS[id];
                        if (!icon) return null;
                        const active = selectedTool === id;
                        return (
                          <button
                            key={id}
                            onClick={() => setSelectedTool(id)}
                            title={icon.label}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 7,
                              padding: '6px 8px',
                              borderRadius: 9,
                              border: active ? `1.5px solid ${icon.color}` : '1px solid var(--color-border)',
                              background: active ? `${icon.color}1a` : 'var(--color-surface)',
                              color: 'var(--color-text)',
                              cursor: 'pointer',
                              width: '100%',
                              minWidth: 0,
                              overflow: 'hidden',
                              textAlign: 'left',
                              boxSizing: 'border-box',
                              boxShadow: active ? `0 2px 8px ${icon.color}33` : 'none',
                            }}
                          >
                            <div
                              style={{ width: 20, height: 20, flexShrink: 0, color: icon.color }}
                              className="[&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                              dangerouslySetInnerHTML={{ __html: icon.svg }}
                            />
                            <span className="text-[11px] font-bold truncate flex-1">{short}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Arquitectura & Mobiliario */}
                  <div
                    className="rounded-xl p-2.5"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                  >
                    <div className="text-[11px] font-black uppercase tracking-wider mb-2 px-0.5" style={{ color: 'var(--color-text-muted)' }}>
                      🏗️ Arquitectura & Mobiliario
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button onClick={() => setSelectedTool('DOOR_SINGLE')} style={cadTileStyle(selectedTool === 'DOOR_SINGLE', '#0284c7')} title="Puerta Simple / Batiente">
                        <span className="text-sm leading-none">🚪</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Puerta</span>
                      </button>
                      <button onClick={() => setSelectedTool('DOOR_EMERGENCY')} style={cadTileStyle(selectedTool === 'DOOR_EMERGENCY', '#16a34a')} title="Puerta de Emergencia antipánico">
                        <span className="text-sm leading-none">🟩</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Pta. Emerg.</span>
                      </button>
                      <button onClick={() => setSelectedTool('WINDOW')} style={cadTileStyle(selectedTool === 'WINDOW', '#0284c7')} title="Ventana / Vano">
                        <span className="text-sm leading-none">🪟</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Ventana</span>
                      </button>
                      <button onClick={() => setSelectedTool('STAIRS_STRAIGHT')} style={cadTileStyle(selectedTool === 'STAIRS_STRAIGHT', '#0284c7')} title="Escalera (Sube/Baja)">
                        <span className="text-sm leading-none">🪜</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Escalera</span>
                      </button>
                      <button onClick={() => setSelectedTool('COLUMN_SQUARE')} style={cadTileStyle(selectedTool === 'COLUMN_SQUARE', '#0284c7')} title="Columna Estructural">
                        <span className="text-sm leading-none">🏛</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Columna</span>
                      </button>
                      <button onClick={() => setSelectedTool('FURNITURE_TABLE_RECT')} style={cadTileStyle(selectedTool === 'FURNITURE_TABLE_RECT', '#64748b')} title="Mesa Rectangular / Escritorio">
                        <span className="text-sm leading-none">🪵</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Mesa Rect.</span>
                      </button>
                      <button onClick={() => setSelectedTool('FURNITURE_TABLE_ROUND')} style={cadTileStyle(selectedTool === 'FURNITURE_TABLE_ROUND', '#64748b')} title="Mesa Redonda">
                        <span className="text-sm leading-none">⭕</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Mesa Red.</span>
                      </button>
                      <button onClick={() => setSelectedTool('FURNITURE_CHAIR')} style={cadTileStyle(selectedTool === 'FURNITURE_CHAIR', '#64748b')} title="Silla / Puesto de trabajo">
                        <span className="text-sm leading-none">🪑</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Silla</span>
                      </button>
                      <button onClick={() => setSelectedTool('FURNITURE_SINK')} style={cadTileStyle(selectedTool === 'FURNITURE_SINK', '#0284c7')} title="Bacha / Lavamanos">
                        <span className="text-sm leading-none">🚰</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Bacha</span>
                      </button>
                      <button onClick={() => setSelectedTool('FURNITURE_CABINET')} style={cadTileStyle(selectedTool === 'FURNITURE_CABINET', '#64748b')} title="Archivador / Estantería">
                        <span className="text-sm leading-none">🗄️</span>
                        <span className="text-[10px] font-bold leading-tight truncate w-full">Archivador</span>
                      </button>
                    </div>
                  </div>

                  {/* 4. Biblioteca ISO 7010 / IRAM 10005 con filtro y etiquetas legibles */}
                  <div
                    className="rounded-xl p-2.5"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                  >
                    <div className="text-[11px] font-black uppercase tracking-wider mb-2 px-0.5" style={{ color: 'var(--color-text-muted)' }}>
                      🛡️ Señalética IRAM / ISO
                    </div>
                    <div className="flex flex-wrap gap-1 mb-2.5">
                      {[
                        { key: 'Escape (Verdes)', short: 'Escape', color: '#16a34a' },
                        { key: 'Fuego (Rojos)', short: 'Fuego', color: '#dc2626' },
                        { key: 'Riesgos (Amarillos)', short: 'Riesgos', color: '#d97706' },
                        { key: 'Arquitectura', short: 'Arq.', color: '#0284c7' },
                      ].map((tab) => {
                        const isActive = iconCatFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            onClick={() => setIconCatFilter(tab.key)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: 7,
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              border: isActive ? `1.5px solid ${tab.color}` : '1px solid var(--color-border)',
                              background: isActive ? `${tab.color}18` : 'var(--color-surface)',
                              color: isActive ? tab.color : 'var(--color-text-muted)',
                            }}
                          >
                            {tab.short}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {(categories[iconCatFilter] || []).map((icon) => {
                        const isSel = selectedTool === icon.id;
                        return (
                          <button
                            key={icon.id}
                            onClick={() => setSelectedTool(icon.id)}
                            title={icon.label}
                            style={{
                              border: isSel ? `1.5px solid ${icon.color}` : '1px solid var(--color-border)',
                              background: isSel ? `${icon.color}1c` : 'var(--color-surface)',
                              borderRadius: 8,
                              padding: '6px 7px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              width: '100%',
                              minWidth: 0,
                              overflow: 'hidden',
                              textAlign: 'left',
                              boxSizing: 'border-box',
                              boxShadow: isSel ? `0 2px 6px ${icon.color}33` : 'none',
                            }}
                          >
                            <div
                              style={{ color: icon.color, width: 20, height: 20, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                              className="[&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                              dangerouslySetInnerHTML={{ __html: icon.svg }}
                            />
                            <span className="text-[10.5px] font-bold leading-tight truncate flex-1" style={{ color: 'var(--color-text)' }}>
                              {icon.label.split('(')[0].trim()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Keyboard shortcuts card */}
                  <div
                    className="rounded-xl p-2.5 text-[11px] leading-relaxed"
                    style={{
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    <div className="font-extrabold mb-1" style={{ color: 'var(--color-text)' }}>⌨️ Atajos CAD</div>
                    <div><strong>S</strong> Selec. · <strong>H</strong> Paneo · <strong>Shift</strong> Recto (Ortho)</div>
                    <div><strong>Ctrl+Z/Y</strong> Deshacer · <strong>R</strong> Rotar · <strong>Supr</strong> Borrar</div>
                  </div>
                </>
              )}

              {/* ── LAYERS TAB ── */}
              {activeLeftTab === 'layers' && (
                <div className="flex flex-col gap-2.5">
                  <div className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--color-primary)' }}>
                    Visibilidad de Capas
                  </div>
                  {[
                    { id: 'structure', label: '🏗️ Estructura', desc: 'Paredes, ambientes, puertas, escaleras y rutas' },
                    { id: 'signage', label: '⚠️ Señalética ISO', desc: 'Extintores, salidas de emergencia, riesgos' },
                    { id: 'annotations', label: '✏️ Anotaciones', desc: 'Textos, nombres de sectores y referencias' },
                  ].map((layer) => (
                    <div
                      key={layer.id}
                      className="p-3 rounded-xl"
                      style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <strong className="text-xs" style={{ color: 'var(--color-text)' }}>{layer.label}</strong>
                        <button
                          onClick={() => setLayers((l) => ({ ...l, [layer.id]: !l[layer.id] }))}
                          style={{ color: layers[layer.id] ? 'var(--color-primary)' : 'var(--color-text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                        >
                          {layers[layer.id] ? <Eye size={16} /> : <EyeOff size={16} />}
                        </button>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{layer.desc}</div>
                      <div className="mt-1.5 text-[11px] font-bold" style={{ color: layers[layer.id] ? '#16a34a' : '#6b7280' }}>
                        {layers[layer.id] ? '👁 Visible' : '🚫 Oculta'}
                      </div>
                    </div>
                  ))}
                  <div
                    className="p-3 rounded-xl text-[11px]"
                    style={{ background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.18)', color: 'var(--color-text-muted)' }}
                  >
                    💡 Las capas ocultas <strong>no se borran</strong>. Solo se ocultan temporalmente en el lienzo.
                  </div>
                </div>
              )}

              {/* ── HELP TAB ── */}
              {activeLeftTab === 'help' && <MapHelpPanel />}
            </div>
          </div>

          {/* ── CENTER CANVAS AREA (MAXIMIZED AutoCAD VIEWPORT) ── */}
          <div className="flex-1 flex flex-col gap-2 min-w-0 w-full overflow-hidden">
            {/* AutoCAD Command & Precision Ribbon */}
            <div
              className="rounded-xl px-2.5 py-2 flex justify-between items-center flex-wrap gap-2"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={undo}
                  title="Deshacer (Ctrl+Z)"
                  disabled={historyIndex <= 0}
                  style={{ ...toolBtnStyle(false), opacity: historyIndex <= 0 ? 0.4 : 1 }}
                >
                  ↩ Deshacer
                </button>
                <button
                  onClick={redo}
                  title="Rehacer (Ctrl+Y)"
                  disabled={historyIndex >= history.length - 1}
                  style={{ ...toolBtnStyle(false), opacity: historyIndex >= history.length - 1 ? 0.4 : 1 }}
                >
                  ↪ Rehacer
                </button>

                <div className="h-5 w-[1px] mx-0.5 hidden sm:block" style={{ background: 'var(--color-border)' }} />

                {/* Line style toggle inline */}
                <button
                  onClick={() => handleLineStyleChange(lineStyle === 'solid' ? 'dashed' : 'solid')}
                  style={toolBtnStyle(lineStyle === 'dashed', '#475569')}
                  title="Alternar línea sólida o punteada"
                >
                  {lineStyle === 'solid' ? '─ Sólida' : '╌ Punteada'}
                </button>
                <button
                  onClick={() => setIsBlueprintMode(!isBlueprintMode)}
                  style={toolBtnStyle(isBlueprintMode, '#1d4ed8')}
                  title="Alternar Modo Blueprint estilo AutoCAD oscuro"
                >
                  🗺️ {isBlueprintMode ? 'Blueprint ON' : 'AutoCAD Oscuro'}
                </button>
                <button
                  onClick={() => setShowEmergencyPhones(!showEmergencyPhones)}
                  style={toolBtnStyle(showEmergencyPhones, '#dc2626')}
                  title="Mostrar u ocultar el recuadro de Teléfonos de Emergencia en el PDF (esquina inferior derecha)"
                >
                  ☎️ {showEmergencyPhones ? 'Teléfonos PDF: SÍ' : 'Teléfonos PDF: NO'}
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button onClick={() => setIsOsnap(!isOsnap)} style={toolBtnStyle(isOsnap, '#0891b2')} title="AutoCAD OSNAP: imán inteligente a esquinas y extremos">
                  🎯 OSNAP
                </button>
                <button onClick={() => setIsSnapToGrid(!isSnapToGrid)} style={toolBtnStyle(isSnapToGrid, '#0284c7')} title="Imán de cuadrícula">
                  🧲 Grilla
                </button>
                <button onClick={() => setIsOrthoMode(!isOrthoMode)} style={toolBtnStyle(isOrthoMode, '#2563eb')} title="Modo ortogonal 90° (también tecla Shift)">
                  📐 Ortho
                </button>
                <button onClick={() => setShowDimensions(!showDimensions)} style={toolBtnStyle(showDimensions, '#6366f1')} title="Mostrar medidas en vivo al dibujar">
                  📏 Cotas
                </button>
                <button onClick={fitToScreen} style={toolBtnStyle(false)} title="Centrar y ajustar el plano a pantalla">
                  <Maximize2 size={13} /> Ajustar
                </button>
                <div className="flex items-center gap-1 ml-0.5">
                  <button onClick={() => setZoom((z) => Math.max(0.2, z - 0.1))} style={{ ...toolBtnStyle(false), padding: '6px 7px' }} title="Alejar"><ZoomOut size={14} /></button>
                  <span className="text-xs font-extrabold min-w-[38px] text-center" style={{ color: 'var(--color-text)' }}>{Math.round(zoom * 100)}%</span>
                  <button onClick={() => setZoom((z) => Math.min(3, z + 0.1))} style={{ ...toolBtnStyle(false), padding: '6px 7px' }} title="Acercar"><ZoomIn size={14} /></button>
                </div>
              </div>
            </div>

            {/* Canvas Viewport */}
            <div
              className="rounded-2xl flex-1 overflow-hidden relative p-0 min-h-[500px] sm:min-h-[620px] lg:min-h-[700px] touch-action-none"
              ref={containerRef}
              style={{
                background: isBlueprintMode ? '#0b1528' : '#f8fafc',
                border: isBlueprintMode ? '1.5px solid #1e3a5f' : '1.5px solid var(--color-border)',
                cursor: selectedTool === 'pan' ? 'grab' : selectedTool === 'select' ? 'default' : 'crosshair',
                boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.06)',
                touchAction: 'none',
              }}
              onPointerMove={handleCanvasMouseMove}
              onPointerUp={handleCanvasMouseUp}
              onPointerLeave={handleCanvasMouseUp}
              onPointerDown={handleCanvasMouseDown}
              onClick={handleCanvasClick}
              onDoubleClick={handleCanvasDoubleClick}
            >
              {/* Infinite CAD canvas */}
              <div
                data-canvas-area
                style={{
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
                  transformOrigin: '0 0',
                  backgroundColor: isBlueprintMode ? '#0b1528' : '#f8fafc',
                  backgroundImage: gridBg,
                  backgroundSize: '20px 20px',
                }}
                className="w-[4000px] h-[4000px] absolute"
              >
                {backgroundImage && (
                  <img
                    src={backgroundImage}
                    alt="Fondo"
                    style={{
                      opacity: isBlueprintMode ? 0.3 : 0.6,
                      filter: isBlueprintMode ? 'invert(1) grayscale(1)' : 'none',
                    }}
                    className="absolute top-[100px] left-[100px] max-w-[2000px] pointer-events-none"
                  />
                )}

                {/* Icons and Text (HTML layer) */}
                {visibleElements.map((el) => {
                  if (el.type === 'icon') {
                    const iconDef = SAFETY_ICONS[el.iconId];
                    if (!iconDef) return null;
                    const isSel = el.id === selectedElementId;
                    const sz = el.width || el.size || 22;
                    return (
                      <div
                        key={el.id}
                        onMouseDown={(e) => handleElementMouseDown(e, el.id, el.x, el.y)}
                        style={{
                          left: el.x, top: el.y,
                          width: `${sz}px`,
                          height: `${sz}px`,
                          transform: `translate(-50%,-50%) rotate(${el.rotation || 0}deg)`,
                          background: isBlueprintMode ? '#1e293b' : '#fff',
                          border: isSel ? '2px dashed #3b82f6' : `1.5px solid ${iconDef.color}`,
                          color: el.color || iconDef.color,
                          cursor: el.locked ? 'not-allowed' : 'move',
                          opacity: el.opacity ?? 1,
                          zIndex: isSel ? 100 : 60,
                          padding: sz < 20 ? '0px' : '1px',
                          boxSizing: 'border-box',
                        }}
                        dangerouslySetInnerHTML={{ __html: iconDef.svg }}
                        className="absolute rounded-[4px] flex items-center justify-center shadow-xs [&>svg]:w-full [&>svg]:h-full [&>svg]:block overflow-hidden"
                      />
                    );
                  }
                  if (el.type === 'text') {
                    const isSel = el.id === selectedElementId;
                    const isEd = editingTextId === el.id;
                    return (
                      <div
                        key={el.id}
                        onMouseDown={(e) => !isEd && handleElementMouseDown(e, el.id, el.x, el.y)}
                        onDoubleClick={() => handleTextDoubleClick(el.id, el.text)}
                        style={{
                          left: el.x, top: el.y, transform: `translate(-50%,-50%) rotate(${el.rotation || 0}deg)`,
                          color: el.color || (isBlueprintMode ? '#e2e8f0' : '#0f172a'),
                          opacity: el.opacity ?? 1,
                          border: isSel ? '1px dashed #3b82f6' : '1px solid transparent',
                          cursor: el.locked ? 'not-allowed' : 'move', zIndex: isSel ? 100 : 60,
                          background: isSel ? 'rgba(59,130,246,0.08)' : 'transparent',
                        }}
                        className="absolute p-[3px_7px] text-[15px] font-extrabold whitespace-nowrap"
                      >
                        {isEd ? (
                          <input
                            autoFocus
                            value={textInputValue}
                            onChange={(e) => setTextInputValue(e.target.value)}
                            onBlur={handleTextSave}
                            onKeyDown={(e) => e.key === 'Enter' && handleTextSave()}
                            className="bg-white border border-blue-500 text-black font-extrabold text-[15px]"
                          />
                        ) : (
                          el.text
                        )}
                      </div>
                    );
                  }
                  return null;
                })}

                {/* SVG vector layer */}
                <svg className="absolute top-0 left-0 w-full h-full z-[50] pointer-events-none">
                  <defs>
                    <marker id="arrowhead" markerWidth="5" markerHeight="3.5" refX="4.2" refY="1.75" orient="auto">
                      <polygon points="0 0.4, 4.2 1.75, 0 3.1" fill="context-stroke" />
                    </marker>
                  </defs>
                  <g className={selectedTool === 'select' ? 'pointer-events-auto' : 'pointer-events-none'}>
                    {visibleElements
                      .filter((el) =>
                        ['line', 'rect', 'circle', 'arrow', 'polyline', 'door', 'stairs', 'window', 'column', 'dimension', 'chair', 'table', 'sink', 'cabinet'].includes(el.type)
                      )
                      .map(renderSvgElement)}
                    {renderCadGrips()}
                    {renderOsnapMarker()}
                  </g>

                  {/* Drawing preview */}
                  {drawingShape && (() => {
                    const c = 'var(--color-primary)', da = '8,4';
                    if (drawingShape.type === 'RECTANGLE') {
                      const rx = Math.min(drawingShape.startX, drawingShape.endX), ry = Math.min(drawingShape.startY, drawingShape.endY);
                      return <rect x={rx} y={ry} width={Math.abs(drawingShape.endX - drawingShape.startX)} height={Math.abs(drawingShape.endY - drawingShape.startY)} stroke={c} strokeWidth="2" fill="transparent" strokeDasharray={da} />;
                    }
                    if (drawingShape.type === 'CIRCLE') {
                      const cx = (drawingShape.startX + drawingShape.endX) / 2, cy = (drawingShape.startY + drawingShape.endY) / 2;
                      const rx = Math.abs(drawingShape.endX - drawingShape.startX) / 2, ry = Math.abs(drawingShape.endY - drawingShape.startY) / 2;
                      return <ellipse cx={cx} cy={cy} rx={rx || 1} ry={ry || 1} stroke={c} strokeWidth="2" fill="transparent" strokeDasharray={da} />;
                    }
                    return <line x1={drawingShape.startX} y1={drawingShape.startY} x2={drawingShape.endX} y2={drawingShape.endY} stroke={c} strokeWidth="2" strokeDasharray={da} markerEnd={drawingShape.type === 'ARROW_LINE' ? 'url(#arrowhead)' : ''} />;
                  })()}

                  {/* Polyline in progress */}
                  {polylinePoints.length > 0 && (() => {
                    const pts = polylinePoints.map((p) => `${p.x},${p.y}`).join(' ');
                    return (
                      <g>
                        <polyline points={pts} stroke="var(--color-primary)" strokeWidth="2" strokeDasharray="none" fill="none" />
                        {polylinePreview && <line x1={polylinePoints[polylinePoints.length - 1].x} y1={polylinePoints[polylinePoints.length - 1].y} x2={polylinePreview.x} y2={polylinePreview.y} stroke="var(--color-primary)" strokeWidth="2" strokeDasharray="6,4" />}
                        {polylinePoints.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4" fill="var(--color-primary)" />)}
                      </g>
                    );
                  })()}
                </svg>

                {/* Live dimension tooltip */}
                {drawingShape && showDimensions && (
                  <div
                    style={{ left: drawingShape.endX + 12, top: drawingShape.endY - 28 }}
                    className="absolute bg-slate-900/90 text-white px-2.5 py-1 rounded-md text-xs font-bold z-[1000] pointer-events-none backdrop-blur-sm"
                  >
                    {getDimLabel()}
                  </div>
                )}
              </div>
            </div>

            {/* CAD Status Bar */}
            <div
              style={{
                background: isBlueprintMode ? '#0f172a' : 'var(--color-surface)',
                color: isBlueprintMode ? '#94a3b8' : 'var(--color-text-muted)',
                border: '1px solid var(--color-border)',
              }}
              className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs flex-wrap gap-2"
            >
              <span>
                X: <strong>{(cursorPos.x / 40).toFixed(2)}m</strong> &nbsp;Y: <strong>{(cursorPos.y / 40).toFixed(2)}m</strong>{' '}
                <span className="opacity-70">({cursorPos.x}, {cursorPos.y} px · {Math.round(zoom * 100)}%)</span>
              </span>
              <span>
                <strong>{elements.length}</strong> elemento{elements.length !== 1 ? 's' : ''} en el plano
              </span>
              <span>
                Activa: <strong style={{ color: isBlueprintMode ? '#38bdf8' : 'var(--color-primary)' }}>{activeToolLabel}</strong>
              </span>
            </div>
          </div>

          {/* ── RIGHT PROPERTIES PANEL (250px — roomy & clean) ── */}
          <div
            className="flex-none w-full lg:w-[250px] lg:min-w-[250px] lg:max-w-[250px] rounded-lg overflow-y-auto flex flex-col"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              maxHeight: 'calc(100vh - 140px)',
            }}
          >
            <div
              className="px-3.5 py-2.5 text-[11px] font-black uppercase tracking-wider shrink-0"
              style={{
                borderBottom: '1px solid var(--color-border)',
                background: 'var(--color-background)',
                color: 'var(--color-text-muted)',
              }}
            >
              🎛️ Propiedades del Objeto
            </div>
            <div className="p-1 flex-1">
              <MapPropertiesPanel
                element={selectedElement}
                onUpdate={handleUpdateSelected}
                onDelete={handleDeleteSelected}
                onDuplicate={handleDuplicateSelected}
              />
            </div>
          </div>
        </div>
      </div>

            <AdBanner />

            <div
              id="risk-map-pdf-wrapper"
              className="print-only"
              style={{
                position: 'fixed',
                left: '-99999px',
                top: 0,
                width: '285mm',
                height: '184mm',
                zIndex: -9999,
                pointerEvents: 'none',
                overflow: 'hidden'
              }}
            >
              <ErrorBoundary fallback={null}>
                <RiskMapPdfGenerator
                  data={{ ...meta, elements, backgroundImage }}
                  showEmergencyPhones={showEmergencyPhones}
                  onBack={() => {}}
                  onShare={() => setShowShareModal(true)}
                />
              </ErrorBoundary>
            </div>

            <RiskMapTemplateSelectorModal
              isOpen={showTemplateModal}
              onClose={() => setShowTemplateModal(false)}
              onSelectTemplate={(tmplElements, tmplMeta) => {
                setElements(tmplElements as any);
                setMeta(prev => ({ ...prev, sector: tmplMeta.sector, empresa: prev.empresa || tmplMeta.name }));
                addToHistory(tmplElements);
              }}
            />
        </div>);

}