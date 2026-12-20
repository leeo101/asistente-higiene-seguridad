/**
 * Valida URLs antes de usarlas en `href` o redirecciones para prevenir XSS (`javascript:`)
 * y Open Redirects hacia dominios no autorizados.
 */

export function safeHref(rawUrl: string | null | undefined, fallback = '#'): string {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://asistentehs.com';
    const parsed = new URL(trimmed, base);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function isTrustedCheckoutUrl(
  rawUrl: string | null | undefined,
  provider: 'mercadopago' | 'paypal' | 'stripe'
): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (provider === 'mercadopago') {
      return host === 'mercadopago.com' ||
        host.endsWith('.mercadopago.com') ||
        host.endsWith('.mercadopago.com.ar') ||
        host === 'mercadopago.com.ar' ||
        host.endsWith('.mercadolibre.com') ||
        host.endsWith('.mercadolibre.com.ar');
    }
    if (provider === 'paypal') {
      return host === 'paypal.com' || host.endsWith('.paypal.com');
    }
    if (provider === 'stripe') {
      return host === 'stripe.com' || host.endsWith('.stripe.com');
    }
    return false;
  } catch {
    return false;
  }
}
