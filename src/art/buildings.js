import { Pix, mix } from './pixel.js';
import { C } from './palette.js';

// Pixel buildings for towns and farms, seen from the front and a little above
// like a storybook farm game. Sprites are 18 px wide (a tile plus eaves) and
// anchored at the middle of their base.

const ROOFS = [
  ['#7a2a22', '#a63c2e', '#c8553c', '#e07a52'], // red tile
  ['#2c3e5c', '#3d5680', '#5675a3', '#7c9bc4'], // blue slate
  ['#2e4a2c', '#3f6a3a', '#5a8a4a', '#80ac62'], // green
  ['#5a3a22', '#7a5230', '#9c6c3e', '#c08a52'], // brown shingle
  ['#3a3a44', '#55555f', '#71717c', '#9898a2'], // grey slate
  ['#6c5524', '#94762f', '#b8963f', '#d8b65a'], // thatch
];
const WALLS = [
  ['#c9b48a', '#e9dbb4', '#f6ecd0'], // cream plaster
  ['#b9b2a6', '#dcd6ca', '#f2eee6'], // whitewash
  ['#7a5230', '#9c6c3e', '#b98650'], // timber
  ['#7d7884', '#9e9aa6', '#bdb9c4'], // stone
  ['#8a3c2c', '#a84e38', '#c46a4c'], // brick
  ['#b98a5a', '#d8a874', '#ecc694'], // ochre
];
const AWNINGS = [[C.r1, C.cream], ['#3d6ea8', C.cream], ['#3f8a3c', C.cream], ['#d9a23a', '#7a4a1a'], ['#8a4a9a', C.cream]];

function snowRoof(p, x0, y0, w, h) {
  for (let x = x0; x < x0 + w; x++) {
    const depth = 2 + ((x * 7) % 3 === 0 ? 1 : 0) + Math.floor(h / 3);
    for (let y = y0; y < y0 + Math.min(h - 1, depth); y++) if (p.get(x, y)) p.set(x, y, y === y0 ? C.snow3 : C.snow2);
  }
}

// A front-facing roof: ridge highlight, shingle courses, dark eave.
function roof(p, x0, y0, w, h, r, winter, inset = 0) {
  for (let y = 0; y < h; y++) {
    const ins = Math.max(0, Math.round(inset * (1 - y / (h - 1))));
    for (let x = x0 + ins; x < x0 + w - ins; x++) {
      let c = y === 0 ? r[3] : y === h - 1 ? r[0] : (y % 2 === 0 ? r[1] : r[2]);
      if (y > 0 && y < h - 1 && (x + (y >> 1) * 2) % 4 === 0 && y % 2 === 1) c = r[1];
      p.set(x, y0 + y, c);
    }
  }
  if (winter) snowRoof(p, x0, y0, w, h);
}

function wall(p, x0, y0, w, h, wc) {
  for (let y = 0; y < h; y++) for (let x = x0; x < x0 + w; x++) {
    p.set(x, y0 + y, y === h - 1 ? wc[0] : x === x0 ? wc[0] : y === 0 ? mix(wc[1], '#000000', 0.25) : wc[1]);
  }
}

function windowAt(p, x, y, lit = false) {
  p.rect(x, y, 3, 3, C.wood0);
  p.set(x + 1, y + 1, lit ? C.y3 : '#b4d8e8');
  p.set(x + 1, y, C.wood0);
  p.set(x, y + 1, lit ? C.y2 : '#8cbcd4');
  p.set(x + 2, y + 1, lit ? C.y2 : '#8cbcd4');
  p.set(x + 1, y + 2, C.wood0);
}

function door(p, x, y, h, col = C.wood1) {
  p.rect(x, y, 3, h, C.wood0);
  p.rect(x + 1, y + 1, 1, h - 1, col);
  p.set(x + 1, y + Math.floor(h / 2), C.y2); // knob
}

function chimney(p, x, y, h, winter) {
  p.rect(x, y, 3, h, C.st1);
  p.hline(x, x + 2, y, winter ? C.snow3 : C.st3);
}

function finish(p, ax, ay) {
  p.outline(C.ink);
  return { pix: p, ax, ay };
}

function cottage(s, season, rng, v) {
  const p = new Pix(18, 26);
  const winter = season === 'winter';
  const r = ROOFS[v % ROOFS.length], w = WALLS[(v >> 2) % WALLS.length];
  chimney(p, 12 + (v % 2) * -9, 3, 5, winter);
  roof(p, 1, 6, 16, 10, r, winter, 2);
  wall(p, 2, 16, 14, 9, w);
  const dx = v % 3 === 0 ? 4 : 8;
  door(p, dx, 19, 6);
  windowAt(p, dx === 4 ? 10 : 3, 19);
  if (dx !== 4) windowAt(p, 12, 19);
  if (v % 5 === 1) { p.set(3, 24, C.r2); p.set(4, 24, C.pk2 || C.r2); p.set(14, 24, C.y2); } // window-box flowers
  return finish(p, 9, 25);
}

