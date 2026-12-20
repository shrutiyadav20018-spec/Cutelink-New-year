// CuteLink Christmas & New Year Maker — HTTP server (no external dependencies; Node 18+).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const TEMPLATE_IDS = require('./templates');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MUSIC_IDS = ['none', 'jingle-bells', 'we-wish-you', 'deck-the-halls', 'silent-night', 'auld-lang-syne', 'o-christmas-tree'];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = (bytes) => crypto.randomBytes(bytes).toString('base64url');

function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  const payload = isBuf ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': isBuf ? headers['Content-Type'] || 'application/octet-stream' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Request too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req, limit = 256 * 1024) {
  const buf = await readBody(req, limit);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
}

// Simple fixed-window rate limiter (per process).
const buckets = new Map();
function rateLimit(req, key, max, windowMs) {
  const id = `${key}:${clientIp(req)}`;
  const now = Date.now();
  const b = buckets.get(id);
  if (!b || now > b.reset) { buckets.set(id, { count: 1, reset: now + windowMs }); return; }
  b.count += 1;
  if (b.count > max) throw new HttpError(429, 'Too many requests. Please try again a little later.');
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k); }, 60_000).unref();

function baseUrl(req) {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  const proto = (req.headers['x-forwarded-proto'] || '').split(',')[0] || (req.socket.encrypted ? 'https' : 'http');
  return `${proto}://${req.headers.host}`;
}

const shareUrlFor = (req, card) => (card.share_token ? `${baseUrl(req)}/c/${card.share_token}` : null);

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */
const cleanText = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, max);

function validateContent(content) {
  if (content == null) return {};
  if (typeof content !== 'object' || Array.isArray(content)) throw new HttpError(400, 'content must be an object');
  const out = {};
  const keys = Object.keys(content);
  if (keys.length > 120) throw new HttpError(400, 'Too many fields');
  for (const k of keys) {
    if (!/^p[1-6]\.[a-z0-9_]{1,32}$/.test(k)) throw new HttpError(400, `Invalid field: ${k}`);
    const v = content[k];
    if (Array.isArray(v)) {
      if (v.length > 16) throw new HttpError(400, `Too many items in ${k}`);
      out[k] = v.map((x) => cleanText(x, 600));
    } else {
      out[k] = cleanText(v, 4000);
    }
  }
  if (JSON.stringify(out).length > 80_000) throw new HttpError(400, 'Card content too large');
  return out;
}

function draftView(card) {
  return {
    id: card.id,
    template_id: card.template_id,
    sender_name: card.sender_name,
    receiver_name: card.receiver_name,
    music: card.music,
    content: card.content || {},
    photos: (card.photos || []).map((p) => ({ id: p.id, w: p.w, h: p.h })),
    payment_status: card.payment_status,
    publication_status: card.publication_status,
    manual_status: card.manual_status || 'none',
    manual_note: card.manual_note || null,
    manual_utr: card.manual_utr || null,
    created_at: card.created_at,
  };
}

// Public view never includes ids, tokens, payment data or timestamps beyond the publish date.
function publicView(card) {
  return {
    template_id: card.template_id,
    sender_name: card.sender_name,
    receiver_name: card.receiver_name,
    music: card.music,
    content: card.content || {},
    photos: (card.photos || []).map((p) => ({ id: p.id, w: p.w, h: p.h })),
  };
}

/* ------------------------------------------------------------------ */
/* Ownership                                                           */
/* ------------------------------------------------------------------ */
async function loadOwnedCard(req, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, 'Card not found');
  const card = await db.getCard(id);
  const token = req.headers['x-edit-token'];
  if (!card || typeof token !== 'string') throw new HttpError(404, 'Card not found');
  const a = Buffer.from(sha256(token));
  const b = Buffer.from(card.edit_token_hash || '');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new HttpError(404, 'Card not found');
  return card;
}

