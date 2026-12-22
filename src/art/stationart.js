import { Pix, mix } from './pixel.js';
import { C } from './palette.js';

// Station buildings, platforms and their furniture, in three sizes.
const cache = new Map();

function roofRows(p, x0, y0, w, h, r, winter, inset = 2) {
  for (let y = 0; y < h; y++) {
    const ins = Math.max(0, Math.round(inset * (1 - y / (h - 1))));
    for (let x = x0 + ins; x < x0 + w - ins; x++) p.set(x, y0 + y, y === 0 ? r[3] : y === h - 1 ? r[0] : y % 2 ? r[2] : r[1]);
  }
  if (winter) for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + 3 + ((x * 5) % 3 === 0 ? 1 : 0); y++) if (p.get(x, y)) p.set(x, y, y === y0 ? C.snow3 : C.snow2);
}
function win(p, x, y, lit) {
  p.rect(x, y, 3, 4, C.wood0);
  p.rect(x + 1, y + 1, 1, 2, lit ? C.y3 : '#b4d8e8');
}
function clock(p, x, y) {
  p.rect(x, y, 5, 5, C.ink);
  p.rect(x + 1, y + 1, 3, 3, C.cream);
  p.set(x + 2, y + 1, C.ink); p.set(x + 2, y + 2, C.ink); p.set(x + 3, y + 2, C.ink);
}

const ROOF_G = ['#2e4a2c', '#3f6a3a', '#5a8a4a', '#80ac62'];
const ROOF_R = ['#7a2a22', '#a63c2e', '#c8553c', '#e07a52'];
const ROOF_S = ['#2c3e5c', '#3d5680', '#5675a3', '#7c9bc4'];

function halt(winter) {
  const p = new Pix(24, 22);
  roofRows(p, 1, 2, 22, 7, ROOF_G, winter, 2);
  for (const x of [3, 20]) p.vline(x, 9, 20, C.wood1);
  p.rect(4, 9, 16, 9, mix(C.wood2, '#000000', 0.15));
  p.rect(5, 10, 14, 7, C.wood3);
  p.rect(6, 15, 12, 2, C.wood1); // bench
  p.vline(7, 17, 19, C.wood0); p.vline(16, 17, 19, C.wood0);
  p.rect(8, 11, 8, 2, C.cream); // timetable
  p.outline(C.ink);
  return { pix: p, ax: 12, ay: 21 };
}

function station(winter) {
  const p = new Pix(44, 30);
  const wall = ['#c9b48a', '#e9dbb4'];
  roofRows(p, 1, 6, 42, 9, ROOF_R, winter, 3);
  p.rect(30, 1, 3, 6, C.st1); p.hline(30, 32, 1, winter ? C.snow3 : C.st3); // chimney
  p.rect(3, 15, 38, 14, wall[1]);
  p.hline(3, 40, 15, wall[0]); p.hline(3, 40, 28, wall[0]);
  for (let x = 3; x <= 40; x += 6) p.vline(x, 15, 28, C.wood1); // timber frame
  for (const x of [6, 12, 29, 35]) win(p, x, 19, false);
  p.rect(19, 19, 6, 10, C.wood0); p.rect(20, 20, 4, 9, C.wood1); // doors
  clock(p, 19, 8);
  // canopy over the platform side
  for (let x = 0; x < 44; x++) p.set(x, 29, x % 3 ? C.wood1 : C.wood0);
  p.outline(C.ink);
  return { pix: p, ax: 22, ay: 29 };
}

