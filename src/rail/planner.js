import { W, H, T, KINDS, BUILT } from '../world/world.js';
import { DX, DY, opp, pairBit } from './track.js';

// Plans a tidy railway between two tiles, the way a surveyor would: long
// straights, few bends, no loops, around buildings and the deep sea, and
// across other lines only at right angles.

const TURN = 7; // a bend costs as much as seven tiles of straight
const BRIDGE = 1.2; // extra per tile of bridge (land is preferred)
const TUNNEL = 0.8; // extra per tile of tunnel
const CROSS = 4; // crossing another line
const STREET = 0.6; // running along a town street (fields are nicer)
const PAD = 22; // search margin around the start and end
export const MAX_LEN = 180;

const NS = pairBit(0, 2), EW = pairBit(1, 3);

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
  get size() { return this.k.length; }
}

export class Planner {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.track = game.track;
  }

  // Why a tile can't take track at all (null if it can).
  blocked(i) {
    const w = this.world;
    if (w.tiles[i] === T.DEEP || (w.ocean[i] && w.depth[i] > 3)) return 'Too deep to bridge here: the sea floor drops away. Try a narrower strait';
    const k = KINDS[w.objKind[i]];
    if (k && BUILT.has(k)) return 'Buildings are in the way: go round them, or along a street';
    if (this.game.stations?.at[i]) return 'A station is in the way';
    if (this.game.cargo?.at[i]) return 'An industry is in the way: lay the line beside it and add a station';
    if (this.game.stations?.onRails(i)) return 'Those are a station’s rails';
    const dec = this.game.decorate?.decor.get(i);
    if (dec && !dec[2]) return 'Your decorations are in the way';
    return null;
  }

  // blocked() without the station-rail scan (the planner caches those).
  blockedFast(i) {
    const w = this.world;
    if (w.tiles[i] === T.DEEP || (w.ocean[i] && w.depth[i] > 3)) return true;
    const k = KINDS[w.objKind[i]];
    if (k && BUILT.has(k)) return true;
    if (this.game.stations?.at[i] || this.game.cargo?.at[i]) return true;
    const dec = this.game.decorate?.decor.get(i);
    return !!(dec && !dec[2]);
  }

  // The heading a line naturally continues in from tile i (or -1): from the
  // end of a line, straight on out of it.
  heading(i) {
    const tr = this.track;
    const st = tr.stubs[i];
    if (st && !tr.pairs[i]) for (let e = 0; e < 4; e++) if (st & (1 << e)) return opp(e);
    return -1;
  }

  // Plan from tile a to tile b. `hint` is the direction the drag first went.
  // Returns { path: [tile...], why } (path empty when there is no way).
  plan(a, b, hint = -1, opt = null) {
    const ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0;
    if (a === b) return { path: [a] };
    if (Math.abs(ax - bx) + Math.abs(ay - by) > MAX_LEN) return { path: [], why: 'That’s a long way: lay it in shorter stretches' };
    if (this.game.stations?.onRails(b)) return { path: [], why: 'Those are a station’s rails: join the line beyond the platform' };
    const why = this.blocked(b);
    if (why && !this.track.has(b)) return { path: [], why };
    const x0 = Math.max(0, Math.min(ax, bx) - PAD), y0 = Math.max(0, Math.min(ay, by) - PAD);
    const x1 = Math.min(W - 1, Math.max(ax, bx) + PAD), y1 = Math.min(H - 1, Math.max(ay, by) + PAD);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, N = bw * bh * 4;
    const g = new Float32Array(N).fill(Infinity);
    const from = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    const tr = this.track, w = this.world;
    const loc = (x, y) => (y - y0) * bw + (x - x0);
    const heap = new Heap();
    // whether each tile in the search box is blocked, worked out once
    const rails = new Set();
    for (const st of this.game.stations?.list || []) for (const i of st.tiles) rails.add(i);
    const bc = new Int8Array(bw * bh).fill(-1);
    const isBlocked = (i) => {
      const l = loc(i % W, (i / W) | 0);
      if (bc[l] < 0) bc[l] = rails.has(i) || this.blockedFast(i) ? 1 : 0;
      return bc[l] === 1;
    };
    const h = (x, y, d) => {
      const dx = bx - x, dy = by - y;
      let e = Math.abs(dx) + Math.abs(dy);
      // at least one bend if we're off both axes or heading the wrong way
      if (dx && dy) e += TURN;
      else if ((dx && (d === 0 || d === 2)) || (dy && (d === 1 || d === 3))) e += TURN;
      return e;
    };
    // start: arriving at `a` heading d. A line end carries on straight;
    // otherwise any first direction is free (the drag's first way slightly preferred).
    const start = this.heading(a);
    for (let d = 0; d < 4; d++) {
      const s = loc(ax, ay) * 4 + d;
      const c = start >= 0 ? (d === start ? 0 : TURN) : d === hint ? 0 : 0.5;
      g[s] = c;
      heap.push(c + h(ax, ay, d), s);
    }
    let goal = -1, n = 0;
    while (heap.size && n < 400000) {
      const s = heap.pop();
      if (done[s]) continue;
      done[s] = 1;
      n++;
      const l = s >> 2, d = s & 3, x = x0 + (l % bw), y = y0 + ((l / bw) | 0);
      if (x === bx && y === by) { goal = s; break; }
      const here = y * W + x;
      for (let nd = 0; nd < 4; nd++) {
        if (nd === opp(d)) continue; // no doubling back
        const nx = x + DX[nd], ny = y + DY[nd];
        if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
        const ni = ny * W + nx;
        let c = 1 + (nd !== d ? TURN : 0);
        // a bend can't go through a tile that already has track
        if (nd !== d && tr.has(here) && here !== a) continue;
        const end = ni === b;
        if (!end) {
          if (isBlocked(ni)) continue;
          if (tr.has(ni)) {
            // only straight across a straight line, at right angles
            const p = tr.pairs[ni];
            const across = (nd === 0 || nd === 2) ? p === EW : p === NS;
            if (!across || tr.stubs[ni]) continue;
            c += CROSS;
          }
        }
        if (opt?.hug) {
          if (opt.hug.has(ni) && !end) continue; // don't run along the first line itself
          if (!end && !opt.near.has(ni)) c += 5; // stay right beside it
        }
        const t = w.tiles[ni];
        if (t === T.WATER || t === T.DEEP) c += BRIDGE;
        else if (t === T.STONE) c += TUNNEL;
        else if (t === T.DIRT) c += STREET;
        const ns = loc(nx, ny) * 4 + nd;
        const ng = g[s] + c;
        if (ng < g[ns]) {
          g[ns] = ng;
          from[ns] = s;
          heap.push(ng + h(nx, ny, nd), ns);
        }
      }
    }
    if (goal < 0) return { path: [], why: 'No way through there: buildings, stations or the deep sea are in the way' };
    const path = [];
    for (let s = goal; s >= 0; s = from[s]) {
      const l = s >> 2;
      path.push((y0 + ((l / bw) | 0)) * W + x0 + (l % bw));
    }
    path.reverse();
    // the start tile appears once per heading tried: keep it once
    while (path.length > 1 && path[1] === path[0]) path.shift();
    return { path };
  }
}