/* ------------------------------------------------------------------ */
/* Publishing (only ever called after the admin approves the payment)   */
/* ------------------------------------------------------------------ */
async function publishCard(card, payment, extra = {}) {
  const share = randomToken(12);
  let updated;
  try {
    updated = await db.updateCard(
      card.id,
      {
        publication_status: 'published',
        payment_status: 'paid',
        payment_id: payment.id,
        share_token: share,
        published_at: new Date().toISOString(),
        ...extra,
      },
      { publication_status: 'draft' } // atomic guard: only a draft can be published, exactly once
    );
  } catch (e) {
    if (e.status === 409 || /23505|duplicate/i.test(e.body || e.message)) {
      throw new HttpError(409, 'This payment has already been used for another card.');
    }
    throw e;
  }
  await db.upsertPayment({
    reference: payment.order_id,
    utr: payment.utr || null,
    card_id: card.id,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method || null,
  }).catch((e) => console.error('payment log failed', e.message));

  if (updated) return updated;
  // Someone else (webhook / parallel request) published it first — return the stored state.
  return db.getCard(card.id);
}

/* ------------------------------------------------------------------ */
/* API routes                                                          */
/* ------------------------------------------------------------------ */
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

route('GET', /^\/api\/config$/, async () => ({
  brand: config.brandName,
  amount: config.pricePaise,
  currency: config.currency,
  paymentsEnabled: config.manualUpiEnabled,
  manualUpi: config.manualUpiEnabled ? { qr: config.upiQrPath, upiId: config.upiId || null, payee: config.upiPayeeName || null } : null,
  templates: TEMPLATE_IDS,
}));

// Create a draft card. Returns a secret edit token that only the creator holds.
route('POST', /^\/api\/cards$/, async (req) => {
  rateLimit(req, 'create', 30, 60 * 60 * 1000);
  const body = await readJson(req);
  if (!TEMPLATE_IDS.includes(body.template_id)) throw new HttpError(400, 'Unknown template');
  const editToken = randomToken(32);
  const now = new Date().toISOString();
  const card = await db.createCard({
    id: crypto.randomUUID(),
    template_id: body.template_id,
    sender_name: cleanText(body.sender_name, 60),
    receiver_name: cleanText(body.receiver_name, 60),
    music: MUSIC_IDS.includes(body.music) ? body.music : 'jingle-bells',
    content: validateContent(body.content),
    photos: [],
    edit_token_hash: sha256(editToken),
    payment_status: 'unpaid',
    publication_status: 'draft',
    amount_paise: config.pricePaise,
    created_at: now,
    updated_at: now,
  });
  return { status: 201, body: { card: draftView(card), editToken } };
});

route('GET', /^\/api\/cards\/([^/]+)$/, async (req, [id]) => {
  const card = await loadOwnedCard(req, id);
  return { card: draftView(card), shareUrl: shareUrlFor(req, card) };
});

route('PUT', /^\/api\/cards\/([^/]+)$/, async (req, [id]) => {
  const card = await loadOwnedCard(req, id);
  if (card.publication_status !== 'draft') throw new HttpError(409, 'Published cards can no longer be edited.');
  const body = await readJson(req);
  const patch = {};
  if ('template_id' in body) {
    if (!TEMPLATE_IDS.includes(body.template_id)) throw new HttpError(400, 'Unknown template');
    patch.template_id = body.template_id;
  }
  if ('sender_name' in body) patch.sender_name = cleanText(body.sender_name, 60);
  if ('receiver_name' in body) patch.receiver_name = cleanText(body.receiver_name, 60);
  if ('music' in body) patch.music = MUSIC_IDS.includes(body.music) ? body.music : 'none';
  if ('content' in body) {
    const content = validateContent(body.content);
    const known = new Set((card.photos || []).map((p) => p.id));
    for (const [k, v] of Object.entries(content)) {
      if (k.endsWith('.photos') && Array.isArray(v)) content[k] = v.filter((pid) => known.has(pid));
    }
    patch.content = content;
  }
  const updated = await db.updateCard(card.id, patch, { publication_status: 'draft' });
  if (!updated) throw new HttpError(409, 'Published cards can no longer be edited.');
  return { card: draftView(updated) };
});

