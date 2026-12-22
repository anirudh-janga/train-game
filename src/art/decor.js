import { Pix, mix } from './pixel.js';
import { C } from './palette.js';

// Decorations the player can buy and place: flower beds, garden furniture,
// farm bits and railway details. Each follows the seasons where it should.

const PETALS = [
  [C.r2, C.r3], // red
  [C.y2, C.y3], // yellow
  [C.pk1, C.pk2], // pink
  [C.p1, C.p2], // purple
  [C.white, C.cream], // white
  [C.b1, C.b2], // blue
];

function done(p, ax, ay, outline = true) {
  if (outline) p.outline(C.ink);
  return { pix: p, ax, ay };
}

const winter = (season) => season === 'winter';

function soil(p, x0, y0, w, h, season) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    p.set(x, y, winter(season) ? ((x + y) % 3 ? C.snow2 : C.snow1) : (x * 3 + y * 5) % 7 === 0 ? C.d1 : (x + y) % 2 ? C.d0 : '#4a2e1c');
  }
}

function bloom(p, x, y, pet, season, big = false) {
  if (winter(season)) return;
  const c = season === 'autumn' ? [C.o2, C.o3] : pet;
  p.set(x, y + 1, '#3f8a3c');
  p.set(x, y, c[1]);
  p.set(x - 1, y, c[0]); p.set(x + 1, y, c[0]); p.set(x, y - 1, c[0]);
  if (big) { p.set(x, y + 1, c[0]); p.set(x, y + 2, '#2f6b34'); }
}

// --- flowers & plants ---------------------------------------------------
function flowerbed(s, season, rng, v) {
  const p = new Pix(16, 12);
  // a stone-edged bed
  for (let x = 0; x < 16; x++) { p.set(x, 3, C.st2); p.set(x, 11, C.st1); }
  for (let y = 3; y < 12; y++) { p.set(0, y, C.st2); p.set(15, y, C.st1); }
  soil(p, 1, 4, 14, 7, season);
  const pet = PETALS[v % PETALS.length], pet2 = PETALS[(v + 2) % PETALS.length];
  for (let y = 5; y < 11; y += 2) for (let x = 2 + (y % 4 === 1 ? 1 : 0); x < 14; x += 3) {
    if (!winter(season)) p.set(x, y + 1, '#3f8a3c');
    bloom(p, x, y, (x + y) % 2 ? pet : pet2, season);
  }
  return done(p, 8, 11);
}

function tulips(s, season, rng, v) {
  const p = new Pix(16, 14);
  soil(p, 0, 10, 16, 4, season);
  if (!winter(season)) {
    const pet = PETALS[v % 4];
    for (let x = 1; x < 16; x += 3) {
      const h = 4 + ((x * 7) % 3);
      p.vline(x, 12 - h, 11, '#3f8a3c');
      p.set(x - 1, 11 - h + 2, '#57a845');
      if (season === 'spring' || season === 'summer') {
        p.rect(x - 1, 9 - h, 3, 3, pet[0]); p.set(x, 9 - h, pet[1]); p.set(x - 1, 8 - h, pet[0]); p.set(x + 1, 8 - h, pet[0]);
      }
    }
  }
  return done(p, 8, 13);
}

function sunflowers(s, season) {
  const p = new Pix(16, 26);
  soil(p, 1, 22, 14, 4, season);
  if (winter(season)) return done(p, 8, 25);
  for (const [x, h] of [[4, 17], [11, 20], [8, 14]]) {
    const top = 24 - h;
    p.vline(x, top + 3, 23, '#3f7a3a');
    p.set(x + 1, top + 8, '#57a845'); p.set(x + 2, top + 7, '#57a845'); p.set(x - 1, top + 11, '#57a845'); p.set(x - 2, top + 10, '#57a845');
    if (season === 'autumn') { p.ellipse(x + 0.5, top + 2, 2, 2, () => C.d1); continue; }
    p.ellipse(x + 0.5, top + 2, 3.5, 3.5, (nx, ny) => (nx * nx + ny * ny < 0.3 ? C.d0 : ny < -0.2 ? C.y3 : C.y2));
  }
  return done(p, 8, 25);
}

