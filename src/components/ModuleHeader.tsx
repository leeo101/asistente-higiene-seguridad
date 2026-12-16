import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';

export interface BreadcrumbItem {
  label: string;
  to?: string;
  onClick?: () => void;
}

interface ModuleHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  onBack?: () => void;
  backLabel?: string;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Encabezado plano y técnico estándar para módulos de Asistente HYS.
 * Incluye botón discreto de volver + breadcrumb + título + acción primaria única.
 */
export default function ModuleHeader({
  title,
  subtitle,
  breadcrumbs,
  onBack,
  backLabel = 'Volver',
  action,
  className = '',
}: ModuleHeaderProps): React.ReactElement {
  const navigate = useNavigate();
  const { adaptText } = useLanguage();
  const adaptedTitle = adaptText(title);
  const adaptedSubtitle = subtitle ? adaptText(subtitle) : undefined;

  const trail: BreadcrumbItem[] = breadcrumbs || [
    { label: 'Inicio', to: '/' },
    { label: adaptedTitle },
  ];

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    if (pathParts.length <= 1) {
      navigate('/', { state: { scrollTo: pathParts[0] } });
    } else {
      navigate(-1);
    }
  };

  return (
    <header className={`pb-5 border-b border-[var(--color-border)] ${className}`}>
      {/* Fila superior: Botón Volver discreto + Breadcrumb */}
      <div className="flex items-center gap-3 flex-wrap mb-2.5 no-print">
        <button
          type="button"
          onClick={handleBack}
          style={{
            padding: '0.3rem 0.65rem',
            boxShadow: 'none',
            borderRadius: '6px',
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[#F59E0B] cursor-pointer transition-colors"
        >
          <ArrowLeft size={14} />
          <span>{backLabel}</span>
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]"
        >
          {trail.map((item, idx) => {
            const isLast = idx === trail.length - 1;
            return (
              <React.Fragment key={`${item.label}-${idx}`}>
                {idx > 0 && <ChevronRight size={13} className="opacity-50 shrink-0" />}
                {item.onClick && !isLast ? (
                  <button
                    type="button"
                    onClick={item.onClick}
                    style={{ padding: 0, boxShadow: 'none', background: 'transparent', border: 'none' }}
                    className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors font-medium cursor-pointer"
                  >
                    {item.label}
                  </button>
                ) : item.to && !isLast ? (
                  <Link
                    to={item.to}
                    className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors no-underline font-medium"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span className="text-[var(--color-text-muted)] font-medium truncate">
                    {item.label}
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Fila principal: Título + Acción primaria */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1
            style={{ margin: 0 }}
            className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--color-text)] leading-tight"
          >
            {adaptedTitle}
          </h1>
          {adaptedSubtitle && (
            <p className="mt-1 mb-0 text-xs sm:text-sm text-[var(--color-text-muted)] font-normal leading-relaxed">
              {adaptedSubtitle}
            </p>
          )}
        </div>

        {action && (
          <div className="flex items-center gap-2 shrink-0 no-print">
            {action}
          </div>
        )}
      </div>
    </header>
  );
}
