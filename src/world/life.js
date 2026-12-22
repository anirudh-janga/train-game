import { TILE, W, T, isWater, KINDS } from './world.js';
import { hash2 } from '../core/rng.js';
import { mix } from '../art/pixel.js';
import { settings } from '../settings.js';
import { carDef } from '../art/trainart.js';

// Life in the valley: the light of the real hour, lamps and lit windows at
// night, weather drifting through, and little creatures going about.

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 0 by day, 1 at night, with warm dawns and dusks between.
export function darkness(h) {
  if (h >= 7 && h <= 17.5) return 0;
  if (h > 17.5) return smooth(17.5, 20.5, h);
  return 1 - smooth(5, 7, h);
}

function glowSprite(r, rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = r * 2;
  const g = c.getContext('2d');
  for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
    const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
    if (d >= 1) continue;
    // stepped falloff: pixel-art light pools rather than smooth gradients
    const a = d < 0.25 ? 0.55 : d < 0.5 ? 0.3 : d < 0.75 ? 0.15 : 0.06;
    g.fillStyle = `rgba(${rgb},${a})`;
    g.fillRect(x, y, 1, 1);
  }
  return c;
}

// pixel critters, two frames each
function sprite(rows, pal) {
  const c = document.createElement('canvas');
  c.width = rows[0].length; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return c;
}
const BIRD = [
  sprite(['k...k', '.k.k.', '..k..'], { k: '#2a1d1b' }),
  sprite(['.....', 'kk.kk', '..k..'], { k: '#2a1d1b' }),
];
const SHADOW = sprite(['.sss.', '..s..'], { s: 'rgba(0,0,0,0.25)' });
const WINGS = ['#f7d04a', '#ffffff', '#f29bb8', '#9cc0f0', '#f07a4f'];
const BUTTERFLY = WINGS.map((w) => [
  sprite(['w.w', 'wkw', 'w.w'], { w, k: '#2a1d1b' }),
  sprite(['...', '.k.', 'w.w'], { w, k: '#2a1d1b' }),
]);
const DUCK = [
  sprite(['....gg.', '...gkgo', 'bbbbbb.', '.bbbb..'], { g: '#2f6b34', k: '#111', o: '#f0a020', b: '#8a6a4a' }),
  sprite(['.gg....', 'ogkg...', '.bbbbbb', '..bbbb.'], { g: '#2f6b34', k: '#111', o: '#f0a020', b: '#8a6a4a' }),
];

const LIGHT_KINDS = { lantern: 1, lamp: 1, cottage: 2, townhouse: 2, shop: 2, church: 3, hall: 3, clock: 1 };

