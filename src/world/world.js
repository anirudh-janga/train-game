import { Simplex } from '../core/noise.js';
import { Rng, clamp, smoothstep, hash2 } from '../core/rng.js';

export const TILE = 16;
export const W = 160; // tiles
export const H = 120;

export const T = { GRASS: 0, MEADOW: 1, FOREST: 2, SAND: 3, WATER: 4, DIRT: 5, STONE: 6, FIELD: 7, DEEP: 8 };
export const isWater = (t) => t === T.WATER || t === T.DEEP;

// A valley ringed by woods, with a river running down to a sandy coast,
// ponds, flowery meadows, a rocky corner and plenty of trees.
export class World {
  constructor(seed) {
    this.seed = seed;
    this.n = new Simplex(seed);
    this.n2 = new Simplex(seed * 7 + 11);
    this.tiles = new Uint8Array(W * H);
    this.depth = new Uint8Array(W * H); // tiles from shore (water only)
    this.objAt = new Int32Array(W * H).fill(-1);
    this.objects = [];
    this.listeners = [];
    this.generate();
  }

  idx(x, y) { return y * W + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  get(x, y) { return this.inside(x, y) ? this.tiles[y * W + x] : T.FOREST; }

  generate() {
    const n = this.n, n2 = this.n2;
    const rng = new Rng(this.seed * 13 + 5);
    const t = this.tiles;
    // river: meanders from the top edge down to the sea
    const river = new Float32Array(H);
    let rx = W * (0.3 + rng.next() * 0.4);
    for (let y = 0; y < H; y++) {
      rx += n2.noise(y * 0.06, 3.1) * 1.4;
      rx = clamp(rx, W * 0.15, W * 0.85);
      river[y] = rx;
    }
    this.river = river;
    const rockyX = rng.next() < 0.5 ? 0.2 : 0.8;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        const e = n.fbm(x * 0.035, y * 0.035, 4);
        const m = n2.fbm(x * 0.05 + 40, y * 0.05, 3);
        // the sea along the south
        const coast = H - 11 + n.fbm(x * 0.05, 9.7, 3) * 5;
        let type = T.GRASS;
        if (y > coast + 4) type = T.DEEP;
        else if (y > coast) type = T.WATER;
        else if (y > coast - 3.5 + n2.noise(x * 0.2, 1) * 1.2) type = T.SAND;
        else {
          // ring of woods around the valley
          const edge = Math.min(x, W - 1 - x, y) + n.noise(x * 0.15, y * 0.15) * 2.5;
          if (edge < 6) type = T.FOREST;
          else if (m > 0.38) type = T.FOREST;
          else if (n.fbm(x * 0.07 + 90, y * 0.07, 2) > 0.32) type = T.MEADOW;
          // rocky highland corner in the north
          const rd = Math.hypot((x / W - rockyX) * 1.4, y / H - 0.12);
          if (rd < 0.2 + n.noise(x * 0.1, y * 0.1) * 0.05 && edge >= 4) type = T.STONE;
          // ponds
          if (e < -0.42 && edge > 8 && y < coast - 8) type = T.WATER;
        }
        // the river
        const rw = 1.4 + (y / H) * 1.6;
        if (Math.abs(x - river[y]) < rw && y <= coast + 1) type = T.WATER;
        t[k] = type;
      }
    }
    this.computeDepth();
    this.scatter(rng);
  }

  computeDepth() {
    // breadth-first distance from land, for darker deep water
    const d = this.depth;
    const q = [];
    for (let i = 0; i < W * H; i++) {
      d[i] = 255;
      if (!isWater(this.tiles[i])) { d[i] = 0; q.push(i); }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!this.inside(nx, ny)) continue;
        const j = ny * W + nx;
        if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); }
      }
    }
  }

  scatter(rng) {
    const n = this.n2;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const type = this.tiles[y * W + x];
        const r = rng.next();
        const k = rng.next();
        let kind = null;
        const grove = n.noise(x * 0.09 + 7, y * 0.09);
        if (type === T.FOREST) {
          // woods: a tidy canopy with clearings, trees on alternating tiles
          if ((x + y) % 2 === 0 && r < 0.75) kind = k < 0.45 ? 'pine' : k < 0.8 ? 'oak' : k < 0.92 ? 'maple' : 'birch';
          else if (r < 0.04) kind = 'bush';
        } else if (type === T.GRASS) {
          // occasional groves; most grass stays open
          if (grove > 0.45 && r < 0.18) kind = k < 0.45 ? 'oak' : k < 0.7 ? 'maple' : 'pine';
          else if (r < 0.004) kind = k < 0.5 ? 'oak' : 'cherry';
          else if (r < 0.01) kind = 'bush';
          else if (r < 0.013) kind = 'rock';
        } else if (type === T.MEADOW) {
          if (grove > 0.5 && r < 0.12) kind = k < 0.5 ? 'cherry' : 'apple';
          else if (r < 0.006) kind = 'bush';
        } else if (type === T.STONE) {
          if (r < 0.06) kind = k < 0.35 ? 'boulder' : 'rock';
          else if (r < 0.1) kind = 'pine';
        } else if (type === T.SAND) {
          if (r < 0.008) kind = 'driftwood';
          else if (r < 0.016) kind = 'shell';
        }
        if (kind) this.place(kind, x, y, (hash2(x, y, this.seed) * 1e6) | 0, true);
      }
    }
  }

  // Objects sit on one tile; big ones overlap neighbours visually only.
  place(kind, x, y, variant = 0, silent = false) {
    if (!this.inside(x, y) || this.objAt[y * W + x] >= 0) return null;
    const o = { id: this.objects.length, kind, x, y, variant, alive: true };
    this.objects.push(o);
    this.objAt[y * W + x] = o.id;
    if (!silent) this.emit({ type: 'object', o });
    return o;
  }

  removeAt(x, y) {
    const id = this.inside(x, y) ? this.objAt[y * W + x] : -1;
    if (id < 0) return null;
    const o = this.objects[id];
    o.alive = false;
    this.objAt[y * W + x] = -1;
    this.emit({ type: 'object', o });
    return o;
  }

  objectAt(x, y) {
    const id = this.inside(x, y) ? this.objAt[y * W + x] : -1;
    return id >= 0 ? this.objects[id] : null;
  }

  setTile(x, y, type) {
    if (!this.inside(x, y)) return;
    this.tiles[y * W + x] = type;
    this.emit({ type: 'tile', x, y });
  }

  on(fn) { this.listeners.push(fn); }
  emit(ev) { for (const fn of this.listeners) fn(ev); }

  // Pixel-level terrain type with jittered borders, so edges look hand drawn.
  typeAtPixel(px, py) {
    // smooth, low-frequency wobble: rounded organic shapes, not ragged ones
    const j = 4;
    const jx = this.n.noise(px * 0.06, py * 0.06) * j;
    const jy = this.n2.noise(px * 0.06, py * 0.06) * j;
    const tx = Math.floor((px + jx) / TILE), ty = Math.floor((py + jy) / TILE);
    return this.get(tx, ty);
  }
}

export { smoothstep };
