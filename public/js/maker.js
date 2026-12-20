// CuteLink Christmas & New Year Maker — creation flow (hash router SPA).
import { h, $, debounce, toast, fill, nextNewYear, prefersReducedMotion } from './dom.js';
import { TEMPLATES, getTemplate } from './templates.js';
import { FIELDS } from './components.js';
import { mountCard } from './card-runtime.js';
import { Effects } from './effects.js';
import { music, MUSIC_OPTIONS } from './music.js';
import { api, store } from './api.js';
import { optimizeImage } from './images.js';

const app = $('#app');
const state = { config: null, cleanup: [], photoUrls: new Map() };
const YEAR = nextNewYear();

const money = (paise, cur = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur, maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
const price = () => (state.config ? money(state.config.amount, state.config.currency) : '');

function cleanupView() {
  state.cleanup.forEach((f) => { try { f(); } catch { /* ignore */ } });
  state.cleanup = [];
  music.stop();
  document.body.classList.remove('immersive');
}

function go(hash) { location.hash = hash; }

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */
async function route() {
  cleanupView();
  const [view, arg, arg2] = location.hash.replace(/^#\/?/, '').split('/');
  window.scrollTo(0, 0);
  document.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#/${view || ''}`));
  try {
    switch (view) {
      case '': case undefined: return viewLanding();
      case 'templates': return viewTemplates();
      case 'create': return await viewCreate(arg);
      case 'edit': return await viewEdit(arg, arg2);
      case 'preview': return await viewPreview(arg);
      case 'unlock': return await viewUnlock(arg);
      case 'success': return await viewSuccess(arg);
      case 'my': return viewMyCards();
      default: return viewLanding();
    }
  } catch (e) {
    console.error(e);
    render(h('section', { class: 'container narrow center pad-xl' },
      h('div', { class: 'big-emoji' }, '🥶'),
      h('h2', null, e.status === 404 ? 'We couldn\'t find that card' : 'Something went wrong'),
      h('p', { class: 'muted' }, e.status === 404 ? 'It may belong to a different device or browser. Drafts can only be edited on the device that created them.' : e.message),
      h('a', { class: 'btn btn-primary', href: '#/templates' }, 'Browse templates')));
  }
}

function render(...nodes) { app.replaceChildren(...nodes.filter(Boolean)); }

/* ------------------------------------------------------------------ */
/* Template thumbnails (real renders of each template's first page)    */
/* ------------------------------------------------------------------ */
function thumb(tplId, page = 0, opt = {}) {
  const ht = opt.h || 667;
  const host = h('div');
  const inner = h('div', { class: 'thumb-inner', style: { height: `${ht}px` } }, host);
  const frame = h('div', { class: 'thumb-frame', style: { aspectRatio: `375 / ${ht}` } }, inner);
  let mounted = null;
  const ro = new ResizeObserver(() => frame.style.setProperty('--s', String(frame.clientWidth / 375)));
  ro.observe(frame);
  const io = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !mounted) {
      mounted = mountCard(host, { template_id: tplId, receiver_name: opt.receiver || '', sender_name: opt.sender || '', content: {} }, { mode: 'single', page, ambient: opt.ambient === true });
      io.disconnect();
    }
  }, { rootMargin: '200px' });
  io.observe(frame);
  state.cleanup.push(() => { ro.disconnect(); io.disconnect(); mounted?.destroy(); });
  return frame;
}

function openDemo(tplId) {
  const stage = h('div', { class: 'demo-stage' });
  const close = h('button', { class: 'demo-close', type: 'button', 'aria-label': 'Close preview' }, '✕');
  const use = h('a', { class: 'btn btn-primary demo-use', href: `#/create/${tplId}` }, 'Use this template ✨');
  const overlay = h('div', { class: 'demo-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${getTemplate(tplId).name} preview` }, stage, close, use);
  document.body.append(overlay);
  document.body.classList.add('no-scroll');
  const mount = mountCard(stage, { template_id: tplId, receiver_name: 'Riya', sender_name: 'Aarav', content: {}, music: getTemplate(tplId).music }, { mode: 'preview', opening: true });
  const done = () => { mount.destroy(); music.stop(); overlay.remove(); document.body.classList.remove('no-scroll'); window.removeEventListener('hashchange', done); };
  close.addEventListener('click', done);
  use.addEventListener('click', done);
  window.addEventListener('hashchange', done);
  document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { done(); document.removeEventListener('keydown', esc); } });
}

