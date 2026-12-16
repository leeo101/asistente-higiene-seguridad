import React from 'react';

export interface TableActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  highlight?: boolean;
  hidden?: boolean;
}

interface TableActionsProps {
  actions: TableActionItem[];
  className?: string;
}

/**
 * Fila horizontal compacta de acciones monocromáticas minimalistas para tablas.
 * Cada botón muestra su ícono neutro y un tooltip nativo al pasar el mouse.
 * Las acciones destructivas (danger) solo adoptan rojo suave en hover.
 */
export default function TableActions({
  actions,
  className = '',
}: TableActionsProps): React.ReactElement {
  const visible = actions.filter((a) => !a.hidden);

  return (
    <div className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      {visible.map((action) => (
        <button
          key={action.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            action.onClick();
          }}
          title={action.label}
          aria-label={action.label}
          style={{
            padding: 0,
            width: '32px',
            height: '32px',
            minWidth: '32px',
            minHeight: '32px',
            borderRadius: '6px',
            boxShadow: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
          className={`border border-transparent bg-transparent cursor-pointer transition-colors ${
            action.danger
              ? 'text-[var(--color-text-muted)] hover:text-[#DC2626] hover:bg-red-500/10 hover:border-red-500/25'
              : action.highlight
              ? 'text-[#16A34A] hover:bg-[#16A34A]/10 hover:border-[#16A34A]/30'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] hover:border-[var(--color-border)]'
          }`}
        >
          <span className="inline-flex items-center justify-center shrink-0 pointer-events-none">
            {action.icon}
          </span>
        </button>
      ))}
    </div>
  );
}
