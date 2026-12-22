import { Simplex } from '../core/noise.js';
import { clamp, smoothstep, hash2 } from '../core/rng.js';
import { foundTowns } from './towns.js';

export const TILE = 16;
// One big continent, the same for every player: generated from a fixed seed.
export const W = 1536; // tiles
export const H = 1536;
export const SEED = 20261222;

export const T = { GRASS: 0, MEADOW: 1, FOREST: 2, SAND: 3, WATER: 4, DIRT: 5, STONE: 6, FIELD: 7, DEEP: 8 };
export const isWater = (t) => t === T.WATER || t === T.DEEP;

// Natural objects, one per tile at most, stored compactly by id.
export const KINDS = [null, 'oak', 'pine', 'maple', 'birch', 'cherry', 'apple', 'bush', 'stump', 'rock', 'boulder', 'driftwood', 'shell',
  'cottage', 'townhouse', 'shop', 'church', 'hall', 'barn', 'stall', 'well', 'lamp', 'fence', 'haystack',
  // decorations from the shop
  'flowerbed', 'tulips', 'sunflowers', 'roses', 'lavender', 'hedge', 'topiary', 'planter', 'pumpkins',
  'bench', 'birdbath', 'scarecrow', 'signpost', 'mailbox', 'barrels', 'crates', 'churns', 'beehive', 'picnic', 'fountain', 'statue', 'bunting', 'windmill', 'gnome',
  'signal', 'watertower', 'lugcart', 'clock', 'lantern'];
// Buildings can't be built through; trees and rocks are cleared for track.
export const BUILT = new Set(['cottage', 'townhouse', 'shop', 'church', 'hall', 'barn', 'stall', 'well']);
const KIND_ID = Object.fromEntries(KINDS.map((k, i) => [k, i]));

const N4 = [1, -1, W, -W];

export class World {
  constructor(seed = SEED) {
    this.seed = seed;
    this.W = W;
    this.H = H;
    this.n = new Simplex(seed);
    this.n2 = new Simplex(seed * 7 + 11);
    this.tiles = new Uint8Array(W * H);
    this.depth = new Uint8Array(W * H); // water: tiles from shore
    this.elev = new Float32Array(W * H); // land height, 0 at the coast
    this.seaDist = new Uint16Array(W * H); // land: tiles from the sea
    this.objKind = new Uint8Array(W * H);
    this.objVar = new Uint8Array(W * H);
    this.ocean = new Uint8Array(W * H); // 1 = sea water reachable from the map edge
    this.rivers = [];
    this.towns = [];
    this.listeners = [];
  }

  // Build the continent in phases, yielding between them so the loader can
  // report progress.
  async build(progress = () => {}) {
    const phases = this.phases();
    let k = 0;
    for (const [label, fn] of phases) {
      progress(label, k++ / phases.length);
      await new Promise((r) => setTimeout(r, 0));
      fn();
    }
    progress('ready', 1);
    return this;
  }

  generate() {
    for (const [, fn] of this.phases()) fn();
    return this;
  }

