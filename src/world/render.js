import { TILE, W, H, isWater } from './world.js';
import { CHUNK, CX, CY } from './ground.js';
import { objectSprite } from '../art/objects.js';
import { C } from '../art/palette.js';
import { hash2 } from '../core/rng.js';
import { buildOverview } from './overview.js';
import { MAP_BELOW } from '../engine/view.js';
import { KINDS } from './world.js';

const CPX = CHUNK * TILE;

// Draws the valley: ground chunks, animated water sparkle, then everything
// that stands up (trees, rocks, later trains and houses), sorted by depth.
export class WorldRenderer {
  constructor(world, ground) {
    this.world = world;
    this.ground = ground;
    this.extra = []; // other systems add drawables: { y, draw(ctx) }
  }

  draw(view, t, season) {
    const ctx = view.ctx;
    if (view.scale < MAP_BELOW) return this.drawMap(view, t, season);
    const vis = view.visible(1);
    // ground chunks
    const c0x = Math.max(0, Math.floor(vis.x0 / CHUNK)), c1x = Math.min(CX - 1, Math.floor(vis.x1 / CHUNK));
    const c0y = Math.max(0, Math.floor(vis.y0 / CHUNK)), c1y = Math.min(CY - 1, Math.floor(vis.y1 / CHUNK));
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      const c = this.ground.chunk(cx, cy);
      if (c) ctx.drawImage(c, cx * CPX, cy * CPX);
      else {
        ctx.fillStyle = season === 'winter' ? '#d3e0ea' : season === 'autumn' ? '#94873a' : '#4f9a3b';
        ctx.fillRect(cx * CPX, cy * CPX, CPX, CPX);
      }
    }
    this.ground.onScreen = (c1x - c0x + 1) * (c1y - c0y + 1);
    this.ground.prefetch(c0x, c0y, c1x, c1y);
    this.drawWater(ctx, vis, t, season, view.scale);
    for (const fn of this.underlays || []) fn(ctx, vis, t);
    // objects, y-sorted with any extra drawables
    const list = this._list || (this._list = []);
    const pool = this._pool || (this._pool = []);
    let pn = 0;
    list.length = 0;
    const world = this.world;
    for (let y = vis.y0; y <= vis.y1; y++) for (let x = vis.x0; x <= vis.x1; x++) {
      const i = y * W + x, k = world.objKind[i];
      if (!k) continue;
      const it = pool[pn] || (pool[pn] = {});
      pn++;
      it.y = y * TILE + 14; it.k = k; it.x = x; it.v = world.objVar[i];
      list.push(it);
    }
    for (const e of this.extra) e.collect?.(list, vis);
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      if (it.k) {
        const s = objectSprite(KINDS[it.k], season, it.v);
        if (s) ctx.drawImage(s.canvas, it.x * TILE + 8 - s.ax, it.y - s.ay);
      } else it.draw(ctx, t);
    }
  }

  // Zoomed out: the hill-shaded map of the whole continent, then whatever
  // other systems draw on top (track lines, towns).
  drawMap(view, t, season) {
    if (!this.overview || this.overviewSeason !== season || this.overviewDirty) {
      this.overview = buildOverview(this.world, season);
      this.overviewSeason = season;
      this.overviewDirty = false;
    }
    const ctx = view.ctx;
    ctx.drawImage(this.overview, 0, 0, W * TILE, H * TILE);
    for (const fn of this.mapLayers || []) fn(ctx, view, t);
  }

  // Twinkling ripples on open water and a slow lap of foam along the shore.
  drawWater(ctx, vis, t, season, scale) {
    if (season === 'winter') return;
    const world = this.world;
    const step = scale < 3 ? 2 : 1;
    ctx.fillStyle = C.w4;
    for (let y = vis.y0; y <= vis.y1; y += step) for (let x = vis.x0; x <= vis.x1; x += step) {
      const k = y * W + x;
      if (!isWater(world.tiles[k])) continue;
      const d = world.depth[k];
      if (d < 2) continue;
      const h = hash2(x, y, 99);
      const phase = (t * (0.25 + h * 0.2) + h * 7) % 1;
      if (phase > 0.55) continue;
      const len = phase < 0.1 || phase > 0.45 ? 2 : 4;
      const dx = Math.floor(((h * 13 + t * 2.5) % 12)), dy = 3 + Math.floor(hash2(y, x, 5) * 10);
      ctx.globalAlpha = 0.65;
      ctx.fillRect(x * TILE + dx, y * TILE + dy, len, 1);
    }
    ctx.globalAlpha = 1;
  }
}

export { H };
