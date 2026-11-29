import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, ArrowRight, Sparkle as Sparkles,
  HardHat, FileText, Cpu, Check, List, X
} from '@phosphor-icons/react';
import BeforeAndAfter from './BeforeAndAfter';
import PricingDark from './PricingDark';
import FaqAndCtaDark from './FaqAndCtaDark';
import ModulesGrid from './ModulesGrid';
import SamplePdfsSection from './SamplePdfsSection';
import RoiCalculator from './RoiCalculator';

interface MarketingLandingProps {
  onStart: () => void;
  onLogin: () => void;
}

const NAV_LINKS = [
  { id: 'soluciones', label: '¿Para qué sirve?' },
  { id: 'modulos', label: 'Módulos' },
  { id: 'muestras-pdf', label: 'Muestras PDF' },
  { id: 'precios', label: 'Precios' },
  { id: 'faq', label: 'Preguntas' },
];

/** Imagen de la landing con versión WebP liviana y fallback JPG. */
function LandingImage({ name, alt, className, priority = false }: { name: string; alt: string; className?: string; priority?: boolean }) {
  return (
    <picture>
      <source srcSet={`/landing/${name}.webp`} type="image/webp" />
      <img
        src={`/landing/${name}.jpg`}
        alt={alt}
        className={className}
        width={1200}
        height={670}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        {...(priority ? { fetchPriority: 'high' as const } : {})}
        onError={(e) => {
          (e.target as HTMLElement).style.display = 'none';
        }}
      />
    </picture>
  );
}

