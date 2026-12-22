import { W, H, T, isWater } from '../world/world.js';

// Edges of a tile: 0 north, 1 east, 2 south, 3 west.
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const opp = (e) => (e + 2) & 3;

// The six ways two edges can be joined inside a tile, as bit positions.
export const PAIRS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
export const pairBit = (a, b) => {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  return 1 << PAIRS.findIndex(([x, y]) => x === lo && y === hi);
};

// Tile-based track: each tile knows which of its edges are joined (pairs) and
// which edges end in a buffer stop (stubs). Trains follow pairs.
export class Track {
  constructor(world) {
    this.world = world;
    this.pairs = new Uint8Array(W * H);
    this.stubs = new Uint8Array(W * H);
    this.listeners = [];
    this.tiles = new Set(); // indices with any track, for quick map drawing
    this.rec = null; // undo recording for the current stroke
  }

  // Remember a tile's track before it is first changed in this stroke.
  touch(i) {
    if (this.rec && !this.rec.has(i)) this.rec.set(i, [this.pairs[i], this.stubs[i]]);
  }

  begin() { this.rec = new Map(); }
  end() { const r = this.rec; this.rec = null; return r; }

  undo(rec) {
    for (const [i, [p, s]] of rec) { this.pairs[i] = p; this.stubs[i] = s; this.sync(i); this.changed(i); }
  }

  sync(i) {
    if (this.has(i)) this.tiles.add(i); else this.tiles.delete(i);
  }

  on(fn) { this.listeners.push(fn); }
  changed(i) { for (const fn of this.listeners) fn(i); }

  has(i) { return this.pairs[i] !== 0 || this.stubs[i] !== 0; }

  // Edges a tile already uses.
  edges(i) {
    let m = this.stubs[i];
    PAIRS.forEach(([a, b], k) => { if (this.pairs[i] & (1 << k)) m |= (1 << a) | (1 << b); });
    return m;
  }

  // Exits from a tile when entering through edge `from`.
  exits(i, from) {
    const out = [];
    PAIRS.forEach(([a, b], k) => {
      if (!(this.pairs[i] & (1 << k))) return;
      if (a === from) out.push(b);
      else if (b === from) out.push(a);
    });
    return out;
  }

  join(i, a, b) {
    if (a === b) return;
    this.touch(i);
    this.pairs[i] |= pairBit(a, b);
    this.stubs[i] &= ~((1 << a) | (1 << b));
  }

  // Attach an end of a new line to whatever a tile already has.
  attach(i, e) {
    const used = this.edges(i);
    if (used & (1 << e)) return;
    this.touch(i);
    if (!used) { this.stubs[i] |= 1 << e; return; }
    for (let x = 0; x < 4; x++) if (x !== e && used & (1 << x)) this.join(i, x, e);
  }

  // Lay track along a 4-connected path of tile indices.
  lay(path) {
    if (path.length < 2) return;
    const dirTo = (a, b) => {
      const dx = (b % W) - (a % W), dy = Math.floor(b / W) - Math.floor(a / W);
      return dy < 0 ? 0 : dx > 0 ? 1 : dy > 0 ? 2 : 3;
    };
    for (let k = 0; k < path.length; k++) {
      const i = path[k];
      const back = k > 0 ? dirTo(i, path[k - 1]) : -1;
      const fwd = k < path.length - 1 ? dirTo(i, path[k + 1]) : -1;
      if (back >= 0 && fwd >= 0) this.join(i, back, fwd);
      else this.attach(i, back >= 0 ? back : fwd);
      this.sync(i);
      this.changed(i);
    }
  }

  // Remove all track from a tile; neighbours that pointed here become stubs.
  clear(i) {
    if (!this.has(i)) return false;
    const used = this.edges(i);
    this.touch(i);
    this.pairs[i] = 0;
    this.stubs[i] = 0;
    this.sync(i);
    this.changed(i);
    const x = i % W, y = Math.floor(i / W);
    for (let e = 0; e < 4; e++) {
      if (!(used & (1 << e))) continue;
      const nx = x + DX[e], ny = y + DY[e];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx, back = opp(e);
      this.touch(j);
      // drop the neighbour's joins through that edge, leaving a buffer stop
      let had = false;
      PAIRS.forEach(([a, b], k) => {
        if ((a === back || b === back) && this.pairs[j] & (1 << k)) {
          this.pairs[j] &= ~(1 << k);
          had = true;
          const other = a === back ? b : a;
          if (!(this.edges(j) & (1 << other))) this.stubs[j] |= 1 << other;
        }
      });
      if (this.stubs[j] & (1 << back)) { this.stubs[j] &= ~(1 << back); had = true; }
      if (had) { this.sync(j); this.changed(j); }
    }
    return true;
  }

  isBridge(i) {
    return isWater(this.world.tiles[i]);
  }

  isTunnel(i) {
    return this.world.tiles[i] === T.STONE;
  }

  serialize() {
    const out = [];
    for (const i of [...this.tiles].sort((a, b) => a - b)) out.push(i, this.pairs[i], this.stubs[i]);
    return out;
  }

  load(arr) {
    this.pairs.fill(0);
    this.stubs.fill(0);
    this.tiles.clear();
    for (let k = 0; k + 2 < arr.length; k += 3) {
      const i = arr[k];
      if (i < 0 || i >= W * H) continue;
      this.pairs[i] = arr[k + 1] & 63;
      this.stubs[i] = arr[k + 2] & 15;
      this.sync(i);
    }
    this.changed(-1);
  }
}
