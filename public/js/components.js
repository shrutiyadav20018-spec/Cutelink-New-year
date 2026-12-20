// Page components. Every template page is one of these types, rendered with a template-specific
// variant so the 60 pages look and behave differently. User text is always inserted as text nodes.
import { h, prefersReducedMotion } from './dom.js';
import { ScratchCard } from './scratch.js';

/* ------------------------------------------------------------------ */
/* Editable fields per page type (drives the editor form)              */
/* ------------------------------------------------------------------ */
const T = (key, label, max = 90) => ({ key, label, type: 'text', max });
const TA = (key, label, max = 600) => ({ key, label, type: 'textarea', max });
const L = (key, label, count, hint) => ({ key, label, type: 'list', count, hint });
const P = (max = 6) => ({ key: 'photos', label: 'Photos', type: 'photos', max });

export const FIELDS = {
  hero: [T('title', 'Title'), TA('subtitle', 'Subtitle', 200)],
  wishes: [T('heading', 'Heading'), L('items', 'Wishes', 5)],
  gallery: [T('heading', 'Heading'), TA('caption', 'Caption', 200), P(6)],
  letter: [T('heading', 'Heading'), TA('body', 'Your letter', 2500), T('signoff', 'Sign-off', 60)],
  scratch: [T('heading', 'Heading'), TA('intro', 'Intro line', 160), T('prize', 'Revealed headline', 60), TA('secret', 'Hidden message', 300)],
  giftbox: [T('heading', 'Heading'), TA('hint', 'Hint', 160), T('prize', 'Revealed headline', 60), TA('secret', 'Hidden surprise', 300)],
  finale: [T('title', 'Title'), TA('message', 'Closing message', 300)],
  countdown: [T('heading', 'Heading'), TA('message', 'Message', 200)],
  recap: [T('heading', 'Heading'), L('items', 'Stats (number|label)', 4, 'Format: 365|days of memories'), TA('outro', 'Closing line', 200)],
  checklist: [T('heading', 'Heading'), L('items', 'List items', 5), TA('result', 'Result shown when all are ticked', 160)],
  giftsack: [T('heading', 'Heading'), L('items', 'Gifts inside', 3)],
  starwish: [T('heading', 'Heading'), TA('intro', 'Intro', 160), L('items', 'Star wishes', 5)],
  hold: [T('heading', 'Heading'), T('hint', 'Hint', 80), TA('secret', 'Hidden message', 300)],
  toast: [T('heading', 'Heading'), T('intro', 'Hint', 100), TA('secret', 'Toast message', 300)],
  lanterns: [T('heading', 'Heading'), TA('intro', 'Intro', 160), L('items', 'Lantern wishes', 4)],
  timeline: [T('heading', 'Heading'), L('items', 'Moments (Month|memory)', 6, 'Format: March|Our first trip')],
  topmoments: [T('heading', 'Heading'), L('items', 'Top moments', 5)],
  reasons: [T('heading', 'Heading'), L('items', 'Reasons', 6)],
};

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */
const RM = () => prefersReducedMotion();
const d = (i, base = 0.08) => ({ '--d': `${(i * base).toFixed(2)}s` });

const heading = (text, cls = '') => h('h2', { class: `pg-title rv ${cls}` }, text);
const lead = (text, cls = '') => (text ? h('p', { class: `pg-lead rv ${cls}`, style: d(1) }, text) : null);

function paragraphs(text) {
  return String(text).split(/\n{2,}/).map((para, i) =>
    h('p', { class: 'letter-p', style: d(i + 2) }, ...para.split('\n').flatMap((line, j) => (j ? [h('br'), line] : [line]))));
}

function typewriter(el, text, ctx) {
  el.textContent = '';
  el.classList.add('typing');
  if (RM()) { el.textContent = text; el.classList.remove('typing'); return; }
  let i = 0, timer;
  const step = () => {
    i = Math.min(text.length, i + (text[i] === ' ' ? 2 : 1));
    el.textContent = text.slice(0, i);
    if (i < text.length) timer = setTimeout(step, 28);
    else el.classList.remove('typing');
  };
  const skip = () => { clearTimeout(timer); el.textContent = text; el.classList.remove('typing'); };
  el.addEventListener('click', skip, { once: true });
  ctx.onEnter(() => { timer = setTimeout(step, 400); });
}

function photoTiles(ctx, count, opts = {}) {
  const pics = ctx.photos();
  const emojis = ctx.tpl.placeholder || ['🎄', '❄️', '🎁', '⭐', '🔔', '✨'];
  if (pics.length) {
    return pics.slice(0, opts.max || 6).map((src, i) =>
      h('figure', { class: `ph rv-photo ${opts.cls || ''}`, style: d(i, 0.12) },
        h('img', { src, alt: `Memory ${i + 1}`, loading: 'lazy', decoding: 'async', draggable: 'false' })));
  }
  return Array.from({ length: count }, (_, i) =>
    h('figure', { class: `ph ph-empty rv-photo ${opts.cls || ''}`, style: d(i, 0.12) },
      h('span', { class: 'ph-emoji' }, emojis[i % emojis.length]),
      h('span', { class: 'ph-hint' }, ctx.mode === 'live' ? '' : 'Add photo')));
}