export default function MarketingLanding({ onStart, onLogin }: MarketingLandingProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const scrollToSection = (id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleAnchor = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    scrollToSection(id);
  };

  return (
    <div className="bg-[#020617] text-white min-h-screen selection:bg-blue-600 selection:text-white">
      {/* ── TOP NAVBAR ── */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-[#020617]/85 backdrop-blur-md border-b border-white/10 px-3 sm:px-8 py-2.5 sm:py-3.5 transition-all" aria-label="Navegación principal">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <a
            href="#top"
            onClick={(e) => { e.preventDefault(); setMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className="flex items-center gap-2 sm:gap-3 shrink-0 no-underline"
            aria-label="Asistente H&S - Ir al inicio"
          >
            <img
              src="/logo-nav.png"
              alt=""
              width={101}
              height={36}
              className="h-8 sm:h-9 w-auto object-contain drop-shadow-md"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <span className="font-black text-base sm:text-lg tracking-tight text-white flex items-center gap-1 sm:gap-1.5">
              Asistente H&S
            </span>
          </a>

          <div className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-300">
            {NAV_LINKS.map((l) => (
              <a key={l.id} href={`#${l.id}`} onClick={(e) => handleAnchor(e, l.id)} className="hover:text-white transition-colors no-underline text-slate-300">
                {l.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={onLogin}
              className="hidden sm:inline-flex text-sm font-bold text-slate-300 hover:text-white px-4 py-2 rounded-xl transition-colors cursor-pointer bg-white/5 hover:bg-white/10 border border-white/10"
            >
              Ingresar
            </button>
            <button
              onClick={onStart}
              className="text-xs sm:text-sm font-bold text-white px-3 sm:px-5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-500/25 transition-all cursor-pointer border-none flex items-center gap-1 sm:gap-1.5"
            >
              <span>Probar Gratis</span>
              <ArrowRight size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-white cursor-pointer"
              aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-menu"
            >
              {menuOpen ? <X size={18} weight="bold" /> : <List size={18} weight="bold" />}
            </button>
          </div>
        </div>

        {/* Menú móvil */}
        {menuOpen && (
          <div id="landing-mobile-menu" className="lg:hidden max-w-7xl mx-auto mt-3 pb-2 border-t border-white/10 pt-3 flex flex-col gap-1">
            {NAV_LINKS.map((l) => (
              <a
                key={l.id}
                href={`#${l.id}`}
                onClick={(e) => handleAnchor(e, l.id)}
                className="px-3 py-2.5 rounded-lg text-sm font-semibold text-slate-200 hover:bg-white/5 no-underline"
              >
                {l.label}
              </a>
            ))}
            <button
              onClick={() => { setMenuOpen(false); onLogin(); }}
              className="sm:hidden mt-1 px-3 py-2.5 rounded-lg text-sm font-bold text-left text-white bg-white/5 border border-white/10 cursor-pointer"
            >
              Ingresar a mi cuenta
            </button>
          </div>
        )}
      </nav>

      {/* ── HERO SECTION CON IMÁGENES REALES ── */}
      <section className="relative pt-28 pb-16 sm:pt-36 sm:pb-28 px-4 sm:px-8 overflow-hidden">
        {/* Glow de fondo */}
        <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-gradient-to-b from-blue-600/20 via-indigo-600/10 to-transparent blur-[120px] pointer-events-none -z-10" />

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Columna Texto */}
          <div className="lg:col-span-7 text-center lg:text-left space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck size={16} weight="bold" />
              <span>Software Integral para Profesionales de HyS</span>
            </div>

            <h1
              className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.15] sm:leading-[1.1]"
              style={{ color: '#ffffff' }}
            >
              Automatizá tus{' '}
              <span
                style={{
                  background: 'linear-gradient(90deg, #38bdf8 0%, #818cf8 50%, #fbbf24 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  color: '#38bdf8',
                  display: 'inline-block',
                }}
              >
                Permisos, Protocolos SRT
              </span>{' '}
              e Informes en minutos.
            </h1>

            <p className="text-sm sm:text-lg max-w-2xl mx-auto lg:mx-0 font-medium leading-relaxed" style={{ color: '#cbd5e1' }}>
              Dejá atrás las carpetas mojadas y los Excels rotos. Emití ATS, Trabajos de Alto Riesgo, Protocolos Oficiales de Ruido, Iluminación y Puesta a Tierra con <strong style={{ color: '#ffffff' }}>tu logo, matrícula profesional y firmas remotas por QR o WhatsApp</strong>.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3 sm:gap-4 pt-2">
              <button
                onClick={onStart}
                className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-sm sm:text-base shadow-xl shadow-blue-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer border-none"
              >
                <span>Crear Cuenta Gratis (Sin Tarjeta)</span>
                <ArrowRight size={18} weight="bold" />
              </button>
              <button
                onClick={() => scrollToSection('precios')}
                className="w-full sm:w-auto px-5 sm:px-6 py-3.5 sm:py-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer text-center"
              >
                Ver Planes y Precios
              </button>
            </div>

            {/* Beneficios clave */}
            <ul className="pt-2 sm:pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs font-semibold text-slate-300 list-none p-0 m-0">
              {['Sin tarjeta de crédito', 'Funciona sin señal en obra', 'PDFs con tu logo y matrícula'].map((b) => (
                <li key={b} className="flex items-center gap-1.5">
                  <Check size={14} className="text-emerald-400" weight="bold" />
                  {b}
                </li>
              ))}
            </ul>
          </div>

          {/* Columna Visual: Imagen de Obra + Card Flotante */}
          <div className="lg:col-span-5 relative">
            <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-slate-900 group">
              <LandingImage
                name="hero-construction"
                alt="Ingeniero en obra de construcción con casco de seguridad"
                className="w-full h-[380px] sm:h-[440px] object-cover motion-safe:group-hover:scale-105 transition-transform duration-700 opacity-90"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-transparent to-transparent opacity-90" />

              {/* Card Flotante: Reporte Oficial Generado */}
              <div className="absolute bottom-4 left-4 right-4 bg-slate-900/90 backdrop-blur-xl border border-white/20 p-4 rounded-xl shadow-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">
                      <ShieldCheck size={18} weight="bold" />
                    </span>
                    <div>
                      <h4 className="font-bold text-xs text-white">ATS & Permiso de Altura Habilitado</h4>
                      <p className="text-[10px] text-slate-400">Res. SRT 61/23 • Obra Edificio Torre A</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                    Firmado QR
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-white/10 text-slate-300">
                  <span>Operador: M. Fernández</span>
                  <span className="text-amber-400 font-semibold">DLC: 4.80 m (Apto)</span>
                </div>
              </div>
            </div>

            {/* Chip flotante superior */}
            <div className="absolute -top-4 -right-4 bg-blue-600/90 backdrop-blur-md text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-lg border border-blue-400/30 hidden sm:flex items-center gap-1.5">
              <Sparkles size={14} weight="fill" />
              <span>Formatos según Res. SRT</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── BARRA DE RESPALDO NORMATIVO ── */}
      <section className="border-y border-white/10 bg-slate-950/60 py-6 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider text-center md:text-left">
            Diseñado según las normativas y resoluciones oficiales:
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {[
              { label: 'Ley 19.587', sub: 'Higiene y Seguridad' },
              { label: 'Dec. 351/79', sub: 'Industria' },
              { label: 'Dec. 911/96', sub: 'Construcción' },
              { label: 'Res. SRT 960/15', sub: 'Autoelevadores' },
              { label: 'Res. SRT 900/15', sub: 'Puesta a Tierra' },
              { label: 'Res. SRT 84/12 & 85/12', sub: 'Luz y Ruido' },
              { label: 'Res. SRT 61/23', sub: 'Altura' },
              { label: 'Res. SRT 953/10', sub: 'Confinados' },
              { label: 'Res. SRT 463/09 & 37/10', sub: 'RGRL & RAR' },
              { label: 'ISO 45001', sub: 'SST' },
              { label: 'NFPA 51B / 70E', sub: 'Caliente y Arco' }
            ].map((n, i) => (
              <span key={i} className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                <span>{n.label}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── BLOQUE 2: ¿PARA QUÉ SIRVE? (3 PILARES CON FOTOS) ── */}
      <section id="soluciones" className="py-24 px-4 sm:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-3">
          <span className="text-blue-400 text-xs font-bold uppercase tracking-wider bg-blue-500/10 border border-blue-500/20 px-3 py-1 rounded-full">
            Solución Todo en Uno
          </span>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight" style={{ color: '#ffffff' }}>
            ¿Para qué sirve el Asistente H&S?
          </h2>
          <p className="text-sm sm:text-base" style={{ color: '#94a3b8' }}>
            Diseñado por y para profesionales de terreno. Resolvemos las tres grandes cargas de trabajo que quitan tiempo todos los días.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Pilar 1: Terreno y Permisos */}
          <div className="bg-slate-900/60 rounded-2xl border border-white/10 overflow-hidden shadow-lg hover:border-amber-500/50 transition-all flex flex-col justify-between">
            <div>
              <div className="h-48 overflow-hidden relative">
                <LandingImage
                  name="card-field"
                  alt="Operarios en construcción con arnés y cascos"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 bg-amber-500 text-slate-950 text-xs font-black px-2.5 py-1 rounded-lg">
                  TRABAJO EN CAMPO
                </span>
              </div>
              <div className="p-6 space-y-3">
                <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: '#ffffff' }}>
                  <HardHat className="text-amber-400" size={22} weight="duotone" />
                  Permisos de Alto Riesgo y ATS
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: '#cbd5e1' }}>
                  Generá en minutos permisos para <strong style={{ color: '#ffffff' }}>Trabajo en Altura (Res. 61/23)</strong>, <strong style={{ color: '#ffffff' }}>Trabajos en Caliente (NFPA 51B)</strong>, <strong style={{ color: '#ffffff' }}>Espacios Confinados</strong> y <strong style={{ color: '#ffffff' }}>Excavaciones</strong>.
                </p>
                <ul className="text-xs space-y-1.5 pt-2 border-t border-white/5" style={{ color: '#94a3b8' }}>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Firma remota por WhatsApp o código QR</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Calculadora de distancia libre de caída (DLC)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Control de vigías y explosimetría LEL</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="p-6 pt-0">
              <button onClick={onStart} className="w-full py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-bold rounded-xl border border-amber-500/30 transition-colors cursor-pointer">
                Probar Módulo de Terreno →
              </button>
            </div>
          </div>

          {/* Pilar 2: Protocolos SRT y ART */}
          <div className="bg-slate-900/60 rounded-2xl border border-white/10 overflow-hidden shadow-lg hover:border-blue-500/50 transition-all flex flex-col justify-between">
            <div>
              <div className="h-48 overflow-hidden relative">
                <LandingImage
                  name="card-industry"
                  alt="Medición técnica con instrumental en fábrica"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 bg-blue-600 text-white text-xs font-black px-2.5 py-1 rounded-lg">
                  CUMPLIMIENTO LEGAL
                </span>
              </div>
              <div className="p-6 space-y-3">
                <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: '#ffffff' }}>
                  <FileText className="text-blue-400" size={22} weight="duotone" />
                  Protocolos Oficiales SRT y ART
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: '#cbd5e1' }}>
                  Carga mediciones y el sistema valida automáticamente contra los límites legales. Generá los informes oficiales que te exige la ART o el Ministerio.
                </p>
                <ul className="text-xs space-y-1.5 pt-2 border-t border-white/5" style={{ color: '#94a3b8' }}>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Iluminación (84/12), Ruido (85/12) y PAT (900/15)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Exportación de RGRL (463/09) y RAR en Excel</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Constancia oficial de Entrega de EPP (Res. 299/11)</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="p-6 pt-0">
              <button onClick={onStart} className="w-full py-2.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 text-xs font-bold rounded-xl border border-blue-500/30 transition-colors cursor-pointer">
                Probar Protocolos SRT →
              </button>
            </div>
          </div>

          {/* Pilar 3: IA y Centro de Control */}
          <div className="bg-slate-900/60 rounded-2xl border border-white/10 overflow-hidden shadow-lg hover:border-indigo-500/50 transition-all flex flex-col justify-between">
            <div>
              <div className="h-48 overflow-hidden relative">
                <LandingImage
                  name="card-logistics"
                  alt="Centro de control logístico e industrial"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 bg-indigo-600 text-white text-xs font-black px-2.5 py-1 rounded-lg">
                  GESTIÓN Y CONTROL
                </span>
              </div>
              <div className="p-6 space-y-3">
                <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: '#ffffff' }}>
                  <Cpu className="text-indigo-400" size={22} weight="duotone" />
                  IA y Semáforo de Vencimientos
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: '#cbd5e1' }}>
                  Asistente virtual entrenado con las leyes argentinas y tablero ejecutivo para que no se te pase ningún vencimiento de clientes o plantas.
                </p>
                <ul className="text-xs text-slate-400 space-y-1.5 pt-2 border-t border-white/5">
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Dossier Mensual de Gestión ejecutivo en 1 clic</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Control de Matafuegos, Aptitudes y Capacitaciones</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" weight="bold" />
                    <span>Modo Offline para áreas sin señal de internet</span>
                  </li>
                </ul>
              </div>
            </div>
            <div className="p-6 pt-0">
              <button onClick={onStart} className="w-full py-2.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 text-xs font-bold rounded-xl border border-indigo-500/30 transition-colors cursor-pointer">
                Probar Asistente IA →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── BLOQUE: VITRINA COMPLETA DE MÓDULOS (+45) ── */}
      <ModulesGrid onStart={onStart} />

      {/* ── BLOQUE: INFORMES TÉCNICOS Y PDFS DE MUESTRA ── */}
      <SamplePdfsSection onStart={onStart} />

      {/* ── BLOQUE: CALCULADORA DE RETORNO DE INVERSIÓN (ROI) ── */}
      <section id="calculadora">
        <RoiCalculator onStart={onStart} />
      </section>

      {/* ── BLOQUE 3: GALERÍA DE INDUSTRIAS ── */}
      <section id="industrias" className="py-20 bg-slate-950/80 border-y border-white/10 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-emerald-400 text-xs font-bold uppercase tracking-wider">
                Adaptado a cada rubro
              </span>
              <h2 className="text-3xl font-black tracking-tight mt-1" style={{ color: '#ffffff' }}>
                Respaldado para todas las industrias
              </h2>
            </div>
            <p className="text-xs max-w-md" style={{ color: '#94a3b8' }}>
              Cada sector posee sus propios decretos reglamentarios y matrices de riesgo preconfiguradas para no empezar desde cero.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                title: 'Construcción y Obras',
                norm: 'Decreto 911/96',
                img: 'card-field',
                desc: 'Andamios, excavaciones, tableros provisorios y Programas de Seguridad ante ART.'
              },
              {
                title: 'Industria & Fábricas',
                norm: 'Decreto 351/79',
                img: 'card-industry',
                desc: 'Carga de fuego, LOTO, puentes grúa, ruido, iluminación y seguridad química.'
              },
              {
                title: 'Logística & Almacenes',
                norm: 'Res. SRT 960/15',
                img: 'card-logistics',
                desc: 'Autoelevadores, inspección de racks pesados, muelles y ergonomía en estibas.'
              },
              {
                title: 'Sector Agropecuario',
                norm: 'Decreto 617/97',
                img: 'card-agro',
                desc: 'Silos, maquinaria móvil, manejo seguro de fitosanitarios y agroquímicos.'
              }
            ].map((ind, i) => (
              <div key={i} className="group relative rounded-2xl overflow-hidden border border-white/10 bg-slate-900 shadow-lg flex flex-col">
                <div className="h-44 overflow-hidden">
                  <LandingImage
                    name={ind.img}
                    alt={ind.title}
                    className="w-full h-full object-cover motion-safe:group-hover:scale-110 transition-transform duration-500 opacity-80"
                  />
                </div>
                <div className="p-5 space-y-2 flex-1 flex flex-col">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      {ind.norm}
                    </span>
                  </div>
                  <h3 className="font-bold text-base" style={{ color: '#ffffff' }}>{ind.title}</h3>
                  <p className="text-xs flex-1" style={{ color: '#94a3b8' }}>{ind.desc}</p>
                  <button
                    onClick={onStart}
                    className="mt-2 self-start text-xs font-bold text-blue-300 hover:text-blue-200 bg-transparent border-none p-0 cursor-pointer flex items-center gap-1"
                  >
                    Empezar gratis <ArrowRight size={12} weight="bold" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── BLOQUE 4: ANTES VS DESPUÉS ── */}
      <section id="comparativa">
        <BeforeAndAfter />
      </section>

      {/* ── BLOQUE 5: TABLA DE PRECIOS ── */}
      <section id="precios">
        <PricingDark onStart={onStart} />
      </section>

      {/* ── BLOQUE 6: PREGUNTAS FRECUENTES Y CTA FINAL ── */}
      <section id="faq">
        <FaqAndCtaDark />
      </section>

      {/* ── FOOTER ── */}
      <footer className="border-t border-white/10 bg-[#01040f] py-12 px-4 sm:px-8 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img src="/logo-nav.png" alt="" width={68} height={24} className="h-6 w-auto object-contain" onError={e => (e.target as HTMLElement).style.display = 'none'} />
              <span className="font-bold text-white text-sm">Asistente H&S</span>
            </div>
            <p className="leading-relaxed max-w-xs">
              Plataforma para profesionales de Higiene, Seguridad y Medio Ambiente de Argentina.
            </p>
          </div>

          <nav aria-label="Producto" className="flex flex-col gap-2">
            <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] mb-1">Producto</span>
            {NAV_LINKS.map((l) => (
              <a key={l.id} href={`#${l.id}`} onClick={(e) => handleAnchor(e, l.id)} className="hover:text-white no-underline text-slate-400">
                {l.label}
              </a>
            ))}
          </nav>

          <nav aria-label="Legal y contacto" className="flex flex-col gap-2">
            <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] mb-1">Legal y contacto</span>
            <Link to="/terms" className="hover:text-white no-underline text-slate-400">Términos y Condiciones</Link>
            <Link to="/privacy" className="hover:text-white no-underline text-slate-400">Política de Privacidad</Link>
            <Link to="/security-trust" className="hover:text-white no-underline text-slate-400">Centro de Confianza y Seguridad</Link>
            <a href="mailto:asistente.hs.soporte@gmail.com" className="hover:text-white no-underline text-slate-400">asistente.hs.soporte@gmail.com</a>
            <button onClick={onLogin} className="text-left hover:text-white bg-transparent border-none p-0 cursor-pointer text-slate-400 text-xs">
              Acceso clientes
            </button>
          </nav>
        </div>
        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-white/5 flex flex-col sm:flex-row justify-between gap-2">
          <span>© {new Date().getFullYear()} Asistente H&S. Todos los derechos reservados.</span>
          <span>Hecho en Argentina 🇦🇷</span>
        </div>
      </footer>
    </div>
  );
}