/* ------------------------------------------------------------------ */
/* Landing                                                             */
/* ------------------------------------------------------------------ */
function viewLanding() {
  const drafts = store.all();
  const cost = price() || '₹49';
  const sample = ['Ananya', 'Rohan', 'Pihu', 'Kabir', 'Meera', 'Aarav', 'Riya', 'Ishaan', 'Diya', 'Vihaan'];
  const steps = [
    ['🎨', 'Pick a design', 'Choose from 10 premium festive templates, 6 pages each.'],
    ['✍️', 'Add details', 'Names, photos, wishes and your heartfelt letter.'],
    ['👀', 'Preview free', 'See the complete card exactly as they will.'],
    ['🔗', 'Unlock & share', `Pay ${cost}, get your link and send it on WhatsApp.`],
  ];
  const features = [
    ['🪙', 'Real scratch cards', 'They scratch with a finger to reveal your secret message.'],
    ['🎁', 'Surprise gift reveals', 'A 3D gift box, envelopes and lanterns that open.'],
    ['🎆', 'Snow & fireworks', 'Falling snow, twinkling stars and tap-to-launch fireworks.'],
    ['🎶', 'Festive music', 'Jingle Bells, Silent Night, Auld Lang Syne and more.'],
    ['📸', 'Your photos', 'Polaroids, gold frames, film strips and heart collages.'],
    ['⏳', 'New Year countdown', `A live countdown to midnight on 1 January ${YEAR}.`],
  ];

  render(
    h('section', { class: 'lp-hero' },
      h('div', { class: 'container lp-hero-grid' },
        h('div', { class: 'lp-copy' },
          h('span', { class: 'lp-pill' }, '🎄 Festive surprise card maker'),
          h('h1', { class: 'lp-title' }, 'Make Love a Little ', h('span', { class: 'lp-grad' }, 'More Special')),
          h('p', { class: 'lp-lead' }, 'Turn your photos and a few sweet words into a magical Christmas or New Year surprise — with real scratch cards, a gift reveal, music, snow and fireworks. No coding. Ready in 2 minutes.'),
          h('a', { class: 'lp-cta', href: '#/templates' }, 'Create Festive Surprise 🎁'),
          h('p', { class: 'lp-price' }, 'Preview free · Unlock for just ', h('b', null, cost)),
          h('ul', { class: 'lp-points' }, [['📱', 'Works on every phone'], ['💬', 'Share on WhatsApp'], ['🔗', 'Your own unique link']]
            .map(([e, t]) => h('li', null, h('span', { 'aria-hidden': 'true' }, e), t)))),
        h('div', { class: 'lp-mock' },
          h('div', { class: 'lp-phone' }, h('i', { class: 'lp-notch', 'aria-hidden': 'true' }), thumb('christmas-wonderland', 0, { receiver: 'Ananya', h: 700, ambient: true })),
          h('span', { class: 'lp-tag t1' }, '🪙 Scratch cards'),
          h('span', { class: 'lp-tag t2' }, '🎵 Festive music'),
          h('span', { class: 'lp-tag t3' }, '🎁 Gift reveal')))),

    drafts.length ? h('section', { class: 'container lp-drafts' },
      h('div', { class: 'lp-card lp-draft-card' },
        h('div', null, h('b', null, `You have ${drafts.length} card${drafts.length > 1 ? 's' : ''} on this device`), h('p', null, 'Continue a draft or reopen a published card.')),
        h('a', { class: 'btn btn-soft', href: '#/my' }, 'My cards →'))) : null,

    h('section', { class: 'container lp-sec' },
      h('h2', { class: 'lp-h2' }, 'How it works'),
      h('div', { class: 'lp-grid2 lp-steps' }, steps.map(([e, t, d], i) =>
        h('div', { class: 'lp-card' }, h('span', { class: 'lp-no', 'aria-hidden': 'true' }, i + 1), h('div', { class: 'lp-emoji' }, e), h('h3', null, t), h('p', null, d))))),

    h('section', { class: 'container lp-sec' },
      h('h2', { class: 'lp-h2' }, '10 designs, each one magical'),
      h('p', { class: 'lp-sub' }, 'Every template has its own layout, colours, animations and surprise.'),
      h('div', { class: 'lp-grid2 lp-tpls' }, TEMPLATES.map((t, i) =>
        h('button', { type: 'button', class: 'lp-tpl', 'aria-label': `Preview ${t.name}`, onclick: () => openDemo(t.id) },
          thumb(t.id, 0, { receiver: sample[i], h: 500 }),
          h('span', { class: 'lp-tpl-name' }, `${t.emoji} ${t.name}`)))),
      h('a', { class: 'lp-cta lp-cta-wide', href: '#/templates' }, 'Start creating — it’s free to preview')),

    h('section', { class: 'container lp-sec' },
      h('div', { class: 'lp-grid2 lp-feats' }, features.map(([e, t, d]) =>
        h('div', { class: 'lp-card' }, h('div', { class: 'lp-emoji' }, e), h('h3', null, t), h('p', null, d))))),

    h('section', { class: 'container lp-sec narrow' },
      h('h2', { class: 'lp-h2' }, 'Questions'),
      faq('Do they need an app?', 'No. The card opens in any browser — Android, iPhone, tablet or computer.'),
      faq('Can I edit after paying?', 'Edit and preview as much as you like before unlocking. Once paid, the card is published and locked so the link always shows exactly what you approved.'),
      faq('Is my card private?', 'Yes. There is no public link until your payment is verified. After that, only people with your secret link can open it.'),
      faq('Can people screenshot it?', 'We disable right-click, copying and saving, and show a warning when a capture is detectable — but no website can fully block screenshots or screen recording.')),
  );
}

