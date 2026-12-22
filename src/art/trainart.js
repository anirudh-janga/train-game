import { mix } from './pixel.js';
import { C } from './palette.js';

// Trains are little 3D models made of height fields: for each point on the
// car's floor plan, how tall it is and what colour. They're rendered as pixel
// sprites in 32 headings with an oblique, three-quarter view (height lifts a
// pixel up the screen), so they stay crisp at every angle on curves.

export const DIRS = 32;

export const PAINTS = {
  green: { name: 'Meadow green', body: '#3f7a3a', dark: '#2a5528', light: '#5f9e4e', trim: '#e0a52b' },
  red: { name: 'Postbox red', body: '#a3302c', dark: '#6e1f22', light: '#d24a35', trim: '#f7d04a' },
  blue: { name: 'Lake blue', body: '#3e57a8', dark: '#28366e', light: '#5f84d6', trim: '#f4e7c5' },
  black: { name: 'Coal black', body: '#34323d', dark: '#1f1d26', light: '#55525f', trim: '#d24a35' },
  maroon: { name: 'Plum maroon', body: '#6e2a3e', dark: '#4a1b2a', light: '#93405a', trim: '#e0a52b' },
  cream: { name: 'Seaside cream', body: '#ecdcb0', dark: '#c9b48a', light: '#fff4d2', trim: '#3e57a8' },
  yellow: { name: 'Buttercup', body: '#e0a52b', dark: '#a8701c', light: '#f7d04a', trim: '#34323d' },
  gold: { name: 'Gold leaf', lock: 'gold', body: '#c9962a', dark: '#8a6418', light: '#f2d36a', trim: '#2a1d1b' },
  royal: { name: 'Royal purple', lock: 'royal', body: '#5a2f7a', dark: '#3a1d52', light: '#8a5aaa', trim: '#f2d36a' },
  aurora: { name: 'Aurora', lock: 'aurora', body: '#2f8a7a', dark: '#2a4a7a', light: '#7ae0b0', trim: '#c88ae0' },
  teal: { name: 'Kingfisher teal', body: '#2f7f86', dark: '#1d555c', light: '#4fa7ad', trim: '#f07a4f' },
};

const ROOF = '#4b4652', ROOF_L = '#6d6774', CHASSIS = '#2a2730', WHEEL = '#1b1a20';
const GLASS = '#b4d8e8', GLASS_L = '#fff08a';

// Each car: length L and width Wd (pixels), a height field hgt(u, v) where u
// runs from the back (-L/2) to the front (+L/2) and v across, and a colour
// function col(u, v, z, top, paint, opts).
const box = (L, Wd) => (u, v) => Math.abs(u) <= L / 2 && Math.abs(v) <= Wd / 2;

function chassisSide(z) {
  return z <= 0 ? WHEEL : z <= 1 ? CHASSIS : null;
}