const IMAGE_TYPES = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP',
};

route('POST', /^\/api\/cards\/([^/]+)\/photos$/, async (req, [id]) => {
  rateLimit(req, 'upload', 200, 60 * 60 * 1000);
  const card = await loadOwnedCard(req, id);
  if (card.publication_status !== 'draft') throw new HttpError(409, 'Published cards can no longer be edited.');
  if ((card.photos || []).length >= config.maxPhotosPerCard) throw new HttpError(400, `You can add up to ${config.maxPhotosPerCard} photos.`);
  const type = (req.headers['content-type'] || '').split(';')[0].trim();
  if (!IMAGE_TYPES[type]) throw new HttpError(415, 'Please upload a JPEG, PNG or WebP image.');
  const buf = await readBody(req, config.maxPhotoBytes);
  if (!IMAGE_TYPES[type](buf)) throw new HttpError(415, 'That file does not look like a valid image.');
  const photoId = randomToken(9);
  const ext = type.split('/')[1].replace('jpeg', 'jpg');
  const objectPath = `${card.id}/${photoId}.${ext}`;
  await db.putPhoto(objectPath, buf, type);
  const w = parseInt(req.headers['x-image-width'] || '0', 10) || null;
  const h = parseInt(req.headers['x-image-height'] || '0', 10) || null;
  const photos = [...(card.photos || []), { id: photoId, path: objectPath, type, bytes: buf.length, w, h }];
  const updated = await db.updateCard(card.id, { photos }, { publication_status: 'draft' });
  if (!updated) { await db.deletePhoto(objectPath); throw new HttpError(409, 'Published cards can no longer be edited.'); }
  return { status: 201, body: { photo: { id: photoId, w, h } } };
});

route('DELETE', /^\/api\/cards\/([^/]+)\/photos\/([A-Za-z0-9_-]+)$/, async (req, [id, pid]) => {
  const card = await loadOwnedCard(req, id);
  if (card.publication_status !== 'draft') throw new HttpError(409, 'Published cards can no longer be edited.');
  const photo = (card.photos || []).find((p) => p.id === pid);
  if (!photo) throw new HttpError(404, 'Photo not found');
  const content = { ...(card.content || {}) };
  for (const k of Object.keys(content)) if (Array.isArray(content[k])) content[k] = content[k].filter((x) => x !== pid);
  await db.updateCard(card.id, { photos: card.photos.filter((p) => p.id !== pid), content }, { publication_status: 'draft' });
  await db.deletePhoto(photo.path).catch(() => {});
  return { ok: true };
});

route('GET', /^\/api\/cards\/([^/]+)\/photos\/([A-Za-z0-9_-]+)$/, async (req, [id, pid]) => {
  const card = await loadOwnedCard(req, id);
  return servePhoto(card, pid, 'private, max-age=300');
});

async function servePhoto(card, pid, cache) {
  const photo = (card.photos || []).find((p) => p.id === pid);
  if (!photo) throw new HttpError(404, 'Photo not found');
  const file = await db.getPhoto(photo.path);
  if (!file) throw new HttpError(404, 'Photo not found');
  return { raw: file.buffer, headers: { 'Content-Type': file.contentType, 'Cache-Control': cache, 'Content-Disposition': 'inline' } };
}

// Status polling for the owner (draft → review → published).
route('GET', /^\/api\/cards\/([^/]+)\/status$/, async (req, [id]) => {
  const card = await loadOwnedCard(req, id);
  return {
    publication_status: card.publication_status,
    payment_status: card.payment_status,
    manual_status: card.manual_status || 'none',
    manual_note: card.manual_note || null,
    manual_utr: card.manual_utr || null,
    shareUrl: shareUrlFor(req, card),
  };
});

