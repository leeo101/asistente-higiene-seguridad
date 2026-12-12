import { API_BASE_URL } from '../config';
import { auth } from '../firebase';

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  /** Cuerpo de la petición. Si es un objeto plano, se serializa automáticamente a JSON. */
  body?: unknown;
  /** Inyectar automáticamente el Bearer token de Firebase Auth (por defecto: true). */
  auth?: boolean;
  /** Tiempo máximo de espera en milisegundos (por defecto: 35000ms). 0 desactiva el timeout. */
  timeoutMs?: number;
  /** Reintentar una vez refrescando el token de Firebase si responde 401/403 por token vencido (por defecto: true). */
  retryOnAuthError?: boolean;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

function isPlainJsonBody(body: unknown): boolean {
  if (body === null || body === undefined) return false;
  if (typeof body === 'string') return false;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return false;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return false;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return false;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return false;
  return typeof body === 'object';
}

async function executeFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): Promise<Response> {
  if (!timeoutMs || timeoutMs <= 0) {
    return fetch(url, { ...init, signal: externalSignal ?? undefined });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Cliente HTTP centralizado para llamadas al backend (/api/*).
 * - Prefija automáticamente API_BASE_URL (compatible con Web, Firebase Hosting y Capacitor).
 * - Inyecta el Bearer token de Firebase Auth automáticamente.
 * - Si el token expiró (401/403), fuerza un refresh (getIdToken(true)) y reintenta 1 vez.
 * - Maneja timeout con AbortController.
 */
export async function apiFetch(path: string, options: ApiRequestOptions = {}): Promise<Response> {
  const {
    body,
    auth: useAuth = true,
    timeoutMs = 35000,
    retryOnAuthError = true,
    headers: customHeaders,
    signal,
    ...rest
  } = options;

  const url = buildUrl(path);
  const headers = new Headers(customHeaders || {});

  let serializedBody: BodyInit | undefined;
  if (isPlainJsonBody(body)) {
    serializedBody = JSON.stringify(body);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  } else if (body !== undefined && body !== null) {
    serializedBody = body as BodyInit;
  }

  const attachToken = async (forceRefresh: boolean): Promise<boolean> => {
    if (!useAuth || headers.has('Authorization') && !forceRefresh) return false;
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    try {
      const token = await currentUser.getIdToken(forceRefresh);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
        return true;
      }
    } catch (err) {
      console.warn('[apiClient] No se pudo obtener el token de Firebase:', err);
    }
    return false;
  };

  await attachToken(false);

  const init: RequestInit = {
    ...rest,
    headers,
    body: serializedBody,
  };

  let response = await executeFetch(url, init, timeoutMs, signal);

  // Reintento único con token fresco si el backend rechazó por autenticación vencida
  if (useAuth && retryOnAuthError && auth.currentUser && (response.status === 401 || response.status === 403)) {
    const clonedText = await response.clone().text().catch(() => '');
    const isProRestriction = /PRO|Forbidden|suscripci/i.test(clonedText);
    if (!isProRestriction) {
      const refreshed = await attachToken(true);
      if (refreshed) {
        response = await executeFetch(url, { ...init, headers }, timeoutMs, signal);
      }
    }
  }

  return response;
}

/**
 * Ejecuta una petición con apiFetch y devuelve el JSON parseado.
 * Lanza ApiError si la respuesta no es OK (status >= 400).
 */
export async function apiJson<T = any>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const response = await apiFetch(path, options);
  const text = await response.text();

  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const msg =
      (typeof data === 'object' && data !== null && 'error' in data && typeof (data as any).error === 'string'
        ? (data as any).error
        : null) ||
      `Error HTTP ${response.status}`;
    throw new ApiError(msg, response.status, data);
  }

  return data as T;
}

export const apiClient = {
  fetch: apiFetch,
  json: apiJson,
  get: <T = any>(path: string, options?: ApiRequestOptions) =>
    apiJson<T>(path, { ...options, method: 'GET' }),
  post: <T = any>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiJson<T>(path, { ...options, method: 'POST', body }),
  put: <T = any>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiJson<T>(path, { ...options, method: 'PUT', body }),
  delete: <T = any>(path: string, options?: ApiRequestOptions) =>
    apiJson<T>(path, { ...options, method: 'DELETE' }),
};
