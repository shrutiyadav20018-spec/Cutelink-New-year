// Background music synthesized live with the Web Audio API — no audio files to download.
// All melodies are traditional and in the public domain.

const SEMI = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2, Bb: 1, Eb: -6 };
function freq(note, transpose = 0) {
  const m = note.match(/^([A-G][#b]?)(\d)$/);
  const n = SEMI[m[1]] + (parseInt(m[2], 10) - 4) * 12 + transpose;
  return 440 * Math.pow(2, n / 12);
}
const seq = (s) => s.trim().split(/\s+/).map((tok) => { const [n, d] = tok.split(':'); return [n, parseFloat(d || '1')]; });

export const TRACKS = {
  'jingle-bells': {
    title: 'Jingle Bells', bpm: 168, transpose: 12, bells: true,
    notes: seq(`E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 E4 D4 D4 E4 D4:2 G4:2
                E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 G4 G4 F4 D4 C4:4`),
  },
  'we-wish-you': {
    title: 'We Wish You a Merry Christmas', bpm: 150, transpose: 12, bells: true,
    notes: seq(`G3 C4 C4:.5 D4:.5 C4:.5 B3:.5 A3 A3 A3 D4 D4:.5 E4:.5 D4:.5 C4:.5 B3 G3 G3 E4 E4:.5 F4:.5 E4:.5 D4:.5 C4 A3 G3:.5 G3:.5 A3 D4 B3 C4:2`),
  },
  'deck-the-halls': {
    title: 'Deck the Halls', bpm: 140, transpose: 12,
    notes: seq(`G4:1.5 F4:.5 E4 D4 C4 D4 E4 C4 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4 B3 C4:2
                G4:1.5 F4:.5 E4 D4 C4 D4 E4 C4 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4 B3 C4:2`),
  },
  'silent-night': {
    title: 'Silent Night', bpm: 92, transpose: 0,
    notes: seq(`G4:1.5 A4:.5 G4 E4:3 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 B4:3 C5:2 C5 G4:3
                A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3
                D5:2 D5 F5:1.5 D5:.5 B4 C5:3 E5:3 C5:1.5 G4:.5 E4 G4:1.5 F4:.5 D4 C4:4`),
  },
  'auld-lang-syne': {
    title: 'Auld Lang Syne', bpm: 96, transpose: 7,
    notes: seq(`G3 C4:1.5 C4:.5 C4 E4 D4:1.5 C4:.5 D4 E4:.5 D4:.5 C4:1.5 C4:.5 E4 G4 A4:3
                A4 G4:1.5 E4:.5 E4 C4 D4:1.5 C4:.5 D4 E4:.5 D4:.5 C4:1.5 A3:.5 A3 G3 C4:3`),
  },
  'o-christmas-tree': {
    title: 'O Christmas Tree', bpm: 112, transpose: 12,
    notes: seq(`G3 C4:.75 C4:.25 C4:1.5 D4:.5 E4:.75 E4:.25 E4:1.5 E4:.5 D4:.5 E4:.5 F4 B3 D4 C4:2
                G4:.5 G4:.5 E4:.5 A4:1.5 G4:.5 G4:.5 F4:.5 F4:1.5 F4:.5 F4:.5 D4:.5 G4:1.5 F4:.5 F4:.5 E4:.5 E4:2
                G3 C4:.75 C4:.25 C4:1.5 D4:.5 E4:.75 E4:.25 E4:1.5 E4:.5 D4:.5 E4:.5 F4 B3 D4 C4:2`),
  },
};

export const MUSIC_OPTIONS = [
  { id: 'jingle-bells', label: 'Jingle Bells' },
  { id: 'we-wish-you', label: 'We Wish You a Merry Christmas' },
  { id: 'deck-the-halls', label: 'Deck the Halls' },
  { id: 'o-christmas-tree', label: 'O Christmas Tree' },
  { id: 'silent-night', label: 'Silent Night (soft)' },
  { id: 'auld-lang-syne', label: 'Auld Lang Syne (New Year)' },
  { id: 'none', label: 'No music' },
];

class MusicPlayer {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.track = null;
    this.listeners = new Set();
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.16;
    const delay = this.ctx.createDelay(1);
    delay.delayTime.value = 0.27;
    const fb = this.ctx.createGain(); fb.gain.value = 0.28;
    const wet = this.ctx.createGain(); wet.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    this.master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.ctx.destination);
    // Noise buffer for sleigh bells
    const len = this.ctx.sampleRate * 0.25;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  note(f, t, dur) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(0.35, dur * 1.25));
    g.connect(this.master);
    const o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o1.connect(g); o2.connect(g2); g2.connect(g);
    const end = t + Math.max(0.4, dur * 1.3);
    o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
  }

  bell(t) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(hp); hp.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.15);
  }

  schedule() {
    const tr = TRACKS[this.track];
    if (!tr || !this.playing) return;
    const beat = 60 / tr.bpm;
    while (this.nextTime < this.ctx.currentTime + 0.35) {
      const [n, d] = tr.notes[this.idx];
      if (n !== 'R') this.note(freq(n, tr.transpose), this.nextTime, d * beat);
      if (tr.bells) {
        for (let b = 0; b < d; b += 1) this.bell(this.nextTime + b * beat);
      }
      this.nextTime += d * beat;
      this.idx += 1;
      if (this.idx >= tr.notes.length) { this.idx = 0; this.nextTime += beat * 2; }
    }
  }

  async play(trackId) {
    if (!trackId || trackId === 'none' || !TRACKS[trackId]) { this.stop(); return; }
    this.ensure();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.playing && this.track === trackId) return;
    this.stop(true);
    this.track = trackId;
    this.playing = true;
    this.idx = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(0.16, this.ctx.currentTime);
    this.timer = setInterval(() => this.schedule(), 90);
    this.schedule();
    this.emit();
  }

  stop(silent) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx && this.playing) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    }
    this.playing = false;
    if (!silent) this.emit();
  }

  toggle(trackId) { if (this.playing) this.stop(); else this.play(trackId); }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(this.playing); }
}

export const music = new MusicPlayer();
document.addEventListener('visibilitychange', () => {
  if (!music.ctx) return;
  if (document.hidden) music.ctx.suspend(); else if (music.playing) music.ctx.resume();
});