function roses(s, season, rng, v) {
  const p = new Pix(16, 16);
  const leaf = season === 'autumn' ? ['#6a5a24', '#8a7a34', '#a89040'] : ['#2b5e2e', '#3f7a3a', '#5a9a4a'];
  p.ellipse(8, 9, 7, 6, (nx, ny) => (nx + ny < -0.6 ? leaf[2] : nx + ny < 0.5 ? leaf[1] : leaf[0]));
  if (winter(season)) p.ellipse(8, 5, 6, 2.5, () => C.snow3);
  else if (season !== 'autumn') {
    const pet = [[C.r1, C.r2], [C.pk1, C.pk2], [C.y1, C.y2], [C.white, C.cream]][v % 4];
    for (const [x, y] of [[4, 6], [9, 5], [12, 8], [6, 10], [10, 11], [3, 10], [13, 12]]) { p.set(x, y, pet[0]); p.set(x + 1, y, pet[1]); p.set(x, y + 1, pet[0]); }
  }
  return done(p, 8, 15);
}

function lavender(s, season) {
  const p = new Pix(16, 12);
  for (let x = 1; x < 16; x += 2) {
    const h = 5 + (x % 3);
    p.vline(x, 11 - h + 2, 11, '#6a8a5a');
    if (season === 'summer' || season === 'spring') { p.vline(x, 11 - h - 1, 11 - h + 2, x % 4 === 1 ? C.p2 : C.p1); }
    else if (winter(season)) p.set(x, 11 - h + 1, C.snow3);
  }
  return done(p, 8, 11, false);
}

function hedge(s, season) {
  const p = new Pix(16, 14);
  const g = winter(season) ? ['#2b4a34', '#3a5e40', '#4a7050'] : season === 'autumn' ? ['#3a5424', '#557030', '#6e8a3c'] : ['#24502a', '#316a34', '#468a40'];
  for (let y = 2; y < 14; y++) for (let x = 0; x < 16; x++) {
    const n = (x * 7 + y * 13) % 5;
    p.set(x, y, y < 4 ? g[2] : n === 0 ? g[0] : n < 3 ? g[1] : y < 8 && n === 4 ? g[2] : g[1]);
  }
  if (winter(season)) p.rect(0, 2, 16, 2, C.snow3);
  return done(p, 8, 13);
}

function topiary(s, season) {
  const p = new Pix(12, 22);
  const g = winter(season) ? ['#2b4a34', '#3a5e40', '#4a7050'] : ['#24502a', '#316a34', '#5a9a4a'];
  p.rect(3, 16, 6, 5, C.r1); p.hline(2, 9, 16, C.r2); // pot
  p.vline(6, 12, 15, C.wood1);
  p.ellipse(6, 9, 5, 4, (nx, ny) => (nx + ny < -0.4 ? g[2] : nx + ny < 0.6 ? g[1] : g[0]));
  p.ellipse(6, 3.5, 3, 3, (nx, ny) => (nx + ny < -0.4 ? g[2] : nx + ny < 0.6 ? g[1] : g[0]));
  if (winter(season)) { p.hline(4, 8, 1, C.snow3); p.hline(3, 9, 5, C.snow3); }
  return done(p, 6, 21);
}

function planter(s, season, rng, v) {
  const p = new Pix(16, 12);
  p.rect(1, 6, 14, 6, C.wood2);
  p.hline(1, 14, 6, C.wood3); p.hline(1, 14, 9, C.wood1);
  if (winter(season)) p.hline(1, 14, 5, C.snow3);
  else for (let x = 3; x < 14; x += 3) { p.vline(x, 4, 5, '#3f8a3c'); bloom(p, x, 3, PETALS[(v + x) % PETALS.length], season); }
  return done(p, 8, 11);
}

function pumpkins(s, season) {
  const p = new Pix(16, 12);
  soil(p, 0, 7, 16, 5, season);
  if (season === 'autumn' || season === 'summer') {
    for (const [x, y, r] of [[4, 8, 3], [11, 9, 2.5], [8, 5, 2]]) {
      p.ellipse(x, y, r + 0.6, r, (nx) => (Math.abs(nx) < 0.15 ? C.o1 : nx < -0.3 ? C.o3 : C.o2));
      p.set(x, y - r - 0.5, C.wood1);
    }
    p.hline(1, 14, 10, '#3f7a3a');
  }
  else if (season === 'spring') for (const x of [3, 7, 11]) { p.set(x, 8, '#57a845'); p.set(x - 1, 7, '#7cc556'); p.set(x + 1, 7, '#7cc556'); }
  return done(p, 8, 11);
}

