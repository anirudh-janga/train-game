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
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let best = null;
      for (const pc of ps) {
        const m = measure(pc, x, y);
        if (!best || m.d < best.d) best = m;
      }
      if (!best || best.d > 6.5) continue;
      const { d, s } = best;
      let col = null;
      if (bridge) {
        // plank deck with dark gaps and a timber edge
        if (d < 6.5) col = (Math.floor(s) % 3 === 0) ? C.wood0 : d > 5.5 ? C.wood1 : (Math.floor(s / 3) + x) % 2 ? C.wood3 : C.wood2;
      } else if (d < 5.5) {
        // gravel ballast, a little darker at its edges
        const g = bayer(x * 3 + y, y * 5 + x);
        col = d > 4.6 ? C.st1 : g > 0.7 ? C.st3 : g > 0.3 ? C.st2 : C.st1;
        if (winter && g > 0.45) col = g > 0.8 ? C.snow3 : C.snow2;
      }
      // sleepers
      if (d < 5 && ((s % 4) + 4) % 4 < 1.7) col = bridge ? C.wood1 : C.wood1;
      if (d < 5 && ((s % 4) + 4) % 4 < 0.7) col = C.wood2;
      // rails: dark side, bright top
      if (Math.abs(d - 3) < 0.6) col = C.st0;
      if (Math.abs(d - 2.7) < 0.35) col = C.st4;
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

// Posts under a bridge tile (drawn beneath the deck, into the water).
export function bridgePosts(ctx, x, y, vertical) {
  ctx.fillStyle = C.wood0;
  if (vertical) { ctx.fillRect(x + 1, y + 13, 2, 3); ctx.fillRect(x + 13, y + 13, 2, 3); }
  else { ctx.fillRect(x + 3, y + 14, 2, 2); ctx.fillRect(x + 11, y + 14, 2, 2); }
}
