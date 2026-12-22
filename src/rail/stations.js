import { TILE, W, H, T, isWater, KINDS, BUILT } from '../world/world.js';
import { PAIRS, pairBit } from './track.js';
import { stationSprite, drawPlatform, drawFlowers, STYLES } from '../art/stationart.js';
import { hash2 } from '../core/rng.js';
import { C } from '../art/palette.js';

const NS = pairBit(0, 2), EW = pairBit(1, 3);
const PRE = ['Ash', 'Bramble', 'Clover', 'Dipper', 'Elm', 'Fern', 'Gorse', 'Heather', 'Juniper', 'Kestrel', 'Larch', 'Merlin', 'Nettle', 'Osprey', 'Plover', 'Rowan', 'Sedge', 'Tansy', 'Vetch', 'Wagtail'];

// Stations sit on three straight tiles of track, with a platform and a
// building on one side. Each is named after the town it serves.
export class Stations {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.track = game.track;
    this.list = [];
    this.at = new Int16Array(W * H); // side tiles: station id + 1
  }

  // Can a station go here? Returns the layout or a reason it can't.
  plan(tx, ty) {
    const w = this.world, tr = this.track;
    if (!w.inside(tx, ty)) return { why: 'Off the map' };
    const i = ty * W + tx;
    const p = tr.pairs[i];
    if (!p) return { why: 'Tap on a railway line to build a station' };
    if (p !== NS && p !== EW) return { why: 'Stations need a straight piece of track, away from junctions' };
    const vertical = p === NS;
    const along = vertical ? [[0, -1], [0, 0], [0, 1]] : [[-1, 0], [0, 0], [1, 0]];
    for (const [dx, dy] of along) {
      const j = (ty + dy) * W + tx + dx;
      if (tr.pairs[j] !== p || tr.stubs[j] || tr.isBridge(j) || tr.isTunnel(j)) return { why: 'A station needs three tiles of straight track on dry land' };
      if (this.list.some((s) => s.tiles.includes(j))) return { why: 'There is already a station here' };
    }
    // a side with room for the platform and building, facing the town if any
    const town = this.nearestTown(tx, ty);
    const sides = vertical ? [[1, 0], [-1, 0]] : [[0, -1], [0, 1]];
    if (town) sides.sort((a, b) => Math.hypot(tx + a[0] - town.x, ty + a[1] - town.y) - Math.hypot(tx + b[0] - town.x, ty + b[1] - town.y));
    for (const [sx, sy] of sides) {
      const foot = this.footprint(tx, ty, vertical, vertical ? sx : sy);
      const ok = foot.every(([x, y]) => {
        const j = y * W + x, k = KINDS[w.objKind[j]];
        return w.inside(x, y) && !isWater(w.tiles[j]) && w.tiles[j] !== T.STONE && !tr.has(j) && !this.at[j] && !this.game.cargo?.at[j] && !(k && BUILT.has(k));
      });
      if (ok) return { x: tx, y: ty, vertical, side: vertical ? sx : sy, town };
    }
    return { why: 'No room beside the line for a platform (houses, water or other track)' };
  }

  // Tiles a station occupies beside its rails: the platform row, then the
  // building's plot behind it.
  footprint(x, y, vertical, side) {
    const out = [];
    for (let a = -1; a <= 1; a++) {
      if (vertical) { out.push([x + side, y + a]); for (let b = 2; b <= 4; b++) out.push([x + side * b, y + a]); }
      else {
        // south of the line the building's height rises toward the rails, so
        // its plot is two rows deep
        out.push([x + a, y + side]); out.push([x + a, y + side * 2]);
        if (side > 0) out.push([x + a, y + 3]);
      }
    }
    return out;
  }

  onRails(i) {
    return this.list.some((s) => s.tiles.includes(i));
  }

  nearestTown(x, y) {
    let best = null, bd = 1e9;
    for (const t of this.world.towns) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < t.R + 14 && d < bd) { bd = d; best = t; }
    }
    return best;
  }

  add(plan, quiet = false) {
    const { x, y, vertical, side, town } = plan;
    const id = this.list.length ? Math.max(...this.list.map((s) => s.id)) + 1 : 1;
    const along = vertical ? [[0, -1], [0, 0], [0, 1]] : [[-1, 0], [0, 0], [1, 0]];
    const tiles = along.map(([dx, dy]) => (y + dy) * W + x + dx);
    const sideTiles = this.footprint(x, y, vertical, side).map(([fx, fy]) => fy * W + fx);
    const removed = [];
    for (const j of sideTiles) {
      if (this.world.objKind[j]) { removed.push(this.world.removeAt(j % W, (j / W) | 0)); this.game.cleared.add(j); }
      this.at[j] = id;
    }
    const style = town ? (town.kind === 'city' ? 'grand' : town.kind === 'town' ? 'station' : 'halt') : 'halt';
    const s = { id, x, y, vertical, side, tiles, sideTiles, removed, style, townId: town ? town.id : -1, name: this.nameFor(x, y, town) };
    this.list.push(s);
    this.game.trains?.stationsChanged();
    if (!quiet) this.game.dirty = true;
    return s;
  }

  nameFor(x, y, town) {
    const taken = new Set(this.list.map((s) => s.name));
    if (town) {
      if (!taken.has(town.name)) return town.name;
      const dir = Math.abs(x - town.x) > Math.abs(y - town.y) ? (x > town.x ? 'East' : 'West') : y > town.y ? 'South' : 'North';
      for (const n of [`${town.name} ${dir}`, `${town.name} Junction`, `${town.name} Road`, `${town.name} Parkway`]) if (!taken.has(n)) return n;
    }
    // out in the country: named after the landscape
    const w = this.world, i = y * W + x;
    const pre = PRE[Math.floor(hash2(x, y, 41) * PRE.length)];
    const what = w.elev[i] > 0.42 ? 'Pass' : w.seaDist[i] < 8 ? 'Sands' : w.tiles[i] === T.FOREST || w.objKind[i] ? 'Woods' : 'Halt';
    let name = `${pre} ${what}`;
    for (let k = 2; taken.has(name); k++) name = `${pre} ${what} ${k}`;
    return name;
  }

  remove(s) {
    for (const j of s.sideTiles) this.at[j] = 0;
    // the trees and lamps cleared for it come back
    for (const o of s.removed || []) { this.world.place(o.kind, o.x, o.y, o.variant); this.game.cleared.delete(o.y * W + o.x); }
    this.list = this.list.filter((q) => q !== s);
    this.game.trains?.stationsChanged();
    this.game.dirty = true;
  }

  stationAt(i) {
    return this.list.find((s) => s.tiles.includes(i) || s.sideTiles.includes(i)) || null;
  }

  // Remove stations whose track was taken away.
  validate() {
    for (const s of [...this.list]) {
      const p = s.vertical ? NS : EW;
      if (s.tiles.some((j) => this.track.pairs[j] !== p)) { this.remove(s); this.game.ui?.toast(`${s.name} station closed: its track was removed`); }
    }
  }

  // Platforms are flat: drawn with the rails.
  drawFlat(ctx, vis, season) {
    for (const s of this.list) {
      if (s.x < vis.x0 - 3 || s.x > vis.x1 + 3 || s.y < vis.y0 - 3 || s.y > vis.y1 + 3) continue;
      if (s.vertical) {
        const x = (s.x + s.side) * TILE + (s.side > 0 ? 0 : TILE - 9);
        drawPlatform(ctx, x, (s.y - 1) * TILE, TILE * 3, true, s.side > 0 ? 'left' : 'right', season);
        if (s.flowers) drawFlowers(ctx, s.side > 0 ? x + 6 : x, (s.y - 1) * TILE, TILE * 3, true, season);
      } else {
        const y = (s.y + s.side) * TILE + (s.side > 0 ? 0 : TILE - 9);
        drawPlatform(ctx, (s.x - 1) * TILE, y, TILE * 3, false, s.side > 0 ? 'top' : 'bottom', season);
        if (s.flowers) drawFlowers(ctx, (s.x - 1) * TILE, s.side > 0 ? y + 6 : y, TILE * 3, false, season);
      }
    }
  }

  // Where a station's building stands (bottom middle, in world pixels).
  buildingPos(s) {
    if (s.vertical) return { bx: (s.x + s.side * 3) * TILE + 8, by: (s.y + 1) * TILE + 12 };
    return { bx: s.x * TILE + 8, by: (s.y + (s.side > 0 ? 3 : -2)) * TILE + TILE - 1 }; // on its plot behind the platform
  }

  // Buildings stand up: added to the depth-sorted list.
  collect(list, vis, season) {
    for (const s of this.list) {
      if (s.x < vis.x0 - 3 || s.x > vis.x1 + 3 || s.y < vis.y0 - 3 || s.y > vis.y1 + 4) continue;
      const spr = stationSprite(s.style, season);
      const { bx, by } = this.buildingPos(s);
      list.push({ y: by, draw: (ctx) => { ctx.drawImage(spr.canvas, bx - spr.ax, by - spr.ay); this.game.growth?.drawBuilding(ctx, s, bx, by, spr); } });
    }
  }

  drawMap(ctx) {
    for (const s of this.list) {
      ctx.fillStyle = C.ink;
      ctx.fillRect(s.x * TILE - 40, s.y * TILE - 40, 96, 96);
      ctx.fillStyle = C.cream;
      ctx.fillRect(s.x * TILE - 24, s.y * TILE - 24, 64, 64);
    }
  }

  serialize() {
    return this.list.map((s) => [s.x, s.y, s.side, s.name, s.style, s.flowers ? 1 : 0]);
  }

  load(arr) {
    for (const [x, y, side, name, style, flowers] of arr || []) {
      const p = this.plan(x, y);
      if (p.why) continue;
      p.side = side;
      const s = this.add(p, true);
      if (typeof name === 'string' && name.trim()) s.name = name.slice(0, 28);
      if (style && STYLES[style]) s.style = style;
      s.flowers = !!flowers;
    }
  }
}

export { PAIRS };