const faq = (q, a) => h('details', { class: 'faq' }, h('summary', null, q), h('p', { class: 'muted' }, a));

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */
function viewTemplates() {
  let filter = 'All';
  const grid = h('div', { class: 'tpl-grid' });
  const draw = () => {
    grid.replaceChildren(...TEMPLATES.filter((t) => filter === 'All' || t.category === filter).map((t, i) =>
      h('article', { class: 'tpl-card', style: { '--d': `${i * 0.05}s` } },
        h('button', { class: 'tpl-thumb', type: 'button', 'aria-label': `Preview ${t.name}`, onclick: () => openDemo(t.id) }, thumb(t.id), h('span', { class: 'tpl-play' }, '▶ Preview')),
        h('div', { class: 'tpl-meta' },
          h('div', { class: 'row-between' }, h('h3', null, `${t.emoji} ${t.name}`), h('span', { class: `tag ${t.category === 'Christmas' ? 'red' : 'gold'}` }, t.category)),
          h('p', { class: 'muted small' }, t.tagline),
          h('div', { class: 'swatches' }, t.fx.slice(0, 4).map((c) => h('i', { style: { background: c } })), h('span', { class: 'tiny muted' }, '6 pages')),
          h('div', { class: 'tpl-actions' },
            h('button', { class: 'btn btn-soft', type: 'button', onclick: () => openDemo(t.id) }, 'Preview'),
            h('a', { class: 'btn btn-primary', href: `#/create/${t.id}` }, 'Use template'))))));
  };
  const chips = h('div', { class: 'chips', role: 'tablist' }, ['All', 'Christmas', 'New Year'].map((f) => {
    const b = h('button', { class: `chip ${f === filter ? 'on' : ''}`, type: 'button', role: 'tab' }, f);
    b.addEventListener('click', () => { filter = f; chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); state.cleanup.forEach((fn) => fn()); state.cleanup = []; draw(); });
    return b;
  }));
  render(h('section', { class: 'container section' },
    h('div', { class: 'section-head' }, h('span', { class: 'pill' }, 'Step 2 of 4'), h('h1', null, 'Choose your template'), h('p', { class: 'muted' }, 'Tap any design to preview all six pages with music and effects.')),
    chips, grid));
  draw();
}

