import { Pix, bayer, mix } from './pixel.js';
import { C, SEASON } from './palette.js';
import { Rng } from '../core/rng.js';
import { BUILDINGS, BUILDING_KINDS } from './buildings.js';
import { DECOR } from './decor.js';

// Generated pixel art for the valley's natural objects, per season.
// Each sprite has an anchor (ax, ay): the pixel that sits on the tile's base.

const cache = new Map();

export function objectSprite(kind, season, variant) {
  const v = BUILDING_KINDS.has(kind) ? variant % 24 : variant % 4;
  const key = kind + '|' + season + '|' + v;
  let s = cache.get(key);
  if (!s) {
    const fn = MAKERS[kind];
    if (!fn) return null;
    s = fn(SEASON[season], season, new Rng(v * 977 + kind.length * 31 + 7), v);
    s.canvas = s.pix.canvas();
    cache.set(key, s);
  }
  return s;
}

// Shade a set of overlapping blobs with a 5-step ramp, light from the top-left.
function canopy(p, blobs, ramp, rng, { speckle = 0, outline = true } = {}) {
  const lx = -0.55, ly = -0.75;
  const tmp = new Pix(p.w, p.h);
  const level = new Float32Array(p.w * p.h).fill(-1);
  for (const b of blobs) {
    tmp.ellipse(b.x, b.y, b.rx, b.ry, (nx, ny, x, y) => {
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const l = -(nx * lx + ny * ly) * 0.75 + nz * 0.45;
      const i = y * p.w + x;
      if (l > level[i]) level[i] = l;
      return '#000000';
    });
  }
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const l = level[y * p.w + x];
    if (l < -0.5) continue;
    // ordered dither between bands for that soft-but-crisp farm-game look
    const t = Math.max(0, Math.min(0.999, (l + 0.55) / 1.3 + (bayer(x, y) - 0.5) * 0.1));
    let idx = Math.floor(t * 4) + 1; // 1..4 (0 reserved for outline)
    if (rng.next() < speckle && idx > 1) idx -= 1; // leafy speckle
    p.set(x, y, ramp[Math.min(4, idx)]);
  }
  // leaf clumps: little highlight arcs in the upper-left
  for (const b of blobs) {
    for (let k = 0; k < 3; k++) {
      const cx = Math.round(b.x - b.rx * 0.35 + rng.float(-2, 2)), cy = Math.round(b.y - b.ry * 0.4 + rng.float(-2, 2));
      if (p.filled(cx, cy)) { p.set(cx, cy, ramp[4]); p.set(cx + 1, cy, ramp[4]); p.set(cx - 1, cy + 1, ramp[3]); }
    }
  }
  if (outline) p.outline(mix(ramp[0], C.ink, 0.2));
}

function trunk(p, x, top, bottom, w, bark = [C.wood0, C.wood1, C.wood2]) {
  for (let y = top; y <= bottom; y++) {
    const ww = w + (y > bottom - 2 ? 2 : 0);
    const x0 = Math.round(x - ww / 2);
    for (let i = 0; i < ww; i++) {
      const c = i === 0 ? bark[0] : i === ww - 1 ? bark[0] : i === 1 ? bark[2] : bark[1];
      p.set(x0 + i, y, c);
    }
  }
}

function broadleaf(s, season, rng, v, opts = {}) {
  const p = new Pix(34, 46);
  const ramp = opts.ramp || s.leaf;
  const bark = opts.bark || [C.wood0, C.wood1, C.wood2];
  if (season === 'winter' && !opts.evergreen) return bare(p, rng, bark);
  trunk(p, 17, 26, 44, 4, bark);
  const blobs = [{ x: 17, y: 17, rx: 13, ry: 11 }];
  for (let i = 0; i < 4 + (v % 2); i++) {
    const a = rng.float(0, Math.PI * 2);
    blobs.push({ x: 17 + Math.cos(a) * 7, y: 17 + Math.sin(a) * 5.5 - 1, rx: rng.float(6, 8.5), ry: rng.float(5.5, 7.5) });
  }
  canopy(p, blobs, ramp, rng);
  if (opts.fruit) {
    for (let i = 0; i < 7; i++) {
      const fx = Math.round(rng.float(7, 27)), fy = Math.round(rng.float(10, 26));
      if (!p.filled(fx, fy) || !p.filled(fx + 1, fy + 1)) continue;
      p.set(fx, fy, opts.fruit[0]); p.set(fx + 1, fy, opts.fruit[0]);
      p.set(fx, fy + 1, opts.fruit[1]); p.set(fx + 1, fy + 1, opts.fruit[1]);
      p.set(fx, fy, C.white);
    }
  }
  return { pix: p, ax: 17, ay: 44 };
}

