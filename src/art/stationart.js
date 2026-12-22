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

export function stationSprite(style, season) {
  const key = style + season;
  let s = cache.get(key);
  if (!s) {
    const winter = season === 'winter';
    s = style === 'grand' ? grand(winter) : style === 'station' ? station(winter) : halt(winter);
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
