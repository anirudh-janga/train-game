import { TILE, W, T, KINDS, BUILT, isWater } from '../world/world.js';
import { hash2 } from '../core/rng.js';
import { C } from '../art/palette.js';

// Living stations. Every train that calls makes a station a little busier:
// halts become stations and stations grand terminals (with scaffolding and
// a headline), a district of houses, shops and stalls grows around it, a
// road is laid from the station into town, and busy platforms gain a water
// tower, luggage carts and lamps. Signals go up wherever lines meet.

const TIERS = ['halt', 'station', 'grand'];
const UP_AT = [0, 10, 36]; // calls to reach each tier
const BUILDING = new Set([...BUILT]);

export class Growth {
  constructor(game) {
    this.game = game;
    const o = game.save?.growth || {};
    this.calls = new Map(o.calls || []);
    this.built = o.built || [];
    this.roads = new Set(o.roads || []);
    this.signals = new Set();
    this.works = []; // scaffolding in progress: { id, t0 }
    for (const [i, k, v] of this.built) {
      if (!game.world.objKind[i] && !game.track.has(i) && !game.stations.at[i]) game.world.place(k, i % W, (i / W) | 0, v);
    }
    this.t = 3;
  }

  free(i) {
    const g = this.game, w = g.world, t = w.tiles[i];
    if (w.objKind[i] || g.track.has(i) || g.stations.at[i] || g.stations.onRails(i) || g.cargo.at[i]) return false;
    return !(isWater(t) || t === T.STONE || t === T.DEEP);
  }

  // A train called at station s.
  onCall(s) {
    const n = (this.calls.get(s.id) || 0) + 1;
    this.calls.set(s.id, n);
    // upgrade the building when it's busy enough
    const tier = TIERS.indexOf(s.style);
    if (tier >= 0 && tier < 2 && n >= UP_AT[tier + 1]) this.upgrade(s, TIERS[tier + 1]);
    // the district grows every few calls
    if (n >= 3 && n % 3 === 0) this.district(s, n);
    if (n === 6) this.road(s);
    if (n === 14 || n === 24 || n === 40) this.furnish(s, n);
  }

  upgrade(s, style) {
    const g = this.game;
    this.works.push({ id: s.id, t0: g.time, style });
    setTimeout(() => {
      s.style = style;
      g.ui.headline(style === 'grand' ? `${s.name} becomes a grand terminal` : `A new station for ${s.name}`, style === 'grand' ? 'Brick and glass rise over the platforms; the clock tower can be seen for miles.' : 'The old halt is rebuilt in timber and brick, with a booking hall and a waiting room.');
      g.audio?.fanfare?.();
      g.persist();
    }, 3200);
  }