function grand(winter) {
  const p = new Pix(48, 46);
  const brick = ['#7a3226', '#a84e38', '#c46a4c'];
  // clock tower
  p.rect(19, 4, 10, 20, brick[1]);
  for (let y = 4; y < 24; y += 3) p.hline(19, 28, y, brick[0]);
  roofRows(p, 18, 0, 12, 5, ROOF_S, winter, 4);
  clock(p, 21, 8);
  // main hall with a great arched window
  roofRows(p, 0, 18, 48, 8, ROOF_S, winter, 2);
  p.rect(2, 26, 44, 19, brick[1]);
  for (let y = 26; y < 45; y += 3) for (let x = 2 + ((y / 3) % 2) * 2; x < 46; x += 4) p.set(x, y, brick[0]);
  p.hline(2, 45, 26, brick[2]); p.hline(2, 45, 44, brick[0]);
  // arch
  for (let y = 29; y < 44; y++) {
    const half = y < 33 ? Math.round(Math.sqrt(Math.max(0, 16 - (33 - y) ** 2)) * 1.5) : 6;
    for (let x = 24 - half; x < 24 + half; x++) p.set(x, y, (x + y) % 4 === 0 ? C.cream : y > 37 && x > 21 && x < 27 ? C.wood0 : '#b4d8e8');
  }
  for (const x of [6, 12, 33, 39]) win(p, x, 31, false);
  for (const x of [6, 12, 33, 39]) win(p, x, 38, false);
  p.outline(C.ink);
  return { pix: p, ax: 24, ay: 45 };
}

function seaside(winter) {
  const p = new Pix(40, 30);
  // white weatherboard with a striped blue roof and a little bell tower
  for (let y = 0; y < 9; y++) {
    const ins = Math.round(3 * (1 - y / 8));
    for (let x = 1 + ins; x < 39 - ins; x++) p.set(x, 8 + y, y === 0 ? '#7c9bc4' : (x >> 2) % 2 ? '#3d5680' : '#f4f0e6');
  }
  if (winter) for (let x = 2; x < 38; x++) { p.set(x, 8, C.snow3); p.set(x, 9, C.snow2); }
  p.rect(17, 2, 6, 6, '#f4f0e6'); p.hline(16, 23, 1, '#3d5680'); p.set(19, 0, '#3d5680'); p.set(20, 0, '#3d5680');
  p.rect(19, 4, 2, 2, C.y1); // the bell
  p.rect(3, 17, 34, 12, '#f4f0e6');
  for (let y = 18; y < 29; y += 2) p.hline(3, 36, y, '#dcd6ca');
  for (const x of [6, 12, 25, 31]) { p.rect(x, 20, 4, 5, '#3d5680'); p.rect(x + 1, 21, 2, 3, '#b4d8e8'); }
  p.rect(17, 20, 6, 9, '#3d5680'); p.rect(18, 21, 4, 8, '#5675a3');
  p.rect(4, 26, 2, 2, C.r2); p.rect(34, 26, 2, 2, C.y2); // buckets & spades
  p.outline(C.ink);
  return { pix: p, ax: 20, ay: 29 };
}

function chalet(winter) {
  const p = new Pix(42, 32);
  // dark timber under a deep overhanging roof, with a flowery balcony
  for (let y = 0; y < 12; y++) {
    const half = 3 + y * 1.6;
    for (let x = Math.round(21 - half); x <= Math.round(21 + half); x++) p.set(x, y, y === 11 ? '#3a2416' : x < 21 ? '#6e4128' : '#4a2c1f');
  }
  if (winter) for (let y = 0; y < 11; y++) { const half = 3 + y * 1.6; for (let x = Math.round(21 - half); x <= Math.round(21 + half); x++) if (y < 9 || (x * 3) % 4) p.set(x, y, y % 4 === 3 ? C.snow2 : C.snow3); }
  p.rect(6, 12, 30, 19, '#93592f');
  for (let x = 6; x < 36; x += 3) p.vline(x, 12, 30, '#7a4a2a');
  p.hline(5, 36, 19, '#4a2c1f'); p.hline(5, 36, 20, C.wood3); // balcony rail
  for (let x = 7; x < 35; x += 2) p.set(x, 18, winter ? C.snow3 : x % 4 === 1 ? C.r2 : C.pk2); // geraniums
  for (const x of [9, 28]) { p.rect(x, 13, 4, 4, C.cream); p.rect(x + 1, 14, 2, 2, '#b4d8e8'); }
  for (const x of [9, 28]) { p.rect(x, 23, 4, 5, C.cream); p.rect(x + 1, 24, 2, 3, '#b4d8e8'); }
  p.rect(18, 22, 6, 9, '#4a2c1f'); p.rect(19, 23, 4, 8, '#6e4128');
  clock(p, 19, 13);
  p.outline(C.ink);
  return { pix: p, ax: 21, ay: 31 };
}