function bare(p, rng, bark) {
  trunk(p, 17, 24, 44, 4, bark);
  // branching limbs, dusted with snow on top
  const limb = (x, y, ang, len, w) => {
    for (let i = 0; i < len; i++) {
      const xx = Math.round(x + Math.cos(ang) * i), yy = Math.round(y + Math.sin(ang) * i);
      p.set(xx, yy, bark[1]);
      if (w > 1) p.set(xx + 1, yy, bark[0]);
      if (i % 3 === 0) p.set(xx, yy - 1, C.snow3);
    }
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    if (len > 4) {
      limb(ex, ey, ang - 0.5 + rng.float(-0.2, 0.2), len * 0.62, 1);
      limb(ex, ey, ang + 0.45 + rng.float(-0.2, 0.2), len * 0.58, 1);
    }
  };
  limb(17, 26, -Math.PI / 2 - 0.7, 11, 2);
  limb(17, 25, -Math.PI / 2 + 0.6, 10, 2);
  limb(17, 22, -Math.PI / 2, 9, 2);
  p.outline(mix(bark[0], C.ink, 0.5));
  // a little snow drift at the base
  for (let x = 12; x <= 22; x++) p.set(x, 44, x % 3 ? C.snow2 : C.snow1);
  return { pix: p, ax: 17, ay: 44 };
}

function pine(s, season, rng) {
  const p = new Pix(30, 48);
  const ramp = s.pine;
  trunk(p, 15, 38, 46, 3);
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const top = 4 + t * 8, bottom = top + 13, half = 5 + t * 2.6;
    for (let y = top; y <= bottom; y++) {
      const f = (y - top) / (bottom - top);
      const hw = Math.max(1, half * f);
      for (let x = Math.round(15 - hw); x <= Math.round(15 + hw); x++) {
        // jagged needle edge on the bottom rows
        if (y === bottom && (x + t) % 2) continue;
        const side = (x - 15) / (hw + 0.01);
        const l = -side * 0.6 + (1 - f) * 0.3 + (bayer(x, y) - 0.5) * 0.3;
        const idx = l > 0.25 ? 2 : l > -0.25 ? 1 : 0;
        p.set(x, y, ramp[idx]);
      }
    }
    if (season === 'winter') {
      for (let x = Math.round(15 - half * 0.55); x <= Math.round(15 + half * 0.4); x++) {
        p.set(x, top + 5 + ((x * 7) % 2), C.snow3);
        p.set(x, top + 6, C.snow2);
      }
      p.set(15, top, C.snow3);
    } else {
      for (let k = 0; k < 3; k++) p.set(Math.round(15 - rng.float(1, half * 0.7)), top + Math.round(rng.float(4, 11)), ramp[3]);
    }
  }
  p.outline(mix(ramp[0], C.ink, 0.25));
  return { pix: p, ax: 15, ay: 46 };
}

function birch(s, season, rng, v) {
  const r = broadleaf(s, season, rng, v, { bark: ['#6d6a66', '#e8e4dc', '#ffffff'] });
  // birch bark marks
  const p = r.pix;
  for (let y = 27; y < 44; y += 3) p.set(16 + (y % 2), y, C.ink2);
  return r;
}

function bush(s, season, rng, v) {
  const p = new Pix(20, 16);
  const ramp = season === 'winter' ? ['#40503f', '#58705a', '#7a957a', C.snow2, C.snow3] : s.leaf;
  canopy(p, [{ x: 10, y: 9, rx: 8.5, ry: 6 }, { x: 6, y: 10, rx: 5, ry: 4.5 }, { x: 14, y: 10, rx: 5, ry: 4.5 }], ramp, rng);
  if (season !== 'winter' && v % 2 === 0) {
    const berry = season === 'autumn' ? C.p2 : C.r2;
    for (let i = 0; i < 4; i++) {
      const x = Math.round(rng.float(4, 16)), y = Math.round(rng.float(6, 12));
      if (p.filled(x, y)) { p.set(x, y, berry); p.set(x, y - 1, C.white); }
    }
  }
  return { pix: p, ax: 10, ay: 15 };
}

