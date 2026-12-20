// Lightweight canvas particle engine: ambient modes (snow, stars, hearts…) + one-shot bursts
// (confetti, fireworks, hearts, sparkles). One canvas per card, paused when hidden.
import { prefersReducedMotion } from './dom.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

export class Effects {
  constructor(container, { palette = ['#ffffff'], fixed = false } = {}) {
    this.container = container;
    this.palette = palette;
    this.reduced = prefersReducedMotion();
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'fx-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.position = fixed ? 'fixed' : 'absolute';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.ambient = [];
    this.particles = [];
    this.rockets = [];
    this.modes = [];
    this.running = false;
    this.autoFireworkAt = 0;
    this.resize = this.resize.bind(this);
    this.tick = this.tick.bind(this);
    this.onVis = () => (document.hidden ? this.stop() : this.start());
    this.ro = new ResizeObserver(this.resize);
    this.ro.observe(container);
    document.addEventListener('visibilitychange', this.onVis);
    this.resize();
  }

  resize() {
    const r = this.container.getBoundingClientRect();
    const fixed = this.canvas.style.position === 'fixed';
    this.w = Math.max(1, fixed ? window.innerWidth : r.width);
    this.h = Math.max(1, fixed ? window.innerHeight : r.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.w * this.dpr;
    this.canvas.height = this.h * this.dpr;
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.modes.length) this.seed();
    if (this.reduced) this.drawStatic();
  }

  setPalette(p) { this.palette = p; }

  setModes(modes) {
    this.modes = modes || [];
    this.seed();
    if (this.reduced) this.drawStatic();
    else this.start();
  }

  seed() {
    const area = (this.w * this.h) / (390 * 800); // relative to a phone screen
    const make = (n, fn) => Array.from({ length: Math.round(n * Math.min(2.2, Math.max(0.5, area))) }, fn);
    this.ambient = [];
    for (const m of this.modes) {
      if (m === 'snow' || m === 'heavysnow') {
        this.ambient.push(...make(m === 'snow' ? 70 : 140, () => ({
          k: 'snow', x: rand(0, this.w), y: rand(0, this.h), r: rand(0.8, m === 'snow' ? 3 : 3.8),
          vy: rand(0.3, 1.1), vx: rand(-0.3, 0.3), ph: rand(0, TAU), a: rand(0.5, 0.95),
        })));
      } else if (m === 'stars') {
        this.ambient.push(...make(90, () => ({ k: 'star', x: rand(0, this.w), y: rand(0, this.h), r: rand(0.4, 1.8), ph: rand(0, TAU), sp: rand(0.01, 0.04) })));
      } else if (m === 'hearts') {
        this.ambient.push(...make(22, () => ({ k: 'heart', x: rand(0, this.w), y: rand(0, this.h), s: rand(8, 20), vy: rand(0.3, 0.8), ph: rand(0, TAU), c: pick(this.palette), a: rand(0.25, 0.6) })));
      } else if (m === 'sparkles') {
        this.ambient.push(...make(40, () => ({ k: 'spark', x: rand(0, this.w), y: rand(0, this.h), r: rand(2, 6), vy: rand(-0.25, -0.05), ph: rand(0, TAU), sp: rand(0.02, 0.06), c: pick(this.palette) })));
      } else if (m === 'bokeh') {
        this.ambient.push(...make(16, () => ({ k: 'bokeh', x: rand(0, this.w), y: rand(0, this.h), r: rand(18, 60), vy: rand(-0.15, -0.04), ph: rand(0, TAU), c: pick(this.palette) })));
      } else if (m === 'decorations') {
        this.ambient.push(...make(14, () => ({ k: 'emoji', x: rand(0, this.w), y: rand(0, this.h), s: rand(16, 28), vy: rand(0.25, 0.7), rot: rand(0, TAU), vr: rand(-0.01, 0.01), e: pick(['🎄', '🎁', '⭐', '🔔', '🍬', '❄️', '🧦']) })));
      } else if (m === 'confetti') {
        this.ambient.push(...make(36, () => this.confettiPiece(rand(0, this.w), rand(-this.h, this.h), true)));
      }
    }
  }