function townhouse(s, season, rng, v) {
  const p = new Pix(18, 34);
  const winter = season === 'winter';
  const r = ROOFS[[1, 4, 0, 3][v % 4]], w = WALLS[[4, 0, 3, 5, 1][(v >> 2) % 5]];
  chimney(p, 3 + (v % 2) * 10, 2, 5, winter);
  roof(p, 1, 5, 16, 8, r, winter, 1);
  wall(p, 2, 13, 14, 20, w);
  // a cornice between floors
  p.hline(2, 15, 21, w[0]);
  for (const x of [3, 7, 11]) { windowAt(p, x + (x === 7 ? 1 : 0), 15, (v + x) % 4 === 0); }
  windowAt(p, 3, 24);
  windowAt(p, 12, 24);
  door(p, 8, 26, 7, ['#3d5680', C.r1, '#3f6a3a', C.wood1][v % 4]);
  return finish(p, 9, 33);
}

function shop(s, season, rng, v) {
  const p = new Pix(18, 30);
  const winter = season === 'winter';
  const r = ROOFS[[0, 3, 4, 1][v % 4]], w = WALLS[[0, 5, 2, 1][(v >> 2) % 4]];
  const a = AWNINGS[v % AWNINGS.length];
  roof(p, 1, 3, 16, 8, r, winter, 1);
  wall(p, 2, 11, 14, 18, w);
  windowAt(p, 4, 13);
  windowAt(p, 11, 13);
  // sign board
  p.rect(5, 17, 8, 3, C.wood2);
  p.hline(6, 11, 18, C.cream);
  // striped awning over a big shop window
  for (let x = 1; x < 17; x++) for (let y = 20; y < 23; y++) p.set(x, y, ((x >> 1) % 2 === 0) ? a[0] : a[1]);
  p.hline(1, 16, 23, mix(a[0], '#000000', 0.3));
  p.rect(3, 24, 6, 4, '#b4d8e8');
  p.set(4, 25, C.white);
  door(p, 11, 23, 6);
  // goods outside: a crate of produce
  p.rect(13, 27, 3, 2, C.wood2);
  p.set(13, 26, [C.r2, C.o2, C.y2, '#7fbf4a'][v % 4]);
  p.set(14, 26, [C.y2, C.r2, '#7fbf4a', C.o2][v % 4]);
  return finish(p, 9, 29);
}

function church(s, season) {
  const p = new Pix(20, 48);
  const winter = season === 'winter';
  const st = WALLS[3], r = ROOFS[4];
  // nave behind
  roof(p, 1, 22, 18, 9, r, winter, 2);
  wall(p, 2, 31, 16, 16, st);
  windowAt(p, 4, 35, false);
  windowAt(p, 13, 35, false);
  // tower and spire
  for (let y = 0; y < 14; y++) {
    const half = Math.max(0, Math.round((y / 13) * 4));
    for (let x = 10 - half; x <= 9 + half; x++) p.set(x, 2 + y, x < 10 ? r[2] : r[1]);
  }
  p.set(9, 0, C.y2); p.set(9, 1, C.y1); // weathervane
  wall(p, 6, 16, 8, 31, st);
  // clock face
  p.rect(8, 19, 4, 4, C.cream);
  p.set(9, 20, C.ink); p.set(9, 21, C.ink); p.set(10, 21, C.ink);
  // arched door and a round window
  p.rect(8, 40, 4, 7, C.wood0);
  p.rect(9, 41, 2, 6, C.wood1);
  p.set(9, 30, C.b2); p.set(10, 30, C.r2); p.set(9, 31, C.y2); p.set(10, 31, C.b2);
  if (winter) snowRoof(p, 6, 16, 8, 2);
  return finish(p, 10, 47);
}

function hall(s, season) {
  const p = new Pix(20, 40);
  const winter = season === 'winter';
  const w = WALLS[0], r = ROOFS[1];
  roof(p, 1, 10, 18, 8, r, winter, 2);
  // clock turret
  p.rect(7, 2, 6, 8, w[1]);
  p.rect(8, 4, 4, 4, C.cream);
  p.set(10, 5, C.ink); p.set(10, 6, C.ink); p.set(11, 6, C.ink);
  p.hline(6, 13, 1, r[2]); p.hline(7, 12, 0, r[3]);
  wall(p, 2, 18, 16, 21, w);
  for (const x of [3, 8, 14]) windowAt(p, x === 8 ? 8 : x, 21, false);
  // columns and steps
  for (const x of [4, 7, 12, 15]) p.vline(x, 28, 36, C.white);
  p.hline(3, 16, 28, w[0]);
  p.rect(8, 31, 4, 6, C.wood0);
  p.hline(2, 17, 37, C.st3); p.hline(2, 17, 38, C.st2);
  // flag
  p.vline(16, 0, 6, C.wood0);
  p.rect(17, 0, 3, 2, C.r2);
  return finish(p, 10, 39);
}