function burstAt(ctx, el, kind = 'sparkle') {
  if (!ctx.fx) return;
  const r = el.getBoundingClientRect();
  const root = ctx.fx.container.getBoundingClientRect();
  const x = r.left - root.left + r.width / 2, y = r.top - root.top + r.height / 2;
  if (kind === 'confetti') ctx.fx.confetti(x, y, 90);
  else if (kind === 'hearts') ctx.fx.hearts(x, y);
  else if (kind === 'fireworks') { ctx.fx.fireworks(x, y - 60); setTimeout(() => ctx.fx.launch(), 300); setTimeout(() => ctx.fx.launch(), 650); }
  else ctx.fx.sparkleBurst(x, y);
}

/* ------------------------------------------------------------------ */
/* HERO                                                                */
/* ------------------------------------------------------------------ */
const HERO_ART = {
  tree: () => h('div', { class: 'art-tree', 'aria-hidden': 'true' },
    h('div', { class: 'tree-star' }, '★'),
    h('div', { class: 'tree-tier t1' }), h('div', { class: 'tree-tier t2' }), h('div', { class: 'tree-tier t3' }),
    h('div', { class: 'tree-trunk' }),
    h('div', { class: 'tree-lights' }, [[98, 58], [118, 80], [84, 86], [70, 112], [106, 102], [140, 120], [92, 136], [126, 142], [44, 186], [80, 166], [116, 184], [152, 170], [172, 196], [62, 198]]
      .map(([x, y], i) => h('i', { style: { '--i': i, left: `${x}px`, top: `${y}px` } }))),
    h('div', { class: 'tree-gifts' }, h('span', null, '🎁'), h('span', null, '🎁'), h('span', null, '🎁'))),
  snowglobe: () => h('div', { class: 'art-globe', 'aria-hidden': 'true' },
    h('div', { class: 'globe-dome' },
      h('div', { class: 'globe-scene' }, '🏡'), h('div', { class: 'globe-tree' }, '🎄'),
      h('div', { class: 'globe-snow' }, Array.from({ length: 18 }, (_, i) => h('i', { style: { '--i': i } })))),
    h('div', { class: 'globe-base' })),
  santa: () => h('div', { class: 'art-santa', 'aria-hidden': 'true' },
    h('div', { class: 'santa-face' }, '🎅'), h('div', { class: 'santa-bubble' }, 'Ho Ho Ho!'),
    h('div', { class: 'santa-gifts' }, '🎁🎄🦌')),
  moon: () => h('div', { class: 'art-moon', 'aria-hidden': 'true' },
    h('div', { class: 'aurora' }, h('i'), h('i'), h('i')),
    h('div', { class: 'moon' }, h('i'), h('i'), h('i')),
    h('div', { class: 'pines', html: '<svg viewBox="0 0 400 80" preserveAspectRatio="none"><path d="M0 80 L20 40 L30 55 L45 20 L60 55 L70 35 L85 60 L100 25 L118 60 L130 42 L145 65 L165 15 L185 62 L200 38 L215 60 L232 22 L250 62 L262 44 L278 66 L295 28 L312 62 L325 46 L340 64 L358 18 L376 60 L388 40 L400 58 L400 80 Z"/></svg>' })),
  fireplace: () => h('div', { class: 'art-fire', 'aria-hidden': 'true' },
    h('div', { class: 'mantel' }, h('span', null, '🧦'), h('span', null, '🕯️'), h('span', null, '🧦')),
    h('div', { class: 'hearth' }, h('div', { class: 'flame f1' }), h('div', { class: 'flame f2' }), h('div', { class: 'flame f3' }), h('div', { class: 'logs' })),
    h('div', { class: 'mug' }, '☕')),
  clock: () => h('div', { class: 'art-clock', 'aria-hidden': 'true' },
    h('div', { class: 'disco' }, '🪩'),
    h('div', { class: 'clock-face' },
      Array.from({ length: 12 }, (_, i) => h('i', { class: 'tick', style: { '--r': `${i * 30}deg` } })),
      h('div', { class: 'hand hour' }), h('div', { class: 'hand minute' }), h('div', { class: 'pin' }))),
  launch: () => h('div', { class: 'art-launch', 'aria-hidden': 'true' }, h('div', { class: 'tap-ring' }), h('div', { class: 'tap-ring r2' }), h('span', null, '👆')),
  hearts: () => h('div', { class: 'art-heart', 'aria-hidden': 'true' },
    h('div', { class: 'svg-heart', html: '<svg viewBox="0 0 100 92"><defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ab8"/><stop offset="1" stop-color="#9b5de5"/></linearGradient></defs><path fill="url(#hg)" d="M50 92S0 60 0 27C0 11 12 0 27 0c10 0 18 6 23 14C55 6 63 0 73 0c15 0 27 11 27 27 0 33-50 65-50 65z"/></svg><span>365</span>' }), h('i', { class: 'orbit o1' }, '💗'), h('i', { class: 'orbit o2' }, '💜'), h('i', { class: 'orbit o3' }, '💕')),
  sunrise: () => h('div', { class: 'art-sun', 'aria-hidden': 'true' }, h('div', { class: 'rays' }), h('div', { class: 'sun' }), h('div', { class: 'horizon' }, h('i'), h('i'))),
};

