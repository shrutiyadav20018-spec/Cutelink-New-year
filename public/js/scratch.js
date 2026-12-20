// Real canvas scratch card: touch + mouse + pen via Pointer Events.
// The cover is painted on a canvas and erased with destination-out strokes;
// coverage is measured from actual pixel alpha, and the card auto-reveals past a threshold.

const TAU = Math.PI * 2;

function noise(ctx, w, h, density, colorFn) {
  for (let i = 0; i < density; i++) {
    ctx.fillStyle = colorFn();
    const s = Math.random() * 1.6 + 0.4;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

function glitter(ctx, w, h, n, colors) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 2.2 + 0.4;
    ctx.globalAlpha = Math.random() * 0.8 + 0.2;
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.beginPath();
    if (r > 1.8) { ctx.moveTo(x, y - r * 2); ctx.lineTo(x + r * 0.5, y); ctx.lineTo(x, y + r * 2); ctx.lineTo(x - r * 0.5, y); }
    else ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function sheen(ctx, w, h, alpha = 0.35) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.42, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
  g.addColorStop(0.58, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export const TEXTURES = {
  gold(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    ['#8a6a1f', '#e9c766', '#fff1b8', '#d4a73c', '#9b7726', '#f3d27a', '#b88a2c'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, (w * h) / 18, () => `rgba(${Math.random() < 0.5 ? '255,245,200' : '90,60,10'},${Math.random() * 0.25})`);
    sheen(ctx, w, h, 0.45);
  },
  silver(ctx, w, h) {
    const g = ctx.createLinearGradient(0, h, w, 0);
    ['#8d95a3', '#dfe5ee', '#ffffff', '#b9c1cd', '#eef2f7', '#9aa3b2'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    glitter(ctx, w, h, (w * h) / 90, ['#ffffff', '#e8f1ff', '#c9d6ea', '#fdfdff']);
    sheen(ctx, w, h, 0.5);
  },
  rainbow(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, w, h * 0.6);
    ['#ff6b9a', '#ffb35c', '#ffe066', '#7be495', '#5cc8ff', '#a78bfa', '#ff6bd6'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    glitter(ctx, w, h, (w * h) / 140, ['#ffffff', '#fff7cc']);
    sheen(ctx, w, h, 0.4);
  },
  christmas(ctx, w, h) {
    ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 4);
    const d = Math.hypot(w, h);
    for (let x = -d; x < d; x += 34) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, -d, 14, d * 2); ctx.fillStyle = '#1f7a4c'; ctx.fillRect(x + 17, -d, 5, d * 2); }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `${Math.max(14, w / 16)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    for (let i = 0; i < 9; i++) ctx.fillText(['❄', '★', '❄'][i % 3], Math.random() * w, Math.random() * h);
    sheen(ctx, w, h, 0.3);
  },
  pink(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    ['#f9a8d4', '#f472b6', '#fbcfe8', '#c084fc', '#f9a8d4'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    glitter(ctx, w, h, (w * h) / 70, ['#ffffff', '#ffe4f1', '#fbcfe8', '#f5d0fe']);
    sheen(ctx, w, h, 0.45);
  },
  confetti(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ffd8b5'); g.addColorStop(1, '#ffb199');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const cols = ['#ff6f61', '#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#ffffff'];
    for (let i = 0; i < (w * h) / 260; i++) {
      ctx.save(); ctx.translate(Math.random() * w, Math.random() * h); ctx.rotate(Math.random() * TAU);
      ctx.fillStyle = cols[(Math.random() * cols.length) | 0]; ctx.fillRect(-4, -1.5, 8, 3); ctx.restore();
    }
    sheen(ctx, w, h, 0.35);
  },
};

export class ScratchCard {
  constructor(wrap, { texture = 'gold', label = 'Scratch here', threshold = 0.55, onReveal } = {}) {
    this.wrap = wrap;
    this.texture = TEXTURES[texture] ? texture : 'gold';
    this.label = label;
    this.threshold = threshold;
    this.onReveal = onReveal;
    this.revealed = false;
    this.started = false;
    this.moves = 0;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'scratch-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', `${label} — scratch with your finger or mouse to reveal a surprise`);
    wrap.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

    // Accessible alternative for keyboard / switch users (visible on focus only).
    this.a11yBtn = document.createElement('button');
    this.a11yBtn.type = 'button';
    this.a11yBtn.className = 'scratch-a11y';
    this.a11yBtn.textContent = 'Reveal without scratching';
    this.a11yBtn.addEventListener('click', () => this.reveal());
    wrap.appendChild(this.a11yBtn);

    this.down = this.down.bind(this);
    this.move = this.move.bind(this);
    this.up = this.up.bind(this);
    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('pointerup', this.up);
    this.canvas.addEventListener('pointercancel', this.up);
    this.canvas.addEventListener('pointerleave', this.up);

    this.ro = new ResizeObserver(() => this.paint());
    this.ro.observe(wrap);
    this.paint();
  }

  paint() {
    if (this.started || this.revealed) return; // keep progress once the user has started scratching
    const r = this.wrap.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    TEXTURES[this.texture](ctx, this.w, this.h);
    // Label on a soft pill so it stays readable on busy textures
    const dark = this.texture === 'silver' || this.texture === 'confetti';
    const pw = Math.min(this.w - 30, 250), ph = 62, px = (this.w - pw) / 2, py = this.h / 2 - 34;
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, 31); else ctx.rect(px, py, pw, ph);
    ctx.fill();
    ctx.fillStyle = dark ? 'rgba(40,48,66,0.85)' : 'rgba(255,255,255,0.97)';
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 6;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(15, Math.min(22, this.w / 14))}px Poppins, system-ui, sans-serif`;
    ctx.fillText(`✦ ${this.label} ✦`, this.w / 2, this.h / 2 - 8);
    ctx.font = `500 ${Math.max(11, Math.min(14, this.w / 24))}px Poppins, system-ui, sans-serif`;
    ctx.fillText('use your finger or mouse', this.w / 2, this.h / 2 + 16);
    ctx.shadowBlur = 0;
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * this.w, y: ((e.clientY - r.top) / r.height) * this.h };
  }

  brush() { return Math.max(26, Math.min(48, this.w / 8)); }

  down(e) {
    if (this.revealed) return;
    e.preventDefault();
    this.canvas.setPointerCapture?.(e.pointerId);
    this.drawing = true;
    this.started = true;
    this.wrap.classList.add('scratching');
    this.last = this.point(e);
    this.scratch(this.last, this.last);
  }

  move(e) {
    if (!this.drawing || this.revealed) return;
    e.preventDefault();
    const p = this.point(e);
    this.scratch(this.last, p);
    this.last = p;
    if (++this.moves % 8 === 0) this.check();
  }

  up() {
    if (!this.drawing) return;
    this.drawing = false;
    this.wrap.classList.remove('scratching');
    this.check();
  }

  scratch(a, b) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = this.brush();
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y + 0.01); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  coverage() {
    const { width, height } = this.canvas;
    const data = this.ctx.getImageData(0, 0, width, height).data;
    let clear = 0, total = 0;
    const step = 4 * 7; // sample every 7th pixel
    for (let i = 3; i < data.length; i += step) { total++; if (data[i] < 64) clear++; }
    return total ? clear / total : 0;
  }

  check() {
    if (this.revealed) return;
    const c = this.coverage();
    this.wrap.style.setProperty('--scratch-progress', c.toFixed(2));
    if (c >= this.threshold) this.reveal();
  }

  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    this.wrap.classList.add('revealed');
    this.canvas.style.transition = 'opacity .7s ease';
    this.canvas.style.opacity = '0';
    this.a11yBtn.remove();
    setTimeout(() => { this.canvas.style.pointerEvents = 'none'; }, 50);
    this.onReveal?.();
  }

  destroy() { this.ro.disconnect(); }
}