/* ------------------------------------------------------------------ */
/* Create draft                                                        */
/* ------------------------------------------------------------------ */
async function viewCreate(tplId) {
  const tpl = getTemplate(tplId);
  if (!tpl) return go('#/templates');
  render(h('section', { class: 'container center pad-xl' }, h('div', { class: 'spinner' }), h('p', { class: 'muted' }, `Preparing ${tpl.name}…`)));
  const { card, editToken } = await api.create({ template_id: tpl.id, music: tpl.music });
  store.save({ id: card.id, token: editToken, template: tpl.id, receiver: '', status: 'draft', created: Date.now() });
  location.replace(`#/edit/${card.id}/details`);
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */
async function loadPhotos(id, photos) {
  await Promise.all(photos.map(async (p) => {
    if (state.photoUrls.has(p.id)) return;
    try { const blob = await api.photoBlob(id, p.id); state.photoUrls.set(p.id, URL.createObjectURL(blob)); } catch { /* skip missing */ }
  }));
}

async function loadCard(id) {
  if (!store.get(id)) { const e = new Error('Not found'); e.status = 404; throw e; }
  const { card, shareUrl } = await api.get(id);
  store.save({ id, template: card.template_id, receiver: card.receiver_name, status: card.publication_status, shareUrl, review: card.manual_status === 'submitted' });
  return { card, shareUrl };
}

async function viewEdit(id, stepArg = 'details') {
  render(h('section', { class: 'container center pad-xl' }, h('div', { class: 'spinner' })));
  const { card } = await loadCard(id);
  if (card.publication_status === 'published') return go(`#/success/${id}`);
  await loadPhotos(id, card.photos);
  const tpl = getTemplate(card.template_id);
  const data = { ...card, content: { ...(card.content || {}) } };
  const steps = ['details', ...tpl.pages.map((_, i) => String(i + 1))];
  let step = steps.includes(stepArg) ? stepArg : 'details';

  const saveStatus = h('span', { class: 'save-status' }, 'All changes saved');
  const doSave = async () => {
    saveStatus.textContent = 'Saving…'; saveStatus.className = 'save-status saving';
    try {
      await api.update(id, { sender_name: data.sender_name, receiver_name: data.receiver_name, music: data.music, content: data.content });
      store.save({ id, receiver: data.receiver_name });
      saveStatus.textContent = 'All changes saved ✓'; saveStatus.className = 'save-status ok';
    } catch (e) { saveStatus.textContent = 'Not saved — retrying…'; saveStatus.className = 'save-status err'; setTimeout(save, 3000); }
  };
  const save = debounce(doSave, 650);

  // ---- live preview
  const previewHost = h('div', { class: 'phone-screen' });
  let previewMount = null;
  const photoUrl = (pid) => state.photoUrls.get(pid);
  const drawPreview = () => {
    previewMount?.destroy();
    const page = step === 'details' ? 0 : parseInt(step, 10) - 1;
    previewMount = mountCard(previewHost, { ...data, photoUrl }, { mode: 'single', page });
  };
  const refreshPreview = debounce(drawPreview, 350);
  state.cleanup.push(() => previewMount?.destroy());

  const previewPane = h('aside', { class: 'ed-preview' },
    h('div', { class: 'ed-preview-head' }, h('span', null, '● Live preview'), h('button', { class: 'ed-preview-close', type: 'button', 'aria-label': 'Close preview', onclick: () => previewPane.classList.remove('open') }, '✕')),
    h('div', { class: 'phone-shell' }, previewHost));

  // ---- step nav
  const stepNav = h('nav', { class: 'ed-steps', 'aria-label': 'Editor steps' });
  const form = h('div', { class: 'ed-form' });
  const footer = h('div', { class: 'ed-footer' });

  const fieldValue = (n, key) => data.content[`p${n}.${key}`];
  const setField = (n, key, v) => { data.content[`p${n}.${key}`] = v; save(); refreshPreview(); };
  const names = () => ({ receiver: data.receiver_name || 'Your loved one', sender: data.sender_name || 'You', year: YEAR });

  function inputFor(n, page, f) {
    const def = page.defaults[f.key];
    const wrapField = (control, extra) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, f.label), control, extra);
    if (f.type === 'text' || f.type === 'textarea') {
      const el = h(f.type === 'text' ? 'input' : 'textarea', { maxlength: f.max, placeholder: fill(def, names()), rows: f.type === 'textarea' ? (f.max > 1000 ? 9 : 3) : null });
      el.value = fieldValue(n, f.key) || '';
      el.addEventListener('input', () => setField(n, f.key, el.value));
      const useDef = h('button', { type: 'button', class: 'link-btn' }, '✎ Start from suggested text');
      useDef.addEventListener('click', (e) => { e.preventDefault(); el.value = fill(def, names()); setField(n, f.key, el.value); el.focus(); });
      return wrapField(el, h('span', { class: 'field-help' }, h('span', null, 'Leave empty to use the suggestion'), useDef));
    }
    if (f.type === 'list') {
      const cur = Array.isArray(fieldValue(n, f.key)) ? [...fieldValue(n, f.key)] : [];
      const defs = def || [];
      const list = h('div', { class: 'list-inputs' }, Array.from({ length: f.count }, (_, i) => {
        const el = h('input', { maxlength: 160, placeholder: fill(defs[i] || '', names()) || `Item ${i + 1}` });
        el.value = cur[i] || '';
        el.addEventListener('input', () => {
          const vals = Array.from(list.querySelectorAll('input'), (x) => x.value.trim());
          // When the user customises some rows, untouched rows keep their suggestion so the page stays complete.
          const merged = vals.map((v, j) => v || defs[j] || '');
          setField(n, f.key, vals.some(Boolean) ? merged.filter(Boolean) : []);
        });
        return h('div', { class: 'list-row' }, h('span', { class: 'list-no' }, i + 1), el);
      }));
      return h('div', { class: 'field' }, h('span', { class: 'field-label' }, f.label), f.hint ? h('span', { class: 'field-help' }, f.hint) : null, list);
    }
    if (f.type === 'photos') return photoField(n, f);
    return null;
  }

  function photoField(n, f) {
    const grid = h('div', { class: 'photo-grid' });
    const ids = () => (Array.isArray(fieldValue(n, 'photos')) ? fieldValue(n, 'photos') : []);
    const drawGrid = () => {
      const list = ids();
      grid.replaceChildren(
        ...list.map((pid, i) => {
          const del = h('button', { type: 'button', class: 'ph-del', 'aria-label': 'Remove photo' }, '✕');
          del.addEventListener('click', async () => {
            setField(n, 'photos', ids().filter((x) => x !== pid));
            drawGrid();
            try { await api.deletePhoto(id, pid); } catch { /* ignore */ }
          });
          const left = i > 0 ? h('button', { type: 'button', class: 'ph-move', 'aria-label': 'Move photo earlier' }, '‹') : null;
          left?.addEventListener('click', () => { const a = [...ids()]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setField(n, 'photos', a); drawGrid(); });
          return h('div', { class: 'ph-tile' }, h('img', { src: state.photoUrls.get(pid) || '', alt: `Photo ${i + 1}` }), del, left);
        }),
        list.length < f.max ? addTile() : null);
    };
    const addTile = () => {
      const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr-only' });
      input.addEventListener('change', async () => {
        const files = Array.from(input.files).slice(0, f.max - ids().length);
        for (const file of files) {
          const loading = h('div', { class: 'ph-tile loading' }, h('div', { class: 'spinner sm' }));
          grid.insertBefore(loading, grid.lastElementChild);
          try {
            const { blob, w, h: hh } = await optimizeImage(file);
            const { photo } = await api.uploadPhoto(id, blob, w, hh);
            state.photoUrls.set(photo.id, URL.createObjectURL(blob));
            data.content[`p${n}.photos`] = [...ids(), photo.id];
            await doSave();
            refreshPreview();
          } catch (e) { toast(e.message, 'err'); }
          loading.remove();
          drawGrid();
        }
      });
      return h('label', { class: 'ph-tile add' }, input, h('span', { class: 'add-plus' }, '+'), h('span', { class: 'tiny' }, 'Add photos'));
    };
    drawGrid();
    return h('div', { class: 'field' }, h('span', { class: 'field-label' }, `${f.label} (up to ${f.max})`),
      h('span', { class: 'field-help' }, 'Photos are resized for fast loading and stay private until you publish.'), grid);
  }

  function detailsForm() {
    const recv = h('input', { maxlength: 40, placeholder: 'e.g. Riya', autocomplete: 'off', required: true });
    const send = h('input', { maxlength: 40, placeholder: 'e.g. Aarav', autocomplete: 'off', required: true });
    recv.value = data.receiver_name || ''; send.value = data.sender_name || '';
    recv.addEventListener('input', () => { data.receiver_name = recv.value; save(); refreshPreview(); });
    send.addEventListener('input', () => { data.sender_name = send.value; save(); refreshPreview(); });
    const sel = h('select', null, MUSIC_OPTIONS.map((m) => h('option', { value: m.id }, m.label)));
    sel.value = data.music || tpl.music;
    const listen = h('button', { type: 'button', class: 'btn btn-soft sm' }, '▶ Listen');
    const syncListen = (on) => { listen.textContent = on ? '❚❚ Stop' : '▶ Listen'; };
    state.cleanup.push(music.onChange(syncListen));
    listen.addEventListener('click', () => (music.playing ? music.stop() : music.play(sel.value)));
    sel.addEventListener('change', () => { data.music = sel.value; save(); if (music.playing) music.play(sel.value); });
    return [
      h('div', { class: 'ed-intro' }, h('h2', null, 'The basics'), h('p', { class: 'muted' }, 'Names appear throughout all six pages. Use {receiver} or {sender} inside any text to insert them automatically.')),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Who is this card for? *'), recv),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Your name *'), send),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Background music'), h('div', { class: 'row-gap' }, sel, listen),
        h('span', { class: 'field-help' }, 'Plays after the receiver taps “Open”. They can pause it any time.')),
      h('div', { class: 'tpl-summary' }, h('div', { class: 'tpl-summary-thumb' }, thumb(tpl.id)),
        h('div', null, h('b', null, `${tpl.emoji} ${tpl.name}`), h('p', { class: 'muted small' }, tpl.tagline),
          h('ol', { class: 'page-list' }, tpl.pages.map((p) => h('li', null, fill(p.name, names())))),
          h('a', { class: 'link-btn', href: '#/templates' }, 'Choose a different template'))),
    ];
  }

  function pageForm(n) {
    const page = tpl.pages[n - 1];
    const fields = FIELDS[page.type] || [];
    return [
      h('div', { class: 'ed-intro' }, h('span', { class: 'pill' }, `Page ${n} of 6`), h('h2', null, fill(page.name, names())),
        h('p', { class: 'muted' }, PAGE_TIPS[page.type] || 'Customise the text below — the preview updates as you type.')),
      ...fields.map((f) => inputFor(n, page, f)),
    ];
  }

  function draw() {
    stepNav.replaceChildren(...steps.map((s, i) => {
      const b = h('button', { type: 'button', class: `ed-step ${s === step ? 'on' : ''}`, 'aria-current': s === step ? 'step' : null }, i === 0 ? '✎ Details' : `${i}`);
      b.addEventListener('click', () => switchStep(s));
      return b;
    }));
    form.replaceChildren(...(step === 'details' ? detailsForm() : pageForm(parseInt(step, 10))));
    const idx = steps.indexOf(step);
    const back = h('button', { type: 'button', class: 'btn btn-ghost' }, idx === 0 ? '← Templates' : '← Back');
    back.addEventListener('click', () => (idx === 0 ? go('#/templates') : switchStep(steps[idx - 1])));
    const next = h('button', { type: 'button', class: 'btn btn-primary' }, idx === steps.length - 1 ? 'Preview full card →' : `Next: ${idx === 0 ? 'Page 1' : `Page ${idx + 1}`} →`);
    next.addEventListener('click', async () => {
      if (!data.receiver_name?.trim() || !data.sender_name?.trim()) { toast('Please add both names first 💌', 'err'); return switchStep('details'); }
      if (idx === steps.length - 1) { await doSave(); go(`#/preview/${id}`); } else switchStep(steps[idx + 1]);
    });
    footer.replaceChildren(back, next);
    drawPreview();
  }

  function switchStep(s) {
    step = s;
    history.replaceState(null, '', `#/edit/${id}/${s}`);
    draw();
    $('.ed-panel')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  const mobilePreviewBtn = h('button', { type: 'button', class: 'fab-preview', onclick: () => { previewPane.classList.add('open'); drawPreview(); } }, '👁 Live preview');

  render(h('section', { class: 'editor container' },
    h('div', { class: 'ed-panel' },
      h('div', { class: 'ed-top' },
        h('div', null, h('span', { class: 'tiny muted' }, 'Editing'), h('h1', null, `${tpl.emoji} ${tpl.name}`)),
        h('div', { class: 'ed-top-actions' }, saveStatus, h('button', { type: 'button', class: 'btn btn-soft sm', onclick: async () => { await doSave(); go(`#/preview/${id}`); } }, 'Full preview'))),
      stepNav, form, footer),
    previewPane, mobilePreviewBtn));
  draw();
}