function hero(page, ctx) {
  const art = (HERO_ART[page.variant] || HERO_ART.tree)();
  const el = h('div', { class: 'hero-wrap' },
    page.variant === 'tree' ? h('div', { class: 'fairy-lights', 'aria-hidden': 'true' }, Array.from({ length: 13 }, (_, i) => h('i', { style: { '--i': i } }))) : null,
    h('div', { class: 'hero-art rv' }, art),
    h('p', { class: 'hero-kicker rv', style: d(1) }, ctx.receiver ? `For ${ctx.receiver}` : 'A surprise for you'),
    h('h1', { class: 'hero-title rv glow', style: d(2) }, ctx.get('title')),
    lead(ctx.get('subtitle')));

  if (page.variant === 'santa') {
    const face = art.querySelector('.santa-face');
    face.addEventListener('click', () => { art.classList.remove('ho'); void art.offsetWidth; art.classList.add('ho'); burstAt(ctx, face); });
  }
  if (page.variant === 'launch') {
    ctx.section.classList.add('tap-launch');
    ctx.section.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,a')) return;
      const root = ctx.fx.container.getBoundingClientRect();
      ctx.fx.launch(e.clientX - root.left);
    });
    ctx.onEnter(() => { ctx.fx.launch(); setTimeout(() => ctx.fx.launch(), 500); });
  }
  if (page.variant === 'hearts') ctx.onEnter(() => setTimeout(() => burstAt(ctx, art, 'hearts'), 600));
  return el;
}

/* ------------------------------------------------------------------ */
/* WISHES                                                              */
/* ------------------------------------------------------------------ */
function wishes(page, ctx) {
  const items = ctx.list('items');
  if (page.variant === 'recipe') {
    return h('div', { class: 'recipe-card rv' },
      h('div', { class: 'recipe-head' }, h('span', { class: 'recipe-badge' }, '🍪'), heading(ctx.get('heading'))),
      h('p', { class: 'recipe-meta' }, `Serves: ${ctx.receiver || 'you'} · Prep: all year · Cook: with love`),
      h('ul', { class: 'recipe-list' }, items.map((t, i) => h('li', { class: 'rv', style: d(i + 1) }, h('span', { class: 'chk' }, '✓'), t))));
  }
  const colors = ['#e63946', '#d4a73c', '#2a9d5c', '#c1121f', '#ffd76a'];
  return h('div', { class: 'wishes-wrap' },
    heading(ctx.get('heading')),
    h('div', { class: 'ornament-grid' }, items.map((t, i) => {
      const orn = h('button', { type: 'button', class: 'ornament', style: { '--c': colors[i % colors.length] }, 'aria-label': `Ornament ${i + 1}` }, h('span', { class: 'cap' }), h('span', { class: 'ball' }, '✦'));
      orn.addEventListener('click', () => { orn.classList.remove('swing'); void orn.offsetWidth; orn.classList.add('swing'); burstAt(ctx, orn); });
      return h('div', { class: 'ornament-item rv', style: d(i + 1) }, h('i', { class: 'string' }), orn, h('p', { class: 'wish-text' }, t));
    })));
}

