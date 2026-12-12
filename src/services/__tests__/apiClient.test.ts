import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockGetIdToken = vi.fn();

vi.mock('../../firebase', () => ({
  auth: {
    get currentUser() {
      return { getIdToken: mockGetIdToken };
    },
  },
}));

vi.mock('../../config', () => ({
  API_BASE_URL: 'https://api.example.com',
}));

import { apiFetch, apiJson, ApiError } from '../apiClient';

describe('apiClient', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetIdToken.mockResolvedValue('token-v1');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('prefija API_BASE_URL, serializa JSON e inyecta Bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    globalThis.fetch = fetchMock as any;

    const data = await apiJson('/api/analyze-extinguisher', {
      method: 'POST',
      body: { image: 'data:image/jpeg;base64,abc' },
    });

    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.com/api/analyze-extinguisher');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ image: 'data:image/jpeg;base64,abc' }));
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer token-v1');
    expect((init.headers as Headers).get('Content-Type')).toBe('application/json');
  });

  it('refresca token y reintenta 1 vez ante 401', async () => {
    mockGetIdToken.mockResolvedValueOnce('expired-token').mockResolvedValueOnce('fresh-token');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Token expirado' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    globalThis.fetch = fetchMock as any;

    const res = await apiFetch('/api/ai-chat', { method: 'POST', body: { message: 'hola' } });
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(1, false);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(2, true);
    expect((fetchMock.mock.calls[1][1].headers as Headers).get('Authorization')).toBe('Bearer fresh-token');
  });

  it('NO reintenta si el 403 es por restricción de plan PRO', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Se requiere suscripción PRO (Forbidden)' }), { status: 403 })
    );
    globalThis.fetch = fetchMock as any;

    await expect(apiJson('/api/analyze-image', { method: 'POST', body: { image: 'x' } })).rejects.toThrow(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
