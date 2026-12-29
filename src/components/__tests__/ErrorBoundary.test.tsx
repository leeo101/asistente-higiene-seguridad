import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';

describe('ErrorBoundary', () => {
  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <div data-testid="child">Test Content</div>
      </ErrorBoundary>
    );

    expect(screen.getByTestId('child')).toBeInTheDocument();
  });

  it('renders fallback when there is an error', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const ThrowError = () => {
      throw new Error('Test error');
    };

    render(
      <ErrorBoundary>
        <ThrowError />
      </ErrorBoundary>
    );

    expect(screen.getByText(/Oops! Algo salió mal/i)).toBeInTheDocument();
    expect(screen.getByText(/Recargar página/i)).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });

  it('keeps fallback mounted when clicking Recargar página so broken lazy children do not re-render before reload', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderCount = vi.fn();

    const ThrowError = () => {
      renderCount();
      throw new Error('Chunk load failed');
    };

    render(
      <ErrorBoundary>
        <ThrowError />
      </ErrorBoundary>
    );

    const callsBeforeClick = renderCount.mock.calls.length;
    const reloadBtn = screen.getByRole('button', { name: /Recargar página/i });
    fireEvent.click(reloadBtn);

    // Fallback debe seguir montado (en estado "Recargando...") sin re-renderizar ThrowError
    expect(screen.getByText(/Oops! Algo salió mal/i)).toBeInTheDocument();
    expect(screen.getByText(/Recargando.../i)).toBeInTheDocument();
    expect(renderCount.mock.calls.length).toBe(callsBeforeClick);

    consoleErrorSpy.mockRestore();
  });
});