export class Life {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.lamp = glowSprite(18, '255,214,120');
    this.window = glowSprite(6, '255,200,110');
    this.big = glowSprite(24, '255,214,140');
    this.firefly = glowSprite(4, '210,255,120');
    this.head = glowSprite(18, '255,240,190');
    this.glows = new Map();
    this.glow = (rgb, r = 3) => { const k = rgb + r; let c = this.glows.get(k); if (!c) { c = glowSprite(r, rgb); this.glows.set(k, c); } return c; };
    this.lightKind = new Uint8Array(KINDS.length);
    KINDS.forEach((k, i) => { if (k && LIGHT_KINDS[k]) this.lightKind[i] = LIGHT_KINDS[k]; });
    this.birds = [];
    this.flies = [];
    this.ducks = [];
    this.drops = [];
    this.clouds = [];
    this.wind = 4;
    this.windT = 0;
    this.birdT = 3;
    this.cloudShadow = this.makeCloud();
  }

  // The hour (fractional) as the valley sees it.
  hour() {
    const q = new URLSearchParams(location.search).get('hour');
    if (q !== null && !isNaN(+q)) return +q;
    const m = settings.get('time');
    if (m === 'day') return 12;
    if (m === 'dusk') return 19;
    if (m === 'night') return 23;
    const c = this.game.cal;
    return c.hh + c.mm / 60;
  }

  // Weather changes every two hours, the same for everyone on the same day.
  weather() {
    const q = new URLSearchParams(location.search).get('weather');
    if (q) return q;
    const m = settings.get('weather');
    if (m !== 'real') return m;
    const now = new Date();
    const block = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const r = hash2(block, Math.floor(now.getHours() / 2), 31);
    const season = this.game.season;
    const wet = season === 'summer' ? 0.15 : season === 'winter' ? 0.35 : 0.3;
    if (r < wet) return season === 'winter' ? 'snow' : 'rain';
    if (r < wet + 0.22) return 'cloudy';
    return 'clear';
  }

  makeCloud() {
    const w = 180, h = 110;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(20,30,60,1)';
    const blobs = [[60, 60, 45, 32], [105, 50, 50, 36], [140, 66, 34, 26], [85, 72, 50, 28]];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      let inside = false;
      for (const [bx, by, rx, ry] of blobs) if (((x - bx) / rx) ** 2 + ((y - by) / ry) ** 2 < 1) inside = true;
      if (inside) g.fillRect(x, y, 2, 2);
    }
    return c;
  }

  update(dt, view) {
    const season = this.game.season;
    this.windT += dt;
    this.wind = 4 + Math.sin(this.windT * 0.07) * 3 + Math.sin(this.windT * 0.31) * 1.5;
    this.game.wind = this.wind;
    const weather = (this._wT = (this._wT || 0) - dt) > 0 ? this._weather : (this._wT = 15, this._weather = this.weather());
    const dark = darkness(this.hour());
    this.state = { weather, dark };
    this.game.festivals?.update(dt, dark, view);
    if (view.scale < 1) return;
    const a = view.toWorld(0, 0), b = view.toWorld(innerWidth, innerHeight);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, span = Math.max(b.x - a.x, b.y - a.y);
    // birds cross the sky by day in small flocks
    if (dark < 0.6 && (this.birdT -= dt) <= 0) {
      this.birdT = 8 + Math.random() * 14;
      const dir = Math.random() < 0.5 ? 1 : -1, y = a.y + Math.random() * (b.y - a.y);
      const n = 2 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) this.birds.push({ x: dir > 0 ? a.x - 20 - k * 9 : b.x + 20 + k * 9, y: y + Math.abs(k - n / 2) * 7, vx: dir * (26 + Math.random() * 4), ph: Math.random() * 6, z: 40 + Math.random() * 10 });
    }
    for (const q of this.birds) { q.x += q.vx * dt; q.y += Math.sin((q.ph += dt * 2)) * 2 * dt; }
    this.birds = this.birds.filter((q) => q.x > a.x - 200 && q.x < b.x + 200);
    // butterflies over meadows on bright days, fireflies on summer nights
    const wantFlies = season === 'winter' || weather === 'rain' ? 0 : dark < 0.4 && season !== 'autumn' ? 10 : dark > 0.7 && season === 'summer' ? 28 : 0;
    const night = dark > 0.7;
    this.flies = this.flies.filter((f) => Math.abs(f.x - cx) < span && Math.abs(f.y - cy) < span && f.night === night);
    if (this.flies.length > wantFlies) this.flies.length = wantFlies;
    for (let tries = 0; this.flies.length < wantFlies && tries < 20; tries++) {
      const x = a.x + Math.random() * (b.x - a.x), y = a.y + Math.random() * (b.y - a.y);
      const i = Math.floor(y / TILE) * W + Math.floor(x / TILE), t = this.world.tiles[i];
      if (t !== T.MEADOW && t !== T.GRASS && t !== T.FIELD) continue;
      this.flies.push({ x, y, vx: 0, vy: 0, ph: Math.random() * 9, c: Math.floor(Math.random() * WINGS.length), night });
    }
    for (const f of this.flies) {
      f.ph += dt * (f.night ? 1.3 : 7);
      f.vx += (Math.random() - 0.5) * 60 * dt + this.wind * 0.02;
      f.vy += (Math.random() - 0.5) * 60 * dt;
      f.vx *= 0.96; f.vy *= 0.96;
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
    // ducks paddle on lakes and rivers (not the sea, not when frozen)
    const wantDucks = season === 'winter' ? 0 : 6;
    this.ducks = this.ducks.filter((d) => Math.abs(d.x - cx) < span && Math.abs(d.y - cy) < span);
    if (this.ducks.length > wantDucks) this.ducks.length = wantDucks;
    for (let tries = 0; this.ducks.length < wantDucks && tries < 12; tries++) {
      const x = a.x + Math.random() * (b.x - a.x), y = a.y + Math.random() * (b.y - a.y);
      const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), i = ty * W + tx;
      if (!this.world.inside(tx, ty) || !isWater(this.world.tiles[i]) || this.world.ocean[i]) continue;
      for (let k = 0; k < 1 + Math.floor(Math.random() * 3); k++) this.ducks.push({ x: x + k * 8, y: y + k * 5, dir: Math.random() < 0.5 ? 1 : -1, t: Math.random() * 5 });
    }
    for (const d of this.ducks) {
      d.t -= dt;
      if (d.t < 0) { d.t = 3 + Math.random() * 5; if (Math.random() < 0.4) d.dir = -d.dir; }
      const nx = d.x + d.dir * 4 * dt, i = Math.floor(d.y / TILE) * W + Math.floor(nx / TILE);
      if (isWater(this.world.tiles[i]) && !this.world.ocean[i]) d.x = nx; else d.dir = -d.dir;
    }
    // cloud shadows drift over on cloudy and wet days
    const wantClouds = weather === 'clear' ? 1 : 6;
    this.clouds = this.clouds.filter((c) => c.x < b.x + 600 && c.x > a.x - 1200);
    while (this.clouds.length < wantClouds) this.clouds.push({ x: a.x - 400 - Math.random() * 600 + (this.clouds.length === 0 ? Math.random() * (b.x - a.x + 600) : 0), y: a.y - 100 + Math.random() * (b.y - a.y + 100), s: 1 + Math.random() * 1.5 });
    for (const c of this.clouds) c.x += this.wind * 1.6 * dt;
    // rain, snow, petals and leaves (screen space)
    const want = weather === 'rain' ? 220 : weather === 'snow' ? 160 : season === 'spring' && weather === 'clear' && dark < 0.5 ? (this.game.festivals?.cur?.id === 'blossom' ? 60 : 24) : season === 'autumn' && dark < 0.5 ? 24 : 0;
    const kind = weather === 'rain' ? 'rain' : weather === 'snow' ? 'snow' : season === 'spring' ? 'petal' : 'leaf';
    if (this.dropKind !== kind) { this.drops = []; this.dropKind = kind; }
    while (this.drops.length < want) this.drops.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, s: 0.5 + Math.random(), ph: Math.random() * 6 });
    if (this.drops.length > want) this.drops.length = want;
    for (const d of this.drops) {
      if (kind === 'rain') { d.y += 520 * d.s * dt; d.x += (this.wind * 6) * dt; }
      else { d.ph += dt * 2; d.y += (kind === 'snow' ? 30 : 22) * d.s * dt; d.x += (this.wind * 5 + Math.sin(d.ph) * 14) * dt; }
      if (d.y > innerHeight + 10) { d.y = -10; d.x = Math.random() * innerWidth; }
      if (d.x > innerWidth + 10) d.x = -10;
      if (d.x < -10) d.x = innerWidth + 10;
    }
    this.state = { weather, dark };
  }

  // Creatures that stand in the world are depth-sorted with everything else.
  collect(list) {
    const t = this.game.time;
    for (const d of this.ducks) {
      const spr = DUCK[d.dir > 0 ? 0 : 1];
      const bob = Math.sin(t * 2 + d.x) > 0 ? 1 : 0;
      list.push({ y: d.y + 2, draw: (ctx) => {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(Math.round(d.x - d.dir * 6), Math.round(d.y + 2), 3, 1);
        ctx.drawImage(spr, Math.round(d.x - 3), Math.round(d.y - 3 + bob));
      } });
    }
    for (const f of this.flies) {
      if (f.night) continue;
      const spr = BUTTERFLY[f.c][Math.sin(f.ph) > 0 ? 0 : 1];
      list.push({ y: f.y + 8, draw: (ctx) => ctx.drawImage(spr, Math.round(f.x), Math.round(f.y - 6 - Math.sin(f.ph * 0.3) * 2)) });
    }
  }

  // After the world is drawn (world transform): sky effects and night light.
  drawWorld(ctx, view) {
    if (view.scale < 1) return;
    const st = this.state || { weather: 'clear', dark: 0 };
    // cloud shadows and flying birds (with their shadows)
    ctx.globalAlpha = st.weather === 'clear' ? 0.08 : 0.13;
    for (const c of this.clouds) ctx.drawImage(this.cloudShadow, Math.round(c.x), Math.round(c.y), Math.round(180 * c.s), Math.round(110 * c.s));
    ctx.globalAlpha = 1;
    for (const q of this.birds) {
      ctx.drawImage(SHADOW, Math.round(q.x + 10), Math.round(q.y + q.z));
      ctx.drawImage(BIRD[Math.sin(q.ph * 4) > 0 ? 0 : 1], Math.round(q.x), Math.round(q.y));
    }
    // the light of the hour
    const h = this.hour();
    const dark = st.dark;
    const wet = st.weather === 'rain' || st.weather === 'snow' ? 0.12 : st.weather === 'cloudy' ? 0.06 : 0;
    if (dark > 0 || wet) {
      const dusk = h > 12 ? '#f0a070' : '#f4b8a0';
      let col = dark < 0.5 ? mix('#ffffff', dusk, dark * 2 * 0.4) : mix(mix('#ffffff', dusk, 0.4), this.game.season === 'winter' ? '#5a6aa6' : '#46569a', (dark - 0.5) * 2);
      if (wet) col = mix(col, '#8a94a8', wet * 2);
      const a = view.toWorld(0, 0), b = view.toWorld(innerWidth, innerHeight);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = col;
      ctx.fillRect(a.x - 2, a.y - 2, b.x - a.x + 4, b.y - a.y + 4);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (dark > 0.3) this.drawLights(ctx, view, (dark - 0.3) / 0.7);
  }

  drawLights(ctx, view, k) {
    const vis = view.visible(1), w = this.world;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = k;
    for (let y = vis.y0; y <= vis.y1; y++) for (let x = vis.x0; x <= vis.x1; x++) {
      const i = y * W + x, L = this.lightKind[w.objKind[i]];
      if (!L) continue;
      const px = x * TILE + 8, py = y * TILE + 14;
      if (L === 1) ctx.drawImage(this.lamp, px - 18, py - 18 - 18);
      else {
        // most windows are lit in the evening, fewer late at night
        const on = hash2(x, y, 11) < (this.hour() > 23 || this.hour() < 5 ? 0.25 : 0.55);
        if (on) ctx.drawImage(L === 3 ? this.big : this.window, px - (L === 3 ? 24 : 6) + (L === 3 ? 0 : (hash2(x, y, 12) - 0.5) * 6), py - (L === 3 ? 34 : 12));
      }
    }
    // stations glow; trains carry headlamps and lit carriages
    for (const s of this.game.stations.list) {
      if (s.x < vis.x0 - 4 || s.x > vis.x1 + 4 || s.y < vis.y0 - 4 || s.y > vis.y1 + 4) continue;
      ctx.drawImage(this.big, s.x * TILE + 8 - 24, s.y * TILE + 8 - 24);
    }
    const tr = this.game.trains;
    for (const t of tr.list) {
      for (let c = 0; c < t.cars.length; c++) {
        const P = tr.carPose(t, c);
        if (!P || P.x < vis.x0 * TILE - 60 || P.x > vis.x1 * TILE + 60 || P.y < vis.y0 * TILE - 60 || P.y > vis.y1 * TILE + 60) continue;
        if (tr.track.isTunnel(P.tile)) continue;
        const d = carDef(t.cars[c].type);
        if (d.passengers) ctx.drawImage(this.window, P.x - 6, P.y - 10);
        if (d.kind === 'engine') {
          // the lamp shines the way the engine faces (it may be pushing)
          const dir = t.flipped ? -1 : 1;
          const hx = P.x + Math.cos(P.a) * (d.L / 2 + 10) * dir, hy = P.y + Math.sin(P.a) * (d.L / 2 + 10) * dir;
          ctx.drawImage(this.head, hx - 18, hy - 18);
        }
      }
    }
    this.game.festivals?.lights(ctx, view, k, this.glow);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.flies) {
      if (!f.night) continue;
      ctx.globalAlpha = k * (0.4 + 0.6 * Math.max(0, Math.sin(f.ph)));
      ctx.drawImage(this.firefly, Math.round(f.x - 4), Math.round(f.y - 8));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Screen space: rain, snow, drifting petals and leaves.
  drawScreen(ctx, view) {
    if (view.scale < 1 || !this.drops.length) return;
    const dpr = view.dpr, kind = this.dropKind;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const px = Math.max(2, Math.round(view.scale / 1.5));
    if (kind === 'rain') {
      ctx.fillStyle = 'rgba(200,220,255,0.45)';
      for (const d of this.drops) for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(d.x - k * this.wind * 0.04 * px), Math.round(d.y - k * px * 2), px / 2 + 0.5, px * 2);
    } else {
      const cols = kind === 'snow' ? ['#ffffff', '#e8f0f7'] : kind === 'petal' ? ['#f29bb8', '#ffd0de'] : ['#e2683a', '#e0a52b', '#c4402c'];
      for (const d of this.drops) {
        ctx.fillStyle = cols[Math.floor(d.s * 10) % cols.length];
        const s = kind === 'snow' ? px : px;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), s, s);
        if (kind !== 'snow' && Math.sin(d.ph) > 0) ctx.fillRect(Math.round(d.x + s), Math.round(d.y), s, s);
      }
    }
    view.apply();
  }
}
