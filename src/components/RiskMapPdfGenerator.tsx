import React, { useRef, useMemo, useState } from 'react';
import { ArrowLeft, Printer, Download, Map as MapIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { generatePdfBlob } from '../utils/pdfHelper';
import CompanyLogo from './CompanyLogo';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { DEFAULT_PROFESSION } from '../data/professionOptions';
import { SAFETY_ICONS } from '../data/mapIcons';

export default function RiskMapPdfGenerator({
  data,
  onBack = () => window.history.back(),
  onShare = () => {},
  showProfSignature = true,
  showEmergencyPhones = true
}: {data: any;onBack?: () => void;onShare?: () => void;showProfSignature?: boolean;showEmergencyPhones?: boolean;}): React.ReactElement | null {
  const mapData = data;
  // logo code removed


  const componentRef = useRef<HTMLDivElement>(null);

  // Retrieve professional digital signature stamp & personal credential data
  const savedPro = getSavedProfessionalData();
  const actSignature: string | null = savedPro.signature;
  const actStamp: string | null = savedPro.stamp;
  const actName: string | null = savedPro.name || null;
  const actLic: string | null = savedPro.license || null;
  const actTitle: string = savedPro.profession || DEFAULT_PROFESSION;


  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    const toastId = toast.loading('Generando archivo PDF A4 apaisado...');
    try {
      const blob = await generatePdfBlob('pdf-content', true);
      if (!blob) throw new Error('No se pudo generar el PDF.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = String(mapData?.empresa || mapData?.sector || 'Mapa_Riesgos').replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.download = `Mapa_Riesgos_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('PDF descargado correctamente', { id: toastId });
    } catch (err) {
      console.error('[RiskMapPdfGenerator] Error descargando PDF:', err);
      toast.error('No se pudo descargar el PDF.', { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Determine if it's an Evacuation Diagram based on placed elements
  const isEvacuation = mapData?.elements?.some((el) =>
  el.type === 'arrow' || el.type === 'icon' && el.iconId === 'YOU_ARE_HERE'
  );

  // Extract unique ISO icons used in this map specifically for the legend
  const usedIconsMap = {};
  if (mapData?.elements) {
    mapData.elements.forEach((el) => {
      if (el.type === 'icon' && SAFETY_ICONS[el.iconId]) {
        usedIconsMap[el.iconId] = SAFETY_ICONS[el.iconId];
      }
    });
  }
  const legendIcons = Object.values(usedIconsMap) as any[];

  // Dynamic SVG viewBox: automatically wraps all drawn elements, centers them, and scales to fill the sheet
  const viewBox = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const addPt = (x?: number, y?: number, pad = 15) => {
      if (typeof x === 'number' && !isNaN(x)) {
        minX = Math.min(minX, x - pad);
        maxX = Math.max(maxX, x + pad);
      }
      if (typeof y === 'number' && !isNaN(y)) {
        minY = Math.min(minY, y - pad);
        maxY = Math.max(maxY, y + pad);
      }
    };

    if (mapData?.backgroundImage) {
      // Add background image bounds only as soft guides, not hard constraints
      addPt(150, 150, 0);
      addPt(950, 650, 0);
    }

    mapData?.elements?.forEach((el: any) => {
      if (typeof el.x === 'number' && typeof el.y === 'number') {
        const rad = Math.max(el.width || 40, el.height || 40) / 2 + 10;
        addPt(el.x, el.y, rad);
      }
      if (typeof el.startX === 'number' && typeof el.startY === 'number') {
        addPt(el.startX, el.startY, 15);
        if (typeof el.endX === 'number' && typeof el.endY === 'number') {
          addPt(el.endX, el.endY, 15);
          // Ensure all 4 corners are covered for rotated rects
          addPt(el.startX, el.endY, 15);
          addPt(el.endX, el.startY, 15);
        }
      }
      if (Array.isArray(el.points)) {
        el.points.forEach((p: any) => addPt(p.x, p.y, 10));
      }
    });

    if (minX === Infinity || maxX === -Infinity || minX === maxX || minY === maxY) {
      minX = 0;
      minY = 0;
      maxX = 800;
      maxY = 500;
    }

    // Safety margins around the drawing
    const margin = 40;
    minX -= margin;
    minY -= margin;
    maxX += margin;
    maxY += margin;

    const width = Math.max(maxX - minX, 100);
    const height = Math.max(maxY - minY, 100);

    return { minX, minY, width, height };
  }, [mapData]);

  const renderPdfSvgElement = (el: any) => {
    if (!el) return null;
    try {
      const stroke = el.color || '#0f172a';
      const sw = el.strokeWidth || 2.5;
      const dashArr = el.lineStyle === 'dashed' ? '8,4' : 'none';

    if (el.type === 'rect') {
      const rx = Math.min(el.startX, el.endX);
      const ry = Math.min(el.startY, el.endY);
      const rw = Math.abs(el.endX - el.startX);
      const rh = Math.abs(el.endY - el.startY);
      return (
        <rect
          key={el.id}
          x={rx}
          y={ry}
          width={rw}
          height={rh}
          stroke={stroke}
          strokeWidth={sw}
          strokeDasharray={dashArr}
          fill={el.fillColor || 'transparent'}
          opacity={el.opacity ?? 1}
        />
      );
    }

    if (el.type === 'line') {
      return (
        <line
          key={el.id}
          x1={el.startX}
          y1={el.startY}
          x2={el.endX}
          y2={el.endY}
          stroke={stroke}
          strokeWidth={sw}
          strokeDasharray={dashArr}
          opacity={el.opacity ?? 1}
        />
      );
    }

    if (el.type === 'arrow') {
      return (
        <line
          key={el.id}
          x1={el.startX}
          y1={el.startY}
          x2={el.endX}
          y2={el.endY}
          stroke={stroke}
          strokeWidth={sw}
          strokeDasharray={dashArr}
          markerEnd="url(#pdf-arrowhead)"
          opacity={el.opacity ?? 1}
        />
      );
    }

    if (el.type === 'circle') {
      const cx = (el.startX + el.endX) / 2;
      const cy = (el.startY + el.endY) / 2;
      const rx = Math.abs(el.endX - el.startX) / 2;
      const ry = Math.abs(el.endY - el.startY) / 2;
      return (
        <ellipse
          key={el.id}
          cx={cx} cy={cy} rx={rx || 1} ry={ry || 1}
          stroke={stroke} strokeWidth={sw} strokeDasharray={dashArr}
          fill={el.fillColor || 'transparent'} opacity={el.opacity ?? 1}
        />
      );
    }

    if (el.type === 'polyline' && el.points?.length >= 2) {
      const pts = el.points.map((p: any) => `${p.x},${p.y}`).join(' ');
      return (
        <polyline
          key={el.id}
          points={pts}
          stroke={stroke} strokeWidth={sw} strokeDasharray={dashArr}
          fill="none" opacity={el.opacity ?? 1}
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
        <g key={el.id}>
          <line x1={el.startX} y1={el.startY} x2={el.endX} y2={el.endY} stroke={stroke} strokeWidth={sw} />
          <line x1={el.startX - 5} y1={el.startY - 5} x2={el.startX + 5} y2={el.startY + 5} stroke={stroke} strokeWidth={sw + 1} />
          <line x1={el.endX - 5} y1={el.endY - 5} x2={el.endX + 5} y2={el.endY + 5} stroke={stroke} strokeWidth={sw + 1} />
          <g transform={`translate(${midX}, ${midY}) rotate(${Math.abs(angle) > 90 ? angle + 180 : angle})`}>
            <rect x="-24" y="-14" width="48" height="13" rx="2" fill="#ffffff" stroke={stroke} strokeWidth="0.8" />
            <text x="0" y="-4" textAnchor="middle" fill={stroke} fontSize="9" fontWeight="bold">{txt}</text>
          </g>
        </g>
      );
    }

    if (el.type === 'door') {
      const w = el.width || 40;
      const isOutward = !!el.flipY;
      const isHingeRight = !!el.flipX;

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          {/* Umbral / Línea de pared */}
          <line x1={0} y1={0} x2={w} y2={0} stroke="#94a3b8" strokeWidth="2" strokeDasharray="3,3" />

          {el.doorType === 'double' ? (
            <>
              <circle cx={0} cy={0} r={2.5} fill={stroke} />
              <circle cx={w} cy={0} r={2.5} fill={stroke} />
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
              <line x1={0} y1={0} x2={w} y2={0} stroke="#94a3b8" strokeWidth="2" />
              <line x1={3} y1={isOutward ? -3 : 3} x2={w / 2 + 3} y2={isOutward ? -3 : 3} stroke={stroke} strokeWidth={sw + 1} />
              <line x1={w / 2 - 3} y1={isOutward ? 3 : -3} x2={w - 3} y2={isOutward ? 3 : -3} stroke={stroke} strokeWidth={sw + 1} />
            </>
          ) : (
            <>
              {!isHingeRight ? (
                <>
                  <circle cx={0} cy={0} r={2.5} fill={stroke} />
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
                  <circle cx={w} cy={0} r={2.5} fill={stroke} />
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
        <g key={el.id} transform={`translate(${el.x - w / 2}, ${el.y - h / 2}) rotate(${el.rotation || 0} ${w / 2} ${h / 2})`}>
          {el.stairType === 'spiral' ? (
            <>
              <circle cx={w / 2} cy={h / 2} r={w / 2} fill="#f8fafc" stroke={stroke} strokeWidth={sw} />
              <circle cx={w / 2} cy={h / 2} r={5} fill={stroke} />
              {Array.from({ length: numSteps }).map((_, i) => {
                const ang = (i * 360 / numSteps) * (Math.PI / 180);
                const x2 = w / 2 + (w / 2) * Math.cos(ang);
                const y2 = h / 2 + (h / 2) * Math.sin(ang);
                return <line key={i} x1={w / 2} y1={h / 2} x2={x2} y2={y2} stroke={stroke} strokeWidth="1.2" />;
              })}
            </>
          ) : (
            <>
              <rect x={0} y={0} width={w} height={h} fill="#f8fafc" stroke={stroke} strokeWidth={sw} />
              {Array.from({ length: numSteps - 1 }).map((_, i) => {
                const stepY = ((i + 1) * h) / numSteps;
                return <line key={i} x1={0} y1={stepY} x2={w} y2={stepY} stroke={stroke} strokeWidth="1.2" strokeDasharray={el.stairType === 'ramp' ? '3,3' : 'none'} />;
              })}
              <line x1={w / 2} y1={isUp ? h - 10 : 10} x2={w / 2} y2={isUp ? 15 : h - 15} stroke="#2563eb" strokeWidth="2" />
              <polygon
                points={isUp ? `${w / 2 - 4},18 ${w / 2 + 4},18 ${w / 2},8` : `${w / 2 - 4},${h - 18} ${w / 2 + 4},${h - 18} ${w / 2},${h - 8}`}
                fill="#2563eb"
              />
              <text x={w / 2} y={h / 2} textAnchor="middle" fill="#2563eb" fontSize="9" fontWeight="bold">
                {el.stairType === 'ramp' ? 'RAMPA' : isUp ? 'SUBE' : 'BAJA'}
              </text>
            </>
          )}
        </g>
      );
    }

    if (el.type === 'window') {
      const w = el.width || 50;
      const h = el.height || 14;

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#e0f2fe" stroke={stroke} strokeWidth={sw} />
          <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke={stroke} strokeWidth={sw * 0.8} />
          <line x1={-w / 2} y1={-h / 2} x2={-w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw + 0.5} />
          <line x1={w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw + 0.5} />
        </g>
      );
    }

    if (el.type === 'column') {
      const w = el.width || 24;
      const h = el.height || 24;

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#cbd5e1" stroke={stroke} strokeWidth={sw} />
          <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw * 0.75} />
          <line x1={w / 2} y1={-h / 2} x2={-w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw * 0.75} />
        </g>
      );
    }

    if (el.type === 'chair') {
      const w = el.width || 28;
      const h = el.height || 28;

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          <rect x={-w / 2} y={-h / 2 + 4} width={w} height={h - 4} rx={4} fill={el.fillColor || '#f1f5f9'} stroke={stroke} strokeWidth={sw} />
          <path d={`M ${-w / 2 + 2} ${-h / 2 + 4} Q 0 ${-h / 2 - 2} ${w / 2 - 2} ${-h / 2 + 4}`} fill="none" stroke={stroke} strokeWidth={sw + 0.8} strokeLinecap="round" />
          <line x1={-w / 2} y1={-h / 2 + 6} x2={-w / 2} y2={h / 2 - 2} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={w / 2} y1={-h / 2 + 6} x2={w / 2} y2={h / 2 - 2} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <text
            x={0}
            y={2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={Math.max(5, Math.min(8, w * 0.25))}
            fontWeight="bold"
            fill={el.color || '#475569'}
          >
            {el.label || 'Silla'}
          </text>
        </g>
      );
    }

    if (el.type === 'table') {
      const w = el.width || 70;
      const h = el.height || 40;
      const isRound = el.tableShape === 'round';

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          {isRound ? (
            <>
              <circle cx={0} cy={0} r={w / 2} fill={el.fillColor || '#ffffff'} stroke={stroke} strokeWidth={sw} />
              <circle cx={0} cy={0} r={w / 2 - 4} fill="none" stroke={stroke} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
              <text
                x={0}
                y={0}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(6, Math.min(9, w * 0.18))}
                fontWeight="bold"
                fill={el.color || '#475569'}
              >
                {el.label || 'Mesa'}
              </text>
            </>
          ) : (
            <>
              <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} fill={el.fillColor || '#ffffff'} stroke={stroke} strokeWidth={sw} />
              <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} rx={2} fill="none" stroke={stroke} strokeWidth={0.8} opacity={0.4} />
              <text
                x={0}
                y={0}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(6, Math.min(9, h * 0.25))}
                fontWeight="bold"
                fill={el.color || '#475569'}
              >
                {el.label || 'Mesa'}
              </text>
            </>
          )}
        </g>
      );
    }

    if (el.type === 'sink') {
      const w = el.width || 36;
      const h = el.height || 30;

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} fill={el.fillColor || '#f8fafc'} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={0} cy={1} rx={w * 0.35} ry={h * 0.28} fill="#ffffff" stroke={stroke} strokeWidth={sw * 0.75} />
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
            fill={el.color || '#475569'}
          >
            {el.label || 'Bacha'}
          </text>
        </g>
      );
    }

    if (el.type === 'cabinet') {
      const w = el.width || 44;
      const h = el.height || 28;

      return (
        <g key={el.id} transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={2} fill={el.fillColor || '#f1f5f9'} stroke={stroke} strokeWidth={sw} />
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
            fill={el.color || '#475569'}
          >
            {el.label || 'Archivador'}
          </text>
        </g>
      );
    }

    return null;
    } catch {
      return null;
    }
  };

  return (
    <div className="container max-w-[1200px] mx-auto px-4 pb-12 min-h-[100vh] flex flex-col">
            <div className="no-print flex items-center justify-between mb-5 z-[10] flex-wrap gap-3 p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="flex items-center gap-3">
                    <button
                      onClick={onBack}
                      aria-label="Volver"
                      className="p-2 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] cursor-pointer rounded-md text-[var(--color-text)] transition-colors"
                    >
                        <ArrowLeft size={18} />
                    </button>
                    <div>
                      <h1 className="m-0 text-base sm:text-lg font-bold text-[var(--color-text)] leading-tight">
                        Previsualización del Plano A4
                      </h1>
                      <p className="m-0 text-[11px] font-mono text-[var(--color-text-muted)]">
                        {mapData?.empresa || 'Empresa'} · {mapData?.sector || 'Sector'} · IRAM 10005 / ISO 7010
                      </p>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={onShare}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] cursor-pointer transition-colors"
                    >
                        Compartir PDF
                    </button>
                    <button
                      onClick={handleDownloadPdf}
                      disabled={isDownloadingPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#11151B] hover:bg-[#1E242E] text-white border border-[#2A313D] cursor-pointer transition-colors disabled:opacity-60"
                    >
                        <Download size={15} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                    </button>
                    <button
                      onClick={handlePrint}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer transition-colors"
                    >
                        <Printer size={15} /> Imprimir / Exportar A4
                    </button>
                </div>
            </div>

            <div className="flex-[1] flex justify-center">
                {/* A4 Landscape Print Area */}
                <div
                  id="pdf-content"
                  className="pdf-container card print-area"
                  style={{
                    width: '285mm',
                    height: '184mm',
                    maxHeight: '184mm',
                    boxSizing: 'border-box',
                    padding: '4mm 6mm',
                    border: '2px solid #0f172a',
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                    fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif"
                  }}
                  ref={componentRef}
                >
                  <style type="text/css" media="print">
                    {`
                      @page { 
                        size: A4 landscape; 
                        margin: 6mm; 
                      }
                      html, body { 
                        -webkit-print-color-adjust: exact !important; 
                        print-color-adjust: exact !important; 
                        margin: 0 !important; 
                        padding: 0 !important;
                        width: 100% !important;
                        height: 184mm !important;
                        max-height: 184mm !important;
                        overflow: hidden !important;
                      }
                      .no-print { display: none !important; }
                      #risk-map-pdf-wrapper {
                        position: fixed !important;
                        left: 0 !important;
                        top: 0 !important;
                        right: 0 !important;
                        width: 100% !important;
                        height: 184mm !important;
                        max-height: 184mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        z-index: 99999 !important;
                        background: #ffffff !important;
                        overflow: hidden !important;
                      }
                      #risk-map-pdf-wrapper > .container {
                        max-width: 100% !important;
                        width: 100% !important;
                        min-height: 0 !important;
                        height: 184mm !important;
                        max-height: 184mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                      }
                      .print-area { 
                          box-shadow: none !important; 
                          margin: 0 !important; 
                          padding: 3mm 4mm !important; 
                          width: 100% !important; 
                          max-width: 100% !important; 
                          height: 184mm !important;
                          max-height: 184mm !important;
                          min-height: 184mm !important;
                          border: 1.5px solid #0f172a !important;
                          border-radius: 0 !important; 
                          display: flex !important;
                          flex-direction: column !important;
                          justify-content: space-between !important;
                          box-sizing: border-box !important;
                          overflow: hidden !important;
                          page-break-inside: avoid !important;
                          page-break-after: avoid !important;
                          break-inside: avoid !important;
                          break-after: avoid !important;
                      }
                    `}
                  </style>

                  {/* Top Bar / Header */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#0f172a',
                      color: '#ffffff',
                      borderBottom: '2.5px solid #f59e0b',
                      padding: '4px 10px',
                      marginBottom: '4px',
                      flexShrink: 0
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <MapIcon size={16} color="#f59e0b" />
                      <span style={{ fontSize: '10.5pt', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                        {isEvacuation ? 'PLANO DE EVACUACIÓN Y SALIDAS DE EMERGENCIA' : 'MAPA DE RIESGOS INTEGRAL'}
                      </span>
                    </div>
                    <div style={{ fontSize: '8.5pt', color: '#e2e8f0', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>{mapData?.empresa || 'EMPRESA'}{mapData?.sector ? ` · ${mapData.sector}` : ''}</span>
                      <span style={{ color: '#f59e0b', fontSize: '7.5pt', fontWeight: 800, fontFamily: 'monospace' }}>
                        ISO 7010 / IRAM 10005
                      </span>
                    </div>
                  </div>

                  {/* Map Canvas Area (Fills maximum available space in A4 sheet) */}
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      width: '100%',
                      border: '1.5px solid #cbd5e1',
                      background: '#ffffff',
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <svg
                      width="100%"
                      height="100%"
                      viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
                      preserveAspectRatio="xMidYMid meet"
                      style={{ display: 'block', width: '100%', height: '100%' }}
                    >
                      <defs>
                        <marker id="pdf-arrowhead" markerWidth="5" markerHeight="3.5" refX="4.2" refY="1.75" orient="auto">
                          <polygon points="0 0.4, 4.2 1.75, 0 3.1" fill="#0f172a" />
                        </marker>
                      </defs>

                      {/* Plain white background — no grid, clean professional look */}
                      <rect
                        x={viewBox.minX}
                        y={viewBox.minY}
                        width={viewBox.width}
                        height={viewBox.height}
                        fill="#ffffff"
                      />

                      {/* Optional background image (e.g. uploaded blueprint) */}
                      {mapData?.backgroundImage && (
                        <image
                          href={mapData.backgroundImage}
                          x={100}
                          y={100}
                          width={1100}
                          height={700}
                          opacity={0.8}
                          preserveAspectRatio="xMinYMin meet"
                        />
                      )}

                      {/* Architectural & Vector Elements */}
                      {mapData?.elements?.map(renderPdfSvgElement)}

                      {/* Safety / Emergency Icons */}
                      {mapData?.elements?.filter((el: any) => el.type === 'icon' && SAFETY_ICONS[el.iconId]).map((el: any) => {
                        const iconDef = SAFETY_ICONS[el.iconId];
                        const iconSize = el.width || el.size || 22;
                        // Correct fix: inject explicit width/height into the nested <svg> so its
                        // viewport is exactly iconSize×iconSize. Stripping svg tags loses fill/stroke attributes.
                        const rawSvg = (iconDef.svg || '').trim();
                        // Add width+height right after <svg (preserving all other attributes like fill, viewBox)
                        const sizedSvg = rawSvg.startsWith('<svg')
                          ? rawSvg.replace(/^<svg\s/, `<svg width="${iconSize}" height="${iconSize}" `)
                          : rawSvg;
                        const halfSize = iconSize / 2;
                        return (
                          <g
                            key={el.id}
                            transform={`translate(${el.x - halfSize}, ${el.y - halfSize}) rotate(${el.rotation || 0} ${halfSize} ${halfSize})`}
                          >
                            <rect
                              x={0}
                              y={0}
                              width={iconSize}
                              height={iconSize}
                              rx={3}
                              fill="none"
                              stroke="none"
                            />
                            <g dangerouslySetInnerHTML={{ __html: sizedSvg }} />
                          </g>
                        );
                      })}

                      {/* Text Labels */}
                      {mapData?.elements?.filter((el: any) => el.type === 'text').map((el: any) => (
                        <g
                          key={el.id}
                          transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0})`}
                        >
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={el.color || '#0f172a'}
                            fontSize={el.fontSize || 16}
                            fontWeight="bold"
                            style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: '4px', strokeLinejoin: 'round' }}
                          >
                            {el.text}
                          </text>
                        </g>
                      ))}
                    </svg>

                    {/* Cartel de Teléfonos de Emergencia — tamaño fijo compacto en esquina inferior derecha (fuera del escalado SVG) */}
                    {showEmergencyPhones && (
                      <div
                        style={{
                          position: 'absolute',
                          right: '8px',
                          bottom: '8px',
                          width: '176px',
                          background: '#fffafa',
                          border: '1.5px solid #dc2626',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          boxShadow: '0 2px 6px rgba(15, 23, 42, 0.12)',
                          zIndex: 10,
                          fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
                        }}
                      >
                        <div
                          style={{
                            background: '#dc2626',
                            color: '#ffffff',
                            textAlign: 'center',
                            fontSize: '6.8pt',
                            fontWeight: 900,
                            letterSpacing: '0.03em',
                            padding: '3px 6px',
                          }}
                        >
                          ☎ TELÉFONOS DE EMERGENCIA
                        </div>
                        <div style={{ padding: '4px 7px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {[
                            { label: 'Policía', num: '911' },
                            { label: 'Bomberos', num: '100' },
                            { label: 'Emerg. Médicas', num: '107' },
                            { label: 'Defensa Civil', num: '103' },
                            { label: 'Emerg. Eléctrica', num: '0800-333-3787' },
                            { label: 'Emerg. Gas', num: '0800-333-4444' },
                          ].map((p) => (
                            <div
                              key={p.num}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: '6.5pt',
                                lineHeight: 1.25,
                                borderBottom: '1px dotted #fecaca',
                                paddingBottom: '1px',
                              }}
                            >
                              <span style={{ color: '#334155', fontWeight: 600 }}>{p.label}:</span>
                              <span style={{ color: '#dc2626', fontWeight: 900, fontFamily: 'monospace' }}>{p.num}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer: Referencias + Rótulo Oficial + Tarjeta Profesional H&S */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) 220px 270px',
                      gap: '6px',
                      marginTop: '4px',
                      height: '96px',
                      maxHeight: '96px',
                      flexShrink: 0,
                      boxSizing: 'border-box',
                      overflow: 'hidden'
                    }}
                  >
                    {/* Referencias ISO 7010 / IRAM 10005 */}
                    <div
                      style={{
                        border: '2px solid #0f172a',
                        padding: '6px 8px',
                        fontSize: '8.5pt',
                        background: '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden'
                      }}
                    >
                      <strong
                        style={{
                          display: 'block',
                          marginBottom: '4px',
                          borderBottom: '1px solid #cbd5e1',
                          paddingBottom: '2px',
                          fontSize: '8pt',
                          letterSpacing: '0.04em',
                          color: '#0f172a'
                        }}
                      >
                        REFERENCIAS (Norma ISO 7010 / IRAM 10005)
                      </strong>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '6px 14px',
                          overflowY: 'auto',
                          alignItems: 'center'
                        }}
                      >
                        {legendIcons.map((icon) => (
                          <div key={icon.id} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <div
                              style={{
                                width: '20px',
                                height: '20px',
                                flexShrink: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: `1.5px solid ${icon.color}`,
                                borderRadius: '3px',
                                padding: '1px',
                                background: '#ffffff'
                              }}
                              dangerouslySetInnerHTML={{ __html: icon.svg }}
                            />
                            <span style={{ fontSize: '7.5pt', fontWeight: 600, color: '#1e293b' }}>{icon.label}</span>
                          </div>
                        ))}
                        {legendIcons.length === 0 && (
                          <span style={{ color: '#64748b', fontSize: '7.5pt', fontStyle: 'italic' }}>
                            No se han insertado pictogramas normalizados en este plano.
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Rótulo Oficial del Plano */}
                    <div
                      style={{
                        border: '2px solid #0f172a',
                        display: 'grid',
                        gridTemplateRows: 'auto 1fr',
                        fontSize: '7.5pt',
                        background: '#f8fafc',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Header del Rótulo */}
                      <div
                        style={{
                          background: isEvacuation ? '#16a34a' : '#0f172a',
                          color: '#ffffff',
                          padding: '3px 6px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontWeight: 'bold',
                          fontSize: '8pt',
                          letterSpacing: '0.03em'
                        }}
                      >
                        <MapIcon size={12} color="#ffffff" />
                        <span>{isEvacuation ? 'PLANO DE EVACUACIÓN' : 'MAPA DE RIESGOS'}</span>
                      </div>

                      {/* Datos y Logo de la Empresa */}
                      <div
                        style={{
                          padding: '4px 6px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          lineHeight: 1.2
                        }}
                      >
                        <div>
                          <div><strong>Empresa:</strong> {mapData?.empresa || 'N/A'}</div>
                          <div><strong>Sector:</strong> {mapData?.sector || 'N/A'}</div>
                          <div><strong>Fecha:</strong> {mapData?.fecha ? new Date(mapData.fecha + 'T12:00:00Z').toLocaleDateString('es-AR') : new Date().toLocaleDateString('es-AR')}</div>
                          <div><strong>Escala:</strong> S/E (Esquemático)</div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', maxHeight: '24px', borderTop: '1px solid #e2e8f0', paddingTop: '2px' }}>
                          <CompanyLogo style={{ maxHeight: '22px', maxWidth: '120px', objectFit: 'contain' }} />
                        </div>
                      </div>
                    </div>

                    {/* Tarjeta Oficial Profesional H&S */}
                    <div
                      style={{
                        border: '2px solid #0f172a',
                        backgroundColor: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        overflow: 'hidden',
                        position: 'relative',
                        boxSizing: 'border-box'
                      }}
                    >
                      {/* Franja superior ámbar técnico */}
                      <div style={{ height: '3px', width: '100%', backgroundColor: '#f59e0b' }} />

                      {/* Título de la tarjeta */}
                      <div
                        style={{
                          fontSize: '6pt',
                          fontWeight: 900,
                          textTransform: 'uppercase',
                          color: '#0f172a',
                          letterSpacing: '0.03em',
                          textAlign: 'center',
                          paddingTop: '2px',
                          lineHeight: 1.1
                        }}
                      >
                        {(actTitle || DEFAULT_PROFESSION).toUpperCase()}
                      </div>

                      {/* Contenedor de Firma y Sello Digital */}
                      <div
                        style={{
                          minHeight: '34px',
                          maxHeight: '36px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          borderBottom: '1px dashed #cbd5e1',
                          padding: '1px 5px',
                          backgroundColor: '#ffffff',
                          borderRadius: '2px',
                          margin: '0 4px'
                        }}
                      >
                        {actSignature && (
                          <img
                            src={actSignature}
                            alt="Firma Digital"
                            style={{ maxHeight: '30px', maxWidth: '100px', objectFit: 'contain' }}
                          />
                        )}
                        {actStamp && (
                          <img
                            src={actStamp}
                            alt="Sello Digital"
                            style={{ maxHeight: '30px', maxWidth: '85px', objectFit: 'contain' }}
                          />
                        )}
                        {!actSignature && !actStamp && <div style={{ height: '28px', width: '100%' }} />}
                      </div>

                      {/* Datos y Matrícula del Profesional */}
                      <div
                        style={{
                          padding: '1px 4px 2px 4px',
                          textAlign: 'center',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '1px'
                        }}
                      >
                        <div
                          style={{
                            fontSize: '6.8pt',
                            fontWeight: 900,
                            color: '#0f172a',
                            textTransform: 'uppercase',
                            letterSpacing: '0.02em',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '100%',
                            lineHeight: 1.1
                          }}
                        >
                          {actName || 'PROFESIONAL HYS'}
                        </div>
                        <div
                          style={{
                            fontSize: '5.8pt',
                            fontWeight: 700,
                            color: '#475569',
                            textTransform: 'uppercase',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '100%',
                            lineHeight: 1.1
                          }}
                        >
                          {actTitle}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', marginTop: '1px' }}>
                          {actLic ? (
                            <span
                              style={{
                                padding: '1px 6px',
                                backgroundColor: '#0f172a',
                                color: '#f59e0b',
                                borderRadius: '2px',
                                fontWeight: 900,
                                fontSize: '6pt',
                                letterSpacing: '0.04em',
                                fontFamily: 'monospace',
                                textTransform: 'uppercase'
                              }}
                            >
                              Mat. N° {actLic}
                            </span>
                          ) : (
                            <span
                              style={{
                                padding: '1px 5px',
                                backgroundColor: '#e2e8f0',
                                color: '#475569',
                                borderRadius: '2px',
                                fontWeight: 800,
                                fontSize: '5.5pt'
                              }}
                            >
                              Mat. Registrada
                            </span>
                          )}
                          <span style={{ fontSize: '5.5pt', color: '#334155', fontWeight: 800 }}>
                            DEC. 351/79
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
            </div>
        </div>
    );
}