const CARS = {
  // --- engines ---------------------------------------------------------
  tank: {
    name: 'Bramble', kind: 'engine', steam: true, speed: 38, price: 0, L: 22, Wd: 10, chimney: 7.5,
    blurb: 'A cheerful little tank engine. Free, and never in a hurry.',
    hgt(u, v) {
      const a = Math.abs(v);
      if (a > 5 || Math.abs(u) > 11) return -1;
      if (u > 9.5) return 2; // buffer beam
      if (u < -3.5) return 7; // cab
      if (Math.hypot(u - 7, v) < 1.7) return 9; // chimney
      if (Math.hypot(u - 1, v) < 1.8) return 7; // dome
      if (a < 3.3) return 6; // boiler
      return 4; // side tanks
    },
    col(u, v, z, top, p) {
      const a = Math.abs(v);
      if (u > 9.5) return top ? p.trim : C.r1;
      if (Math.hypot(u - 7, v) < 1.7) return top ? C.ink : CHASSIS;
      if (Math.hypot(u - 1, v) < 1.8) return top ? p.trim : p.body;
      if (u < -3.5) {
        if (top) return u < -10 || a > 4.4 ? p.dark : ROOF;
        if (z >= 4 && z <= 5 && (u > -6 && u < -4.5)) return GLASS;
        return chassisSide(z) || p.body;
      }
      if (top) return a < 3.3 ? (v < -1.2 ? p.light : v > 1.6 ? p.dark : p.body) : p.dark;
      if (z === 3 && a >= 3.3) return p.trim;
      return chassisSide(z) || p.body;
    },
  },
  express: {
    name: 'Kingfisher', kind: 'engine', steam: true, speed: 54, price: 250, L: 28, Wd: 10, chimney: 10, tender: true,
    blurb: 'A long-boilered express engine with a coal tender. Fast and proud.',
    hgt(u, v) {
      const a = Math.abs(v);
      if (a > 5 || Math.abs(u) > 14) return -1;
      if (u > 12.5) return 2;
      if (u < -7) return 8; // cab
      if (Math.hypot(u - 9.5, v) < 1.8) return 9;
      if (Math.hypot(u - 2, v) < 1.9) return 8;
      if (Math.hypot(u + 3, v) < 1.4) return 7; // safety valves
      if (a < 3.4) return 6;
      return 2; // running plate
    },
    col(u, v, z, top, p) {
      const a = Math.abs(v);
      if (u > 12.5) return top ? p.trim : C.r1;
      if (Math.hypot(u - 9.5, v) < 1.8) return top ? C.ink : CHASSIS;
      if (Math.hypot(u - 2, v) < 1.9 || Math.hypot(u + 3, v) < 1.4) return top ? p.trim : p.body;
      if (u < -7) {
        if (top) return a > 4.4 ? p.dark : ROOF;
        if (z >= 4 && z <= 6 && u > -10 && u < -8) return GLASS;
        return chassisSide(z) || p.body;
      }
      if (a < 3.4) {
        if (top) return Math.round(u) % 6 === 0 ? p.trim : v < -1.2 ? p.light : v > 1.6 ? p.dark : p.body;
        return chassisSide(z) || (Math.round(u) % 6 === 0 ? p.trim : p.body);
      }
      // running plate with big driving wheels showing at the side
      if (top) return CHASSIS;
      return Math.abs(((u + 40) % 7) - 3.5) < 2.6 ? C.r1 : WHEEL;
    },
  },
  diesel: {
    name: 'Otter', kind: 'engine', steam: false, speed: 48, price: 120, L: 26, Wd: 10,
    blurb: 'A friendly diesel with a cab at each end and a gentle rumble.',
    hgt(u, v) {
      const a = Math.abs(v), e = 13 - Math.abs(u);
      if (a > 5 || e < 0) return -1;
      if (e < 1.5 && a > 3.2) return -1; // rounded corners
      if (e < 4) return 6;
      return 6;
    },
    col(u, v, z, top, p) {
      const a = Math.abs(v), e = 13 - Math.abs(u);
      if (top) {
        if (e < 4) return a < 3.5 && e > 1.2 && e < 3.2 ? GLASS : p.body;
        if (a < 2 && Math.round(u) % 3 === 0) return ROOF; // grilles
        return a > 4 ? p.dark : p.light;
      }
      if (z >= 4 && e > 1 && e < 3.5) return GLASS;
      if (z === 2) return p.trim;
      return chassisSide(z) || p.body;
    },
  },
  railcar: {
    name: 'Dragonfly', kind: 'engine', steam: false, speed: 46, price: 400, L: 26, Wd: 10, paintDefault: 'cream',
    blurb: 'A seaside railcar with windows all along. Carries passengers itself.',
    passengers: 1,
    hgt(u, v) {
      const a = Math.abs(v), e = 13 - Math.abs(u);
      if (a > 5 || e < 0) return -1;
      if (e < 1.5 && a > 3) return -1;
      return 7;
    },
    col(u, v, z, top, p) {
      const a = Math.abs(v), e = 13 - Math.abs(u);
      if (top) {
        if (e < 2.5 && a < 3.5) return GLASS;
        return a > 4 ? p.dark : a < 1.2 ? ROOF_L : ROOF;
      }
      if (z >= 4 && z <= 5) return (Math.round(u) + 40) % 4 === 0 ? p.dark : GLASS;
      if (z <= 3 && z >= 2) return p.trim;
      return chassisSide(z) || p.body;
    },
  },
  // --- tender and cars -------------------------------------------------
  tender: {
    name: 'Tender', kind: 'tender', L: 15, Wd: 10,
    hgt(u, v) { return box(15, 10)(u, v) ? (Math.abs(v) < 3.6 && u > -5 ? 6 : 5) : -1; },
    col(u, v, z, top, p) {
      if (top) return Math.abs(v) < 3.6 && u > -5 ? ((Math.round(u * 1.7 + v * 2.3) & 3) === 0 ? '#55525f' : C.ink) : p.dark;
      if (z === 3) return p.trim;
      return chassisSide(z) || p.body;
    },
  },
  coach: {
    name: 'Coach', kind: 'car', passengers: 1, L: 24, Wd: 10, paintable: true,
    blurb: 'Passengers ride in comfort. Earns at every station.',
    hgt(u, v) { return box(24, 10)(u, v) ? 7 : -1; },
    col(u, v, z, top, p) {
      const a = Math.abs(v);
      if (top) return Math.abs(u) > 11 ? p.dark : a < 1.2 ? ROOF_L : (Math.round(u) + 40) % 6 === 0 && a < 3 ? ROOF_L : ROOF;
      if (z === 7) return ROOF;
      if (z >= 4 && z <= 5) return (Math.round(u) + 40) % 4 === 0 || Math.abs(u) > 10 ? p.body : GLASS;
      if (z === 3) return p.trim;
      return chassisSide(z) || p.body;
    },
  },
  diner: {
    name: 'Dining car', kind: 'car', passengers: 1.5, L: 24, Wd: 10, paintable: true,
    blurb: 'Tea and cake on the move. Passengers pay a little more.',
    hgt(u, v) { return box(24, 10)(u, v) ? 7 : -1; },
    col(u, v, z, top, p) {
      const a = Math.abs(v);
      if (top) return Math.abs(u) > 11 ? p.dark : a < 1.2 ? ROOF_L : ROOF;
      if (z >= 4 && z <= 5) return (Math.round(u) + 40) % 6 === 0 || Math.abs(u) > 10 ? p.body : (z === 5 ? GLASS_L : GLASS);
      if (z === 3) return p.trim;
      if (z === 6) return p.light;
      return chassisSide(z) || p.body;
    },
  },
  van: {
    name: 'Box van', kind: 'car', goods: 1, L: 18, Wd: 10,
    blurb: 'Carries parcels and produce from the farms to the towns.',
    hgt(u, v) { return box(18, 10)(u, v) ? 6 : -1; },
    col(u, v, z, top) {
      if (top) return Math.abs(v) < 1 ? '#c9c2b6' : '#a9a196';
      if ((Math.round(u) + 40) % 3 === 0) return '#6e4128';
      return chassisSide(z) || (Math.abs(u) < 2.5 && z >= 2 ? '#7a4a2a' : '#93592f');
    },
  },
  wagon: {
    name: 'Open wagon', kind: 'car', goods: 1, L: 18, Wd: 10, cargo: true,
    blurb: 'Logs, coal, hay or pumpkins, whatever the season brings.',
    hgt(u, v, cargo) {
      if (!box(18, 10)(u, v)) return -1;
      const rim = Math.abs(u) > 7.8 || Math.abs(v) > 3.8;
      if (rim) return 4;
      return cargo === 'logs' ? 5 : cargo === 'empty' ? 2 : 5 + (Math.abs(u) < 4 && Math.abs(v) < 2 ? 1 : 0);
    },
    col(u, v, z, top, p, cargo) {
      const rim = Math.abs(u) > 7.8 || Math.abs(v) > 3.8;
      if (rim) return top ? '#4a2c1f' : chassisSide(z) || ((Math.round(u) + 40) % 4 === 0 ? '#6e4128' : '#93592f');
      if (!top) return '#4a2c1f';
      if (cargo === 'logs') return (Math.round(v + 10) % 3 === 0) ? '#6e4128' : Math.abs(u) > 6.5 ? '#e0b77a' : '#93592f';
      if (cargo === 'hay') return (Math.round(u * 2 + v) & 3) ? '#f7d04a' : '#e0a52b';
      if (cargo === 'pumpkins') return ((Math.round(u) & 3) < 2) !== ((Math.round(v + 10) & 3) < 2) ? '#ea8a3a' : '#c9612a';
      if (cargo === 'coal') return (Math.round(u * 1.7 + v * 2.3) & 3) === 0 ? '#55525f' : C.ink;
      if (cargo === 'crates') return ((Math.round(u + 20) % 5) === 0 || (Math.round(v + 10) % 4) === 0) ? '#93592f' : '#d9a35a';
      if (cargo === 'fish') return ((Math.round(u * 2) + Math.round(v)) & 3) === 0 ? '#7fa3c4' : (Math.round(v + 10) & 1) ? '#bcd3e6' : '#a6c2dc';
      if (cargo === 'milk') return ((Math.round(u) & 3) === 0 || (Math.round(v + 10) & 3) === 0) ? '#c9c4bb' : '#f4f1ea';
      if (cargo === 'apples') return ((Math.round(u) + Math.round(v)) & 1) ? '#d24a35' : '#a3302c';
      return '#6e4128';
    },
  },
  tanker: {
    name: 'Milk tanker', kind: 'car', goods: 1, L: 18, Wd: 10,
    blurb: 'Fresh milk from the dairies, every morning.',
    hgt(u, v) {
      if (!box(18, 10)(u, v)) return -1;
      const a = Math.abs(v);
      if (Math.hypot(u, v) < 1.6) return 8;
      return a < 3.6 && Math.abs(u) < 8 ? 7 : 2;
    },
    col(u, v, z, top) {
      const a = Math.abs(v);
      if (Math.hypot(u, v) < 1.6) return top ? '#a6a2ab' : '#7f7c88';
      if (a < 3.6 && Math.abs(u) < 8) {
        if (top) return v < -1 ? '#ffffff' : v > 1.6 ? '#c9d8e6' : '#e8f0f7';
        return z === 4 ? '#3e57a8' : chassisSide(z) || '#e8f0f7';
      }
      return top ? CHASSIS : WHEEL;
    },
  },
  guard: {
    name: "Guard's van", kind: 'car', L: 16, Wd: 10,
    blurb: 'Every proper train ends with a guard and a red lamp.',
    hgt(u, v) {
      if (!box(16, 10)(u, v)) return -1;
      if (Math.abs(u) < 3 && Math.abs(v) < 4) return 9; // lookout
      return u < -5 ? 3 : 7;
    },
    col(u, v, z, top) {
      if (top) return Math.abs(u) < 3 && Math.abs(v) < 4 ? '#6d6774' : u < -5 ? '#6e4128' : '#4b4652';
      if (z >= 7 && z <= 8) return GLASS;
      if (u < -7.3 && z === 2) return '#d24a35';
      return chassisSide(z) || ((Math.round(u) + 40) % 3 === 0 ? '#6e1f22' : '#a3302c');
    },
  },
};