const PAGE_TIPS = {
  hero: 'The opening page. Make the title personal — it\'s the first thing they see.',
  wishes: 'Short, sweet wishes work best (one line each).',
  gallery: 'Add your favourite photos together. Up to six per gallery page.',
  letter: 'Write from the heart. Blank lines start new paragraphs.',
  scratch: 'The headline and hidden message appear only after they scratch the card.',
  giftbox: 'They tap the gift to open it, then scratch to reveal what\'s inside.',
  finale: 'The last thing they see — end on a big, warm wish.',
  countdown: 'A live countdown to midnight on 1 January.',
  recap: 'Fun stats about your year. Numbers animate as the page appears.',
  checklist: 'They tick each line; when all are ticked the result appears.',
  giftsack: 'Three presents they can unwrap one by one.',
  starwish: 'Each wish appears when they tap a star.',
  hold: 'They press and hold the mug until it fills, then your message appears.',
  toast: 'They tap the glasses to clink — then your toast appears.',
  lanterns: 'Each wish is revealed as they release a lantern into the sky.',
  timeline: 'Write a month and a memory, separated by |',
  topmoments: 'Rank your top five moments of the year.',
  reasons: 'Six reasons, hidden behind snowflakes they can flip.',
};

/* ------------------------------------------------------------------ */
/* Full preview                                                        */
/* ------------------------------------------------------------------ */
async function viewPreview(id) {
  const { card } = await loadCard(id);
  if (card.publication_status === 'published') return go(`#/success/${id}`);
  await loadPhotos(id, card.photos);
  document.body.classList.add('immersive');
  const stage = h('div', { class: 'preview-stage' });
  const bar = h('div', { class: 'preview-bar' },
    h('a', { class: 'btn btn-glass sm', href: `#/edit/${id}/details` }, '← Edit'),
    h('span', { class: 'preview-badge' }, 'Private preview'),
    h('a', { class: 'btn btn-primary sm', href: `#/unlock/${id}` }, `Unlock my card${state.config ? ` · ${price()}` : ''}`));
  render(h('div', { class: 'preview-wrap' }, stage, bar));
  const mount = mountCard(stage, { ...card, photoUrl: (pid) => state.photoUrls.get(pid) }, { mode: 'preview', opening: true });
  state.cleanup.push(() => mount.destroy());
}

