import { Pix, bayer, mix } from '../art/pixel.js';
import { C, SEASON } from '../art/palette.js';
import { hash2 } from '../core/rng.js';
import { TILE, W, H, T, isWater } from './world.js';

export const CHUNK = 16; // tiles per chunk side
const CPX = CHUNK * TILE;
export const CX = Math.ceil(W / CHUNK), CY = Math.ceil(H / CHUNK);

// Paints the land into cached chunk canvases (water stays transparent so the
// animated water layer shows through). Re-painted per season or when edited.
export class Ground {
  constructor(world) {
    this.world = world;
    this.season = 'spring';
    this.chunks = new Array(CX * CY).fill(null);
    this.dirty = new Set();
    this.want = new Set();
    world.on((ev) => {
      if (ev.type === 'tile') this.markTile(ev.x, ev.y);
    });
  }

  setSeason(s) {
    if (s === this.season) return;
    this.season = s;
    for (let i = 0; i < this.chunks.length; i++) this.dirty.add(i);
  }

  markTile(x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = Math.floor((x + dx) / CHUNK), cy = Math.floor((y + dy) / CHUNK);
      if (cx >= 0 && cy >= 0 && cx < CX && cy < CY) this.dirty.add(cy * CX + cx);
    }
  }

  // Chunk canvas (possibly an older one while a repaint is queued); null until
  // first painted. Painting happens in work(), a little each frame.
  chunk(cx, cy) {
    const i = cy * CX + cx;
    if (!this.chunks[i] || this.dirty.has(i)) this.want.add(i);
    return this.chunks[i];
  }

  // Paint wanted chunks within a time budget so frames never stall.
  work(budgetMs = 6) {
    const t0 = performance.now();
    for (const i of this.want) {
      this.chunks[i] = this.paint(i % CX, Math.floor(i / CX));
      this.dirty.delete(i);
      this.want.delete(i);
      if (performance.now() - t0 > budgetMs) break;
    }
  }

  get busy() {
    return this.want.size > 0;
  }

  paint(cx, cy) {
    const world = this.world;
    const s = SEASON[this.season];
    const g = s.grass, f = s.forest;
    const winter = this.season === 'winter';
    const p = new Pix(CPX, CPX);
    const x0 = cx * CPX, y0 = cy * CPX;
    const n = world.n;
    for (let y = 0; y < CPX; y++) {
      for (let x = 0; x < CPX; x++) {
        const px = x0 + x, py = y0 + y;
        const type = world.typeAtPixel(px, py);
        if (isWater(type)) {
          // a wet dark lip where land meets water, then water by depth
          const above = world.typeAtPixel(px, py - 1);
          if (!isWater(above)) { p.set(x, y, winter ? '#7f98ad' : this.season === 'autumn' ? '#6f6430' : g[0]); continue; }
          // smooth depth: bilinear across tile centres
          const fx = px / TILE - 0.5, fy = py / TILE - 0.5;
          const ix = Math.max(0, Math.min(W - 2, Math.floor(fx))), iy = Math.max(0, Math.min(H - 2, Math.floor(fy)));
          const ax = Math.min(1, Math.max(0, fx - ix)), ay = Math.min(1, Math.max(0, fy - iy));
          const D = world.depth;
          const dd = (D[iy * W + ix] * (1 - ax) + D[iy * W + ix + 1] * ax) * (1 - ay) + (D[(iy + 1) * W + ix] * (1 - ax) + D[(iy + 1) * W + ix + 1] * ax) * ay;
          const dep = dd + n.noise(px * 0.03, py * 0.03) * 0.5;
          let wc;
          if (winter && dd < 4) {
            // frozen over: clear blue ice, paler at the edges, with a few shiny streaks
            wc = dep < 1.4 ? '#c7e3f2' : '#9ccbe6';
            if (((px + py * 2) % 23 === 0 || (px + py * 2) % 23 === 1) && n.noise(px * 0.05, py * 0.05) > 0.1) wc = C.white;
            if (Math.abs(n.noise(px * 0.06 + 50, py * 0.06)) < 0.018) wc = '#7fb1d1';
          } else {
            wc = dep < 1.5 ? C.w3 : dep < 3 ? C.w2 : C.w1;
            // a single bright foam line just below the bank
            if (!isWater(world.typeAtPixel(px, py - 2))) wc = winter ? C.snow2 : C.w4;
          }
          p.set(x, y, wc);
          continue;
        }
        // calm ground: two neighbouring tones in big soft patches, with only a
        // thin dithered seam where they meet (no per-pixel speckle)
        const patch = n.noise(px * 0.014, py * 0.014) * 0.7 + n.noise(px * 0.04, py * 0.04) * 0.3;
        const seam = patch + (bayer(px, py) - 0.5) * 0.08;
        const two = (lo, hi) => (seam > 0.12 ? mix(lo, hi, 0.45) : lo);
        let col;
        switch (type) {
          case T.SAND: col = winter ? two(C.snow1, C.snow2) : two(C.sa1, C.sa2); break;
          case T.DIRT: col = two(C.d2, C.d3); break;
          case T.STONE: col = winter ? two(C.snow1, C.snow2) : two(C.st2, C.st3); break;
          case T.FOREST: col = two(f[1], f[2]); break;
          case T.FIELD: col = (py >> 2) & 1 ? C.d1 : C.d2; break;
          default: col = two(g[2], g[3]);
        }
        p.set(x, y, col);
      }
    }
    this.decorate(p, cx, cy, s, winter);
    return p.canvas();
  }

  // Flowers, pebbles and tufts sprinkled per tile (deterministic).
  decorate(p, cx, cy, s, winter) {
    const world = this.world;
    for (let ty = cy * CHUNK; ty < Math.min(H, (cy + 1) * CHUNK); ty++) {
      for (let tx = cx * CHUNK; tx < Math.min(W, (cx + 1) * CHUNK); tx++) {
        const type = world.get(tx, ty);
        if (type !== T.GRASS && type !== T.MEADOW) continue;
        if (world.objectAt(tx, ty)) continue;
        const r = hash2(tx, ty, world.seed);
        const count = type === T.MEADOW ? (r < 0.6 ? 2 : 1) : r < 0.12 ? 1 : 0;
        for (let i = 0; i < count; i++) {
          const fx = 2 + ((hash2(tx * 3 + i, ty, 21) * 12) | 0);
          const fy = 2 + ((hash2(tx, ty * 5 + i, 33) * 12) | 0);
          const lx = (tx - cx * CHUNK) * TILE + fx, ly = (ty - cy * CHUNK) * TILE + fy;
          if (winter) {
            if (hash2(tx, ty, i) < 0.4) { p.set(lx, ly, C.snow0); p.set(lx + 1, ly, C.snow1); }
            continue;
          }
          const col = s.flowers[(hash2(tx + i, ty, 5) * s.flowers.length) | 0];
          const kind = hash2(tx, ty + i, 9);
          if (kind < 0.5) {
            // tiny four-petal flower with a centre
            p.set(lx, ly - 1, col); p.set(lx - 1, ly, col); p.set(lx + 1, ly, col); p.set(lx, ly + 1, col);
            p.set(lx, ly, C.y2);
            p.set(lx, ly + 2, s.grass[0]);
          } else if (kind < 0.8) {
            // tuft of tall grass
            p.set(lx, ly, s.grass[4]); p.set(lx, ly + 1, s.grass[3]); p.set(lx + 1, ly - 1, s.grass[4]);
            p.set(lx + 1, ly, s.grass[3]); p.set(lx - 1, ly + 1, s.grass[3]); p.set(lx, ly + 2, s.grass[0]);
          } else {
            // pebble
            p.set(lx, ly, C.st3); p.set(lx + 1, ly, C.st2); p.set(lx, ly + 1, C.st1); p.set(lx + 1, ly + 1, C.st1);
          }
        }
      }
    }
  }
}