export const ENGINES = ['tank', 'diesel', 'express', 'railcar'];
export const CAR_TYPES = ['coach', 'diner', 'van', 'wagon', 'tanker', 'guard'];
export function carDef(type) { return CARS[type]; }

const cache = new Map();
const MAXZ = 10;

// Render a car at heading index d (0 = east, counter-clockwise in screen space
// is negative y). Returns { canvas, ox, oy }: draw at (x - ox, y - oy).
export function carSprite(type, paint, d, cargo = '') {
  const key = type + '|' + paint + '|' + d + '|' + cargo;
  let s = cache.get(key);
  if (s) return s;
  const def = CARS[type];
  const p = PAINTS[paint] || PAINTS.green;
  const ang = (d / DIRS) * Math.PI * 2;
  const cs = Math.cos(ang), sn = Math.sin(ang);
  const R = Math.ceil(Math.hypot(def.L, def.Wd) / 2) + 2;
  const w = R * 2, h = R * 2 + MAXZ;
  const cx = R, cy = R + MAXZ; // the car's centre on the ground
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const D = img.data;
  const filled = new Uint8Array(w * h);
  const hex = (col) => [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)];
  const hc = new Map();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // look down the view ray from the most southern (nearest) point
      for (let z = MAXZ; z >= 0; z--) {
        const gx = x + 0.5 - cx, gy = y + z + 0.5 - cy;
        const u = gx * cs + gy * sn, v = -gx * sn + gy * cs;
        const hh = def.hgt(u, v, cargo);
        if (hh < z) continue;
        let col = def.col(u, v, z, hh === z, p, cargo);
        if (!col) continue;
        // walls facing away from the light are a touch darker
        if (hh !== z) col = mix(col, '#000000', 0.12 + (sn > 0 ? 0 : 0.06));
        let rgb = hc.get(col);
        if (!rgb) { rgb = hex(col); hc.set(col, rgb); }
        const o = (y * w + x) * 4;
        D[o] = rgb[0]; D[o + 1] = rgb[1]; D[o + 2] = rgb[2]; D[o + 3] = 255;
        filled[y * w + x] = 1;
        break;
      }
    }
  }
  // a dark pixel outline, and a soft shadow on the ground to the south-east
  const ink = hex(C.ink);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (filled[y * w + x]) continue;
    if ((x > 0 && filled[y * w + x - 1]) || (x < w - 1 && filled[y * w + x + 1]) || (y > 0 && filled[(y - 1) * w + x]) || (y < h - 1 && filled[(y + 1) * w + x])) out[y * w + x] = 1;
  }
  for (let i = 0; i < w * h; i++) if (out[i]) { const o = i * 4; D[o] = ink[0]; D[o + 1] = ink[1]; D[o + 2] = ink[2]; D[o + 3] = 255; }
  g.putImageData(img, 0, 0);
  s = { canvas: c, ox: cx, oy: cy };
  cache.set(key, s);
  return s;
}

