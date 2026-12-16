import React, { useEffect, useRef } from 'react';

interface CadGridWaveCanvasProps {
  isDark: boolean;
}

interface Ripple {
  x: number;
  y: number;
  startTime: number;
  strength: number;
}

/**
 * Grilla técnica tipo plano CAD con ondas interactivas al pasar el mouse o el dedo.
 * - Mantiene el ciclo de animación estable al alternar Modo Claro / Modo Oscuro sin necesidad de recargar.
 * - Se detiene automáticamente cuando no hay ondas activas (0% CPU en reposo).
 */
export default function CadGridWaveCanvas({ isDark }: CadGridWaveCanvasProps): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDarkRef = useRef<boolean>(isDark);
  const ripplesRef = useRef<Ripple[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastSpawnRef = useRef<number>(0);
  const triggerThemeWaveRef = useRef<(() => void) | null>(null);

  // Actualizar referencia de tema en vivo sin desmontar listeners ni romper el loop RAF
  useEffect(() => {
    isDarkRef.current = isDark;
    if (triggerThemeWaveRef.current) {
      triggerThemeWaveRef.current();
    }
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const CELL = 32;
    const MAX_DURATION = 1350; // ms
    const WAVE_SPEED = 0.28; // px/ms
    const WAVE_WIDTH = 84; // px

    let width = 0;
    let height = 0;
    let dpr = 1;

    const getPalette = () => {
      const dark = isDarkRef.current;
      return {
        dark,
        baseGridColor: dark ? 'rgba(248, 250, 252, 0.065)' : 'rgba(15, 23, 42, 0.11)',
        waveRgb: dark ? '245, 158, 11' : '217, 119, 6',
      };
    };

    const drawStaticGrid = () => {
      const { baseGridColor } = getPalette();
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      ctx.strokeStyle = baseGridColor;
      ctx.beginPath();
      for (let x = 0; x <= width; x += CELL) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += CELL) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    };

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStaticGrid();
    };

    const renderFrame = (now: number) => {
      const active = ripplesRef.current.filter((r) => now - r.startTime < MAX_DURATION);
      ripplesRef.current = active;

      if (active.length === 0) {
        drawStaticGrid();
        rafRef.current = null;
        return;
      }

      const { dark, baseGridColor, waveRgb } = getPalette();
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / CELL) + 1;
      const rows = Math.ceil(height / CELL) + 1;

      const px = new Float32Array(cols * rows);
      const py = new Float32Array(cols * rows);
      const energy = new Float32Array(cols * rows);

      for (let r = 0; r < rows; r++) {
        const baseY = r * CELL;
        for (let c = 0; c < cols; c++) {
          const baseX = c * CELL;
          let dxTotal = 0;
          let dyTotal = 0;
          let eTotal = 0;

          for (let k = 0; k < active.length; k++) {
            const rip = active[k];
            const elapsed = now - rip.startTime;
            const radius = elapsed * WAVE_SPEED;
            const dx = baseX - rip.x;
            const dy = baseY - rip.y;
            const dist = Math.hypot(dx, dy);
            const delta = Math.abs(dist - radius);

            if (delta < WAVE_WIDTH && dist > 0.001) {
              const decay = 1 - elapsed / MAX_DURATION;
              const band = Math.cos((delta / WAVE_WIDTH) * (Math.PI * 0.5));
              const push = band * decay * rip.strength;
              dxTotal += (dx / dist) * push;
              dyTotal += (dy / dist) * push;
              eTotal = Math.max(eTotal, band * decay);
            }
          }

          const idx = r * cols + c;
          px[idx] = baseX + dxTotal;
          py[idx] = baseY + dyTotal;
          energy[idx] = eTotal;
        }
      }

      // 1. Grilla base deformada por la onda
      ctx.lineWidth = 1;
      ctx.strokeStyle = baseGridColor;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i1 = r * cols + c;
          ctx.moveTo(px[i1], py[i1]);
          ctx.lineTo(px[i1 + 1], py[i1 + 1]);
        }
      }
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows - 1; r++) {
          const i1 = r * cols + c;
          ctx.moveTo(px[i1], py[i1]);
          ctx.lineTo(px[i1 + cols], py[i1 + cols]);
        }
      }
      ctx.stroke();

      // 2. Celdas y líneas activadas por la onda en Amarillo/Ámbar Seguridad
      ctx.lineWidth = dark ? 1.6 : 1.9;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i1 = r * cols + c;
          const e = energy[i1];
          if (e < 0.07) continue;

          const fillAlpha = Math.min(dark ? 0.13 : 0.16, e * (dark ? 0.15 : 0.2));
          ctx.fillStyle = `rgba(${waveRgb}, ${fillAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(px[i1], py[i1]);
          ctx.lineTo(px[i1 + 1], py[i1 + 1]);
          ctx.lineTo(px[i1 + cols + 1], py[i1 + cols + 1]);
          ctx.lineTo(px[i1 + cols], py[i1 + cols]);
          ctx.closePath();
          ctx.fill();

          const strokeAlpha = Math.min(dark ? 0.72 : 0.9, e * (dark ? 0.75 : 0.95));
          ctx.strokeStyle = `rgba(${waveRgb}, ${strokeAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(px[i1], py[i1]);
          ctx.lineTo(px[i1 + 1], py[i1 + 1]);
          ctx.moveTo(px[i1], py[i1]);
          ctx.lineTo(px[i1 + cols], py[i1 + cols]);
          ctx.stroke();
        }
      }

      rafRef.current = window.requestAnimationFrame(renderFrame);
    };

    const spawnRippleAtLocal = (x: number, y: number, strength: number, minIntervalMs: number) => {
      const now = performance.now();
      if (minIntervalMs > 0 && now - lastSpawnRef.current < minIntervalMs) return;
      if (x < 0 || y < 0 || x > width || y > height) return;

      lastSpawnRef.current = now;
      ripplesRef.current.push({ x, y, startTime: now, strength });
      if (ripplesRef.current.length > 10) {
        ripplesRef.current.shift();
      }
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(renderFrame);
      }
    };

    const spawnFromClient = (clientX: number, clientY: number, strength: number, minIntervalMs: number) => {
      const rect = parent.getBoundingClientRect();
      spawnRippleAtLocal(clientX - rect.left, clientY - rect.top, strength, minIntervalMs);
    };

    const handleMouseMove = (e: MouseEvent) => {
      spawnFromClient(e.clientX, e.clientY, 10, 65);
    };

    const handlePointerDown = (e: PointerEvent) => {
      spawnFromClient(e.clientX, e.clientY, 15, 0);
    };

    const handleTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) spawnFromClient(t.clientX, t.clientY, 12, 70);
    };

    triggerThemeWaveRef.current = () => {
      if (width > 0 && height > 0) {
        drawStaticGrid();
        spawnRippleAtLocal(width * 0.4, height * 0.45, 12, 0);
      }
    };

    resize();
    spawnRippleAtLocal(width * 0.4, height * 0.45, 12, 0);

    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });

    return () => {
      triggerThemeWaveRef.current = null;
      ro.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('touchmove', handleTouchMove);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ripplesRef.current = [];
      lastSpawnRef.current = 0;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none z-0"
    />
  );
}
