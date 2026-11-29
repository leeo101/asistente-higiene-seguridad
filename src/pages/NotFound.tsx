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
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-6 py-16 text-center">
      <div
        className="text-[clamp(5rem,20vw,9rem)] font-black leading-none tracking-tight bg-gradient-to-br from-blue-800 via-blue-600 to-sky-500 bg-clip-text text-transparent mb-4 motion-safe:animate-pulse"
        aria-hidden="true"
      >
        404
      </div>

      <div className="w-20 h-20 rounded-2xl bg-blue-600/10 flex items-center justify-center mb-6">
        <Search size={36} className="text-blue-600" />
      </div>

      <h1 className="text-2xl font-black mb-2 text-[var(--color-text)]">Página no encontrada</h1>
      <p className="text-[0.95rem] text-[var(--color-text-muted)] max-w-sm leading-relaxed mb-8">
        La página que buscás no existe o fue movida.
      </p>

      <div className="flex gap-3 flex-wrap justify-center">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-colors"
        >
          <Home size={16} /> Ir al inicio
        </Link>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-bold text-sm cursor-pointer hover:opacity-80 transition-opacity"
        >
          <ArrowLeft size={16} /> Volver
        </button>
      </div>

      <nav className="mt-12 flex flex-col gap-2.5 items-center" aria-label="Accesos rápidos">
        <p className="text-xs font-semibold text-[var(--color-text-muted)] m-0">Accesos rápidos:</p>
        <div className="flex flex-wrap gap-2 justify-center">
          {quickLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className="px-3.5 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text)] hover:border-blue-500 transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
