import React, { useRef, useEffect } from 'react';

// Generate random box-shadow strings for stars
const generateStars = (count) => {
  let stars = '';
  for (let i = 0; i < count; i++) {
    const x = Math.floor(Math.random() * 2000);
    const y = Math.floor(Math.random() * 2000);
    const opacity = Math.random() * 0.5 + 0.3;
    stars += `${x}px ${y}px rgba(255, 255, 255, ${opacity})${i === count - 1 ? '' : ', '}`;
  }
  return stars;
};

// Generate static stars once at module load
const shadowsSmall = generateStars(700);
const shadowsMedium = generateStars(200);
const shadowsLarge = generateStars(100);

/**
 * Parallax starry background.
 * Wrapper divs receive the mouse-parallax transform.
 * Inner star divs keep their CSS scroll animations untouched.
 */
export default function StarryBackground() {
  const containerRef = useRef(null);
  const wrap1 = useRef(null);
  const wrap2 = useRef(null);
  const wrap3 = useRef(null);
  const rafRef = useRef(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const [lowPowerMode, setLowPowerMode] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isField = document.documentElement.classList.contains('field-mode');
    return Boolean(reduced || isField);
  });

  useEffect(() => {
    const checkPowerMode = () => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const isField = document.documentElement.classList.contains('field-mode');
      setLowPowerMode(Boolean(reduced || isField));
    };
    const observer = new MutationObserver(checkPowerMode);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (lowPowerMode) return;
    const lerp = (a, b, t) => a + (b - a) * t;

    // Animate loop — smooth interpolation towards target
    const tick = () => {
      current.current.x = lerp(current.current.x, target.current.x, 0.055);
      current.current.y = lerp(current.current.y, target.current.y, 0.055);

      const nx = current.current.x; // -1 … +1
      const ny = current.current.y;

      // Each wrapper moves at a different depth
      if (wrap1.current) wrap1.current.style.transform = `translate(${nx * 20}px, ${ny * 20}px)`;
      if (wrap2.current) wrap2.current.style.transform = `translate(${nx * 36}px, ${ny * 36}px)`;
      if (wrap3.current) wrap3.current.style.transform = `translate(${nx * 56}px, ${ny * 56}px)`;

      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    // Compute normalized offset from container center
    const updateTarget = (clientX, clientY) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      target.current.x = Math.max(-1, Math.min(1, (clientX - cx) / (rect.width / 2)));
      target.current.y = Math.max(-1, Math.min(1, (clientY - cy) / (rect.height / 2)));
    };

    const onMouseMove = (e) => updateTarget(e.clientX, e.clientY);
    const onTouchMove = (e) => e.touches.length && updateTarget(e.touches[0].clientX, e.touches[0].clientY);
    const resetTarget = () => {target.current.x = 0;target.current.y = 0;};

    // Listen on window so we catch the mouse even outside the container
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseleave', resetTarget, { passive: true });

    const el = containerRef.current;
    if (el) {
      el.addEventListener('touchmove', onTouchMove, { passive: true });
      el.addEventListener('touchend', resetTarget, { passive: true });
    }

    // Gyroscope (Android no-permission needed)
    const onOrientation = (e) => {
      if (e.gamma == null || e.beta == null) return;
      target.current.x = Math.max(-1, Math.min(1, e.gamma / 25));
      target.current.y = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
    };
    if (typeof DeviceOrientationEvent !== 'undefined' &&
    typeof (DeviceOrientationEvent as any).requestPermission !== 'function') {
      window.addEventListener('deviceorientation', onOrientation, { passive: true });
    }

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', resetTarget);
      window.removeEventListener('deviceorientation', onOrientation);
      if (el) {
        el.removeEventListener('touchmove', onTouchMove);
        el.removeEventListener('touchend', resetTarget);
      }
    };
  }, [lowPowerMode]);

  if (lowPowerMode) {
    return (
      <div
        ref={containerRef}
        className="hero-stars-bg pointer-events-none"
        style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)' }}
      />
    );
  }

  // Wrapper style: full-size, GPU composited, parallax applied here
  const wrapStyle: React.CSSProperties = {
    position: 'absolute' as const,
    inset: 0,
    willChange: 'transform'
  };

  return (
    <div className="stars-container" ref={containerRef}>

            {/* Layer 1 — small/far stars */}
            <div ref={wrap1} style={wrapStyle}>
                <div className="stars" style={{ boxShadow: shadowsSmall }} />
                <div className="stars transform-[translateY(-2000px)]" style={{ boxShadow: shadowsSmall }} />
            </div>

            {/* Layer 2 — medium stars */}
            <div ref={wrap2} style={wrapStyle}>
                <div className="stars2" style={{ boxShadow: shadowsMedium }} />
                <div className="stars2 transform-[translateY(-2000px)]" style={{ boxShadow: shadowsMedium }} />
            </div>

            {/* Layer 3 — large/close stars */}
            <div ref={wrap3} style={wrapStyle}>
                <div className="stars3" style={{ boxShadow: shadowsLarge }} />
                <div className="stars3 transform-[translateY(-2000px)]" style={{ boxShadow: shadowsLarge }} />
            </div>

            {/* Glowing orbs */}
            <div style={{ position: 'absolute' as const }} className="inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(255,255,255,0.05)_0%,_transparent_60%)] pointer-events-none z-[1]" />
            <div className="hero-orb-right z-[1] opacity-[0.6]" />
            <div style={{ position: 'absolute' as const }} className="top-[-40px] right-[-40px] w-[180px] h-[180px] rounded-full bg-[rgba(37,99,235,0.1)] pointer-events-none z-[1]" />
            <div style={{ position: 'absolute' as const }} className="bottom-[-60px] left-[60px] w-[220px] h-[220px] rounded-full bg-[rgba(37,99,235,0.15)] pointer-events-none z-[1]" />

            {/* Shooting star */}
            <div className="shooting-star" />
        </div>);

}