function sakura(winter) {
  const p = station(winter).pix;
  // the timber station under a canopy of cherry blossom
  const pink = winter ? [C.snow2, C.snow3, C.snow1] : ['#d9668f', '#f29bb8', '#ffd0de'];
  for (const [cx, cy, r] of [[5, 10, 6], [38, 10, 6], [10, 5, 5], [33, 5, 5]]) {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.2);
      if (d > r || x < 0 || x >= p.w || y < 0) continue;
      p.set(x, y, d > r - 1 ? pink[0] : (x + y) % 3 ? pink[1] : pink[2]);
    }
  }
  p.outline(C.ink);
  return { pix: p, ax: 22, ay: 29 };
}

export const STYLES = {
  halt: { name: 'Country halt' },
  station: { name: 'Timber station' },
  grand: { name: 'Grand brick station' },
  seaside: { name: 'Seaside station' },
  chalet: { name: 'Alpine chalet' },
  sakura: { name: 'Cherry blossom', lock: 'sakura' },
};

// Window boxes along the platform edge, for stations with flowers.
export function drawFlowers(ctx, x, y, len, vertical, season) {
  if (season === 'winter') return;
  const cols = season === 'autumn' ? ['#ea8a3a', '#c9612a'] : ['#d24a35', '#f29bb8', '#f7d04a', '#a96cc4'];
  for (let k = 3; k < len - 3; k += 6) {
    const px = vertical ? x : x + k, py = vertical ? y + k : y;
    ctx.fillStyle = '#6e4128'; ctx.fillRect(px, py, vertical ? 3 : 4, vertical ? 4 : 3);
    ctx.fillStyle = '#3f8a3c'; ctx.fillRect(px, py, vertical ? 1 : 4, vertical ? 4 : 1);
    ctx.fillStyle = cols[(k / 6) % cols.length | 0]; ctx.fillRect(px + (vertical ? 0 : 1), py + (vertical ? 1 : 0), 1, 1); ctx.fillRect(px + (vertical ? 0 : 3), py + (vertical ? 3 : 0), 1, 1);
  }
}

export function stationSprite(style, season) {
  const key = style + season;
  let s = cache.get(key);
  if (!s) {
    const winter = season === 'winter';
    s = style === 'grand' ? grand(winter) : style === 'station' ? station(winter) : style === 'seaside' ? seaside(winter) : style === 'chalet' ? chalet(winter) : style === 'sakura' ? sakura(winter) : halt(winter);
    s.canvas = s.pix.canvas();
    cache.set(key, s);
  }
  return s;
}

// A stone platform strip with a painted edge, lamps and a bench, `len` px long.
export function drawPlatform(ctx, x, y, len, vertical, edgeAt, season) {
  const winter = season === 'winter';
  const w = 9;
  ctx.fillStyle = winter ? C.snow2 : C.st3;
  if (!vertical) ctx.fillRect(x, y, len, w); else ctx.fillRect(x, y, w, len);
  ctx.fillStyle = winter ? C.snow1 : C.st2;
  for (let k = 0; k < len; k += 6) { if (!vertical) ctx.fillRect(x + k, y, 1, w); else ctx.fillRect(x, y + k, w, 1); }
  // edge: a dark coping stone and a white safety line facing the rails
  ctx.fillStyle = C.st0;
  if (!vertical) ctx.fillRect(x, edgeAt === 'bottom' ? y + w - 1 : y, len, 1); else ctx.fillRect(edgeAt === 'right' ? x + w - 1 : x, y, 1, len);
  ctx.fillStyle = C.white;
  if (!vertical) ctx.fillRect(x, edgeAt === 'bottom' ? y + w - 3 : y + 2, len, 1); else ctx.fillRect(edgeAt === 'right' ? x + w - 3 : x + 2, y, 1, len);
}