/* ------------------------------------------------------------------ */
/* Manual UPI QR payment: customer submits the 12-digit UTR,           */
/* the admin checks it in their bank/UPI app and approves.             */
/* The card is published ONLY when the admin approves.                 */
/* ------------------------------------------------------------------ */
route('POST', /^\/api\/cards\/([^/]+)\/manual-payment$/, async (req, [id]) => {
  if (!config.manualUpiEnabled) throw new HttpError(503, 'QR payments are not available right now.');
  rateLimit(req, 'manual', 20, 60 * 60 * 1000);
  const card = await loadOwnedCard(req, id);
  if (card.publication_status === 'published') return { state: 'published', shareUrl: shareUrlFor(req, card) };
  if (!card.receiver_name || !card.sender_name) throw new HttpError(400, 'Please add both names before unlocking your card.');
  const { utr } = await readJson(req);
  const clean = String(utr || '').replace(/\s+/g, '');
  if (!/^\d{12}$/.test(clean)) throw new HttpError(400, 'Please enter the 12-digit UTR / UPI Ref No. from your payment app.');
  const clash = await db.findOne({ manual_utr: clean });
  if (clash && clash.id !== card.id) throw new HttpError(409, 'This UTR has already been used for another card.');
  let updated;
  try {
    updated = await db.updateCard(card.id, {
      manual_utr: clean,
      manual_status: 'submitted',
      manual_note: null,
      manual_submitted_at: new Date().toISOString(),
      payment_status: 'review',
      amount_paise: config.pricePaise,
    }, { publication_status: 'draft' });
  } catch (e) {
    if (e.status === 409 || /23505|duplicate/i.test(e.body || e.message)) throw new HttpError(409, 'This UTR has already been used for another card.');
    throw e;
  }
  if (!updated) return { state: 'published', shareUrl: shareUrlFor(req, await db.getCard(card.id)) };
  return { state: 'review' };
});

/* ---------------- Admin (password from ADMIN_PASSWORD) ---------------- */
function requireAdmin(req) {
  if (!config.adminPassword) throw new HttpError(404, 'Not found');
  const key = String(req.headers['x-admin-key'] || '');
  const a = Buffer.from(sha256(key)), b = Buffer.from(sha256(config.adminPassword));
  if (!crypto.timingSafeEqual(a, b)) {
    rateLimit(req, 'adminfail', 10, 15 * 60 * 1000); // slows down password guessing
    throw new HttpError(401, 'Wrong admin password.');
  }
}

function adminView(req, c) {
  return {
    id: c.id,
    template_id: c.template_id,
    sender_name: c.sender_name,
    receiver_name: c.receiver_name,
    utr: c.manual_utr,
    amount: c.amount_paise,
    submitted_at: c.manual_submitted_at,
    manual_status: c.manual_status,
    note: c.manual_note || null,
    shareUrl: shareUrlFor(req, c),
  };
}

route('GET', /^\/api\/admin\/manual$/, async (req) => {
  requireAdmin(req);
  const pending = await db.listCards({ manual_status: 'submitted', publication_status: 'draft' }, { order: 'manual_submitted_at', asc: true, limit: 100 });
  const approved = await db.listCards({ manual_status: 'approved' }, { order: 'updated_at', limit: 20 });
  const rejected = await db.listCards({ manual_status: 'rejected' }, { order: 'updated_at', limit: 20 });
  const recent = [...approved, ...rejected].sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at))).slice(0, 25);
  return { pending: pending.map((c) => adminView(req, c)), recent: recent.map((c) => adminView(req, c)), amount: config.pricePaise, currency: config.currency };
});