// --- garden & village ------------------------------------------------------
function bench(s, season) {
  const p = new Pix(18, 12);
  p.hline(1, 16, 2, C.wood2); p.hline(1, 16, 3, C.wood1);
  p.hline(1, 16, 6, C.wood3); p.hline(1, 16, 7, C.wood2);
  for (const x of [2, 15]) { p.vline(x, 2, 11, C.st0); }
  if (winter(season)) p.hline(1, 16, 5, C.snow3);
  return done(p, 9, 11);
}

function birdbath(s, season) {
  const p = new Pix(12, 14);
  p.rect(5, 6, 2, 6, C.st2); p.hline(3, 8, 12, C.st1); p.hline(2, 9, 13, C.st0);
  p.ellipse(6, 4, 5.5, 2.5, (nx, ny) => (nx * nx + ny * ny < 0.45 ? (winter(season) ? C.snow2 : C.w3) : C.st3));
  if (!winter(season)) { p.set(9, 1, C.d1); p.set(10, 1, C.d2); p.set(10, 2, C.d0); } // a sparrow
  return done(p, 6, 13);
}

function scarecrow(s, season) {
  const p = new Pix(16, 24);
  p.vline(8, 6, 23, C.wood1);
  p.hline(2, 14, 9, C.wood1);
  p.rect(5, 9, 7, 7, C.b1); p.vline(8, 9, 15, C.b0); // shirt
  p.set(4, 10, C.y2); p.set(12, 10, C.y2); // straw hands
  p.ellipse(8, 5, 3, 3, () => C.paper);
  p.set(7, 5, C.ink); p.set(9, 5, C.ink);
  p.hline(4, 12, 2, C.wood2); p.rect(6, 0, 5, 2, C.wood2); // hat
  if (winter(season)) p.hline(4, 12, 1, C.snow3);
  if (season === 'autumn') { p.set(13, 8, C.ink); p.set(14, 8, C.ink); } // a crow
  return done(p, 8, 23);
}

function signpost(s, season, rng, v) {
  const p = new Pix(16, 20);
  p.vline(7, 3, 19, C.wood1); p.vline(8, 3, 19, C.wood0);
  p.rect(1, 4, 13, 4, C.wood3); p.set(14, 5, C.wood3); p.set(14, 6, C.wood3); p.set(15, 5, C.wood3);
  p.rect(3, 9, 12, 4, C.wood3); p.set(2, 10, C.wood3); p.set(2, 11, C.wood3); p.set(1, 10, C.wood3);
  for (let x = 3; x < 12; x += 2) { p.set(x, 5, C.wood0); p.set(x + 1, 11, C.wood0); }
  if (winter(season)) { p.hline(1, 13, 3, C.snow3); }
  return done(p, 8, 19);
}

function mailbox(s, season) {
  const p = new Pix(10, 16);
  p.vline(5, 8, 15, C.wood1);
  p.rect(1, 2, 8, 6, C.r1); p.hline(1, 8, 2, C.r2); p.rect(2, 4, 2, 2, C.r0);
  p.vline(8, 0, 3, C.st0); p.set(7, 0, C.y2); // flag
  if (winter(season)) p.hline(1, 8, 1, C.snow3);
  return done(p, 5, 15);
}

function barrels(s, season) {
  const p = new Pix(16, 14);
  for (const x of [4, 11]) {
    p.ellipse(x, 8, 4, 5.5, (nx) => (Math.abs(nx) > 0.75 ? C.wood0 : nx < -0.2 ? C.wood3 : C.wood2));
    p.hline(x - 3, x + 3, 5, C.st0); p.hline(x - 3, x + 3, 11, C.st0);
    p.ellipse(x, 3, 3, 1.2, () => (winter(season) ? C.snow3 : C.wood1));
  }
  return done(p, 8, 13);
}

function crates(s, season) {
  const p = new Pix(16, 14);
  const box = (x, y, w, h) => { p.rect(x, y, w, h, C.wood3); p.hline(x, x + w - 1, y, C.wood4); for (let k = 0; k < w; k += 3) p.vline(x + k, y + 1, y + h - 1, C.wood2); p.hline(x, x + w - 1, y + h - 1, C.wood1); };
  box(1, 7, 7, 7); box(8, 8, 7, 6); box(3, 2, 6, 5);
  if (winter(season)) p.hline(3, 8, 2, C.snow3);
  return done(p, 8, 13);
}

