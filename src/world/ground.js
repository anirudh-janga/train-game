import { Pix, bayer, mix } from '../art/pixel.js';
import { C, SEASON } from '../art/palette.js';
import { hash2 } from '../core/rng.js';
import { TILE, W, H, T, isWater } from './world.js';

export const CHUNK = 16; // tiles per chunk side
const CPX = CHUNK * TILE;
export const CX = Math.ceil(W / CHUNK), CY = Math.ceil(H / CHUNK);
const MAX_CACHED = 180; // about 47 MB of chunk canvases at most

const ROCK_RAMP = [C.st0, C.st1, C.st2, C.st3, C.st4];
const SNOW_RAMP = [C.snow0, C.snow1, C.snow2, C.snow3, C.snow3];
const tints = new Map();
// A colour one step lighter (+1) or darker (-1), cached.
function tint(col, dir) {
  const key = col + dir;
  let t = tints.get(key);
  if (!t) { t = mix(col, dir > 0 ? '#fff6d8' : '#1d2a30', dir > 0 ? 0.13 : 0.14); tints.set(key, t); }
  return t;
}

// Paints the land into cached chunk canvases (water stays transparent so the
// animated water layer shows through). Re-painted per season or when edited.
export class Ground {
  constructor(world) {
    this.world = world;
    this.season = 'spring';
    this.chunks = new Array(CX * CY).fill(null);
    this.dirty = new Set();
    this.want = new Set();
    this.used = new Map(); // chunk -> last frame drawn
    this.frame = 0;
    this.onScreen = 0;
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
    this.used.set(i, this.frame);
    return this.chunks[i];
  }

  // Paint wanted chunks within a time budget so frames never stall, and drop
  // chunks not seen for a while once too many are cached.
  work(budgetMs = 6) {
    const t0 = performance.now();
    this.frame++;
    // keep at least what is on screen (plus the prefetch ring); never evict
    // a chunk drawn in the last two frames
    if (this.used.size > Math.max(MAX_CACHED, this.onScreen * 1.6 + 40)) {
      const old = [...this.used].filter((e) => e[1] < this.frame - 2).sort((a, b) => a[1] - b[1]);
      const drop = old.slice(0, this.used.size - Math.max(MAX_CACHED, this.onScreen * 1.6 + 40));
      for (const [i] of drop) { this.chunks[i] = null; this.used.delete(i); }
    }
    // resumable: paint 16 rows at a time, carrying on next frame
    while (performance.now() - t0 < budgetMs) {
      if (!this.job) {
        const next = this.want.values().next();
        if (next.done) break;
        const i = next.value;
        this.want.delete(i);
        this.job = { i, cx: i % CX, cy: Math.floor(i / CX), p: new Pix(CPX, CPX), y: 0, season: this.season };
      }
      const j = this.job;
      if (j.season !== this.season) { this.job = null; continue; }
      this.paintRows(j.p, j.cx, j.cy, j.y, j.y + 16);
      j.y += 16;
      if (j.y >= CPX) {
        this.chunks[j.i] = this.finishChunk(j.p, j.cx, j.cy);
        this.dirty.delete(j.i);
        this.used.set(j.i, this.frame);
        this.job = null;
      }
    }
  }

  get busy() {
    return this.want.size > 0 || !!this.job;
  }

  // Queue the chunks just outside the view so panning finds them ready.
  prefetch(c0x, c0y, c1x, c1y) {
    if (this.want.size || this.job) return;
    for (let cy = Math.max(0, c0y - 1); cy <= Math.min(CY - 1, c1y + 1); cy++) {
      for (let cx = Math.max(0, c0x - 1); cx <= Math.min(CX - 1, c1x + 1); cx++) {
        const i = cy * CX + cx;
        if (!this.chunks[i] || this.dirty.has(i)) { this.want.add(i); return; }
        this.used.set(i, this.frame);
      }
    }
  }

  paint(cx, cy) {
    const p = new Pix(CPX, CPX);
    this.paintRows(p, cx, cy, 0, CPX);
    return this.finishChunk(p, cx, cy);
  }

