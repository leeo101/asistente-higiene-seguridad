import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home, ArrowLeft, Search } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const quickLinks = [
  { label: '🔥 Carga de Fuego', path: '/fire-load' },
  { label: '✨ Asesor IA', path: '/ai-advisor' },
  { label: '📋 ATS', path: '/ats' },
  { label: '⚖️ Legislación', path: '/legislation' },
];

export default function NotFound(): React.ReactElement {
  const navigate = useNavigate();
  useDocumentTitle('Página no encontrada');

  return (
    <div className="min-h-[80dvh] flex flex-col items-center justify-center px-6 py-16 text-center">
      <div
        className="text-[clamp(5rem,18vw,8.5rem)] font-mono font-black leading-none tracking-tight text-[#F59E0B] mb-3"
        aria-hidden="true"
      >
        404
      </div>

      <div className="w-16 h-16 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center mb-5">
        <Search size={28} className="text-[#F59E0B]" />
      </div>

      <h1 className="text-2xl font-black mb-2 text-[var(--color-text)]">Página no encontrada</h1>
      <p className="text-sm text-[var(--color-text-muted)] max-w-sm leading-relaxed mb-7">
        La ruta que buscás no existe o fue movida dentro de Asistente HYS.
      </p>

      <div className="flex gap-2.5 flex-wrap justify-center">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-black text-xs uppercase tracking-wider no-underline transition-colors"
        >
          <Home size={15} /> Ir al inicio
        </Link>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors"
        >
          <ArrowLeft size={15} /> Volver
        </button>
      </div>

      <nav className="mt-10 flex flex-col gap-2.5 items-center" aria-label="Accesos rápidos">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] m-0">Accesos rápidos</p>
        <div className="flex flex-wrap gap-2 justify-center">
          {quickLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className="px-3.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold text-[var(--color-text)] hover:border-[#F59E0B] no-underline transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