function churns(s, season) {
  const p = new Pix(16, 14);
  for (const x of [3, 8, 13]) {
    p.rect(x - 2, 5, 5, 8, C.st3); p.vline(x - 2, 5, 12, C.st2); p.vline(x + 2, 5, 12, C.st1);
    p.rect(x - 1, 2, 3, 3, C.st3); p.hline(x - 2, x + 2, 2, C.st4);
    p.hline(x - 2, x + 2, 8, C.b1);
  }
  return done(p, 8, 13);
}

function beehive(s, season) {
  const p = new Pix(14, 18);
  p.vline(3, 13, 17, C.wood1); p.vline(10, 13, 17, C.wood1);
  for (let k = 0; k < 4; k++) p.rect(2 + (k === 0 ? 1 : 0), 4 + k * 2.5, 10 - (k === 0 ? 2 : 0), 3, k % 2 ? C.cream : C.paper);
  p.hline(1, 12, 3, C.wood2); p.hline(2, 11, 2, C.wood3);
  p.rect(6, 11, 2, 1, C.ink);
  if (winter(season)) p.hline(1, 12, 2, C.snow3);
  else { p.set(1, 8, C.y2); p.set(12, 6, C.y2); p.set(13, 10, C.y2); } // bees
  return done(p, 7, 17);
}

function picnic(s, season) {
  const p = new Pix(20, 14);
  p.rect(2, 4, 16, 3, C.wood3); p.hline(2, 17, 4, C.wood4);
  p.hline(0, 19, 9, C.wood2);
  for (const x of [4, 15]) p.vline(x, 7, 13, C.wood1);
  if (winter(season)) p.hline(2, 17, 3, C.snow3);
  else { p.rect(6, 2, 4, 2, C.r2); p.set(7, 2, C.white); p.set(13, 3, C.y2); p.set(12, 3, C.r1); } // a cloth and a pie
  return done(p, 10, 13);
}

function fountain(s, season) {
  const p = new Pix(22, 20);
  p.ellipse(11, 14, 10, 5, (nx, ny) => (nx * nx + ny * ny < 0.6 ? (winter(season) ? C.snow2 : ny < 0 ? C.w3 : C.w2) : C.st3));
  p.rect(9, 6, 4, 8, C.st2); p.vline(9, 6, 13, C.st3);
  p.ellipse(11, 6, 4, 1.5, () => C.st3);
  if (!winter(season)) { p.vline(11, 0, 5, C.w4); p.set(10, 1, C.w4); p.set(12, 1, C.w4); p.set(9, 3, C.w3); p.set(13, 3, C.w3); }
  return done(p, 11, 19);
}

function statue(s, season) {
  const p = new Pix(12, 26);
  p.rect(2, 18, 8, 7, C.st2); p.hline(1, 10, 18, C.st3); p.hline(1, 10, 25, C.st0);
  // a little bronze engine driver waving
  const b = ['#5a6a4a', '#7a8a5a', '#9aaa70'];
  p.rect(4, 10, 4, 8, b[1]); p.vline(4, 10, 17, b[2]);
  p.ellipse(6, 7, 2, 2, () => b[1]);
  p.hline(4, 8, 5, b[0]);
  p.vline(9, 6, 10, b[1]); p.set(9, 5, b[2]);
  if (winter(season)) { p.hline(4, 8, 4, C.snow3); p.hline(1, 10, 17, C.snow3); }
  return done(p, 6, 25);
}

function bunting(s, season) {
  const p = new Pix(18, 20);
  p.vline(1, 2, 19, C.wood1); p.vline(16, 2, 19, C.wood1);
  const cols = [C.r2, C.y2, C.b2, C.pk2, C.p2, '#57a845'];
  for (let x = 2; x < 16; x++) {
    const y = 3 + Math.round(Math.sin(((x - 1) / 15) * Math.PI) * 3);
    p.set(x, y, C.ink2);
    if (x % 3 === 0) { const c = cols[(x / 3) % cols.length]; p.set(x, y + 1, c); p.set(x + 1, y + 1, c); p.set(x, y + 2, c); }
  }
  return done(p, 9, 19, false);
}