function barn(s, season, rng, v) {
  const p = new Pix(20, 26);
  const winter = season === 'winter';
  const r = ROOFS[3], red = ['#6c2218', '#a8382a', '#c65040'];
  roof(p, 1, 3, 18, 9, r, winter, 3);
  wall(p, 2, 12, 16, 13, red);
  // big doors with the white cross
  p.rect(6, 15, 8, 10, red[0]);
  for (let k = 0; k < 8; k++) { p.set(6 + k, 15 + Math.round(k * 9 / 7), C.cream); p.set(13 - k, 15 + Math.round(k * 9 / 7), C.cream); }
  p.hline(6, 13, 15, C.cream); p.vline(6, 15, 24, C.cream); p.vline(13, 15, 24, C.cream);
  p.rect(9, 5, 2, 3, C.wood0); // hay loft
  if (v % 2) { p.set(3, 23, C.y2); p.set(4, 24, C.y2); p.set(16, 24, C.y1); } // straw
  return finish(p, 10, 25);
}

function stall(s, season, rng, v) {
  const p = new Pix(18, 20);
  const a = AWNINGS[v % AWNINGS.length];
  for (const x of [2, 15]) p.vline(x, 5, 18, C.wood1);
  for (let y = 2; y < 7; y++) for (let x = 1; x < 17; x++) {
    if (y === 2 && (x < 2 || x > 15)) continue;
    p.set(x, y, ((x >> 1) % 2 === 0) ? a[0] : a[1]);
  }
  for (let x = 1; x < 17; x += 2) p.set(x, 7, a[0]); // scalloped edge
  p.rect(2, 12, 14, 6, C.wood2);
  p.hline(2, 15, 12, C.wood3);
  const goods = [[C.r2, C.r1], [C.o2, C.y2], ['#7fbf4a', '#4f8a2c'], [C.y2, C.y1], ['#8a4a9a', C.pk2 || '#e0a0c0']][v % 5];
  for (let x = 3; x < 15; x++) p.set(x, 11, goods[(x + v) % 2]);
  for (let x = 4; x < 14; x += 2) p.set(x, 10, goods[0]);
  if (season === 'winter') { p.hline(1, 16, 2, C.snow3); p.hline(2, 15, 3, C.snow2); }
  return finish(p, 9, 19);
}

function well(s, season) {
  const p = new Pix(14, 18);
  roof(p, 1, 1, 12, 5, ROOFS[3], season === 'winter', 2);
  p.vline(2, 6, 11, C.wood1); p.vline(11, 6, 11, C.wood1);
  p.hline(3, 10, 8, C.wood0); p.vline(7, 8, 11, C.st0); // rope
  for (let y = 11; y < 17; y++) for (let x = 1; x < 13; x++) p.set(x, y, (x + (y >> 1)) % 3 === 0 ? C.st1 : C.st2);
  p.hline(2, 11, 11, C.st3);
  p.rect(4, 12, 6, 2, '#2a3a4a');
  return finish(p, 7, 17);
}

function lamp(s, season) {
  const p = new Pix(8, 22);
  p.vline(3, 6, 20, C.st0); p.vline(4, 6, 20, C.st1);
  p.rect(2, 1, 4, 5, C.st0);
  p.rect(3, 2, 2, 3, C.y3);
  p.hline(1, 6, 0, C.st0);
  p.hline(2, 5, 20, C.st0); p.hline(1, 6, 21, C.st0);
  if (season === 'winter') p.hline(1, 6, 0, C.snow3);
  return { pix: p, ax: 4, ay: 21 };
}

function fence(s, season) {
  const p = new Pix(16, 10);
  for (const x of [1, 8, 14]) p.vline(x, 1, 9, C.wood1);
  p.hline(0, 15, 3, C.wood2); p.hline(0, 15, 6, C.wood2);
  p.hline(0, 15, 4, C.wood0);
  if (season === 'winter') { p.hline(0, 15, 2, C.snow3); }
  return { pix: p, ax: 8, ay: 9 };
}

function haystack(s, season) {
  const p = new Pix(16, 20);
  // a tall rounded rick of hay, bound with a band of rope
  p.ellipse(8, 11, 7, 8, (nx, ny, x, y) => (y % 3 === 0 && (x + y) % 2 ? C.y1 : nx + ny < -0.5 ? C.y3 : nx + ny < 0.4 ? C.y2 : C.y1));
  p.hline(2, 13, 12, C.o1);
  p.hline(1, 14, 18, C.y0);
  if (season === 'winter') p.ellipse(8, 6, 6, 3, () => C.snow3);
  return finish(p, 8, 19);
}

export const BUILDINGS = { cottage, townhouse, shop, church, hall, barn, stall, well, lamp, fence, haystack };
export const BUILDING_KINDS = new Set(Object.keys(BUILDINGS));