route('POST', /^\/api\/admin\/cards\/([0-9a-f-]{36})\/approve$/, async (req, [id]) => {
  requireAdmin(req);
  const card = await db.getCard(id);
  if (!card) throw new HttpError(404, 'Card not found');
  if (card.publication_status === 'published') return { state: 'published', shareUrl: shareUrlFor(req, card), note: 'This card was already published.' };
  if (card.manual_status !== 'submitted' || !card.manual_utr) throw new HttpError(409, 'This card has no UTR waiting for approval.');
  const published = await publishCard(card, {
    id: `upi_${card.manual_utr}`, order_id: `manual_${card.manual_utr}`, utr: card.manual_utr, amount: card.amount_paise,
    currency: config.currency, status: 'captured', method: 'upi_manual',
  }, { manual_status: 'approved' });
  return { state: 'published', shareUrl: shareUrlFor(req, published) };
});

route('POST', /^\/api\/admin\/cards\/([0-9a-f-]{36})\/reject$/, async (req, [id]) => {
  requireAdmin(req);
  const { reason } = await readJson(req);
  const updated = await db.updateCard(id, {
    manual_status: 'rejected',
    manual_note: cleanText(reason || 'We could not find this payment. Please check the UTR and try again.', 200),
    manual_utr: null,
    payment_status: 'failed',
  }, { publication_status: 'draft', manual_status: 'submitted' });
  if (!updated) throw new HttpError(409, 'This card is no longer waiting for approval.');
  return { state: 'rejected' };
});

// Public, read-only access — only for verified, published cards.
route('GET', /^\/api\/public\/([A-Za-z0-9_-]{16})$/, async (req, [share]) => {
  const card = await db.getCardByShareToken(share);
  if (!card) throw new HttpError(404, 'This card does not exist or is not published yet.');
  return { card: publicView(card) };
});

route('GET', /^\/api\/public\/([A-Za-z0-9_-]{16})\/photos\/([A-Za-z0-9_-]+)$/, async (req, [share, pid]) => {
  const card = await db.getCardByShareToken(share);
  if (!card) throw new HttpError(404, 'Not found');
  return servePhoto(card, pid, 'public, max-age=86400, immutable');
});

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};

function serveStatic(req, res, pathname) {
  let file;
  if (pathname === '/' || pathname === '/index.html') file = 'index.html';
  else if (/^\/c\/[A-Za-z0-9_-]{16}\/?$/.test(pathname)) file = 'card.html';
  else file = decodeURIComponent(pathname.slice(1));
  const full = path.normalize(path.join(PUBLIC_DIR, file));
  if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    return send(res, 404, { error: 'Not found' });
  }
  const ext = path.extname(full);
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  };
  if (file === 'card.html') headers['Referrer-Policy'] = 'no-referrer';
  res.writeHead(200, headers);
  fs.createReadStream(full).pipe(res);
}

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const url = new URL(req.url, 'http://x');
  const pathname = url.pathname;

  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    return serveStatic(req, res, pathname);
  }

  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = pathname.match(r.pattern);
    if (!m) continue;
    try {
      const out = await r.handler(req, m.slice(1));
      if (out && out.raw) return send(res, 200, out.raw, out.headers);
      if (out && out.status && out.body) return send(res, out.status, out.body);
      return send(res, 200, out);
    } catch (e) {
      const status = e.status && e.status >= 400 && e.status < 600 && e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      return send(res, status, { error: status === 500 ? 'Something went wrong. Please try again.' : e.message, ...(e.extra || {}) });
    }
  }
  return send(res, 404, { error: 'Not found' });
});

if (require.main === module) {
  server.listen(config.port, () => {
    console.log(`CuteLink Christmas & New Year Maker running on http://localhost:${config.port}`);
    console.log(`  storage:  ${db.kind}${db.kind === 'local' ? ' (development only — set SUPABASE_* for production)' : ''}`);
    console.log(`  payments: ${config.manualUpiEnabled ? 'UPI QR + admin approval (/admin.html)' : 'NOT configured (set ADMIN_PASSWORD, 8+ characters)'}`);
  });
}

module.exports = server;