function rock(s, season, rng, v, big = false) {
  const p = new Pix(big ? 26 : 16, big ? 20 : 12);
  const cx = p.w / 2, cy = p.h / 2 + 1;
  const ramp = [C.st0, C.st1, C.st2, C.st3, C.st4];
  canopy(p, [{ x: cx, y: cy, rx: p.w / 2 - 1.5, ry: p.h / 2 - 1.5 }, { x: cx + (big ? 4 : 2), y: cy - 1, rx: p.w / 3, ry: p.h / 3 }], ramp, rng, { speckle: 0.02 });
  // a crack and some moss or snow
  for (let i = 0; i < (big ? 5 : 3); i++) p.set(Math.round(cx - 1 + i * 0.6), Math.round(cy - 1 + i), C.st0);
  const top = season === 'winter' ? C.snow3 : season === 'autumn' ? C.y0 : s.grass[2];
  for (let x = 2; x < p.w - 2; x++) {
    for (let y = 1; y < p.h; y++) {
      if (p.filled(x, y) && p.get(x, y) !== p.get(0, 0)) {
        if (season === 'winter' || (x + y + v) % 3 === 0) p.set(x, y + 1, top);
        break;
      }
    }
  }
  return { pix: p, ax: Math.round(cx), ay: p.h - 2 };
}

function stump(s, season) {
  const p = new Pix(16, 12);
  p.ellipse(8, 8, 6, 3.5, C.wood1);
  p.rect(2, 4, 12, 4, C.wood1);
  p.ellipse(8, 4, 6, 2.5, C.wood3);
  p.ellipse(8, 4, 3.5, 1.4, C.wood4);
  p.set(8, 4, C.wood2);
  for (let x = 3; x < 13; x += 3) p.vline(x, 5, 8, C.wood0);
  if (season === 'winter') p.hline(4, 11, 2, C.snow3);
  p.outline(C.ink2);
  return { pix: p, ax: 8, ay: 10 };
}

function driftwood() {
  const p = new Pix(20, 8);
  p.rect(2, 3, 16, 3, C.st3);
  p.hline(3, 16, 3, C.st4);
  p.set(14, 2, C.st3); p.set(15, 1, C.st3);
  p.outline(C.st0);
  return { pix: p, ax: 10, ay: 6 };
}

function shell(s, season, rng, v) {
  const p = new Pix(8, 6);
  const c = [C.pk2, C.cream, C.o3, C.white][v % 4];
  p.ellipse(4, 3, 3, 2.2, c);
  p.set(3, 2, C.white); p.vline(4, 2, 4, C.sa0);
  p.outline(C.sa0);
  return { pix: p, ax: 4, ay: 5 };
}

const MAKERS = {
  oak: (s, season, rng, v) => broadleaf(s, season, rng, v),
  maple: (s, season, rng, v) => broadleaf(s, season, rng, v, { ramp: season === 'autumn' ? ['#5c1a16', '#8e2a22', '#c4402c', '#e2683a', '#f59a52'] : s.leaf }),
  cherry: (s, season, rng, v) => broadleaf(s, season, rng, v, { ramp: s.blossom, bark: ['#3b2624', '#5a3a33', '#7a5245'] }),
  apple: (s, season, rng, v) => broadleaf(s, season, rng, v, { fruit: season === 'summer' || season === 'autumn' ? [C.r2, C.r1] : null }),
  birch,
  pine,
  bush,
  rock: (s, season, rng, v) => rock(s, season, rng, v, false),
  boulder: (s, season, rng, v) => rock(s, season, rng, v, true),
  stump,
  driftwood,
  shell,
  ...BUILDINGS,
  ...DECOR,
};

// Which objects block track (everything except tiny beach finds).
export const SMALL = new Set(['shell', 'driftwood', 'gnome']);