function windmill(s, season) {
  const p = new Pix(30, 40);
  // tower
  for (let y = 14; y < 40; y++) {
    const half = 5 + ((y - 14) / 26) * 4;
    for (let x = Math.round(15 - half); x <= Math.round(15 + half); x++) p.set(x, y, x < 15 - half + 2 ? C.cream : x > 15 + half - 2 ? C.paper : '#f6ecd0');
  }
  p.rect(13, 33, 4, 7, C.wood1); p.set(14, 34, C.wood0);
  p.rect(13, 22, 3, 3, C.b1);
  // cap
  p.ellipse(15, 14, 6.5, 4, (nx, ny) => (ny < -0.2 ? '#a63c2e' : '#7a2a22'));
  if (winter(season)) p.ellipse(15, 11.5, 6, 2, () => C.snow3);
  // sails
  const sail = (dx, dy) => { for (let k = 2; k < 13; k++) { const x = 15 + dx * k, y = 13 + dy * k; p.set(x, y, C.wood1); p.set(x + dy, y - dx, k > 4 ? C.white : C.wood1); if (k > 4) p.set(x + dy * 2, y - dx * 2, C.cream); } };
  sail(1, 1); sail(-1, -1); sail(1, -1); sail(-1, 1);
  p.ellipse(15, 13, 1.5, 1.5, () => C.wood0);
  return done(p, 15, 39);
}

function gnome(s, season, rng, v) {
  const p = new Pix(8, 12);
  const hat = [C.r2, C.b2, '#3f8a3c', C.p2][v % 4];
  p.set(4, 0, hat); p.hline(3, 4, 1, hat); p.hline(2, 5, 2, hat);
  p.hline(2, 5, 3, '#f2c49b'); p.rect(2, 4, 4, 2, C.white); // beard
  p.rect(2, 6, 4, 4, C.b1); p.hline(2, 5, 10, C.wood0);
  if (winter(season)) p.set(4, 0, C.snow3);
  return done(p, 4, 11);
}

// --- railway ---------------------------------------------------------------
function signal(s, season) {
  const p = new Pix(10, 28);
  p.vline(4, 4, 27, C.st1); p.vline(5, 4, 27, C.st0);
  p.rect(5, 6, 5, 2, C.r2); p.set(7, 6, C.white); p.set(8, 7, C.white); // semaphore arm
  p.rect(1, 6, 3, 3, C.ink); p.set(2, 7, '#5aff6a'); // lamp
  for (let y = 10; y < 27; y += 3) p.set(3, y, C.st2); // ladder
  if (winter(season)) p.hline(4, 5, 3, C.snow3);
  return done(p, 5, 27);
}

function watertower(s, season) {
  const p = new Pix(22, 34);
  for (const x of [3, 18]) p.vline(x, 14, 33, C.wood1);
  for (const x of [8, 13]) p.vline(x, 14, 33, C.wood0);
  for (let y = 18; y < 33; y += 5) p.hline(3, 18, y, C.wood2);
  p.rect(1, 4, 20, 10, C.st1); for (let y = 5; y < 14; y += 3) p.hline(1, 20, y, C.st0);
  p.vline(2, 4, 13, C.st2);
  p.ellipse(11, 4, 10, 3, (nx, ny) => (ny < 0 ? '#7a2a22' : '#a63c2e'));
  if (winter(season)) p.ellipse(11, 3, 9, 2, () => C.snow3);
  p.hline(18, 21, 12, C.st0); p.vline(21, 12, 20, C.st0); // the spout
  return done(p, 11, 33);
}

function lugcart(s, season) {
  const p = new Pix(18, 14);
  p.rect(1, 7, 16, 3, C.wood2); p.hline(1, 16, 7, C.wood3);
  for (const x of [3, 14]) { p.ellipse(x, 11.5, 2, 2, () => C.ink); p.set(x, 11, C.st2); }
  p.rect(3, 2, 5, 5, '#93592f'); p.hline(3, 7, 2, '#b87a3f'); p.set(5, 1, C.ink);
  p.rect(9, 3, 6, 4, C.b1); p.hline(9, 14, 3, C.b2); p.rect(10, 0, 3, 3, C.r1);
  if (winter(season)) p.hline(3, 14, 1, C.snow3);
  return done(p, 9, 13);
}

