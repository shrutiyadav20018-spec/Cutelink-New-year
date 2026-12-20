// End-to-end API + security test (no network needed).
// Run: npm test
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');

const ADMIN = 'admin-test-pass';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutelink-test-'));
Object.assign(process.env, {
  LOCAL_DATA_DIR: dataDir, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', CARD_PRICE_PAISE: '4900',
  ADMIN_PASSWORD: ADMIN, UPI_ID: 'test@upi', UPI_PAYEE_NAME: 'Test',
});

let base = '';
async function call(method, url, { body, token, raw, headers = {} } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...(token ? { 'X-Edit-Token': token } : {}), ...headers },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, body: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()), headers: res.headers };
}
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(200), Buffer.from([0xff, 0xd9])]);
const adm = { 'X-Admin-Key': ADMIN };
let passed = 0;
const ok = (name) => { passed++; console.log(`  ✓ ${name}`); };

async function newCard(names = true) {
  const r = await call('POST', '/api/cards', { body: { template_id: 'golden-new-year' } });
  assert.strictEqual(r.status, 201);
  const { card, editToken } = r.body;
  if (names) await call('PUT', `/api/cards/${card.id}`, { token: editToken, body: { sender_name: 'Aarav', receiver_name: 'Riya' } });
  return { id: card.id, token: editToken };
}