/* ------------------------------------------------------------------ */
/* Unlock / payment                                                    */
/* ------------------------------------------------------------------ */
async function viewUnlock(id) {
  const { card } = await loadCard(id);
  if (card.publication_status === 'published') return go(`#/success/${id}`);
  if (!card.receiver_name || !card.sender_name) { toast('Please add both names first 💌', 'err'); return go(`#/edit/${id}/details`); }
  const tpl = getTemplate(card.template_id);
  const cfg = state.config || (state.config = await api.config());
  /* ---------------- UPI QR (manual approval) ---------------- */
  const manual = cfg.manualUpi;
  const qrPane = h('div', { class: 'pay-pane' });
  let reviewTimer = null;
  state.cleanup.push(() => clearInterval(reviewTimer));

  function drawQrForm(errorText) {
    clearInterval(reviewTimer);
    const utr = h('input', { id: 'utr', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, placeholder: 'e.g. 412345678901', 'aria-label': '12-digit UTR / UPI Ref No.' });
    const qmsg = h('div', { class: `pay-msg ${errorText ? 'err' : ''}`, role: 'status', 'aria-live': 'polite' }, errorText || '');
    const submit = h('button', { type: 'button', class: 'btn btn-primary btn-lg btn-block' }, 'Submit UTR & unlock');
    submit.addEventListener('click', async () => {
      const v = utr.value.replace(/\s+/g, '');
      if (!/^\d{12}$/.test(v)) { qmsg.className = 'pay-msg err'; qmsg.textContent = 'UTR should be exactly 12 digits. You\'ll find it as “UPI Ref No.” / “UTR” in your payment app\'s transaction details.'; return; }
      submit.disabled = true; qmsg.className = 'pay-msg info'; qmsg.textContent = 'Submitting…';
      try {
        const r = await api.manualPayment(id, v);
        if (r.state === 'published') return go(`#/success/${id}`);
        store.save({ id, review: true });
        drawReview(v);
      } catch (e) { qmsg.className = 'pay-msg err'; qmsg.textContent = e.message; submit.disabled = false; }
    });
    const copyId = manual.upiId ? h('button', { type: 'button', class: 'btn btn-soft sm' }, 'Copy UPI ID') : null;
    copyId?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(manual.upiId); copyId.textContent = 'Copied ✓'; } catch { toast(manual.upiId); } });
    qrPane.replaceChildren(
      h('div', { class: 'qr-box' },
        h('img', { src: manual.qr, alt: `UPI QR code${manual.payee ? ` for ${manual.payee}` : ''}`, class: 'qr-img', width: 220, height: 220 }),
        h('p', { class: 'qr-amount' }, 'Pay exactly ', h('b', null, price())),
        manual.upiId ? h('div', { class: 'qr-upi' }, h('span', null, manual.payee ? manual.payee : null, h('b', null, manual.upiId)), copyId) : null,
        h('a', { class: 'link-btn', href: manual.qr, download: 'cutelink-upi-qr.jpg' }, '⬇ Save QR to gallery')),
      h('ol', { class: 'qr-steps' },
        h('li', null, 'Scan the QR with GPay, PhonePe, Paytm or any UPI app (on the same phone: save the QR and choose it from your gallery, or pay to the UPI ID).'),
        h('li', null, `Pay exactly ${price()}.`),
        h('li', null, 'Copy the 12-digit UTR / UPI Ref No. from the payment details and paste it below.')),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'UTR / UPI Ref No.'), utr),
      submit, qmsg,
      h('p', { class: 'tiny muted center' }, 'Your card is unlocked after we confirm the payment in our account — usually within a few hours. Your share link appears automatically.'));
  }

  function drawReview(utrValue) {
    qrPane.replaceChildren(h('div', { class: 'review-box' },
      h('div', { class: 'big-emoji' }, '⏳'),
      h('h3', null, 'Payment under review'),
      h('p', { class: 'muted' }, 'UTR ', h('b', null, utrValue || ''), ' received. We\'re checking it in our account — your card unlocks as soon as it\'s confirmed.'),
      h('p', { class: 'tiny muted' }, 'You can close this page. Open “My cards” on this phone any time to see the status and get your link.'),
      h('button', { type: 'button', class: 'link-btn', onclick: () => drawQrForm() }, 'Entered a wrong UTR? Change it')));
    clearInterval(reviewTimer);
    reviewTimer = setInterval(async () => {
      if (!location.hash.startsWith(`#/unlock/${id}`)) return clearInterval(reviewTimer);
      try {
        const st = await api.status(id);
        if (st.publication_status === 'published') { clearInterval(reviewTimer); go(`#/success/${id}`); }
        else if (st.manual_status === 'rejected') drawQrForm(`Payment not confirmed: ${st.manual_note || 'please check the UTR and try again.'}`);
      } catch { /* keep waiting */ }
    }, 15000);
  }

  if (manual) {
    if (card.manual_status === 'submitted') drawReview(card.manual_utr);
    else drawQrForm(card.manual_status === 'rejected' ? `Payment not confirmed: ${card.manual_note || 'please check the UTR and try again.'}` : '');
  }

  const body = manual ? qrPane : h('div', { class: 'pay-msg err' }, 'Payments are not set up on this server yet. Set ADMIN_PASSWORD in the server environment (see README).');

  const preview = h('div', { class: 'pay-thumb' }, thumb(tpl.id));
  render(h('section', { class: 'container section pay-page' },
    h('div', { class: 'section-head' }, h('span', { class: 'pill' }, 'Step 4 of 4'), h('h1', null, 'Unlock your card'), h('p', { class: 'muted' }, 'You\'ve previewed it — now make it real.')),
    h('div', { class: 'pay-grid' },
      h('div', { class: 'pay-summary glass-card' }, preview,
        h('div', null, h('h3', null, `${tpl.emoji} ${tpl.name}`),
          h('p', { class: 'small' }, h('span', { class: 'muted' }, 'For '), h('b', null, card.receiver_name), h('span', { class: 'muted' }, ' · from '), h('b', null, card.sender_name)),
          h('p', { class: 'tiny muted' }, `${card.photos.length} photo${card.photos.length === 1 ? '' : 's'} · 6 pages · ${MUSIC_OPTIONS.find((m) => m.id === card.music)?.label || 'No music'}`),
          h('a', { class: 'link-btn', href: `#/preview/${id}` }, '👀 Preview again'), ' ', h('a', { class: 'link-btn', href: `#/edit/${id}/details` }, '✎ Edit'))),
      h('div', { class: 'pay-box' },
        h('div', { class: 'pay-price' }, h('span', { class: 'tiny' }, 'One-time'), h('strong', null, price()), h('span', { class: 'tiny' }, 'per card')),
        h('ul', { class: 'checks' }, ['Private share link, created after your payment is confirmed', 'Opens on any phone, tablet or computer', 'All animations, music & scratch cards', 'Share instantly on WhatsApp'].map((x) => h('li', null, x))),
        body))));
}

