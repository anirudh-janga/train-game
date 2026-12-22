import { Pix, bayer } from '../art/pixel.js';
import { C } from '../art/palette.js';
import { PAIRS } from './track.js';

// Track tiles painted per pixel from their centre lines: every pixel takes the
// nearest piece, so curves, junctions and crossings blend into one another.
const cache = new Map();

const CORNER = { '0,1': [16, 0], '1,2': [16, 16], '2,3': [0, 16], '0,3': [0, 0] };
const MID = [[8, 0], [16, 8], [8, 16], [0, 8]];

function pieces(pairs, stubs) {
  const out = [];
  PAIRS.forEach(([a, b], k) => {
    if (!(pairs & (1 << k))) return;
    if ((a + 2) % 4 === b) out.push({ type: 'straight', vertical: a === 0 });
    else out.push({ type: 'curve', c: CORNER[`${a},${b}`] });
  });
  for (let e = 0; e < 4; e++) if (stubs & (1 << e)) out.push({ type: 'stub', e });
  return out;
}

// Distance from the centre line (d) and distance along it (s) for a pixel.
function measure(pc, x, y) {
  const px = x + 0.5, py = y + 0.5;
  if (pc.type === 'straight') return pc.vertical ? { d: Math.abs(px - 8), s: py } : { d: Math.abs(py - 8), s: px };
  if (pc.type === 'curve') {
    const dx = px - pc.c[0], dy = py - pc.c[1];
    const r = Math.hypot(dx, dy);
    return { d: Math.abs(r - 8), s: Math.atan2(Math.abs(dy), Math.abs(dx)) * 8 };
  }
  // stub: half a straight from the edge to the middle
  const [mx, my] = MID[pc.e];
  const vertical = pc.e === 0 || pc.e === 2;
  const along = vertical ? Math.abs(py - my) : Math.abs(px - mx);
  if (along > 9) return { d: 99, s: 0 };
  return vertical ? { d: Math.abs(px - 8), s: py } : { d: Math.abs(py - 8), s: px };
}

export function trackTile(pairs, stubs, bridge, season) {
  const key = pairs + '|' + stubs + '|' + (bridge ? 1 : 0) + '|' + season;
  let c = cache.get(key);
  if (c) return c;
  const ps = pieces(pairs, stubs);
  const p = new Pix(16, 16);
  const winter = season === 'winter';
  // warm gravel: three tones and a dark rim, like a little embankment
  const BAL = winter ? ['#8f8a94', '#b9b4bd', '#dcd8e0'] : ['#7a6a5c', '#9c8a76', '#bba88f'];
  const RIM = winter ? '#6c6774' : '#5a4a3e';
  const TIE = ['#3d2418', '#5e3622', '#80502e'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let best = null;
      for (const pc of ps) {
        const m = measure(pc, x, y);
        if (!best || m.d < best.d) best = m;
      }
      if (!best || best.d > 7.2) continue;
      const { d, s } = best;
      const ss = ((s % 4) + 4) % 4;
      let col = null;
      if (bridge) {
        // deck planks between iron girders with rivets
        if (d > 5.6) col = (Math.floor(s) % 3 === 0) ? C.st1 : C.ink2;
        else if (d > 4.8) col = C.st0;
        else col = ss < 1 ? C.wood0 : (Math.floor(s / 4) + (d > 2 ? 1 : 0)) % 2 ? C.wood2 : C.wood3;
      } else {
        if (d > 6.4) col = RIM;
        else {
          const g = bayer(x * 3 + y, y * 5 + x);
          col = d > 5.6 ? BAL[0] : g > 0.72 ? BAL[2] : g > 0.25 ? BAL[1] : BAL[0];
          if (winter && g > 0.55 && d > 4.6) col = C.snow3;
        }
        // sleepers: chunky, with a lit top edge and dark ends
        if (d < 5.2 && ss < 2) col = d > 4.4 ? TIE[0] : ss < 0.8 ? TIE[2] : TIE[1];
      }
      // rails: dark outer side, bright steel top, a glint now and then
      if (d > 2.4 && d < 3.6) col = d > 3.1 ? C.ink : (Math.floor(s) % 8 === 3 ? '#ffffff' : '#e6e2ea');
      if (col) p.set(x, y, col);
    }
  }
  // buffer stops at dead ends
  for (const pc of ps) {
    if (pc.type !== 'stub') continue;
    const vertical = pc.e === 0 || pc.e === 2;
    const off = pc.e === 0 || pc.e === 3 ? 1 : -1; // beam faces the open end
    if (vertical) {
      const yy = 8 + off * 1;
      p.hline(3, 12, yy, C.r1); p.hline(3, 12, yy - off, C.r2);
      for (let x = 4; x <= 11; x += 3) p.set(x, yy - off, C.white);
      p.set(3, yy + off, C.ink); p.set(12, yy + off, C.ink);
    } else {
      const xx = 8 + off * 1;
      p.vline(xx, 3, 12, C.r1); p.vline(xx - off, 3, 12, C.r2);
      for (let y = 4; y <= 11; y += 3) p.set(xx - off, y, C.white);
      p.set(xx + off, 3, C.ink); p.set(xx + off, 12, C.ink);
    }
  }
  c = p.canvas();
  cache.set(key, c);
  return c;
}

// A soft silhouette of a track tile, drawn a little lower first so the line
// sits on the land like a raised embankment.
const shadows = new Map();
export function trackShadow(pairs, stubs, bridge) {
  const key = pairs + '|' + stubs + '|' + (bridge ? 1 : 0);
  let c = shadows.get(key);
  if (c) return c;
  const src = trackTile(pairs, stubs, bridge, 'summer');
  c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = bridge ? 'rgba(10,30,50,0.45)' : 'rgba(30,40,20,0.32)';
  g.fillRect(0, 0, 16, 16);
  shadows.set(key, c);
  return c;
}

// A stone pier under a bridge, standing in the water with a ring of foam.
let pierImg = null;
export function pier() {
  if (pierImg) return pierImg;
  const p = new Pix(16, 22);
  for (let y = 0; y < 18; y++) for (let x = 4; x < 12; x++) {
    const v = (x + Math.floor(y / 3)) % 4 === 0 || y % 3 === 0;
    p.set(x, y, x === 4 ? C.st1 : x === 11 ? C.st0 : v ? C.st2 : C.st3);
  }
  for (let x = 2; x < 14; x++) { p.set(x, 18, '#e8f4ff'); if (x % 2) p.set(x, 19, '#bfe0f5'); }
  pierImg = p.canvas();
  return pierImg;
}

// Posts under a bridge tile (drawn beneath the deck, into the water).
export function bridgePosts(ctx, x, y, vertical) {
  ctx.fillStyle = C.wood0;
  if (vertical) { ctx.fillRect(x + 1, y + 13, 2, 3); ctx.fillRect(x + 13, y + 13, 2, 3); }
  else { ctx.fillRect(x + 3, y + 14, 2, 2); ctx.fillRect(x + 11, y + 14, 2, 2); }
}
