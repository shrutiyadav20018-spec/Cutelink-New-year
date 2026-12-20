// Storage layer. Two interchangeable adapters with the same API:
//  - SupabaseAdapter: Postgres (via PostgREST) + Supabase Storage, using the
//    service-role key on the server only.
//  - LocalAdapter: JSON file + local disk, for local development only.
const fs = require('fs');
const path = require('path');
const config = require('./config');

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */
class SupabaseAdapter {
  constructor({ url, key, bucket }) {
    this.url = url;
    this.key = key;
    this.bucket = bucket;
    this.kind = 'supabase';
  }

  headers(extra = {}) {
    return {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  static filters(where) {
    return Object.entries(where)
      .map(([k, v]) => `${encodeURIComponent(k)}=${v === null ? 'is.null' : 'eq.' + encodeURIComponent(String(v))}`)
      .join('&');
  }

  async rest(method, table, { query = '', body, prefer } = {}) {
    const res = await fetch(`${this.url}/rest/v1/${table}${query ? '?' + query : ''}`, {
      method,
      headers: this.headers(prefer ? { Prefer: prefer } : {}),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`Supabase ${method} ${table} failed: ${res.status} ${text}`);
      err.status = res.status;
      err.body = text;
      throw err;
    }
    return text ? JSON.parse(text) : null;
  }

  async createCard(rec) {
    const rows = await this.rest('POST', 'cards', { body: rec, prefer: 'return=representation' });
    return rows[0];
  }

  async findOne(where) {
    const rows = await this.rest('GET', 'cards', { query: `select=*&${SupabaseAdapter.filters(where)}&limit=1` });
    return rows[0] || null;
  }

  getCard(id) { return this.findOne({ id }); }
  getCardByShareToken(token) { return this.findOne({ share_token: token, publication_status: 'published' }); }

  async listCards(where, { order = 'updated_at', asc = false, limit = 50 } = {}) {
    return this.rest('GET', 'cards', {
      query: `select=*&${SupabaseAdapter.filters(where)}&order=${order}.${asc ? 'asc' : 'desc'}&limit=${limit}`,
    });
  }

  // Conditional update: only rows matching id AND every `where` condition are changed.
  async updateCard(id, patch, where = {}) {
    const rows = await this.rest('PATCH', 'cards', {
      query: SupabaseAdapter.filters({ id, ...where }),
      body: { ...patch, updated_at: new Date().toISOString() },
      prefer: 'return=representation',
    });
    return rows[0] || null;
  }

  async upsertPayment(p) {
    await this.rest('POST', 'payments', {
      query: 'on_conflict=reference',
      body: { ...p, updated_at: new Date().toISOString() },
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  }

  async putPhoto(objectPath, buffer, contentType) {
    const res = await fetch(`${this.url}/storage/v1/object/${this.bucket}/${objectPath}`, {
      method: 'POST',
      headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': contentType, 'x-upsert': 'true' },
      body: buffer,
    });
    if (!res.ok) throw new Error(`Storage upload failed: ${res.status} ${await res.text()}`);
  }

  async getPhoto(objectPath) {
    const res = await fetch(`${this.url}/storage/v1/object/${this.bucket}/${objectPath}`, {
      headers: { apikey: this.key, Authorization: `Bearer ${this.key}` },
    });
    if (!res.ok) return null;
    return { buffer: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') || 'image/jpeg' };
  }

  async deletePhoto(objectPath) {
    await fetch(`${this.url}/storage/v1/object/${this.bucket}`, {
      method: 'DELETE',
      headers: this.headers(),
      body: JSON.stringify({ prefixes: [objectPath] }),
    });
  }
}

/* ------------------------------------------------------------------ */
/* Local development adapter                                           */
/* ------------------------------------------------------------------ */
class LocalAdapter {
  constructor(dir) {
    this.kind = 'local';
    this.dir = dir;
    this.file = path.join(dir, 'db.json');
    this.photoDir = path.join(dir, 'uploads');
    fs.mkdirSync(this.photoDir, { recursive: true });
    this.data = fs.existsSync(this.file)
      ? JSON.parse(fs.readFileSync(this.file, 'utf8'))
      : { cards: {}, payments: {} };
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }

  static matches(row, where) {
    return Object.entries(where).every(([k, v]) => (v === null ? row[k] == null : row[k] === v));
  }

  async createCard(rec) {
    this.data.cards[rec.id] = { ...rec };
    this.save();
    return { ...rec };
  }

  async findOne(where) {
    const row = Object.values(this.data.cards).find((r) => LocalAdapter.matches(r, where));
    return row ? { ...row } : null;
  }

  getCard(id) { return this.findOne({ id }); }
  getCardByShareToken(token) { return this.findOne({ share_token: token, publication_status: 'published' }); }

  async listCards(where, { order = 'updated_at', asc = false, limit = 50 } = {}) {
    const rows = Object.values(this.data.cards).filter((r) => LocalAdapter.matches(r, where));
    rows.sort((a, b) => String(a[order] || '').localeCompare(String(b[order] || '')) * (asc ? 1 : -1));
    return rows.slice(0, limit).map((r) => ({ ...r }));
  }

  async updateCard(id, patch, where = {}) {
    const row = this.data.cards[id];
    if (!row || !LocalAdapter.matches(row, where)) return null;
    // Emulate the unique index on payment_id
    if (patch.payment_id) {
      const clash = Object.values(this.data.cards).find((r) => r.id !== id && r.payment_id === patch.payment_id);
      if (clash) { const e = new Error('duplicate payment_id'); e.status = 409; throw e; }
    }
    // Emulate the unique index on manual_utr
    if (patch.manual_utr) {
      const clash = Object.values(this.data.cards).find((r) => r.id !== id && r.manual_utr === patch.manual_utr);
      if (clash) { const e = new Error('duplicate manual_utr'); e.status = 409; throw e; }
    }
    Object.assign(row, patch, { updated_at: new Date().toISOString() });
    this.save();
    return { ...row };
  }

  async upsertPayment(p) {
    const prev = this.data.payments[p.reference] || {};
    this.data.payments[p.reference] = { ...prev, ...p, updated_at: new Date().toISOString() };
    this.save();
  }

  safe(objectPath) {
    const full = path.join(this.photoDir, objectPath);
    if (!full.startsWith(this.photoDir)) throw new Error('bad path');
    return full;
  }

  async putPhoto(objectPath, buffer, contentType) {
    const full = this.safe(objectPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, buffer);
    fs.writeFileSync(full + '.type', contentType);
  }

  async getPhoto(objectPath) {
    const full = this.safe(objectPath);
    if (!fs.existsSync(full)) return null;
    const type = fs.existsSync(full + '.type') ? fs.readFileSync(full + '.type', 'utf8') : 'image/jpeg';
    return { buffer: fs.readFileSync(full), contentType: type };
  }

  async deletePhoto(objectPath) {
    const full = this.safe(objectPath);
    for (const f of [full, full + '.type']) if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

const db = config.useSupabase
  ? new SupabaseAdapter({ url: config.supabaseUrl, key: config.supabaseServiceKey, bucket: config.supabaseBucket })
  : new LocalAdapter(config.localDataDir);

module.exports = db;