/* ------------------------------------------------------------------ */
/* GALLERY                                                             */
/* ------------------------------------------------------------------ */
function gallery(page, ctx) {
  const v = page.variant;
  const head = [heading(ctx.get('heading')), lead(ctx.get('caption'))];
  let body;
  switch (v) {
    case 'polaroid':
      body = h('div', { class: 'g-polaroid' }, photoTiles(ctx, 4).map((f, i) => { f.append(h('figcaption', null, `Memory #${i + 1}`)); return f; }));
      break;
    case 'frost': {
      const track = h('div', { class: 'g-frost-track' }, photoTiles(ctx, 4));
      const dots = h('div', { class: 'g-dots' }, Array.from(track.children, (_, i) => h('i', { class: i ? '' : 'on' })));
      track.addEventListener('scroll', () => {
        const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth * 0.8));
        Array.from(dots.children).forEach((dt, j) => dt.classList.toggle('on', j === i));
      }, { passive: true });
      body = h('div', { class: 'g-frost' }, track, dots);
      break;
    }
    case 'stack': {
      const stack = h('div', { class: 'g-stack', role: 'button', tabindex: '0', 'aria-label': 'Tap to see the next photo' }, photoTiles(ctx, 4).reverse());
      const shuffle = () => {
        const top = stack.lastElementChild;
        if (!top || stack.children.length < 2) return;
        top.classList.add('fly');
        setTimeout(() => { top.classList.remove('fly'); stack.prepend(top); }, 380);
      };
      stack.addEventListener('click', shuffle);
      stack.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); shuffle(); } });
      body = stack;
      break;
    }
    case 'constellation':
      body = h('div', { class: 'g-constellation' },
        h('div', { class: 'const-lines', html: '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="22,12 75,30 28,52 72,72 30,92"/></svg>' }),
        photoTiles(ctx, 5, { max: 5 }));
      break;
    case 'scrapbook':
      body = h('div', { class: 'g-scrap' }, photoTiles(ctx, 4).map((f) => { f.prepend(h('i', { class: 'tape' })); return f; }),
        h('span', { class: 'doodle d1' }, '♡'), h('span', { class: 'doodle d2' }, '✿'), h('span', { class: 'doodle d3' }, '☆'));
      break;
    case 'goldframe':
      body = h('div', { class: 'g-gold' }, photoTiles(ctx, 4));
      break;
    case 'photobooth':
      body = h('div', { class: 'g-booth' },
        h('div', { class: 'booth-strip' }, photoTiles(ctx, 4, { max: 4 }), h('div', { class: 'booth-label' }, `${ctx.year} ✦ photo booth`)),
        h('div', { class: 'booth-props', 'aria-hidden': 'true' }, '🥳🕶️🎩💋'));
      break;
    case 'filmstrip': {
      const tiles = photoTiles(ctx, 5);
      body = h('div', { class: 'g-film' }, h('div', { class: 'film-track' }, tiles, tiles.map((t) => { const c = t.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; })));
      break;
    }
    case 'heartcollage':
      body = h('div', { class: 'g-hearts' }, photoTiles(ctx, 5, { max: 5 }));
      break;
    case 'mosaic':
    default:
      body = h('div', { class: 'g-mosaic' }, photoTiles(ctx, 4));
  }
  return h('div', { class: `gallery-wrap gv-${v}` }, head, body);
}

/* ------------------------------------------------------------------ */
/* LETTER                                                              */
/* ------------------------------------------------------------------ */
function letter(page, ctx) {
  const v = page.variant;
  const body = ctx.get('body');
  const sign = h('p', { class: 'letter-sign' }, ctx.get('signoff'));

  if (v === 'envelope' || v === 'love') {
    const paper = h('div', { class: 'letter-paper' }, h('div', { class: 'letter-to', 'aria-hidden': 'true' }, v === 'love' ? '💌' : '✉️'), paragraphs(body), sign);
    const env = h('button', { type: 'button', class: 'envelope', 'aria-label': 'Open the envelope' },
      h('span', { class: 'env-back' }), h('span', { class: 'env-flap' }), h('span', { class: 'env-front' }),
      h('span', { class: 'env-seal' }, v === 'love' ? '💗' : '✉'));
    const open = () => {
      if (env.classList.contains('open')) return;
      env.classList.add('open');
      setTimeout(() => { wrap.classList.add('opened'); burstAt(ctx, env, v === 'love' ? 'hearts' : 'sparkle'); }, 650);
    };
    env.addEventListener('click', open);
    const wrap = h('div', { class: `letter-wrap lv-${v}` }, heading(ctx.get('heading')),
      h('p', { class: 'pg-lead rv tap-hint' }, 'Tap the envelope to open it 💌'), h('div', { class: 'env-stage rv' }, env), paper);
    return wrap;
  }

  const paper = h('div', { class: `letter-paper lp-${v} rv` });
  if (v === 'frost' || v === 'kraft' || v === 'night') {
    const tw = h('div', { class: 'letter-type' });
    paper.append(tw, sign);
    typewriter(tw, body, ctx);
  } else {
    paper.append(...paragraphs(body), sign);
  }
  if (v === 'scroll') return h('div', { class: 'letter-wrap lv-scroll' }, heading(ctx.get('heading')), h('div', { class: 'scroll' }, h('i', { class: 'roller top' }), paper, h('i', { class: 'roller bottom' })));
  if (v === 'notebook') paper.prepend(h('div', { class: 'spiral', 'aria-hidden': 'true' }, Array.from({ length: 10 }, () => h('i'))));
  if (v === 'kraft') paper.prepend(h('i', { class: 'twine', 'aria-hidden': 'true' }));
  return h('div', { class: `letter-wrap lv-${v}` }, heading(ctx.get('heading')), paper);
}