// Puffs of steam, pre-drawn in a few sizes.
const puffs = [];
export function puffSprite(k) {
  if (puffs[k]) return puffs[k];
  const r = 2 + k;
  const c = document.createElement('canvas');
  c.width = c.height = r * 2 + 2;
  const g = c.getContext('2d');
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const dx = x + 0.5 - r - 1, dy = y + 0.5 - r - 1, d = Math.hypot(dx, dy);
    if (d > r) continue;
    g.fillStyle = d > r - 1 ? '#c9d0d8' : dx + dy < -r * 0.4 ? '#ffffff' : '#eef2f6';
    g.fillRect(x, y, 1, 1);
  }
  puffs[k] = c;
  return c;
}

// Little people waiting on platforms.
const folk = new Map();
const SHIRTS = ['#d24a35', '#3e57a8', '#e0a52b', '#3f7a3a', '#a96cc4', '#f07a4f', '#2f7f86', '#f4e7c5'];
const HAIR = ['#2a1d1b', '#6e4128', '#e0a52b', '#93592f', '#cfcad0'];
export function personSprite(k, season) {
  const key = k + season;
  if (folk.has(key)) return folk.get(key);
  const c = document.createElement('canvas');
  c.width = 5; c.height = 9;
  const g = c.getContext('2d');
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const shirt = SHIRTS[k % SHIRTS.length], hair = HAIR[(k >> 3) % HAIR.length];
  const winter = season === 'winter';
  for (let x = 1; x < 4; x++) { px(x, 0, hair); px(x, 1, x === 2 ? '#f2c49b' : hair); px(x, 2, '#f2c49b'); }
  if (winter) { px(1, 3, '#d24a35'); px(2, 3, '#d24a35'); px(3, 3, '#d24a35'); }
  for (let y = winter ? 4 : 3; y < 6; y++) for (let x = 0; x < 5; x++) px(x, y, x === 0 || x === 4 ? (y > 4 ? '#f2c49b' : shirt) : shirt);
  for (let y = 6; y < 9; y++) { px(1, y, '#3d2a24'); px(3, y, '#3d2a24'); }
  if (k % 5 === 0) { px(4, 6, '#6e4128'); px(4, 7, '#6e4128'); } // a suitcase
  folk.set(key, c);
  return c;
}
