const PROD_ORIGINS = [
  'https://asistentehs.com',
  'https://www.asistentehs.com',
  'https://asistentehs-b594e.web.app',
  'https://asistentehs-b594e.firebaseapp.com',
  // Capacitor WebView (Android/iOS)
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
];

/**
 * Orígenes permitidos para API (estricto en producción; dev/LAN solo fuera de producción).
 */
export function isOriginAllowed(origin) {
  if (!origin) return true;

  if (PROD_ORIGINS.includes(origin)) return true;

  // Permitir únicamente el deployment exacto actual de Vercel si está definido
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) {
    return true;
  }

  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  if (isProd) return false;

  return (
    DEV_ORIGINS.includes(origin) ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin.startsWith('http://[::1]:') ||
    /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
    /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
    /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin)
  );
}

export function setCorsHeaders(req, res) {
  const origin = req.headers?.origin;

  // Cabeceras globales de seguridad en respuestas API
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  if (!origin) {
    res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,GET,POST,PUT,DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Key');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    return true;
  }

  if (isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,GET,POST,PUT,DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Key');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    return true;
  }

  console.warn(`[CORS] Blocked request from unauthorized origin: ${origin}`);
  res.status(403).json({ error: 'Origen no autorizado.' });
  return false;
}