/* ------------------------------------------------------------------ */
/* SCRATCH                                                             */
/* ------------------------------------------------------------------ */
function scratchCard(ctx, texture, { fireworks = false, frame = '' } = {}) {
  const hidden = h('div', { class: 'scratch-hidden' },
    h('div', { class: 'scratch-prize' }, ctx.get('prize')),
    h('p', { class: 'scratch-secret' }, ctx.get('secret')));
  const wrap = h('div', { class: `scratch-wrap sx-${texture} ${frame}` }, hidden);
  const celebrate = h('p', { class: 'scratch-done', 'aria-live': 'polite' });
  let sc;
  const init = () => {
    if (sc) return;
    sc = new ScratchCard(wrap, {
      texture,
      label: texture === 'pink' ? 'Scratch gently' : 'Scratch here',
      onReveal: () => {
        celebrate.textContent = '✨ Revealed! ✨';
        if (fireworks) burstAt(ctx, wrap, 'fireworks');
        else if (texture === 'pink') burstAt(ctx, wrap, 'hearts');
        else burstAt(ctx, wrap, 'confetti');
      },
    });
  };
  // Create once it is laid out (it needs real dimensions).
  requestAnimationFrame(() => requestAnimationFrame(init));
  return h('div', { class: 'scratch-zone' }, wrap, celebrate);
}

function scratch(page, ctx) {
  const v = page.variant;
  return h('div', { class: `scratch-page sv-${v}` },
    v === 'lucky' ? h('div', { class: 'ticket-badge rv' }, '★ LUCKY ★') : null,
    v === 'fortune' ? h('div', { class: 'ticket-badge rv' }, `✦ ${ctx.year} ✦`) : null,
    heading(ctx.get('heading')),
    lead(ctx.get('intro')),
    h('div', { class: 'rv', style: d(2) }, scratchCard(ctx, page.texture, { fireworks: page.fireworks, frame: `frame-${v}` })));
}

/* ------------------------------------------------------------------ */
/* GIFT BOX (3D open + inner scratch)                                  */
/* ------------------------------------------------------------------ */
function giftbox(page, ctx) {
  const box = h('button', { type: 'button', class: 'gift3d', 'aria-label': 'Open the gift' },
    h('span', { class: 'gift-shadow' }),
    h('span', { class: 'gift-body' }, h('i', { class: 'rib-v' })),
    h('span', { class: 'gift-lid' }, h('i', { class: 'rib-v' }), h('span', { class: 'bow' }, h('i'), h('i'))),
    h('span', { class: 'gift-glow' }));
  const inner = h('div', { class: 'gift-inner' }, scratchCard(ctx, page.texture || 'gold'));
  const wrap = h('div', { class: 'giftbox-wrap' }, heading(ctx.get('heading')), lead(ctx.get('hint')), h('div', { class: 'gift-stage rv' }, box), inner);
  box.addEventListener('click', () => {
    if (box.classList.contains('open')) return;
    box.classList.add('open');
    burstAt(ctx, box, 'confetti');
    setTimeout(() => { wrap.classList.add('opened'); window.dispatchEvent(new Event('resize')); }, 700);
  });
  return wrap;
}

/* ------------------------------------------------------------------ */
/* COUNTDOWN                                                           */
/* ------------------------------------------------------------------ */
function countdown(page, ctx) {
  const target = new Date(ctx.year, 0, 1, 0, 0, 0);
  const units = ['Days', 'Hours', 'Minutes', 'Seconds'].map((u) => ({ u, el: h('span', { class: 'cd-num' }, '00') }));
  const done = h('div', { class: 'cd-done' }, `It's ${ctx.year}! 🎆`);
  const wrap = h('div', { class: 'countdown-wrap' },
    h('div', { class: 'cd-year rv' }, String(ctx.year)),
    heading(ctx.get('heading')),
    h('div', { class: 'cd-grid rv', style: d(2), role: 'timer', 'aria-live': 'off' }, units.map(({ u, el }) => h('div', { class: 'cd-box' }, el, h('span', { class: 'cd-label' }, u)))),
    done,
    lead(ctx.get('message')));
  let fired = false;
  const tick = () => {
    const ms = target - Date.now();
    if (ms <= 0) {
      wrap.classList.add('is-done');
      if (!fired && ctx.isVisible()) { fired = true; ctx.fx.autoFireworks(true); setTimeout(() => ctx.fx.autoFireworks(false), 6000); }
      return;
    }
    const s = Math.floor(ms / 1000);
    const vals = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
    units.forEach(({ el }, i) => { const t = String(vals[i]).padStart(2, '0'); if (el.textContent !== t) { el.textContent = t; el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); } });
  };
  tick();
  ctx.interval(tick, 1000);
  return wrap;
}