function clock(s, season) {
  const p = new Pix(12, 26);
  p.vline(5, 10, 25, C.st0); p.vline(6, 10, 25, C.st1);
  p.ellipse(6, 5.5, 5, 5, (nx, ny) => (nx * nx + ny * ny > 0.65 ? C.st0 : C.cream));
  p.vline(6, 2, 5, C.ink); p.hline(6, 8, 6, C.ink);
  p.hline(3, 9, 25, C.st0);
  if (winter(season)) p.hline(3, 9, 0, C.snow3);
  return done(p, 6, 25);
}

function lantern(s, season) {
  const p = new Pix(20, 22);
  p.vline(1, 3, 21, C.wood1); p.vline(18, 3, 21, C.wood1);
  const cols = [C.r2, C.o2, C.y2, C.r2, C.pk2];
  for (let x = 2; x < 18; x++) p.set(x, 4 + Math.round(Math.sin(((x - 1) / 17) * Math.PI) * 3), C.ink2);
  for (let k = 0; k < 5; k++) {
    const x = 3 + k * 3, y = 6 + Math.round(Math.sin(((x - 1) / 17) * Math.PI) * 3);
    p.rect(x, y, 3, 4, cols[k]); p.hline(x, x + 2, y, C.ink2); p.set(x + 1, y + 2, C.y3);
  }
  if (winter(season)) { p.set(1, 2, C.snow3); p.set(18, 2, C.snow3); }
  return done(p, 10, 21, false);
}

export const DECOR = {
  lantern,
  flowerbed, tulips, sunflowers, roses, lavender, hedge, topiary, planter, pumpkins,
  bench, birdbath, scarecrow, signpost, mailbox, barrels, crates, churns, beehive, picnic, fountain, statue, bunting, windmill, gnome,
  signal, watertower, lugcart, clock,
};

// The shop catalogue: what can be bought, under which shelf, and its price.
export const SHOP = [
  { shelf: 'Flowers', items: [
    ['flowerbed', 'Flower bed', 8], ['tulips', 'Tulip row', 6], ['roses', 'Rose bush', 10], ['lavender', 'Lavender', 6],
    ['sunflowers', 'Sunflowers', 8], ['planter', 'Window planter', 7], ['pumpkins', 'Pumpkin patch', 8],
  ] },
  { shelf: 'Trees', items: [
    ['cherry', 'Cherry tree', 15], ['apple', 'Apple tree', 15], ['maple', 'Maple', 15], ['oak', 'Oak', 12],
    ['birch', 'Birch', 12], ['pine', 'Pine', 10], ['bush', 'Bush', 5], ['hedge', 'Hedge', 6], ['topiary', 'Topiary', 18],
  ] },
  { shelf: 'Garden', items: [
    ['bench', 'Bench', 12], ['birdbath', 'Bird bath', 14], ['fountain', 'Fountain', 60], ['statue', 'Driver statue', 50],
    ['gnome', 'Garden gnome', 5], ['beehive', 'Beehive', 16], ['picnic', 'Picnic table', 18], ['bunting', 'Bunting', 10],
    ['lamp', 'Lamp post', 12], ['lantern', 'Festival lanterns', 20], ['rock', 'Rock', 3], ['boulder', 'Boulder', 6],
  ] },
  { shelf: 'Farm', items: [
    ['scarecrow', 'Scarecrow', 14], ['haystack', 'Haystack', 10], ['fence', 'Fence', 3], ['barrels', 'Barrels', 8],
    ['crates', 'Crates', 8], ['churns', 'Milk churns', 8], ['mailbox', 'Mailbox', 6], ['well', 'Well', 30], ['windmill', 'Windmill', 120],
  ] },
  { shelf: 'Railway', items: [
    ['signal', 'Semaphore signal', 20], ['watertower', 'Water tower', 70], ['lugcart', 'Luggage cart', 12],
    ['clock', 'Platform clock', 25], ['signpost', 'Signpost', 6],
  ] },
];
export const PAINT = [
  ['grass', 'Grass', 1], ['meadow', 'Wildflowers', 1], ['field', 'Farmland', 1], ['dirt', 'Dirt path', 1], ['sand', 'Sand', 1], ['pond', 'Pond', 2],
];
export const PRICE = Object.fromEntries(SHOP.flatMap((s) => s.items.map(([k, , c]) => [k, c])));
export const DECOR_NAME = Object.fromEntries(SHOP.flatMap((s) => s.items.map(([k, n]) => [k, n])));