  // Houses, shops and stalls grow on the town side of a busy station.
  district(s, n) {
    const g = this.game, w = g.world;
    const { bx, by } = g.stations.buildingPos(s);
    const cx = Math.floor(bx / TILE), cy = Math.floor((by - 4) / TILE);
    const town = g.world.towns[s.townId];
    const kinds = town?.kind === 'city' ? ['townhouse', 'shop', 'townhouse', 'stall'] : ['cottage', 'cottage', 'shop', 'stall'];
    for (let k = 0; k < 60; k++) {
      const a = hash2(s.id, n * 13 + k, 51) * Math.PI * 2, r = 2.5 + hash2(s.id, k, 52) * 5;
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (!w.inside(x, y)) continue;
      const i = y * W + x;
      if (!this.free(i)) continue;
      // not right against the rails
      let nearRail = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g.track.has(i + dy * W + dx)) nearRail = true;
      if (nearRail) continue;
      const kind = kinds[(n / 3 + k) % kinds.length | 0];
      const v = Math.floor(hash2(x, y, 9) * 255);
      if (!w.place(kind, x, y, v)) continue;
      this.built.push([i, kind, v]);
      g.cargo.sparkle = { x: x * TILE + 8, y: y * TILE, t: g.time };
      if (town) town.pop += 15;
      return;
    }
  }

  // A dirt road from the station into the nearest street (or 20 tiles of it).
  road(s) {
    const g = this.game, w = g.world;
    const { bx, by } = g.stations.buildingPos(s);
    const sx = Math.floor(bx / TILE), sy = Math.floor(by / TILE) + (s.vertical ? 0 : s.side > 0 ? 1 : 0);
    const start = sy * W + sx;
    const prev = new Map([[start, -1]]);
    let q = [start], goal = -1;
    for (let step = 0; step < 26 && q.length && goal < 0; step++) {
      const nq = [];
      for (const i of q) {
        for (const d of [1, -1, W, -W]) {
          const j = i + d;
          if (prev.has(j)) continue;
          const t = w.tiles[j], k = KINDS[w.objKind[j]];
          if (isWater(t) || t === T.STONE || g.stations.at[j] || g.stations.onRails(j) || g.cargo.at[j] || (k && BUILDING.has(k))) continue;
          prev.set(j, i);
          if (t === T.DIRT && step > 1) { goal = j; break; }
          nq.push(j);
        }
        if (goal >= 0) break;
      }
      q = nq;
    }
    if (goal < 0) return;
    for (let i = prev.get(goal); i >= 0 && i !== start; i = prev.get(i)) this.pave(i);
    this.pave(start);
  }

  pave(i) {
    const g = this.game, w = g.world;
    if (g.track.has(i) || w.tiles[i] === T.DIRT || g.stations.at[i]) return;
    const k = KINDS[w.objKind[i]];
    if (k && !BUILDING.has(k)) w.removeAt(i % W, (i / W) | 0);
    g.decorate.paint.set(i, [T.DIRT, w.tiles[i], w.depth[i]]);
    w.setTile(i % W, (i / W) | 0, T.DIRT);
    this.roads.add(i);
  }

  // A busy platform gains railway furniture.
  furnish(s, n) {
    const g = this.game, kind = n === 14 ? 'lamp' : n === 24 ? 'lugcart' : 'watertower';
    const ends = s.vertical ? [[s.x - s.side, s.y - 2], [s.x - s.side, s.y + 2], [s.x + s.side * 2, s.y + 2]] : [[s.x - 2, s.y - s.side], [s.x + 2, s.y - s.side], [s.x + 2, s.y + s.side * 2]];
    for (const [x, y] of ends) {
      const i = y * W + x;
      if (!this.free(i)) continue;
      const v = Math.floor(hash2(x, y, 3) * 255);
      if (g.world.place(kind, x, y, v)) { this.built.push([i, kind, v]); return; }
    }
  }

  // Signals beside every junction (worked out every few seconds; not saved).
  update(dt) {
    if ((this.t -= dt) > 0) return;
    this.t = 4;
    const g = this.game, tr = g.track, w = g.world;
    for (const i of tr.tiles) {
      if (this.signals.has(i)) continue;
      const e = tr.edges(i);
      const n = (e & 1) + ((e >> 1) & 1) + ((e >> 2) & 1) + ((e >> 3) & 1);
      if (n < 3 || tr.isBridge(i) || tr.isTunnel(i)) continue;
      this.signals.add(i);
      const diag = [W + 1, -W - 1, W - 1, -W + 1];
      if (diag.some((d) => KINDS[w.objKind[i + d]] === 'signal')) continue; // one already stands here
      for (const d of diag) {
        const j = i + d;
        if (!this.free(j)) continue;
        const v = Math.floor(hash2(j, 1, 7) * 255);
        if (w.place('signal', j % W, (j / W) | 0, v)) { this.built.push([j, 'signal', v]); break; }
      }
    }
  }

  // Scaffolding over a station being rebuilt.
  drawBuilding(ctx, s, bx, by, spr) {
    const job = this.works.find((q) => q.id === s.id);
    if (!job) return;
    const a = this.game.time - job.t0;
    if (a > 3.4) { this.works = this.works.filter((q) => q !== job); return; }
    const w = spr.canvas.width + 6, h = spr.canvas.height + 4, x0 = bx - w / 2, y0 = by - h;
    ctx.fillStyle = C.wood1;
    for (let x = x0; x <= x0 + w; x += 8) ctx.fillRect(Math.round(x), y0, 1, h);
    for (let y = y0 + 4; y < by; y += 7) ctx.fillRect(Math.round(x0), Math.round(y), w, 1);
    ctx.fillStyle = C.wood3;
    for (let y = y0 + 4; y < by; y += 14) ctx.fillRect(Math.round(x0), Math.round(y), w, 2);
    // dust puffs and a hammer glint
    ctx.fillStyle = '#e8dcc0';
    for (let k = 0; k < 4; k++) {
      const p = (a * 1.7 + k / 4) % 1;
      ctx.globalAlpha = 1 - p;
      ctx.fillRect(Math.round(x0 + ((k * 37) % w)), Math.round(by - 4 - p * 18), 3, 3);
    }
    ctx.globalAlpha = 1;
    if (Math.sin(a * 18) > 0.6) { ctx.fillStyle = '#fff8d0'; ctx.fillRect(Math.round(bx + 6), Math.round(y0 + 6), 2, 2); }
  }

  serialize() {
    return { calls: [...this.calls], built: this.built, roads: [...this.roads] };
  }
}