/* ------------------------------------------------------------------ */
/* RECAP (animated counters)                                           */
/* ------------------------------------------------------------------ */
function recap(page, ctx) {
  const items = ctx.list('items').map((s) => { const [v, ...rest] = s.split('|'); return { v: v.trim(), l: rest.join('|').trim() }; });
  const nums = [];
  const grid = h('div', { class: 'recap-grid' }, items.map((it, i) => {
    const n = h('span', { class: 'recap-num' }, it.v);
    const num = parseInt(it.v.replace(/[^0-9]/g, ''), 10);
    if (!isNaN(num) && /^\d[\d,]*\+?$/.test(it.v)) nums.push({ n, num, suffix: it.v.endsWith('+') ? '+' : '' });
    return h('div', { class: 'recap-card rv', style: d(i + 1) }, n, h('span', { class: 'recap-label' }, it.l));
  }));
  ctx.onEnter(() => {
    if (RM()) return;
    nums.forEach(({ n, num, suffix }) => {
      const start = performance.now(), dur = 1400;
      const step = (t) => { const p = Math.min(1, (t - start) / dur); n.textContent = Math.round(num * (1 - Math.pow(1 - p, 3))).toLocaleString() + suffix; if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  });
  return h('div', { class: 'recap-wrap' }, heading(ctx.get('heading')), grid, lead(ctx.get('outro'), 'recap-outro'));
}

/* ------------------------------------------------------------------ */
/* CHECKLIST                                                           */
/* ------------------------------------------------------------------ */
function checklist(page, ctx) {
  const items = ctx.list('items');
  const result = h('div', { class: 'check-result', 'aria-live': 'polite' }, h('span', { class: 'stamp' }, page.variant === 'nice' ? 'NICE ✓' : 'DONE ✓'), h('p', null, ctx.get('result')));
  const list = h('ul', { class: 'check-list' }, items.map((t, i) => {
    const btn = h('button', { type: 'button', class: 'check-item', 'aria-pressed': 'false' }, h('span', { class: 'box' }), h('span', { class: 'txt' }, t));
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      if (on) burstAt(ctx, btn.querySelector('.box'));
      const all = list.querySelectorAll('[aria-pressed="true"]').length === items.length;
      if (all && !wrap.classList.contains('complete')) { wrap.classList.add('complete'); burstAt(ctx, result, 'confetti'); }
    });
    return h('li', { class: 'rv', style: d(i + 1) }, btn);
  }));
  const wrap = h('div', { class: `checklist-wrap cv-${page.variant}` },
    heading(ctx.get('heading')), h('p', { class: 'pg-lead rv' }, 'Tap each line to tick it off ✔'),
    h('div', { class: 'check-paper rv' }, list), result);
  return wrap;
}

/* ------------------------------------------------------------------ */
/* GIFT SACK                                                           */
/* ------------------------------------------------------------------ */
function giftsack(page, ctx) {
  const items = ctx.list('items');
  const cols = [['#e11d48', '#facc15'], ['#16a34a', '#ffffff'], ['#2563eb', '#f472b6']];
  return h('div', { class: 'sack-wrap' },
    heading(ctx.get('heading')),
    h('p', { class: 'pg-lead rv' }, 'Tap each present to unwrap it'),
    h('div', { class: 'sack rv', 'aria-hidden': 'true' }, '🎅'),
    h('div', { class: 'sack-gifts' }, items.map((t, i) => {
      const g = h('button', { type: 'button', class: 'mini-gift', style: { '--g': cols[i % 3][0], '--r': cols[i % 3][1] }, 'aria-label': `Open present ${i + 1}` }, h('span', { class: 'mg-lid' }), h('span', { class: 'mg-box' }));
      const note = h('div', { class: 'mg-note' }, t);
      const cell = h('div', { class: 'mg-cell rv', style: d(i + 2) }, g, note);
      g.addEventListener('click', () => { if (cell.classList.contains('open')) return; cell.classList.add('open'); burstAt(ctx, g, 'confetti'); });
      return cell;
    })));
}

/* ------------------------------------------------------------------ */
/* STAR WISH                                                           */
/* ------------------------------------------------------------------ */
function starwish(page, ctx) {
  const items = ctx.list('items');
  const pos = [[18, 22], [72, 14], [46, 46], [16, 72], [78, 64]];
  const out = h('ol', { class: 'star-wishes', 'aria-live': 'polite' });
  let count = 0;
  const sky = h('div', { class: 'star-sky rv' }, items.map((t, i) => {
    const s = h('button', { type: 'button', class: 'wish-star', style: { left: `${pos[i % 5][0]}%`, top: `${pos[i % 5][1]}%`, '--i': i }, 'aria-label': `Star ${i + 1}` }, '★');
    s.addEventListener('click', () => {
      if (s.classList.contains('lit')) return;
      s.classList.add('lit'); burstAt(ctx, s);
      out.append(h('li', { class: 'wish-pop' }, t));
      if (++count === items.length) { sky.classList.add('all'); ctx.fx.launch?.(); }
    });
    return s;
  }), h('i', { class: 'shoot' }));
  return h('div', { class: 'starwish-wrap' }, heading(ctx.get('heading')), lead(ctx.get('intro')), sky, out);
}

/* ------------------------------------------------------------------ */
/* PRESS & HOLD                                                        */
/* ------------------------------------------------------------------ */
function hold(page, ctx) {
  const msg = h('div', { class: 'hold-msg', 'aria-live': 'polite' }, ctx.get('secret'));
  const mug = h('button', { type: 'button', class: 'hold-mug', 'aria-label': 'Press and hold to warm the cocoa' },
    h('span', { class: 'steam' }, h('i'), h('i'), h('i')),
    h('span', { class: 'cup' }, h('span', { class: 'cocoa' }), h('span', { class: 'heart-latte' }, '♥')),
    h('span', { class: 'handle' }));
  const ring = h('div', { class: 'hold-ring' }, h('span', null, ctx.get('hint')));
  const wrap = h('div', { class: 'hold-wrap' }, heading(ctx.get('heading')), h('div', { class: 'hold-stage rv' }, mug), ring, msg);
  let p = 0, raf, holding = false, done = false, last;
  const loop = (t) => {
    const dt = last ? (t - last) / 1000 : 0; last = t;
    p = Math.max(0, Math.min(1, p + (holding ? dt / 1.6 : -dt / 1.2)));
    wrap.style.setProperty('--fill', p.toFixed(3));
    if (p >= 1 && !done) { done = true; wrap.classList.add('warm'); burstAt(ctx, mug, 'hearts'); }
    if ((holding || p > 0) && !done) raf = requestAnimationFrame(loop); else last = 0;
  };
  const start = (e) => { if (done) return; e.preventDefault(); holding = true; cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(loop); };
  const end = () => { holding = false; };
  mug.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => mug.addEventListener(ev, end));
  mug.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
  mug.addEventListener('keyup', end);
  mug.addEventListener('contextmenu', (e) => e.preventDefault());
  return wrap;
}

