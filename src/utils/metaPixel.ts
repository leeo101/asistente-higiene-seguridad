// Meta Pixel (Facebook / Instagram Ads) tracking helper for Asistente HYS
// Configure your Pixel ID in .env as VITE_META_PIXEL_ID=123456789012345

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
    _fbq?: any;
  }
}

let pixelInitialized = false;

export function getMetaPixelId(): string {
  return (import.meta.env.VITE_META_PIXEL_ID || '').trim();
}

export function initMetaPixel(customId?: string): boolean {
  if (typeof window === 'undefined') return false;
  const pixelId = (customId || getMetaPixelId()).trim();
  if (!pixelId || pixelInitialized) return pixelInitialized;

  try {
    if (!window.fbq) {
      const n: any = function (...args: any[]) {
        if (n.callMethod) {
          n.callMethod.apply(n, args);
        } else {
          n.queue.push(args);
        }
      };
      if (!window._fbq) window._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      window.fbq = n;

      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      const firstScript = document.getElementsByTagName('script')[0];
      if (firstScript?.parentNode) {
        firstScript.parentNode.insertBefore(script, firstScript);
      } else {
        document.head.appendChild(script);
      }
    }

    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');
    pixelInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export function trackMetaPageView(): void {
  if (typeof window === 'undefined' || !pixelInitialized || !window.fbq) return;
  try {
    window.fbq('track', 'PageView');
  } catch {
    // ignore
  }
}

export function trackMetaRegistration(method: 'email' | 'google' = 'email'): void {
  if (typeof window === 'undefined' || !pixelInitialized || !window.fbq) return;
  try {
    window.fbq('track', 'CompleteRegistration', {
      content_name: 'Registro Asistente HYS',
      status: true,
      method,
    });
  } catch {
    // ignore
  }
}

export function trackMetaInitiateCheckout(planName: string, value?: number, currency = 'USD'): void {
  if (typeof window === 'undefined' || !pixelInitialized || !window.fbq) return;
  try {
    window.fbq('track', 'InitiateCheckout', {
      content_name: planName,
      ...(typeof value === 'number' ? { value, currency } : {}),
    });
  } catch {
    // ignore
  }
}

export function trackMetaPurchase(value: number, currency = 'USD', planName = 'Plan Pro Asistente HYS'): void {
  if (typeof window === 'undefined' || !pixelInitialized || !window.fbq) return;
  try {
    window.fbq('track', 'Purchase', {
      value,
      currency,
      content_name: planName,
      content_type: 'product',
    });
  } catch {
    // ignore
  }
}