/* ------------------------------------------------------------------ */
/* Success                                                             */
/* ------------------------------------------------------------------ */
async function viewSuccess(id) {
  const { card, shareUrl } = await loadCard(id);
  if (card.publication_status !== 'published' || !shareUrl) return go(`#/unlock/${id}`);
  const tpl = getTemplate(card.template_id);
  const fxHost = h('div', { class: 'success-fx' });
  const input = h('input', { class: 'share-input', readonly: true, value: shareUrl, 'aria-label': 'Your card link' });
  const copy = h('button', { type: 'button', class: 'btn btn-primary' }, 'Copy link');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(shareUrl); } catch { input.select(); document.execCommand('copy'); }
    copy.textContent = 'Copied ✓'; setTimeout(() => (copy.textContent = 'Copy link'), 1800);
  });
  const text = `🎁 ${card.receiver_name}, I made something special for you! Open your surprise: ${shareUrl}`;
  const wa = h('a', { class: 'btn btn-wa', href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }, 'Share on WhatsApp');
  const share = h('button', { type: 'button', class: 'btn btn-soft' }, 'Share…');
  share.addEventListener('click', async () => {
    if (navigator.share) { try { await navigator.share({ title: `A surprise for ${card.receiver_name}`, text: `🎁 I made something special for you!`, url: shareUrl }); } catch { /* cancelled */ } }
    else { try { await navigator.clipboard.writeText(shareUrl); toast('Link copied — paste it anywhere 💌'); } catch { input.select(); } }
  });
  render(h('section', { class: 'success container narrow center section' }, fxHost,
    h('div', { class: 'big-emoji' }, '🎉'),
    h('h1', null, 'Your card is live!'),
    h('p', { class: 'lead' }, `${tpl.emoji} ${tpl.name} for ${card.receiver_name} is published. Only people with this link can open it.`),
    h('div', { class: 'share-box glass-card' }, h('div', { class: 'share-row' }, input, copy),
      h('div', { class: 'share-actions' }, wa, share, h('a', { class: 'btn btn-ghost', href: shareUrl, target: '_blank', rel: 'noopener' }, 'Open my card ↗'))),
    h('p', { class: 'tiny muted' }, 'Tip: send it on Christmas Eve or right at midnight on New Year\'s for the biggest surprise.'),
    h('a', { class: 'btn btn-soft', href: '#/templates' }, 'Make another card')));
  const fx = new Effects(fxHost, { palette: ['#ff568b', '#873bff', '#f5c451', '#4ade80', '#60a5fa'] });
  setTimeout(() => fx.confetti(fx.w / 2, fx.h * 0.35, 160), 250);
  state.cleanup.push(() => fx.destroy());
}

