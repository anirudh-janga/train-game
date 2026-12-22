import { Pix, bayer } from '../art/pixel.js';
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

  // Chunk canvas, painted lazily; returns null until ready.
  chunk(cx, cy) {
    const i = cy * CX + cx;
    if (!this.chunks[i] || this.dirty.has(i)) {
      this.chunks[i] = this.paint(cx, cy);
      this.dirty.delete(i);
    }
    return this.chunks[i];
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
          if (!isWater(above)) { p.set(x, y, winter ? C.snow0 : C.sa0); continue; }
          // smooth depth: bilinear across tile centres
          const fx = px / TILE - 0.5, fy = py / TILE - 0.5;
          const ix = Math.max(0, Math.min(W - 2, Math.floor(fx))), iy = Math.max(0, Math.min(H - 2, Math.floor(fy)));
          const ax = Math.min(1, Math.max(0, fx - ix)), ay = Math.min(1, Math.max(0, fy - iy));
          const D = world.depth;
          const dd = (D[iy * W + ix] * (1 - ax) + D[iy * W + ix + 1] * ax) * (1 - ay) + (D[(iy + 1) * W + ix] * (1 - ax) + D[(iy + 1) * W + ix + 1] * ax) * ay;
          const dep = dd + n.noise(px * 0.05, py * 0.05) * 0.7 + (bayer(px, py) - 0.5) * 0.5;
          let wc;
          if (winter && dd < 4) {
            // frozen over: pale ice with a few cracks and frosted patches
            const crack = Math.abs(n.noise(px * 0.09 + 50, py * 0.09)) < 0.035;
            const frost = n.noise(px * 0.15, py * 0.15 + 9) > 0.35;
            wc = crack ? C.snow0 : frost ? C.snow2 : dep < 1.6 ? C.snow1 : '#a8cde4';
          } else {
            wc = dep < 1.4 ? C.w3 : dep < 2.5 ? C.w2 : dep < 4.6 ? C.w1 : C.w0;
            const above2 = world.typeAtPixel(px, py - 2);
            if (!isWater(above2)) wc = winter ? C.snow1 : C.w4;
          }
          p.set(x, y, wc);
          continue;
        }
        const h = hash2(px, py, 7);
        const clump = n.noise(px * 0.08, py * 0.08) * 0.6 + n.noise(px * 0.25, py * 0.25) * 0.4;
        const d = bayer(px, py);
        let col;
        switch (type) {
          case T.SAND: {
            const v = clump * 0.5 + 0.5;
            col = v + (d - 0.5) * 0.3 > 0.62 ? C.sa3 : v > 0.32 ? C.sa2 : C.sa1;
            if (h < 0.012) col = C.sa0;
            else if (h > 0.993) col = C.white;
            if (winter && v > 0.55) col = C.snow2;
            break;
          }
          case T.DIRT: {
            const v = clump * 0.5 + 0.5;
            col = v + (d - 0.5) * 0.25 > 0.6 ? C.d3 : v > 0.35 ? C.d2 : C.d1;
            if (h < 0.02) col = C.d0;
            else if (h > 0.985) col = C.st3;
            break;
          }
          case T.STONE: {
            const v = clump * 0.5 + 0.5;
            col = v + (d - 0.5) * 0.3 > 0.6 ? C.st3 : v > 0.38 ? C.st2 : C.st1;
            if (h < 0.015) col = C.st0;
            if (winter && v > 0.5) col = v > 0.7 ? C.snow3 : C.snow2;
            break;
          }
          case T.FOREST: {
            const v = clump * 0.5 + 0.5;
            col = v + (d - 0.5) * 0.35 > 0.55 ? f[2] : v > 0.3 ? f[1] : f[0];
            // fallen leaves / twigs
            if (!winter && h < 0.03) col = s.leaf[2 + (hash2(px, py, 3) * 2 | 0)];
            break;
          }
          case T.FIELD: {
            col = (py >> 2) & 1 ? C.d1 : C.d2;
            break;
          }
          default: {
            // grass with clumps, little blades and (in meadows) flowers
            const v = clump * 0.5 + 0.5 + (type === T.MEADOW ? 0.06 : 0);
            const lvl = v + (d - 0.5) * 0.32;
            col = lvl > 0.66 ? g[3] : lvl > 0.42 ? g[2] : g[1];
            if (!winter) {
              const blade = hash2(px, py >> 1, 11);
              if (blade < 0.05) col = g[4];
              else if (blade > 0.965) col = g[0];
            } else if (h > 0.992) col = C.snow1;
          }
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
        const count = type === T.MEADOW ? 3 : r < 0.18 ? 1 : 0;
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
