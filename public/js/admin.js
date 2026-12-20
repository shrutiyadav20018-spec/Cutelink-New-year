// Admin page: approve or reject UPI QR payments (by UTR). Password = ADMIN_PASSWORD on the server.
import { h, toast } from './dom.js';
import { getTemplate } from './templates.js';

const root = document.getElementById('admin');
const KEY = 'cutelink_admin_key';
let key = sessionStorage.getItem(KEY) || '';
let timer;

const money = (p, c = 'INR') => new Intl.NumberFormat('en-IN', { style: 'currency', currency: c, maximumFractionDigits: p % 100 ? 2 : 0 }).format(p / 100);
const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function call(method, url, body) {
  const res = await fetch(url, { method, headers: { 'X-Admin-Key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Error ${res.status}`); e.status = res.status; throw e; }
  return data;
}

function login(err) {
  clearInterval(timer);
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Admin password', 'aria-label': 'Admin password' });
  const btn = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Log in');
  const form = h('form', { class: 'glass-card admin-login' },
    h('h1', null, 'QR payments'), h('p', { class: 'muted' }, 'Enter the ADMIN_PASSWORD you set on the server.'),
    pw, err ? h('p', { class: 'pay-msg err' }, err) : null, btn);
  form.addEventListener('submit', (e) => { e.preventDefault(); key = pw.value; sessionStorage.setItem(KEY, key); load(); });
  root.replaceChildren(form);
  pw.focus();
}

function row(c, pending, refresh) {
  const tpl = getTemplate(c.template_id);
  const actions = h('div', { class: 'adm-actions' });
  if (pending) {
    const ok = h('button', { type: 'button', class: 'btn btn-primary sm' }, '✓ Approve & publish');
    const no = h('button', { type: 'button', class: 'btn btn-ghost sm' }, '✕ Reject');
    ok.addEventListener('click', async () => {
      ok.disabled = no.disabled = true;
      try { const r = await call('POST', `/api/admin/cards/${c.id}/approve`); toast(r.note || 'Approved — card published 🎉'); refresh(); }
      catch (e) { toast(e.message, 'err'); ok.disabled = no.disabled = false; }
    });
    no.addEventListener('click', () => {
      const reason = h('input', { maxlength: 200, placeholder: 'Reason shown to the customer', value: 'Payment not found for this UTR. Please check and resubmit.' });
      const send = h('button', { type: 'button', class: 'btn btn-soft sm' }, 'Send rejection');
      send.addEventListener('click', async () => {
        send.disabled = true;
        try { await call('POST', `/api/admin/cards/${c.id}/reject`, { reason: reason.value }); toast('Rejected'); refresh(); }
        catch (e) { toast(e.message, 'err'); send.disabled = false; }
      });
      actions.replaceChildren(reason, send);
    });
    actions.append(ok, no);
  } else if (c.shareUrl) {
    actions.append(h('a', { class: 'link-btn', href: c.shareUrl, target: '_blank', rel: 'noopener' }, 'Open card ↗'));
  }
  return h('div', { class: 'glass-card adm-row' },
    h('div', { class: 'adm-top' },
      h('div', null, h('span', { class: 'tiny muted' }, 'UTR'), h('div', { class: 'adm-utr' }, c.utr || '—')),
      h('div', { class: 'adm-amt' }, money(c.amount))),
    h('p', { class: 'small' }, `${tpl ? `${tpl.emoji} ${tpl.name}` : c.template_id} · for `, h('b', null, c.receiver_name), ' · from ', h('b', null, c.sender_name)),
    h('p', { class: 'tiny muted' }, pending ? `Submitted ${when(c.submitted_at)}` : `${c.manual_status === 'approved' ? '✅ Approved' : '❌ Rejected'}${c.note ? ` — ${c.note}` : ''}`),
    actions);
}

async function load() {
  clearInterval(timer);
  try {
    const d = await call('GET', '/api/admin/manual');
    const refresh = () => load();
    root.replaceChildren(
      h('div', { class: 'row-between' }, h('h1', null, 'QR payments'), h('button', { type: 'button', class: 'btn btn-soft sm', onclick: refresh }, '↻ Refresh')),
      h('p', { class: 'muted small' }, `Check each UTR in your UPI/bank app (amount ${money(d.amount, d.currency)}). Approve only if the money has arrived — approving publishes the card and creates its share link.`),
      h('h2', { class: 'adm-h' }, `Waiting (${d.pending.length})`),
      d.pending.length ? h('div', { class: 'adm-list' }, d.pending.map((c) => row(c, true, refresh))) : h('p', { class: 'muted' }, 'Nothing to check right now 🎉'),
      h('h2', { class: 'adm-h' }, 'Recently handled'),
      d.recent.length ? h('div', { class: 'adm-list' }, d.recent.map((c) => row(c, false, refresh))) : h('p', { class: 'muted tiny' }, 'None yet.'),
      h('button', { type: 'button', class: 'link-btn', onclick: () => { sessionStorage.removeItem(KEY); key = ''; login(); } }, 'Log out'));
    timer = setInterval(load, 30000);
  } catch (e) {
    if (e.status === 401 || e.status === 404) login(e.status === 404 ? 'Admin is disabled: set ADMIN_PASSWORD on the server.' : e.message);
    else root.replaceChildren(h('p', { class: 'pay-msg err' }, e.message));
  }
}

key ? load() : login();