/* ------------------------------------------------------------------ */
/* My cards                                                            */
/* ------------------------------------------------------------------ */
function viewMyCards() {
  const list = store.all();
  render(h('section', { class: 'container section narrow' },
    h('div', { class: 'section-head' }, h('h1', null, 'My cards'), h('p', { class: 'muted' }, 'Cards created on this device. Drafts can only be edited here.')),
    list.length ? h('div', { class: 'my-list' }, list.map((c) => {
      const tpl = getTemplate(c.template) || TEMPLATES[0];
      const published = c.status === 'published';
      const review = !published && c.review;
      return h('div', { class: 'my-item glass-card' },
        h('div', { class: 'my-emoji' }, tpl.emoji),
        h('div', { class: 'my-info' }, h('b', null, tpl.name), h('span', { class: 'tiny muted' }, `${c.receiver ? `For ${c.receiver} · ` : ''}${new Date(c.created || c.updated).toLocaleDateString()}`),
          h('span', { class: `tag ${published ? 'green' : 'gold'}` }, published ? 'Published' : review ? 'Payment in review' : 'Draft')),
        h('div', { class: 'my-actions' },
          published ? h('a', { class: 'btn btn-primary sm', href: `#/success/${c.id}` }, 'Share') : h('a', { class: 'btn btn-primary sm', href: `#/edit/${c.id}/details` }, 'Continue'),
          !published ? h('a', { class: 'btn btn-soft sm', href: `#/unlock/${c.id}` }, 'Unlock') : null));
    })) : h('div', { class: 'center glass-card pad-xl' }, h('div', { class: 'big-emoji' }, '🎁'), h('p', null, 'No cards yet.'), h('a', { class: 'btn btn-primary', href: '#/templates' }, 'Create your first card'))));
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
(async function boot() {
  try { state.config = await api.config(); } catch { /* offline — landing still works */ }
  window.addEventListener('hashchange', route);
  route();
})();