(async () => {
  const server = require('../server/index.js');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  console.log('API tests');
  try {
    let r = await call('GET', '/api/config');
    assert.strictEqual(r.body.amount, 4900); assert.ok(r.body.manualUpi?.qr); assert.ok(!JSON.stringify(r.body).includes(ADMIN));
    ok('config exposes price + QR but never the admin password');

    r = await call('POST', '/api/cards', { body: { template_id: 'nope' } });
    assert.strictEqual(r.status, 400); ok('rejects unknown template');

    const { id, token } = await newCard(false);
    r = await call('GET', `/api/cards/${id}`, { token: 'wrong' });
    assert.strictEqual(r.status, 404); ok('wrong edit token cannot read a draft');
    r = await call('PUT', `/api/cards/${id}`, { body: { sender_name: 'x' } });
    assert.strictEqual(r.status, 404); ok('no token cannot edit a draft');
    r = await call('PUT', `/api/cards/${id}`, { token, body: { content: { 'bad key': 'x' } } });
    assert.strictEqual(r.status, 400); ok('rejects invalid content keys');
    r = await call('PUT', `/api/cards/${id}`, { token, body: { content: { 'p4.body': 'Hello <script>alert(1)</script>', 'p2.items': ['1|one'] } } });
    assert.strictEqual(r.status, 200); ok('owner can edit content');

    r = await call('POST', `/api/cards/${id}/photos`, { token, raw: true, body: Buffer.from('not an image'), headers: { 'Content-Type': 'image/jpeg' } });
    assert.strictEqual(r.status, 415); ok('rejects fake image bytes');
    r = await call('POST', `/api/cards/${id}/photos`, { token, raw: true, body: jpeg, headers: { 'Content-Type': 'image/jpeg', 'X-Image-Width': '10', 'X-Image-Height': '10' } });
    assert.strictEqual(r.status, 201); const pid = r.body.photo.id; ok('uploads a photo');
    await call('PUT', `/api/cards/${id}`, { token, body: { content: { 'p3.photos': [pid, 'forged-id'] } } });
    r = await call('GET', `/api/cards/${id}`, { token });
    assert.deepStrictEqual(r.body.card.content['p3.photos'], [pid]); assert.strictEqual(r.body.shareUrl, null);
    ok('forged photo ids are dropped; no share URL while draft');

    // ---------------- UPI QR payment + admin approval ----------------
    r = await call('POST', `/api/cards/${id}/manual-payment`, { token, body: { utr: '123456789012' } });
    assert.strictEqual(r.status, 400); ok('names required before submitting a UTR');
    await call('PUT', `/api/cards/${id}`, { token, body: { sender_name: 'Aarav', receiver_name: 'Riya' } });
    r = await call('POST', `/api/cards/${id}/manual-payment`, { token, body: { utr: '12345' } });
    assert.strictEqual(r.status, 400); ok('rejects a malformed UTR');
    r = await call('POST', `/api/cards/${id}/manual-payment`, { body: { utr: '123456789012' } });
    assert.strictEqual(r.status, 404); ok('cannot submit a UTR without the owner token');
    r = await call('POST', `/api/cards/${id}/manual-payment`, { token, body: { utr: '1234 5678 9012' } });
    assert.strictEqual(r.body.state, 'review');
    r = await call('GET', `/api/cards/${id}/status`, { token });
    assert.strictEqual(r.body.publication_status, 'draft'); assert.strictEqual(r.body.shareUrl, null); assert.strictEqual(r.body.manual_status, 'submitted');
    ok('submitting a UTR does NOT publish the card (no link yet)');

    const c2 = await newCard();
    r = await call('POST', `/api/cards/${c2.id}/manual-payment`, { token: c2.token, body: { utr: '123456789012' } });
    assert.strictEqual(r.status, 409); ok('the same UTR cannot be used for two cards');

    r = await call('GET', '/api/admin/manual', { headers: { 'X-Admin-Key': 'wrong' } });
    assert.strictEqual(r.status, 401); ok('admin: wrong password rejected');
    r = await call('GET', '/api/admin/manual', { headers: adm });
    assert.ok(r.body.pending.some((c) => c.id === id && c.utr === '123456789012')); ok('admin: pending list shows the UTR');

    r = await call('POST', `/api/admin/cards/${id}/reject`, { headers: adm, body: { reason: 'Not received' } });
    assert.strictEqual(r.body.state, 'rejected');
    r = await call('GET', `/api/cards/${id}/status`, { token });
    assert.strictEqual(r.body.manual_status, 'rejected'); assert.strictEqual(r.body.manual_note, 'Not received'); assert.strictEqual(r.body.publication_status, 'draft');
    ok('admin: reject keeps the card private and tells the customer why');

    r = await call('POST', `/api/cards/${id}/manual-payment`, { token, body: { utr: '987654321098' } });
    assert.strictEqual(r.body.state, 'review'); ok('customer can resubmit a corrected UTR');
    r = await call('POST', `/api/admin/cards/${id}/approve`, { headers: { 'X-Admin-Key': 'nope' } });
    assert.strictEqual(r.status, 401); ok('admin: approve needs the password');
    r = await call('POST', `/api/admin/cards/${id}/approve`, { headers: adm });
    assert.strictEqual(r.body.state, 'published'); assert.ok(/\/c\/[A-Za-z0-9_-]{16}$/.test(r.body.shareUrl));
    const shareUrl = r.body.shareUrl;
    r = await call('GET', `/api/cards/${id}/status`, { token });
    assert.strictEqual(r.body.shareUrl, shareUrl); assert.strictEqual(r.body.manual_status, 'approved');
    ok('admin: approve publishes the card and the customer gets the link');
    r = await call('POST', `/api/admin/cards/${id}/approve`, { headers: adm });
    assert.strictEqual(r.body.shareUrl, shareUrl); ok('approving twice is harmless (same link)');
    r = await call('POST', `/api/cards/${c2.id}/manual-payment`, { token: c2.token, body: { utr: '987654321098' } });
    assert.strictEqual(r.status, 409); ok('an approved UTR can never unlock another card');

    // ---------------- Published card ----------------
    const share = shareUrl.split('/c/')[1];
    r = await call('GET', `/api/public/${share}`);
    assert.strictEqual(r.status, 200);
    const pub = JSON.stringify(r.body);
    for (const leak of [id, token, '987654321098', 'edit_token_hash', 'payment', 'utr']) assert.ok(!pub.includes(leak), `public view leaks ${leak}`);
    ok('public view contains no ids, tokens, UTR or payment data');
    r = await call('GET', `/api/public/${share}/photos/${pid}`);
    assert.strictEqual(r.status, 200); assert.ok(r.body.equals(jpeg)); ok('published photos are served via the share link');
    r = await call('GET', `/c/${share}`);
    assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get('referrer-policy'), 'no-referrer'); ok('card page served with no-referrer');
    r = await call('GET', `/api/public/${'x'.repeat(16)}`);
    assert.strictEqual(r.status, 404); ok('unknown / unpublished share links return 404');
    r = await call('PUT', `/api/cards/${id}`, { token, body: { sender_name: 'Hacker' } });
    assert.strictEqual(r.status, 409); ok('published card is locked against edits');

    r = await call('GET', '/../server/config.js');
    assert.notStrictEqual(r.status, 200); ok('static server blocks path traversal');

    console.log(`\nAll ${passed} checks passed.`);
  } catch (e) {
    console.error('\n✗ FAILED:', e.message);
    process.exitCode = 1;
  } finally {
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
})();
