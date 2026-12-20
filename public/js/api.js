// API client + local record of the user's own draft cards (id + secret edit token).
const KEY = 'cutelink_xmas_cards_v1';

export const store = {
  all() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } },
  get(id) { return this.all().find((c) => c.id === id); },
  save(rec) {
    const list = this.all().filter((c) => c.id !== rec.id);
    list.unshift({ ...this.get(rec.id), ...rec, updated: Date.now() });
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); } catch { /* storage full / private mode */ }
  },
  remove(id) { localStorage.setItem(KEY, JSON.stringify(this.all().filter((c) => c.id !== id))); },
};

async function req(method, url, { body, token, raw, headers = {} } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { 'X-Edit-Token': token } : {}),
      ...headers,
    },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json() : await res.blob();
  if (!res.ok) {
    const err = new Error((isJson && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const tok = (id) => store.get(id)?.token;

export const api = {
  config: () => req('GET', '/api/config'),
  create: (body) => req('POST', '/api/cards', { body }),
  get: (id) => req('GET', `/api/cards/${id}`, { token: tok(id) }),
  update: (id, body) => req('PUT', `/api/cards/${id}`, { body, token: tok(id) }),
  uploadPhoto: (id, blob, w, h) => req('POST', `/api/cards/${id}/photos`, {
    raw: true, body: blob, token: tok(id),
    headers: { 'Content-Type': blob.type, 'X-Image-Width': String(w), 'X-Image-Height': String(h) },
  }),
  deletePhoto: (id, pid) => req('DELETE', `/api/cards/${id}/photos/${pid}`, { token: tok(id) }),
  photoBlob: (id, pid) => req('GET', `/api/cards/${id}/photos/${pid}`, { token: tok(id) }),
  manualPayment: (id, utr) => req('POST', `/api/cards/${id}/manual-payment`, { body: { utr }, token: tok(id) }),
  status: (id) => req('GET', `/api/cards/${id}/status`, { token: tok(id) }),
  publicCard: (share) => req('GET', `/api/public/${share}`),
};