  paintRows(p, cx, cy, ya, yb) {
    const world = this.world;
    const s = SEASON[this.season];
    const g = s.grass, f = s.forest;
    const winter = this.season === 'winter';
    const x0 = cx * CPX, y0 = cy * CPX;
    const n = world.n;
    const snowline = { winter: 0.56, spring: 0.76, autumn: 0.8, summer: 0.86 }[this.season];
    for (let y = ya; y < yb; y++) {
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
          const wob = n.noise(px * 0.025, py * 0.025) * 1.3 + n.noise(px * 0.08, py * 0.08) * 0.4;
          const dep = dd + wob;
          const ti = Math.min(H - 1, Math.floor(py / TILE)) * W + Math.min(W - 1, Math.floor(px / TILE));
          let wc;
          if (winter && (!world.ocean[ti] || dep < 3.2)) {
            // frozen over: clear blue ice, paler at the edges, with a few shiny streaks
            wc = dep < 1.6 ? '#c7e3f2' : '#a6d0e8';
            if (((px + py * 2) % 23 === 0 || (px + py * 2) % 23 === 1) && n.noise(px * 0.05, py * 0.05) > 0.1) wc = C.white;
            if (Math.abs(n.noise(px * 0.06 + 50, py * 0.06)) < 0.018) wc = '#7fb1d1';
          } else {
            wc = dep < 1.5 ? C.w3 : dep < 3.2 ? C.w2 : C.w1;
            if (winter && dep < 3.8) wc = C.white; // floe edge
            else if (!isWater(world.typeAtPixel(px, py - 2))) wc = winter ? C.snow2 : C.w4;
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
          case T.DIRT: {
            // packed earth roads with cart ruts; trodden snow in winter
            // ruts run along the road, not across it
            const lx = px % TILE, ly = py % TILE, tx = (px / TILE) | 0, ty = (py / TILE) | 0;
            const ew = world.get(tx - 1, ty) === T.DIRT || world.get(tx + 1, ty) === T.DIRT;
            const ns = world.get(tx, ty - 1) === T.DIRT || world.get(tx, ty + 1) === T.DIRT;
            const rut = ew !== ns && (ew ? ly === 5 || ly === 10 : lx === 5 || lx === 10) && hash2(px >> 1, py >> 1, 3) > 0.2;
            col = winter ? (rut ? C.snow0 : two(C.snow0, C.snow1)) : rut ? C.d1 : two(C.d2, C.d3);
            if (!winter && hash2(px, py, 5) < 0.02) col = C.st3; // pebbles
            break;
          }
          case T.STONE: {
            // mountain rock lit from the north-west, with crags and terraced
            // cliff bands; snow above the snowline
            const sh = world.shadeAt(px, py), h = world.heightAt(px, py);
            const crag = n.noise(px * 0.09, py * 0.22);
            let lvl = 2 + sh * 2.6 + (bayer(px, py) - 0.5) * 0.35 + crag * 0.3;
            const band = Math.floor(h / 0.06), below = Math.floor(world.heightAt(px, py + 3) / 0.06);
            const cliff = band !== below;
            if (cliff) lvl = Math.min(lvl, 0.6); // the shadowed face of a rock step
            else if (Math.floor(world.heightAt(px, py - 1) / 0.06) !== band) lvl = 4; // its sunlit lip
            if (Math.abs(crag) < 0.04 && !cliff) lvl -= 1.2; // cracks
            lvl = Math.max(0, Math.min(4, Math.round(lvl)));
            const snow = h > snowline + n.noise(px * 0.02, py * 0.02) * 0.05;
            col = (snow ? SNOW_RAMP : ROCK_RAMP)[lvl];
            break;
          }
          case T.FOREST: col = two(f[1], f[2]); break;
          case T.FIELD: {
            // furrowed fields that follow the farming year
            const row = (py >> 2) & 1, ly = py & 3;
            if (winter) col = row && ly === 0 ? C.snow0 : C.snow2;
            else if (this.season === 'spring') col = row ? (ly === 1 && (px & 1) ? '#7fbf4a' : C.d1) : C.d2;
            else if (this.season === 'summer') col = row ? (ly === 0 ? C.y1 : C.y2) : (px % 3 === 0 ? C.y3 : C.y1);
            else col = row ? (ly === 1 && px % 5 === 0 ? C.o2 : C.d2) : C.y0; // stubble and the odd pumpkin
            break;
          }
          default: col = two(g[2], g[3]);
        }
        if (type !== T.STONE) {
          // gentle relief on hills and valleys
          const sh = world.shadeAt(px, py) + (bayer(px, py) - 0.5) * 0.3;
          if (sh > 0.42) col = tint(col, 1);
          else if (sh < -0.42) col = tint(col, -1);
        }
        p.set(x, y, col);
      }
    }
  }

  finishChunk(p, cx, cy) {
    this.decorate(p, cx, cy, SEASON[this.season], this.season === 'winter');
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