  confettiPiece(x, y, ambient = false) {
    return {
      k: 'confetti', x, y, w: rand(5, 10), hgt: rand(8, 14), c: pick(this.palette), rot: rand(0, TAU), vr: rand(-0.15, 0.15),
      vx: ambient ? rand(-0.4, 0.4) : rand(-7, 7), vy: ambient ? rand(0.6, 1.6) : rand(-13, -4), g: ambient ? 0 : 0.28,
      life: ambient ? Infinity : rand(110, 170), ambient,
    };
  }

  /* ---------- bursts ---------- */
  confetti(x = this.w / 2, y = this.h * 0.6, n = 120) {
    if (this.reduced) n = 18;
    for (let i = 0; i < n; i++) this.particles.push(this.confettiPiece(x, y));
    this.start();
  }

  fireworks(x, y, colors) {
    x = x ?? rand(this.w * 0.2, this.w * 0.8);
    y = y ?? rand(this.h * 0.15, this.h * 0.45);
    const n = this.reduced ? 24 : 70;
    const c1 = colors ? pick(colors) : pick(this.palette);
    const c2 = colors ? pick(colors) : pick(this.palette);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + rand(-0.05, 0.05);
      const sp = rand(2.2, 5.2);
      this.particles.push({ k: 'ember', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, c: i % 2 ? c1 : c2, life: rand(55, 85), max: 85, r: rand(1.2, 2.4) });
    }
    this.start();
  }

  launch(x, colors) {
    if (this.reduced) return this.fireworks(x, undefined, colors);
    x = x ?? rand(this.w * 0.15, this.w * 0.85);
    this.rockets.push({ x, y: this.h, vy: -rand(9, 12.5), ty: rand(this.h * 0.12, this.h * 0.42), colors });
    this.start();
  }

  hearts(x = this.w / 2, y = this.h / 2, n = 26) {
    if (this.reduced) n = 8;
    for (let i = 0; i < n; i++) {
      const ang = rand(0, TAU), sp = rand(1.5, 5);
      this.particles.push({ k: 'bheart', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2, s: rand(10, 22), c: pick(this.palette), life: rand(70, 110), max: 110 });
    }
    this.start();
  }

  sparkleBurst(x = this.w / 2, y = this.h / 2, n = 30) {
    if (this.reduced) n = 10;
    for (let i = 0; i < n; i++) {
      const ang = rand(0, TAU), sp = rand(0.8, 4);
      this.particles.push({ k: 'bspark', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: rand(3, 8), c: pick(this.palette), life: rand(40, 80), max: 80 });
    }
    this.start();
  }

  autoFireworks(on) { this.autoFw = on; if (on) this.start(); }

  /* ---------- loop ---------- */
  start() {
    if (this.running || document.hidden || this.destroyed) return;
    this.running = true;
    this.t = 0;
    requestAnimationFrame(this.tick);
  }

  stop() { this.running = false; }

  drawStatic() {
    // Reduced motion: draw ambient particles once, no animation.
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    for (const p of this.ambient) this.drawAmbient(p, 0);
  }

  drawAmbient(p, t) {
    const ctx = this.ctx;
    switch (p.k) {
      case 'snow':
        ctx.globalAlpha = p.a; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); break;
      case 'star': {
        const a = 0.35 + 0.65 * Math.abs(Math.sin(p.ph + t * p.sp));
        ctx.globalAlpha = a; ctx.fillStyle = '#fff';
        if (p.r > 1.4) sparkle(ctx, p.x, p.y, p.r * 2.2); else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
        break;
      }
      case 'heart':
        ctx.globalAlpha = p.a; ctx.fillStyle = p.c; heartPath(ctx, p.x, p.y, p.s); break;
      case 'spark':
        ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(p.ph + t * p.sp)); ctx.fillStyle = p.c; sparkle(ctx, p.x, p.y, p.r); break;
      case 'bokeh': {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, p.c); g.addColorStop(1, 'transparent');
        ctx.globalAlpha = 0.22 + 0.12 * Math.sin(p.ph + t * 0.02); ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); break;
      }
      case 'emoji':
        ctx.globalAlpha = 0.85; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.font = `${p.s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.textAlign = 'center'; ctx.fillText(p.e, 0, 0); ctx.restore(); break;
      case 'confetti':
        ctx.globalAlpha = 0.9; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.hgt / 2, p.w, p.hgt * Math.abs(Math.cos(p.rot * 2)) + 1); ctx.restore(); break;
    }
  }

  tick() {
    if (!this.running) return;
    const ctx = this.ctx;
    const t = ++this.t;
    ctx.clearRect(0, 0, this.w, this.h);

    if (!this.reduced) {
      for (const p of this.ambient) {
        if (p.k === 'snow') { p.y += p.vy; p.x += p.vx + Math.sin(p.ph + t * 0.01) * 0.3; if (p.y > this.h + 5) { p.y = -5; p.x = rand(0, this.w); } }
        else if (p.k === 'heart') { p.y -= p.vy; p.x += Math.sin(p.ph + t * 0.02) * 0.4; if (p.y < -25) { p.y = this.h + 10; p.x = rand(0, this.w); } }
        else if (p.k === 'spark' || p.k === 'bokeh') { p.y += p.vy; if (p.y < -60) { p.y = this.h + 40; p.x = rand(0, this.w); } }
        else if (p.k === 'emoji') { p.y += p.vy; p.rot += p.vr; if (p.y > this.h + 30) { p.y = -30; p.x = rand(0, this.w); } }
        else if (p.k === 'confetti') { p.y += p.vy; p.x += p.vx; p.rot += p.vr; if (p.y > this.h + 20) { p.y = -20; p.x = rand(0, this.w); } }
        this.drawAmbient(p, t);
      }
    } else {
      for (const p of this.ambient) this.drawAmbient(p, 0);
    }

    if (this.autoFw && !this.reduced && t > this.autoFireworkAt) {
      this.launch();
      this.autoFireworkAt = t + rand(40, 90);
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.y += r.vy; r.vy *= 0.985;
      ctx.globalAlpha = 1; ctx.fillStyle = '#fff8d6';
      ctx.beginPath(); ctx.arc(r.x, r.y, 2.2, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.35; ctx.fillRect(r.x - 1, r.y, 2, 18);
      if (r.y <= r.ty || r.vy > -2) { this.rockets.splice(i, 1); this.fireworks(r.x, r.y, r.colors); }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= 1;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      const fade = p.max ? Math.min(1, p.life / (p.max * 0.5)) : Math.min(1, p.life / 40);
      if (p.k === 'confetti') {
        p.vy += p.g; p.vx *= 0.985; p.vy = Math.min(p.vy, 4.5); p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.globalAlpha = fade; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.hgt / 2, p.w, p.hgt * Math.abs(Math.cos(p.rot * 2)) + 1); ctx.restore();
      } else if (p.k === 'ember') {
        p.vx *= 0.965; p.vy = p.vy * 0.965 + 0.06; p.x += p.vx; p.y += p.vy;
        ctx.globalAlpha = fade; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = fade * 0.25; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3, 0, TAU); ctx.fill();
      } else if (p.k === 'bheart') {
        p.vx *= 0.97; p.vy = p.vy * 0.97 - 0.02; p.x += p.vx; p.y += p.vy;
        ctx.globalAlpha = fade; ctx.fillStyle = p.c; heartPath(ctx, p.x, p.y, p.s);
      } else if (p.k === 'bspark') {
        p.vx *= 0.95; p.vy *= 0.95; p.x += p.vx; p.y += p.vy;
        ctx.globalAlpha = fade; ctx.fillStyle = p.c; sparkle(ctx, p.x, p.y, p.r);
      }
    }
    ctx.globalAlpha = 1;

    const idle = (this.reduced || !this.ambient.length) && !this.particles.length && !this.rockets.length && !this.autoFw;
    if (idle) { this.running = false; if (this.reduced) this.drawStatic(); return; }
    requestAnimationFrame(this.tick);
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    this.ro.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    this.canvas.remove();
  }
}
