import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  FileText,
  ExternalLink,
  Sun,
  Moon,
  Menu,
  X,
  Smartphone,
  Camera,
  WifiOff,
  Check,
  Minus,
  MessageCircle,
  User,
  CheckCircle2,
  Mail,
} from 'lucide-react';
import ModulesGrid from './ModulesGrid';
import SamplePdfsSection from './SamplePdfsSection';
import PricingDark from './PricingDark';
import FaqAndCtaDark from './FaqAndCtaDark';
import CadGridWaveCanvas from './CadGridWaveCanvas';
import { SUPPORT_EMAIL, getWhatsAppUrl } from '../../config/contactConfig';

interface MarketingLandingProps {
  onStart: () => void;
  onLogin: () => void;
}

const LANDING_THEME_KEY = 'hys_landing_theme';

const NAV_LINKS = [
  { id: 'modo-obra', label: 'Modo obra' },
  { id: 'comparativa', label: 'Antes vs. Ahora' },
  { id: 'modulos', label: 'Módulos' },
  { id: 'muestras-pdf', label: 'Muestras PDF' },
  { id: 'precios', label: 'Precios' },
  { id: 'faq', label: 'Preguntas' },
];

export default function MarketingLanding({ onStart, onLogin }: MarketingLandingProps): React.ReactElement {
  const [menuOpen, setMenuOpen] = useState(false);
  const [demoVideoFailed, setDemoVideoFailed] = useState(false);
  const [mobileShotFailed, setMobileShotFailed] = useState(false);
  const [creatorPhotoFailed, setCreatorPhotoFailed] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(LANDING_THEME_KEY);
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
    } catch {
      // ignore
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(LANDING_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const scrollToSection = (id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAnchor = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    scrollToSection(id);
  };

  // Paleta estricta Industrial Técnico / Ingeniería
  const pageBg = isDark ? 'bg-[#0B0D10] text-[#F8FAFC]' : 'bg-[#F8FAFC] text-[#0F172A]';
  const navBg = isDark ? 'bg-[#0B0D10] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const surface = isDark ? 'bg-[#13161B] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const surfaceInset = isDark ? 'bg-[#0B0D10] border-[#232830]' : 'bg-[#F8FAFC] border-[#E2E8F0]';
  const textPrimary = isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]';
  const textSecondary = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const divider = isDark ? 'border-[#232830]' : 'border-[#E2E8F0]';
  const btnSecondary = isDark
    ? 'bg-[#13161B] hover:bg-[#1B2028] text-[#F8FAFC] border-[#232830]'
    : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#0F172A] border-[#E2E8F0]';

  return (
    <div
      id="top"
      className={`landing-industrial ${isDark ? 'landing-dark' : 'landing-light'} min-h-screen overflow-x-hidden transition-colors duration-200 ${pageBg}`}
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      {/* ── BARRA DE NAVEGACIÓN SUPERIOR ── */}
      <nav
        className={`fixed top-0 left-0 right-0 z-50 border-b px-4 sm:px-8 pb-3 ${navBg}`}
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
        aria-label="Navegación principal"
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 shrink-0 no-underline"
            aria-label="Asistente HYS - Inicio"
          >
            <img
              src="/logo-nav.png?v=4"
              alt="Asistente HYS"
              width={96}
              height={34}
              className="h-7 sm:h-8 w-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <span className={`font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap ${textPrimary}`}>
              Asistente HYS
            </span>
          </a>

          <div className="hidden md:flex items-center gap-5 text-xs font-semibold">
            {NAV_LINKS.map((l) => (
              <a
                key={l.id}
                href={`#${l.id}`}
                onClick={(e) => handleAnchor(e, l.id)}
                className={`no-underline transition-colors ${textSecondary} ${isDark ? 'hover:text-[#F8FAFC]' : 'hover:text-[#0F172A]'}`}
              >
                {l.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Toggle discreto Modo Claro (obra/día) / Modo Oscuro (oficina/noche) */}
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              title={isDark ? 'Cambiar a Modo Claro (obra / día)' : 'Cambiar a Modo Oscuro (oficina / noche)'}
              aria-label={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-2 rounded-md border text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ${btnSecondary}`}
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
              <span className="hidden sm:inline">{isDark ? 'Claro' : 'Oscuro'}</span>
            </button>

            <button
              type="button"
              onClick={onLogin}
              className={`inline-flex items-center justify-center px-2.5 sm:px-3 py-2 rounded-md border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${btnSecondary}`}
            >
              Ingresar
            </button>

            <button
              type="button"
              onClick={onStart}
              className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              Crear cuenta
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Abrir menú"
              className={`md:hidden p-2 rounded-md border cursor-pointer ${btnSecondary}`}
            >
              {menuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {/* Menú móvil */}
        {menuOpen && (
          <div className={`md:hidden mt-3 pt-3 pb-2 border-t flex flex-col gap-1 ${divider}`}>
            {NAV_LINKS.map((l) => (
              <a
                key={l.id}
                href={`#${l.id}`}
                onClick={(e) => handleAnchor(e, l.id)}
                className={`px-2 py-2.5 rounded-md text-sm font-semibold no-underline ${textPrimary}`}
              >
                {l.label}
              </a>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLogin();
                }}
                className={`w-full py-2.5 rounded-md border text-sm font-semibold cursor-pointer ${btnSecondary}`}
              >
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onStart();
                }}
                className="w-full py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-sm font-bold cursor-pointer"
              >
                Crear cuenta
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* ── HERO ASIMÉTRICO (2 COLUMNAS + GRILLA CAD INTERACTIVA CON ONDAS) ── */}
      <header className="relative pt-24 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-8 overflow-hidden">
        <CadGridWaveCanvas isDark={isDark} />
        <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Columna Izquierda */}
          <div className="lg:col-span-6 space-y-6">
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-md border font-mono text-[11px] uppercase tracking-wider font-semibold ${surface} ${textSecondary}`}>
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" aria-hidden="true" />
              <span>SRT 900/15 · RES. 61/23 · DEC. 351/79</span>
            </div>

            <h1 className={`text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] m-0 ${textPrimary}`}>
              Gestión de Higiene y Seguridad sin planillas rotas
            </h1>

            <p className={`text-base sm:text-lg leading-relaxed max-w-xl m-0 ${textSecondary}`}>
              Armá ATS, protocolos de puesta a tierra e informes mensuales en PDF listos para entregar en minutos.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={onStart}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-sm font-bold cursor-pointer transition-colors"
              >
                <span>Crear cuenta gratis</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                onClick={onLogin}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md border text-sm font-semibold cursor-pointer transition-colors ${btnSecondary}`}
              >
                <span>Ingresar</span>
              </button>

              <a
                href="/ejemplo-pdf.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md border text-sm font-semibold no-underline transition-colors ${btnSecondary}`}
              >
                <FileText size={16} />
                <span>Ver PDF de ejemplo</span>
                <ExternalLink size={14} />
              </a>
            </div>

            <div className={`pt-4 border-t grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 ${divider}`}>
              <div>
                <div className={`font-mono text-xs uppercase font-bold ${textPrimary}`}>4 MÓDULOS</div>
                <div className={`text-xs mt-0.5 ${textSecondary}`}>Libres para probar sin publicidad</div>
              </div>
              <div>
                <div className={`font-mono text-xs uppercase font-bold ${textPrimary}`}>FORMATO A4</div>
                <div className={`text-xs mt-0.5 ${textSecondary}`}>Con tu logo, firma y matrícula</div>
              </div>
              <div>
                <div className={`font-mono text-xs uppercase font-bold ${textPrimary}`}>MODO OBRA</div>
                <div className={`text-xs mt-0.5 ${textSecondary}`}>Web y celular en planta</div>
              </div>
            </div>
          </div>

          {/* Columna Derecha: Vista previa plana / Video demo (/demo.mp4) */}
          <div className="lg:col-span-6">
            <div className={`rounded-lg border overflow-hidden ${surface}`}>
              {/* Barra superior técnica tipo ventana de ingeniería */}
              <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${surfaceInset}`}>
                <div className="flex items-center gap-2">
                  <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textPrimary}`}>
                    PROTOCOLO PAT · SRT 900/15
                  </span>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-[#16A34A]/15 text-[#16A34A] border border-[#16A34A]/30">
                  CONFORME / APTO
                </span>
              </div>

              {/* Contenedor preparado para /demo.mp4 con fallback a ficha técnica real plana */}
              {!demoVideoFailed ? (
                <div className={`relative border-b ${divider} bg-[#0B0D10]`}>
                  <video
                    src="/demo.mp4"
                    autoPlay
                    muted
                    loop
                    playsInline
                    controls
                    onError={() => setDemoVideoFailed(true)}
                    className="w-full aspect-video object-cover block"
                  />
                </div>
              ) : (
                <div className={`p-5 sm:p-6 space-y-4 border-b ${divider}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className={`font-mono text-[10px] uppercase tracking-wider ${textSecondary}`}>
                        ESTABLECIMIENTO / CLIENTE
                      </div>
                      <div className={`text-sm font-bold mt-0.5 ${textPrimary}`}>
                        Tu Empresa / Cliente S.A.
                      </div>
                      <div className={`text-xs mt-0.5 ${textSecondary}`}>
                        Tu Nombre — Matrícula N° XXXX
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`font-mono text-[10px] uppercase tracking-wider ${textSecondary}`}>
                        VALOR MEDIDO
                      </div>
                      <div className="font-mono text-lg font-bold text-[#16A34A]">2.45 Ω</div>
                      <div className={`font-mono text-[10px] ${textSecondary}`}>LÍMITE: ≤ 10.0 Ω</div>
                    </div>
                  </div>

                  {/* Tabla técnica plana */}
                  <div className={`rounded-md border overflow-x-auto ${surfaceInset}`}>
                    <div className={`min-w-[260px] grid grid-cols-12 px-3 py-2 border-b font-mono text-[10px] uppercase tracking-wider font-semibold ${divider} ${textSecondary}`}>
                      <span className="col-span-6 sm:col-span-5">PUNTO DE MEDICIÓN</span>
                      <span className="col-span-3">VALOR</span>
                      <span className="col-span-3 sm:col-span-4 text-right">ESTADO</span>
                    </div>
                    {[
                      { p: 'TGP · Jabalina 01', v: '2.45 Ω', st: 'CONFORME' },
                      { p: 'Tablero Seccional 02', v: '3.12 Ω', st: 'CONFORME' },
                      { p: 'Disyuntor 30 mA', v: '24 ms', st: 'APTO' },
                    ].map((row) => (
                      <div
                        key={row.p}
                        className={`min-w-[260px] grid grid-cols-12 px-3 py-2 border-b last:border-b-0 text-[11px] sm:text-xs items-center ${divider}`}
                      >
                        <span className={`col-span-6 sm:col-span-5 font-medium truncate pr-1 ${textPrimary}`}>{row.p}</span>
                        <span className={`col-span-3 font-mono ${textSecondary}`}>{row.v}</span>
                        <span className="col-span-3 sm:col-span-4 text-right font-mono text-[10px] font-bold text-[#16A34A]">
                          {row.st}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs ${textSecondary}`}>
                    <div className={`p-3 rounded-md border ${surfaceInset}`}>
                      <div className="font-mono text-[10px] uppercase">CÁLCULO DLC ALTURA</div>
                      <div className={`font-mono text-sm font-bold mt-1 ${textPrimary}`}>4.80 m / 6.20 m</div>
                    </div>
                    <div className={`p-3 rounded-md border ${surfaceInset}`}>
                      <div className="font-mono text-[10px] uppercase">FIRMA DIGITAL + QR</div>
                      <div className="font-mono text-sm font-bold mt-1 text-[#16A34A]">VERIFICADO</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Pie de la vista previa con botón directo al PDF de ejemplo */}
              <div className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${surfaceInset}`}>
                <span className={`font-mono text-[11px] ${textSecondary}`}>
                  PDF A4 listo para imprimir o enviar por WhatsApp
                </span>
                <a
                  href="/ejemplo-pdf.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="landing-accent-link inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider font-bold text-[#F59E0B] hover:underline no-underline"
                >
                  <span>Abrir ejemplo-pdf.pdf</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── SECCIÓN 1: VISTA EN CELULAR ("MODO OBRA") ── */}
      <section id="modo-obra" className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}>
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              MODO OBRA · USO EN CAMPO DESDE EL CELULAR
            </span>
            <h2 className={`text-2xl sm:text-3xl font-extrabold tracking-tight m-0 ${textPrimary}`}>
              Cargá relevamientos y sacá fotos en el momento, sin esperar a llegar a la oficina
            </h2>
            <p className={`text-sm sm:text-base leading-relaxed m-0 ${textSecondary}`}>
              En planta o en obra no tenés tiempo para pasar apuntes en papel a la computadora a la noche.
              Completás el ATS, el checklist o la entrega de EPP directo desde el teléfono, adjuntás las fotos
              en el lugar y generás el informe terminado antes de salir del establecimiento.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {[
                {
                  icon: Smartphone,
                  title: 'Pensado para el celular',
                  desc: 'Botones grandes y Modo Claro de alto contraste para leer a pleno sol.',
                },
                {
                  icon: Camera,
                  title: 'Fotos integradas al informe',
                  desc: 'Sacás la foto desde el módulo y queda comprimida dentro del hallazgo.',
                },
                {
                  icon: WifiOff,
                  title: 'Respaldo sin señal',
                  desc: 'Si se corta internet en planta, tus datos quedan guardados en el equipo.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className={`rounded-lg border p-4 ${surface}`}>
                    <Icon size={18} strokeWidth={1.8} className={`mb-2.5 ${textPrimary}`} />
                    <h3 className={`text-sm font-bold mb-1 ${textPrimary}`}>{item.title}</h3>
                    <p className={`text-xs leading-relaxed m-0 ${textSecondary}`}>{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Contenedor preparado para /captura-movil.png */}
          <div className="lg:col-span-5 flex justify-center">
            <div className={`w-full max-w-[300px] rounded-lg border overflow-hidden ${surface}`}>
              <div className={`px-3.5 py-2 border-b flex items-center justify-between ${surfaceInset}`}>
                <span className={`font-mono text-[10px] uppercase tracking-wider font-semibold ${textSecondary}`}>
                  VISTA MÓVIL · OBRA
                </span>
                <span className="font-mono text-[10px] uppercase text-[#16A34A] font-bold">ONLINE</span>
              </div>

              {!mobileShotFailed ? (
                <img
                  src="/captura-movil.png"
                  alt="Vista móvil de Asistente HYS en obra"
                  onError={() => setMobileShotFailed(true)}
                  className="w-full h-auto block object-cover"
                />
              ) : (
                <div className="p-4 space-y-3">
                  <div className={`p-3 rounded-md border ${surfaceInset}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`font-mono text-[10px] uppercase ${textSecondary}`}>ATS · ALTURA</span>
                      <span className="font-mono text-[10px] font-bold text-[#16A34A]">APTO</span>
                    </div>
                    <div className={`text-xs font-bold ${textPrimary}`}>Montaje en Fachada</div>
                    <div className={`text-[11px] mt-1 ${textSecondary}`}>Tu Empresa / Cliente S.A.</div>
                  </div>

                  <div className={`p-3 rounded-md border ${surfaceInset} space-y-2`}>
                    <div className={`font-mono text-[10px] uppercase ${textSecondary}`}>CHECKLIST RÁPIDO</div>
                    {[
                      'Arnés con sello IRAM 3622',
                      'Punto de anclaje 22 kN',
                      'Vallado perimetral inferior',
                    ].map((check) => (
                      <div key={check} className={`flex items-center gap-2 text-xs ${textPrimary}`}>
                        <CheckCircle2 size={14} className="text-[#16A34A] shrink-0" />
                        <span>{check}</span>
                      </div>
                    ))}
                  </div>

                  <div className={`p-3 rounded-md border border-dashed text-center ${divider}`}>
                    <span className={`font-mono text-[10px] uppercase ${textSecondary}`}>
                      ESPACIO PARA /captura-movil.png
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── SECCIÓN 2: COMPARATIVA "ANTES VS. AHORA" ── */}
      <section id="comparativa" className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}>
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-10">
            <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              COMPARATIVA REAL DE TRABAJO
            </span>
            <h2 className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight m-0 ${textPrimary}`}>
              Antes vs. Ahora
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Antes */}
            <div className={`rounded-lg border p-6 sm:p-7 ${surface}`}>
              <div className="flex items-center justify-between gap-2 mb-5">
                <h3 className={`text-lg font-bold m-0 ${textPrimary}`}>Antes (Excel y WhatsApp)</h3>
                <span className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${divider} ${textSecondary}`}>
                  MÉTODO MANUAL
                </span>
              </div>
              <ul className="space-y-3.5 p-0 m-0 list-none">
                {[
                  'Planillas de Excel que se desconfiguran al imprimir o pasar a PDF.',
                  'Fotos sueltas en la galería del celular y grupos de WhatsApp.',
                  'Horas perdidas a la noche pasando notas de obra a Word o Excel.',
                  'Vencimientos de matafuegos, ART y aptitudes médicas anotados en mil archivos.',
                ].map((item) => (
                  <li key={item} className={`flex items-start gap-2.5 text-sm ${textSecondary}`}>
                    <Minus size={16} className="shrink-0 mt-0.5 opacity-60" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Con Asistente HYS */}
            <div className={`rounded-lg border p-6 sm:p-7 ${surface}`}>
              <div className="flex items-center justify-between gap-2 mb-5">
                <h3 className={`text-lg font-bold m-0 ${textPrimary}`}>Con Asistente HYS</h3>
                <span className="font-mono text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-[#16A34A]/15 text-[#16A34A] border border-[#16A34A]/30">
                  FLUJO ORDENADO
                </span>
              </div>
              <ul className="space-y-3.5 p-0 m-0 list-none">
                {[
                  'Carga guiada según normativa SRT con cálculos automáticos.',
                  'Fotos integradas en cada relevamiento sin desarmar el diseño.',
                  'PDFs listos para imprimir o mandar por WhatsApp en minutos.',
                  'Informe mensual listo para entregarle a tu cliente y alertas de vencimientos.',
                ].map((item) => (
                  <li key={item} className={`flex items-start gap-2.5 text-sm ${textPrimary}`}>
                    <Check size={16} className="text-[#16A34A] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECCIÓN 3: MÓDULOS SIN RUIDO VISUAL ── */}
      <ModulesGrid onStart={onStart} isDark={isDark} />

      {/* ── SECCIÓN 4: MUESTRAS PDF ── */}
      <SamplePdfsSection onStart={onStart} isDark={isDark} />

      {/* ── SECCIÓN 5: PRECIOS ── */}
      <PricingDark onStart={onStart} isDark={isDark} />

      {/* ── SECCIÓN 6: PREGUNTAS FRECUENTES ── */}
      <FaqAndCtaDark onStart={onStart} isDark={isDark} />

      {/* ── SECCIÓN 7: HUMANA ("QUIÉN HIZO ASISTENTE HYS") ── */}
      <section className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}>
        <div className="max-w-4xl mx-auto">
          <div className={`rounded-lg border p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6 ${surface}`}>
            <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-lg border overflow-hidden shrink-0 flex items-center justify-center ${surfaceInset}`}>
              {!creatorPhotoFailed ? (
                <img
                  src="/creador.jpg"
                  alt="Leo Rodríguez — Creador de Asistente HYS"
                  onError={() => setCreatorPhotoFailed(true)}
                  className="w-full h-full object-cover block"
                />
              ) : (
                <div className="w-full h-full bg-[#0F172A] border border-[#F59E0B]/40 flex flex-col items-center justify-center">
                  <span className="font-mono text-xl font-extrabold tracking-tight text-[#F8FAFC]">LR</span>
                  <span className="font-mono text-[9px] uppercase tracking-widest text-[#F59E0B] mt-0.5">H&amp;S</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
                QUIÉN HIZO ASISTENTE HYS
              </span>
              <p className={`text-base sm:text-lg font-medium leading-relaxed m-0 ${textPrimary}`}>
                “Soy técnico en Higiene y Seguridad y armé Asistente HYS porque estaba cansado de perder horas pasando planillas de la SRT a Excel y peleando con informes que se desarman.”
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`font-bold ${textPrimary}`}>Enzo Leonel Rodríguez</span>
                <span className={textSecondary}>·</span>
                <span className={`font-mono text-[11px] ${textSecondary}`}>Técnico en Higiene y Seguridad · Mat. MP 4967</span>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 text-xs">
                <a
                  href={getWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-md border font-semibold no-underline transition-colors ${btnSecondary}`}
                >
                  <MessageCircle size={15} className="text-[#16A34A]" />
                  <span>¿Tenés dudas? Escribinos por WhatsApp</span>
                </a>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className={`inline-flex items-center justify-center sm:justify-start gap-1.5 font-mono text-xs no-underline hover:underline break-all ${textSecondary}`}
                >
                  <Mail size={14} className="shrink-0" />
                  <span>{SUPPORT_EMAIL}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Botón flotante sutil de WhatsApp (solo desktop/tablet) */}
      <a
        href={getWhatsAppUrl()}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="¿Tenés dudas? Escribinos por WhatsApp"
        className={`hidden md:inline-flex fixed bottom-5 right-5 z-40 items-center gap-2 px-3.5 py-2.5 rounded-md border text-xs font-bold no-underline transition-colors ${
          isDark
            ? 'bg-[#13161B] hover:bg-[#1B2028] text-[#F8FAFC] border-[#232830]'
            : 'bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#0F172A] border-[#E2E8F0]'
        }`}
      >
        <MessageCircle size={16} className="text-[#16A34A]" />
        <span>¿Tenés dudas? WhatsApp</span>
      </a>

      {/* Barra CTA fija en celular para mejorar conversión */}
      <div
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t px-3 pt-2.5 flex items-center gap-2 shadow-lg ${navBg}`}
        style={{ paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <button
          type="button"
          onClick={onStart}
          className="flex-1 py-2.5 px-3.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-extrabold border-none flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>Probar gratis · Sin tarjeta</span>
          <ArrowRight size={14} />
        </button>
        <a
          href={getWhatsAppUrl()}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Consultar por WhatsApp"
          className={`inline-flex items-center justify-center p-2.5 rounded-md border no-underline shrink-0 ${btnSecondary}`}
        >
          <MessageCircle size={18} className="text-[#16A34A]" />
        </a>
      </div>
      <div className="h-16 md:hidden" aria-hidden="true" />
    </div>
  );
}