/* ------------------------------------------------------------------ */
/* TOAST (clink glasses)                                               */
/* ------------------------------------------------------------------ */
function toast(page, ctx) {
  const glass = (side) => h('span', { class: `glass ${side}` }, h('span', { class: 'bowl' }, h('i'), h('i'), h('i')), h('span', { class: 'stem' }), h('span', { class: 'foot' }));
  const btn = h('button', { type: 'button', class: 'toast-glasses', 'aria-label': 'Clink the glasses' }, glass('left'), glass('right'), h('span', { class: 'clink' }, '✦'));
  const msg = h('div', { class: 'toast-msg', 'aria-live': 'polite' }, ctx.get('secret'));
  const wrap = h('div', { class: 'toast-wrap-pg' }, heading(ctx.get('heading')), lead(ctx.get('intro')), h('div', { class: 'rv' }, btn), msg);
  btn.addEventListener('click', () => {
    btn.classList.remove('clinked'); void btn.offsetWidth; btn.classList.add('clinked');
    setTimeout(() => { wrap.classList.add('cheered'); burstAt(ctx, btn, 'confetti'); }, 450);
  });
  return wrap;
}

/* ------------------------------------------------------------------ */
/* LANTERNS                                                            */
/* ------------------------------------------------------------------ */
function lanterns(page, ctx) {
  const items = ctx.list('items');
  const out = h('ul', { class: 'lantern-wishes', 'aria-live': 'polite' });
  return h('div', { class: 'lantern-wrap' }, heading(ctx.get('heading')), lead(ctx.get('intro')),
    h('div', { class: 'lantern-row rv' }, items.map((t, i) => {
      const l = h('button', { type: 'button', class: 'lantern', style: { '--i': i }, 'aria-label': `Release lantern ${i + 1}` }, h('span', { class: 'l-top' }), h('span', { class: 'l-body' }, h('i')), h('span', { class: 'l-bot' }));
      l.addEventListener('click', () => {
        if (l.classList.contains('fly')) return;
        l.classList.add('fly'); burstAt(ctx, l);
        out.append(h('li', { class: 'wish-pop' }, h('span', null, '🏮'), ` ${t}`));
      });
      return l;
    })), out);
}

/* ------------------------------------------------------------------ */
/* TIMELINE                                                            */
/* ------------------------------------------------------------------ */
function timeline(page, ctx) {
  const items = ctx.list('items').map((s) => { const [m, ...r] = s.split('|'); return r.length ? { m: m.trim(), t: r.join('|').trim() } : { m: '♥', t: s }; });
  return h('div', { class: 'timeline-wrap' }, heading(ctx.get('heading')),
    h('ol', { class: 'timeline' }, items.map((it, i) =>
      h('li', { class: `tl-item rv ${i % 2 ? 'r' : 'l'}`, style: d(i + 1, 0.12) }, h('span', { class: 'tl-dot' }, '♥'), h('div', { class: 'tl-card' }, h('b', null, it.m), h('p', null, it.t))))));
}

/* ------------------------------------------------------------------ */
/* TOP MOMENTS                                                         */
/* ------------------------------------------------------------------ */
function topmoments(page, ctx) {
  const medals = ['🥇', '🥈', '🥉', '🏅', '🏅'];
  return h('div', { class: 'top-wrap' }, heading(ctx.get('heading')),
    h('ol', { class: 'top-list' }, ctx.list('items').map((t, i) =>
      h('li', { class: 'top-item rv', style: d(i + 1, 0.12) }, h('span', { class: 'top-rank' }, `#${i + 1}`), h('span', { class: 'top-text' }, t), h('span', { class: 'top-medal' }, medals[i] || '🏅')))));
}

