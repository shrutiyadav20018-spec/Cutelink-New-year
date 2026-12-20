// Mounts a card (all six pages, or a single page for the editor's live preview).
import { h, fill, nextNewYear, prefersReducedMotion } from './dom.js';
import { getTemplate } from './templates.js';
import { COMPONENTS } from './components.js';
import { Effects } from './effects.js';
import { music } from './music.js';

export function mountCard(root, data, opts = {}) {
  const tpl = getTemplate(data.template_id);
  if (!tpl) throw new Error('Unknown template');
  const mode = opts.mode || 'live';
  const content = data.content || {};
  const names = { receiver: (data.receiver_name || '').trim(), sender: (data.sender_name || '').trim(), year: opts.year || nextNewYear() };
  const intervals = [];
  const cleanups = [];

  root.innerHTML = '';
  root.className = `card-root tpl-${tpl.id} mode-${mode}`;
  root.style.setProperty('--f-display', tpl.fonts.display);
  root.style.setProperty('--f-body', tpl.fonts.body);
  root.style.setProperty('--f-accent', tpl.fonts.accent);

  root.append(h('div', { class: 'card-bg', 'aria-hidden': 'true' }, h('i', { class: 'bg1' }), h('i', { class: 'bg2' }), h('i', { class: 'bg3' })));
  const fx = new Effects(root, { palette: tpl.fx });
  if (opts.ambient !== false) fx.setModes(tpl.effects);

  const scroller = h('div', { class: 'card-scroller', tabindex: '-1' });
  root.append(scroller);

  const indices = mode === 'single' ? [opts.page ?? 0] : tpl.pages.map((_, i) => i);
  const sections = [];

  indices.forEach((pi, order) => {
    const page = tpl.pages[pi];
    const n = pi + 1;
    const section = h('section', { class: `card-page pt-${page.type} pv-${page.variant}`, 'data-page': n, 'aria-label': `Page ${n}: ${fill(page.name, names)}` });
    const enterFns = [];
    const ctx = {
      tpl, page, mode, section, fx,
      receiver: names.receiver, sender: names.sender, year: names.year,
      get(key) {
        const v = content[`p${n}.${key}`];
        return fill(typeof v === 'string' && v.trim() ? v : page.defaults[key] ?? '', names);
      },
      list(key) {
        const v = content[`p${n}.${key}`];
        const arr = Array.isArray(v) && v.some((x) => String(x).trim()) ? v.filter((x) => String(x).trim()) : page.defaults[key] || [];
        return arr.map((x) => fill(x, names));
      },
      photos() {
        const ids = content[`p${n}.photos`];
        return Array.isArray(ids) ? ids.map((id) => data.photoUrl?.(id)).filter(Boolean) : [];
      },
      onEnter(fn) { enterFns.push(fn); },
      interval(fn, ms) { intervals.push(setInterval(fn, ms)); },
      isVisible: () => section.classList.contains('in-view'),
    };
    const comp = COMPONENTS[page.type];
    const inner = h('div', { class: 'page-inner' }, comp(page, ctx));
    section.append(inner);
    section._enter = () => { if (section._entered) return; section._entered = true; enterFns.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); };

    if (mode !== 'single') {
      const isLast = order === indices.length - 1;
      const nextName = isLast ? '' : fill(tpl.pages[indices[order + 1]].name, names);
      const btn = h('button', { type: 'button', class: 'next-btn' },
        isLast ? h('span', null, '↺ Replay from the start') : [h('span', { class: 'next-label' }, order === 0 ? 'Begin' : 'Next'), h('span', { class: 'next-name' }, nextName), h('span', { class: 'next-arrow', 'aria-hidden': 'true' }, '↓')]);
      btn.addEventListener('click', () => goTo(isLast ? 0 : order + 1));
      section.append(h('div', { class: 'next-wrap' }, btn));
      if (isLast && opts.footer) section.append(opts.footer);
    }
    scroller.append(section);
    sections.push(section);
  });

  function goTo(i) {
    const s = sections[i];
    if (!s) return;
    scroller.scrollTo({ top: s.offsetTop, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  // Progress dots
  let dots = null;
  if (mode !== 'single') {
    dots = h('nav', { class: 'card-dots', 'aria-label': 'Card pages' }, sections.map((s, i) => {
      const b = h('button', { type: 'button', 'aria-label': `Go to page ${i + 1}: ${fill(tpl.pages[i].name, names)}` });
      b.addEventListener('click', () => goTo(i));
      return b;
    }));
    root.append(dots);
  }

  // Music control
  if (mode !== 'single' && data.music && data.music !== 'none') {
    const mbtn = h('button', { type: 'button', class: 'music-btn', 'aria-label': 'Play music' }, h('span', { class: 'm-icon' }, '♪'), h('span', { class: 'm-bars' }, h('i'), h('i'), h('i')));
    const sync = (on) => { mbtn.classList.toggle('on', on); mbtn.setAttribute('aria-label', on ? 'Pause music' : 'Play music'); };
    mbtn.addEventListener('click', () => music.toggle(data.music));
    cleanups.push(music.onChange(sync));
    sync(music.playing);
    root.append(mbtn);
  }

  // Page visibility → trigger entrance animations and per-page effects
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('in-view');
        e.target._enter();
        const i = sections.indexOf(e.target);
        if (dots) Array.from(dots.children).forEach((b, j) => b.classList.toggle('on', j === i));
      }
    }
  }, { root: scroller, threshold: mode === 'single' ? 0.05 : 0.35 });
  sections.forEach((s) => io.observe(s));

  // Opening screen
  if (opts.opening) {
    const cover = h('div', { class: 'card-cover' },
      h('div', { class: 'cover-inner' },
        h('div', { class: 'cover-emoji' }, tpl.emoji),
        h('p', { class: 'cover-kicker' }, names.sender ? `${names.sender} sent you a surprise` : 'You have a surprise'),
        h('h1', { class: 'cover-title' }, names.receiver ? `For ${names.receiver}` : 'For You'),
        h('button', { type: 'button', class: 'btn-fest cover-open' }, 'Open your surprise ✨'),
        h('p', { class: 'cover-note' }, data.music && data.music !== 'none' ? '🔊 Turn your sound on' : '')));
    cover.querySelector('.cover-open').addEventListener('click', () => {
      if (data.music && data.music !== 'none') music.play(data.music);
      cover.classList.add('opening');
      fx.sparkleBurst(fx.w / 2, fx.h / 2, 40);
      setTimeout(() => cover.remove(), 900);
      scroller.focus({ preventScroll: true });
    });
    root.append(cover);
  }

  return {
    root, fx, sections, goTo,
    destroy() {
      io.disconnect();
      intervals.forEach(clearInterval);
      cleanups.forEach((f) => f());
      fx.destroy();
      root.innerHTML = '';
    },
  };
}
