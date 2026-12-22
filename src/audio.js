import { settings } from './settings.js';
import { carDef } from './art/trainart.js';

// All sound is made in the browser: a gentle chiptune, birdsong and crickets,
// wind and rain, and the chuff and whistle of trains near the camera.

const SCALES = {
  spring: [0, 2, 4, 7, 9], // major pentatonic
  summer: [0, 2, 4, 7, 9],
  autumn: [0, 3, 5, 7, 10], // minor pentatonic
  winter: [0, 3, 5, 7, 10],
};
const ROOT = { spring: 60, summer: 62, autumn: 57, winter: 64 };
const PROG = [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14]]; // I IV vi V
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Audio {
  constructor(game) {
    this.game = game;
    this.ctx = null;
    this.next = 0;
    this.step = 0;
    this.phrase = [];
    this.rest = 0;
    // browsers only allow sound after the player touches the page
    // (iOS Safari only counts touchend/click as a gesture, so keep trying on
    // every kind of touch until the context is really running)
    const evs = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
    const unlock = () => {
      this.start();
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') this.ctx.resume?.();
      if (this.ctx.state === 'running') for (const e of evs) removeEventListener(e, unlock, true);
    };
    for (const e of evs) addEventListener(e, unlock, true);
    settings.on((k) => { if (k === 'music' || k === 'sound' || k === 'volume') this.levels(); });
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.music = c.createGain(); this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    // a soft echo for the music
    const dl = c.createDelay(1); dl.delayTime.value = 0.36;
    const fb = c.createGain(); fb.gain.value = 0.28;
    const wet = c.createGain(); wet.gain.value = 0.3;
    this.music.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(this.master);
    // a buffer of noise for wind, rain and steam
    const n = c.sampleRate * 2;
    this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.wind = this.loopNoise('lowpass', 380, 0);
    this.rain = this.loopNoise('bandpass', 1800, 0);
    this.pulse = c.createPeriodicWave(...this.pulseWave(0.25));
    this.levels();
    this.next = c.currentTime + 0.2;
    this.timer = setInterval(() => this.tick(), 90);
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); });
  }

  levels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, v = settings.get('volume');
    this.master.gain.setTargetAtTime(v, t, 0.1);
    this.music.gain.setTargetAtTime(settings.get('music') ? 0.16 : 0, t, 0.3);
    this.sfx.gain.setTargetAtTime(settings.get('sound') ? 0.5 : 0, t, 0.1);
    this.amb.gain.setTargetAtTime(settings.get('sound') ? 0.5 : 0, t, 0.3);
  }

  pulseWave(duty) {
    const N = 32, re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    return [re, im];
  }

  loopNoise(type, freq, gain) {
    const c = this.ctx, src = c.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.7;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.amb);
    src.start();
    return { g, f };
  }

  note(freq, t, dur, vol, type = 'triangle', dest = this.music) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    if (type === 'pulse') o.setPeriodicWave(this.pulse); else o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // A little melody written on the fly: phrases of eight notes walk the
  // pentatonic scale, each played twice, over a slow chord progression.
  newPhrase(season) {
    const sc = SCALES[season];
    let deg = 2 + Math.floor(Math.random() * 3);
    const p = [];
    for (let k = 0; k < 8; k++) {
      deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      p.push(Math.random() < 0.18 ? null : sc[deg % 5] + 12 * Math.floor(deg / 5));
    }
    p[7] = sc[0] + (Math.random() < 0.5 ? 12 : 0); // phrases come home
    return p;
  }

  tick() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const g = this.game, season = g.season || 'spring';
    const dark = g.life?.state?.dark || 0, weather = g.life?.state?.weather || 'clear';
    const beat = 60 / (dark > 0.6 ? 66 : 80) / 2; // eighth notes, slower at night
    while (this.next < c.currentTime + 0.3) {
      const t = this.next;
      if (this.rest > 0) { this.rest--; }
      else {
        const bar = Math.floor(this.step / 8), pos = this.step % 8;
        if (pos === 0 && bar % 2 === 0) this.phrase = this.newPhrase(season);
        const root = ROOT[season] + (dark > 0.6 ? -5 : 0);
        const chord = PROG[Math.floor(bar / 2) % 4];
        if (pos === 0) this.note(hz(root - 24 + chord[0]), t, beat * 7, 0.5, 'triangle');
        if (pos === 4) this.note(hz(root - 12 + chord[1]), t, beat * 3, 0.25, 'triangle');
        const m = this.phrase[pos];
        if (m !== null && m !== undefined) this.note(hz(root + m), t, beat * (pos === 7 ? 3 : 1.6), dark > 0.6 ? 0.16 : 0.22, 'pulse');
        this.step++;
        // after 32 bars, a quiet minute of just the valley
        if (this.step % (8 * 32) === 0) this.rest = Math.round(40 / beat);
      }
      this.next += beat;
    }
    // ambience
    const now = c.currentTime;
    const zoom = Math.min(1, (g.view?.scale || 1) / 4);
    this.wind.g.gain.setTargetAtTime(0.05 + (g.wind || 4) * 0.012 + (weather === 'snow' ? 0.05 : 0), now, 1.5);
    this.rain.g.gain.setTargetAtTime(weather === 'rain' ? 0.16 : 0, now, 2);
    if (dark < 0.5 && weather !== 'rain' && season !== 'winter' && Math.random() < 0.05) this.chirp(now + Math.random() * 0.1, zoom);
    if (dark > 0.6 && season === 'summer' && Math.random() < 0.25) this.cricket(now);
    if (dark > 0.6 && season !== 'winter' && Math.random() < 0.004) this.owl(now);
    this.trains(now);
  }

  chirp(t, zoom) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    const f = 2400 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 4);
    o.type = 'sine';
    for (let k = 0; k < n; k++) {
      const s = t + k * 0.11;
      o.frequency.setValueAtTime(f, s);
      o.frequency.exponentialRampToValueAtTime(f * (1.2 + Math.random() * 0.4), s + 0.06);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.05 * (0.4 + zoom), s + 0.01);
      g.gain.linearRampToValueAtTime(0, s + 0.08);
    }
    o.connect(g); g.connect(this.amb);
    o.start(t); o.stop(t + n * 0.11 + 0.1);
  }

  cricket(t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = 4200 + Math.random() * 400;
    for (let k = 0; k < 3; k++) { g.gain.setValueAtTime(0.008, t + k * 0.05); g.gain.setValueAtTime(0, t + k * 0.05 + 0.02); }
    o.connect(g); g.connect(this.amb);
    o.start(t); o.stop(t + 0.2);
  }

  owl(t) {
    for (const [d, f] of [[0, 420], [0.55, 400], [0.85, 380]]) this.note(f, t + d, 0.4, 0.05, 'sine', this.amb);
  }

  // Steam chuffs follow each engine's wheels; loudest close up.
  trains(now) {
    const g = this.game;
    if (!g.trains || !g.view || g.view.scale < 1) return;
    const v = g.view, a = v.toWorld(0, 0), b = v.toWorld(innerWidth, innerHeight);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, r = Math.max(b.x - a.x, b.y - a.y) / 2;
    for (const t of g.trains.list) {
      const e = t.cars.find((c) => carDef(c.type).kind === 'engine');
      if (!e) continue;
      const P = g.trains.along(t, 10, {});
      const d = Math.hypot(P.x - cx, P.y - cy) / r;
      if (d > 1.3 || g.trains.track.isTunnel(Math.floor(P.y / 16) * 1536 + Math.floor(P.x / 16))) { t.sndBeat = t.beat; continue; }
      const vol = Math.max(0, 1 - d) * Math.min(1, v.scale / 3);
      if (carDef(e.type).steam) {
        if (t.sndBeat === undefined) t.sndBeat = t.beat;
        if (t.beat - t.sndBeat > 11) { t.sndBeat = t.beat; this.chuff(now, vol * (0.5 + Math.min(1, t.v / 40) * 0.5)); }
      }
    }
  }

  chuff(t, vol) {
    if (vol < 0.02) return;
    const c = this.ctx, src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600 + Math.random() * 200; f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35 * vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t, Math.random()); src.stop(t + 0.2);
  }

  // A two-tone whistle as a train leaves a station near the camera.
  whistle(train) {
    if (!this.ctx || !this.near(train)) return;
    const t = this.ctx.currentTime + 0.05;
    const steam = carDef(train.cars.find((c) => carDef(c.type).kind === 'engine')?.type || 'tank').steam;
    const f = steam ? 740 : 330;
    for (const [d, m] of [[0, 1], [0.32, 1.26]]) {
      for (const det of [1, 1.005]) this.note(f * m * det, t + d, 0.3, 0.05, steam ? 'triangle' : 'square', this.sfx);
    }
  }

  // A bright little arpeggio when coins come in.
  coins(train) {
    if (!this.ctx || !this.near(train)) return;
    const t = this.ctx.currentTime + 0.02;
    [76, 79, 84].forEach((m, k) => this.note(hz(m), t + k * 0.07, 0.25, 0.08, 'pulse', this.sfx));
  }

  fanfare() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    [72, 76, 79, 84, 79, 84].forEach((m, k) => this.note(hz(m), t + k * 0.09, k === 5 ? 0.6 : 0.2, 0.09, 'pulse', this.sfx));
  }

  pop() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, src = c.createBufferSource();
    src.buffer = this.noise;
    const g = c.createGain();
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t, Math.random()); src.stop(t + 0.6);
  }

  click() {
    if (!this.ctx) return;
    this.note(1200, this.ctx.currentTime, 0.05, 0.04, 'square', this.sfx);
  }

  near(train) {
    const g = this.game, v = g.view;
    if (!v || v.scale < 1) return false;
    const P = g.trains.along(train, 0, {});
    const a = v.toWorld(0, 0), b = v.toWorld(innerWidth, innerHeight);
    return P.x > a.x - 100 && P.x < b.x + 100 && P.y > a.y - 100 && P.y < b.y + 100;
  }
}
