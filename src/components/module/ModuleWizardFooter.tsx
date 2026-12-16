import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { ModuleAction } from './types';

interface ModuleWizardFooterProps {
  currentStep: number;
  totalSteps: number;
  onPrev: () => void;
  onNext: () => void;
  finalActions?: ModuleAction[];
}

const FINAL_VARIANT_STYLES: Record<NonNullable<ModuleAction['variant']>, React.CSSProperties> = {
  primary: {
    background: '#F59E0B',
    color: '#0B0D10',
    border: 'none',
    boxShadow: 'none'
  },
  secondary: {
    background: 'var(--color-surface)',
    color: 'var(--color-text)',
    border: '1px solid var(--color-border)',
    boxShadow: 'none'
  },
  danger: {
    background: 'var(--color-surface)',
    color: '#dc2626',
    border: '1px solid rgba(220, 38, 38, 0.4)',
    boxShadow: 'none'
  },
  warning: {
    background: 'var(--color-surface)',
    color: 'var(--color-text)',
    border: '1px solid var(--color-border)',
    boxShadow: 'none'
  },
  info: {
    background: 'var(--color-surface)',
    color: 'var(--color-text)',
    border: '1px solid var(--color-border)',
    boxShadow: 'none'
  }
};

export function ModuleWizardFooter({
  currentStep,
  totalSteps,
  onPrev,
  onNext,
  finalActions = []
}: ModuleWizardFooterProps) {
  const isFirst = currentStep === 1;
  const isLast = currentStep >= totalSteps;

  return (
    <div className="module-wizard-footer no-print">
      <button
        type="button"
        onClick={() => {
          if (isFirst) {
            window.history.back();
          } else {
            onPrev();
          }
        }}
        className="module-wizard-footer__back btn-wizard-back"
        style={{
          marginBottom: 0,
          padding: '0.65rem 1.15rem',
          borderRadius: '6px',
          background: 'var(--color-surface)',
          color: 'var(--color-text)',
          border: '1px solid var(--color-border)',
          fontWeight: 600,
          fontSize: '0.82rem',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.45rem',
          cursor: 'pointer',
          opacity: 1,
          boxShadow: 'none'
        }}
      >
        <ArrowLeft size={16} style={{ flexShrink: 0 }} />{' '}
        <span>{isFirst ? 'Volver Atrás' : 'Paso Anterior'}</span>
      </button>

      {!isLast ? (
        <button
          type="button"
          onClick={onNext}
          className="module-wizard-footer__next"
          style={{
            marginBottom: 0,
            padding: '0.65rem 1.35rem',
            borderRadius: '6px',
            background: '#F59E0B',
            color: '#0B0D10',
            border: 'none',
            fontWeight: 700,
            fontSize: '0.84rem',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.45rem',
            cursor: 'pointer',
            boxShadow: 'none'
          }}
        >
          Siguiente Paso <ArrowRight size={16} style={{ flexShrink: 0 }} />
        </button>
      ) : (
        <div className="module-wizard-footer__final">
          {finalActions.map((action) => {
            const variantStyle = FINAL_VARIANT_STYLES[action.variant ?? 'secondary'];
            return (
              <button
                key={action.id}
                type="button"
                onClick={action.onClick}
                disabled={action.disabled}
                className="module-wizard-footer__final-btn"
                style={{
                  marginBottom: 0,
                  padding: '0.78rem 1.25rem',
                  borderRadius: '13px',
                  fontWeight: 900,
                  fontSize: '0.84rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: action.disabled ? 'not-allowed' : 'pointer',
                  ...variantStyle
                }}
              >
                {action.icon} {action.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