/* ------------------------------------------------------------------ */
/* REASONS (flip snowflakes)                                           */
/* ------------------------------------------------------------------ */
function reasons(page, ctx) {
  return h('div', { class: 'reasons-wrap' }, heading(ctx.get('heading')), h('p', { class: 'pg-lead rv' }, 'Tap each snowflake ❄'),
    h('div', { class: 'flip-grid' }, ctx.list('items').map((t, i) => {
      const card = h('button', { type: 'button', class: 'flip rv', style: d(i + 1), 'aria-label': `Reveal reason ${i + 1}` },
        h('span', { class: 'flip-inner' }, h('span', { class: 'flip-front' }, '❄'), h('span', { class: 'flip-back' }, t)));
      card.addEventListener('click', () => { card.classList.toggle('flipped'); if (card.classList.contains('flipped')) burstAt(ctx, card); });
      return card;
    })));
}

/* ------------------------------------------------------------------ */
/* FINALE                                                              */
/* ------------------------------------------------------------------ */
function finale(page, ctx) {
  const v = page.variant;
  const title = h('h1', { class: 'finale-title rv glow' }, ctx.get('title'));
  const msg = h('p', { class: 'pg-lead rv', style: d(2) }, ctx.get('message'));
  const from = ctx.sender ? h('p', { class: 'finale-from rv', style: d(3) }, `With love, ${ctx.sender}`) : null;
  const art = h('div', { class: `finale-art fa-${v}`, 'aria-hidden': 'true' });
  const actions = h('div', { class: 'finale-actions rv', style: d(4) });
  const celebrate = () => {
    switch (v) {
      case 'gold': ctx.fx.autoFireworks(true); setTimeout(() => ctx.fx.autoFireworks(false), 5000); break;
      case 'fireworks': ctx.fx.autoFireworks(true); setTimeout(() => ctx.fx.autoFireworks(false), 8000); break;
      case 'hearts': burstAt(ctx, title, 'hearts'); break;
      case 'snowglobe': art.classList.remove('shake'); void art.offsetWidth; art.classList.add('shake'); burstAt(ctx, art); break;
      default: ctx.fx.confetti(undefined, undefined, 140);
    }
  };

  if (v === 'snowglobe') art.append(HERO_ART.snowglobe());
  if (v === 'sleigh') art.append(h('div', { class: 'sleigh' }, '🦌🦌🛷'), h('div', { class: 'moon-sm' }));
  if (v === 'shooting') art.append(...Array.from({ length: 4 }, (_, i) => h('i', { class: 'shooting-star', style: { '--i': i } })));
  if (v === 'drop') art.append(h('div', { class: 'pole' }), h('div', { class: 'ball' }, '🪩'));
  if (v === 'sunrise') art.append(HERO_ART.sunrise());
  if (v === 'hearts') art.append(h('div', { class: 'big-heart beat' }, '♥'));
  if (v === 'gold') art.append(h('div', { class: 'gold-year' }, String(ctx.year)));
  if (v === 'confetti') art.append(h('div', { class: 'wreath' }, '🎄'));
  if (v === 'fireworks') ctx.section.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,a')) return;
    const root = ctx.fx.container.getBoundingClientRect();
    ctx.fx.launch(e.clientX - root.left);
  });

  if (v === 'candle') {
    art.append(h('div', { class: 'candle' }, h('span', { class: 'flame-c' }), h('span', { class: 'wick' }), h('span', { class: 'wax' })));
    const blow = h('button', { type: 'button', class: 'btn-fest' }, 'Make a wish & blow 🕯️');
    blow.addEventListener('click', () => {
      art.classList.add('out');
      setTimeout(() => { art.classList.remove('out'); ctx.fx.confetti(undefined, undefined, 90); }, 1600);
    });
    actions.append(blow);
  } else {
    const label = { snowglobe: 'Shake the snow globe ❄️', fireworks: 'More fireworks 🎆', gold: 'Celebrate 🥂', hearts: 'Send love 💜', drop: 'Drop the ball 🎊' }[v] || 'Celebrate again 🎉';
    const btn = h('button', { type: 'button', class: 'btn-fest' }, label);
    btn.addEventListener('click', () => { if (v === 'drop') { art.classList.remove('dropped'); void art.offsetWidth; art.classList.add('dropped'); } celebrate(); });
    actions.append(btn);
  }

  ctx.onEnter(() => {
    if (v === 'drop') art.classList.add('dropped');
    setTimeout(celebrate, v === 'drop' ? 1600 : 500);
  });
  return h('div', { class: 'finale-wrap' }, art, title, msg, from, actions);
}

export const COMPONENTS = { hero, wishes, gallery, letter, scratch, giftbox, countdown, recap, checklist, giftsack, starwish, hold, toast, lanterns, timeline, topmoments, reasons, finale };