  idx(x, y) { return y * W + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  get(x, y) { return this.inside(x, y) ? this.tiles[y * W + x] : T.DEEP; }

  phases() {
    return [
      ['raising the land', () => this.raise()],
      ['lifting the mountains', () => { this.bfs(this.seaDist, (i) => isWater(this.tiles[i]), (i) => !isWater(this.tiles[i])); this.relief(); }],
      ['finding the rivers', () => this.makeRivers()],
      ['filling the lakes', () => this.lakes()],
      ['growing the forests', () => this.biomes()],
      ['sounding the sea', () => this.soundings()],
      ['planting trees', () => this.scatter()],
      ['founding the towns', () => foundTowns(this)],
    ];
  }

  raise() {
    const n = this.n, n2 = this.n2, t = this.tiles, el = this.elev;
    // offshore islands: a few big ones and an archipelago, on the outer ring
    const isles = [];
    for (let k = 0; isles.length < 14 && k < 400; k++) {
      const ang = hash2(k, 3, this.seed) * Math.PI * 2;
      const rad = 0.82 + hash2(k, 4, this.seed) * 0.12;
      const ix = W / 2 + Math.cos(ang) * rad * W / 2, iy = H / 2 + Math.sin(ang) * rad * H / 2;
      if (isles.some((q) => Math.hypot(q.x - ix, q.y - iy) < 70)) continue;
      isles.push({ x: ix, y: iy, r: 14 + hash2(k, 5, this.seed) * (isles.length < 5 ? 45 : 18) });
    }
    this.isles = isles;
    const base = this.field(3, (x, y) => n.fbm(x * 0.0035, y * 0.0035, 5) * 0.75 + n2.fbm(x * 0.011 + 31, y * 0.011, 3) * 0.25);
    for (let y = 0; y < H; y++) {
      const ny = (y / H) * 2 - 1;
      const rowIsles = isles.filter((q) => Math.abs(y - q.y) < q.r * 1.6);
      for (let x = 0; x < W; x++) {
        const nx = (x / W) * 2 - 1;
        const d = Math.max(Math.abs(nx), Math.abs(ny)) * 0.6 + Math.hypot(nx, ny) * 0.4;
        let e = base[y * W + x];
        e = e + 0.3 - smoothstep(0.74, 1.04, d) * 1.2;
        for (const q of rowIsles) {
          if (Math.abs(x - q.x) > q.r * 1.6) continue;
          const r = Math.hypot(x - q.x, y - q.y) / q.r;
          if (r < 1.6) e = Math.max(e, (1 - r) * 0.5 + n.noise(x * 0.04, y * 0.04) * 0.18);
        }
        el[y * W + x] = e;
        t[y * W + x] = e < 0 ? T.WATER : T.GRASS;
      }
    }
  }

  // Land height 0..1 (0 = sea level, 1 ≈ 3,000 m): the ground rises gently
  // inland, with ridged mountain ranges standing on it.
  relief() {
    const n = this.n, n2 = this.n2, t = this.tiles, el = this.elev, sd = this.seaDist;
    const ranges = this.field(2, (x, y) => n2.ridged(x * 0.0022 + 11, y * 0.0022, 5));
    const masks = this.field(6, (x, y) => n.fbm(x * 0.0018 + 70, y * 0.0018, 2));
    const hillf = this.field(2, (x, y) => n.fbm(x * 0.02, y * 0.02, 3));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (isWater(t[i])) { el[i] = 0; continue; }
      const inland = smoothstep(0, 160, sd[i]);
      const range = ranges[i];
      const mask = smoothstep(-0.3, 0.15, masks[i]); // where ranges stand
      const hills = hillf[i] * 0.06;
      const mtn = Math.pow(smoothstep(0.17, 0.6, range), 1.1) * mask * smoothstep(8, 50, sd[i]);
      const raw = inland * 0.28 + mtn * 0.85 + hills + 0.02;
      // summits round off rather than flatten into plateaus
      el[i] = Math.max(0.005, raw < 0.7 ? raw : 0.7 + 0.3 * (1 - Math.exp(-(raw - 0.7) / 0.3)));
    }
    // shading from the north-west sun, for relief on the ground
    const sh = this.shade = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      sh[i] = Math.max(-1, Math.min(1, (el[i - W - 1] - el[i + W + 1]) * 9 + (el[i - 1] - el[i + 1]) * 4));
    }
  }

  lakes() {
    const n2 = this.n2, t = this.tiles;
    const lk = this.field(3, (x, y) => n2.fbm(x * 0.012 + 200, y * 0.012, 3));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (isWater(t[i]) || this.seaDist[i] < 30 || this.elev[i] > 0.42) continue;
      if (lk[i] < -0.5) t[i] = T.WATER;
    }
  }

  biomes() {
    const n = this.n, n2 = this.n2, t = this.tiles, el = this.elev;
    const moist = this.field(4, (x, y) => n2.fbm(x * 0.006 + 40, y * 0.006, 3));
    const flowers = this.field(2, (x, y) => n.fbm(x * 0.03 + 90, y * 0.03, 2));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (isWater(t[i])) continue;
      const e = el[i], sd = this.seaDist[i];
      const m = moist[i];
      let type = T.GRASS;
      if (sd <= 2 + n.noise(x * 0.08, y * 0.08) * 1.5 && e < 0.2) type = T.SAND;
      else if (e > 0.5 + n.noise(x * 0.03, y * 0.03) * 0.04) type = T.STONE; // mountain
      else if (m > 0.16 || (e > 0.4 && m > -0.15)) type = T.FOREST; // valleys and foothill woods
      else if (flowers[i] > 0.3) type = T.MEADOW;
      t[i] = type;
    }
  }

  soundings() {
    const t = this.tiles;
    // water depth (distance from land); far out is deep sea
    this.bfs(this.depth, (i) => !isWater(t[i]), (i) => isWater(t[i]), 255);
    for (let i = 0; i < W * H; i++) if (isWater(t[i]) && this.depth[i] > 5 && this.seaDist[i] === 0) t[i] = T.DEEP;
    // which water is open sea (lakes and rivers freeze solid in winter)
    const tmp = new Uint16Array(W * H);
    // only water that was sea before rivers and lakes were carved
    const sea = (i) => isWater(t[i]) && this.seaDist[i] === 0;
    this.bfs(tmp, (i) => sea(i) && (i % W === 0 || i < W), sea);
    for (let i = 0; i < W * H; i++) this.ocean[i] = tmp[i] < 65535 ? 1 : 0;
  }

  // A smooth noise field sampled every `step` tiles and blended between:
  // far cheaper than sampling every tile, identical to the eye.
  field(step, fn) {
    const gw = Math.ceil(W / step) + 2, gh = Math.ceil(H / step) + 2;
    const g = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let k = 0; k < gw; k++) g[j * gw + k] = fn(k * step, j * step);
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const j = Math.floor(y / step), ay = (y - j * step) / step;
      for (let x = 0; x < W; x++) {
        const k = Math.floor(x / step), ax = (x - k * step) / step;
        const i = j * gw + k;
        out[y * W + x] = (g[i] * (1 - ax) + g[i + 1] * ax) * (1 - ay) + (g[i + gw] * (1 - ax) + g[i + gw + 1] * ax) * ay;
      }
    }
    return out;
  }

  // Breadth-first distance from `src` tiles across `pass` tiles.
  bfs(out, src, pass, cap = 65535) {
    const q = new Int32Array(W * H);
    let qh = 0, qt = 0;
    for (let i = 0; i < W * H; i++) {
      if (src(i)) { out[i] = 0; q[qt++] = i; } else out[i] = cap;
    }
    while (qh < qt) {
      const i = q[qh++], x = i % W;
      const nd = out[i] + 1;
      if (nd >= cap) continue;
      for (let k = 0; k < 4; k++) {
        if ((k === 0 && x === W - 1) || (k === 1 && x === 0)) continue;
        const j = i + N4[k];
        if (j < 0 || j >= W * H || out[j] <= nd || !pass(j)) continue;
        out[j] = nd;
        q[qt++] = j;
      }
    }
  }

  // Rivers start in the high country and wander downhill to the coast,
  // joining each other on the way.
  makeRivers() {
    const t = this.tiles, sd = this.seaDist, n = this.n2;
    const mark = new Uint8Array(W * H);
    const sources = [];
    for (let k = 0; k < 6000 && sources.length < 30; k++) {
      const x = Math.floor(hash2(k, 1, this.seed) * W), y = Math.floor(hash2(k, 2, this.seed) * H);
      const i = y * W + x;
      if (isWater(t[i]) || sd[i] < 60 || this.elev[i] < 0.45 || this.elev[i] > 0.8) continue;
      if (sources.some((s) => Math.hypot(s.x - x, s.y - y) < 170)) continue;
      sources.push({ x, y });
    }
    const el = this.elev;
    const hAt = (x, y) => {
      const ix = clamp(Math.round(x), 0, W - 1), iy = clamp(Math.round(y), 0, H - 1);
      const i = iy * W + ix;
      return el[i] * 120 + sd[i] * 0.5; // downhill, and onward to the sea on the plains
    };
    sources.forEach((s, r) => {
      let x = s.x, y = s.y, len = 0;
      const path = [];
      let heading = hash2(r, 9, this.seed) * Math.PI * 2;
      for (let step = 0; step < 6000; step++) {
        // downhill: towards lower distance-from-sea
        const gx = hAt(x + 3, y) - hAt(x - 3, y), gy = hAt(x, y + 3) - hAt(x, y - 3);
        const want = gx || gy ? Math.atan2(-gy, -gx) : heading;
        const wob = n.noise(step * 0.02, r * 13.7) * 1.1;
        let dh = want + wob - heading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        heading += dh * 0.18;
        x += Math.cos(heading) * 0.5;
        y += Math.sin(heading) * 0.5;
        len += 0.5;
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) break;
        const i = Math.floor(y) * W + Math.floor(x);
        if (isWater(t[i]) && !mark[i]) break; // reached the sea
        if (mark[i] === 2 && len > 30) break; // joined another river
        path.push(x, y, Math.min(3.2, 0.9 + len * 0.004));
      }
      for (let k = 0; k < path.length; k += 3) {
        const px = path[k], py = path[k + 1], rw = path[k + 2];
        const R = Math.ceil(rw);
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          const tx = Math.floor(px + dx), ty = Math.floor(py + dy);
          if (!this.inside(tx, ty) || Math.hypot(tx + 0.5 - px, ty + 0.5 - py) > rw) continue;
          const i = ty * W + tx;
          if (!isWater(t[i])) { t[i] = T.WATER; mark[i] = 2; }
        }
      }
      if (path.length) this.rivers.push(path);
    });
  }

  scatter() {
    const n = this.n2, t = this.tiles, seed = this.seed;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const type = t[i];
        if (isWater(type)) continue;
        const r = hash2(x, y, seed + 1), k = hash2(x, y, seed + 2);
        let kind = null;
        if (type === T.FOREST) {
          // woods: a tidy canopy with clearings, trees on alternating tiles
          if ((x + y) % 2 === 0 && r < 0.75) {
            const pineBias = smoothstep(0.3, 0.5, this.elev[i]) * 0.6;
            kind = k < 0.4 + pineBias ? 'pine' : k < 0.8 ? 'oak' : k < 0.92 ? 'maple' : 'birch';
          } else if (r < 0.04) kind = 'bush';
        } else if (type === T.GRASS || type === T.MEADOW) {
          const grove = n.noise(x * 0.09 + 7, y * 0.09);
          if (type === T.MEADOW) {
            if (grove > 0.5 && r < 0.12) kind = k < 0.5 ? 'cherry' : 'apple';
            else if (r < 0.006) kind = 'bush';
          } else if (grove > 0.45 && r < 0.18) kind = k < 0.45 ? 'oak' : k < 0.7 ? 'maple' : 'pine';
          else if (r < 0.004) kind = k < 0.5 ? 'oak' : 'cherry';
          else if (r < 0.01) kind = 'bush';
          else if (r < 0.013) kind = 'rock';
        } else if (type === T.STONE) {
          const h = this.elev[i];
          if (h < 0.62 && r < 0.1) kind = 'pine'; // stunted pines up to the tree line
          else if (h < 0.8 && r < 0.13) kind = k < 0.4 ? 'boulder' : 'rock';
        } else if (type === T.SAND) {
          if (r < 0.008) kind = 'driftwood';
          else if (r < 0.016) kind = 'shell';
        }
        if (kind) {
          this.objKind[i] = KIND_ID[kind];
          this.objVar[i] = (hash2(x, y, seed) * 256) | 0;
        }
      }
    }
  }

  setObject(x, y, kind, variant = 0) {
    const i = y * W + x;
    this.objKind[i] = kind ? KIND_ID[kind] : 0;
    this.objVar[i] = variant & 255;
  }

  place(kind, x, y, variant = 0) {
    if (!this.inside(x, y)) return false;
    const i = y * W + x;
    if (this.objKind[i]) return false;
    this.objKind[i] = KIND_ID[kind];
    this.objVar[i] = variant & 255;
    this.emit({ type: 'object', x, y });
    return true;
  }

  removeAt(x, y) {
    const o = this.objectAt(x, y);
    if (!o) return null;
    this.objKind[y * W + x] = 0;
    this.emit({ type: 'object', x, y });
    return o;
  }

  objectAt(x, y) {
    if (!this.inside(x, y)) return null;
    const i = y * W + x, k = this.objKind[i];
    return k ? { kind: KINDS[k], x, y, variant: this.objVar[i] } : null;
  }

  setTile(x, y, type) {
    if (!this.inside(x, y)) return;
    this.tiles[y * W + x] = type;
    this.emit({ type: 'tile', x, y });
  }

  on(fn) { this.listeners.push(fn); }
  emit(ev) { for (const fn of this.listeners) fn(ev); }

  // Pixel-level terrain type with a soft wobble, so edges look organic.
  typeAtPixel(px, py) {
    const j = 4;
    const jx = this.n.noise(px * 0.06, py * 0.06) * j;
    const jy = this.n2.noise(px * 0.06, py * 0.06) * j;
    const tx = Math.floor((px + jx) / TILE), ty = Math.floor((py + jy) / TILE);
    return this.get(tx, ty);
  }

  // Real-world figures for the info card.
  metres(x, y) {
    const i = y * W + x;
    if (isWater(this.tiles[i])) return -Math.round(this.depth[i] * (this.ocean[i] ? 9 : 3) + 1);
    return Math.round(this.elev[i] * 2900);
  }

  // Bilinear land height at a pixel (world px).
  heightAt(px, py) {
    const fx = px / TILE - 0.5, fy = py / TILE - 0.5;
    const ix = clamp(Math.floor(fx), 0, W - 2), iy = clamp(Math.floor(fy), 0, H - 2);
    const ax = clamp(fx - ix, 0, 1), ay = clamp(fy - iy, 0, 1);
    const e = this.elev, i = iy * W + ix;
    return (e[i] * (1 - ax) + e[i + 1] * ax) * (1 - ay) + (e[i + W] * (1 - ax) + e[i + W + 1] * ax) * ay;
  }

  shadeAt(px, py) {
    const fx = px / TILE - 0.5, fy = py / TILE - 0.5;
    const ix = clamp(Math.floor(fx), 0, W - 2), iy = clamp(Math.floor(fy), 0, H - 2);
    const ax = clamp(fx - ix, 0, 1), ay = clamp(fy - iy, 0, 1);
    const e = this.shade, i = iy * W + ix;
    return (e[i] * (1 - ax) + e[i + 1] * ax) * (1 - ay) + (e[i + W] * (1 - ax) + e[i + W + 1] * ax) * ay;
  }
}

export { smoothstep };
