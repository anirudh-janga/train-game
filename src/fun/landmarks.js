import { TILE, W } from '../world/world.js';

// Landmarks: long bridges become stone viaducts and long tunnels get names,
// after the nearest town ("the Bramley Viaduct"), with a label on the map
// and a Gazette headline the first time each appears. Worked out from the
// track itself, so nothing needs saving.
const LONG = 5;

export class Landmarks {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.viaduct = new Set();
    this.seen = new Set(game.save?.landmarks || []);
    this.scan(true);
  }

  scan(quiet = false) {
    const g = this.game, tr = g.track;
    const done = new Set(), list = [], via = new Set();
    for (const i of tr.tiles) {
      if (done.has(i)) continue;
      const kind = tr.isBridge(i) ? 'viaduct' : tr.isTunnel(i) ? 'tunnel' : null;
      if (!kind) continue;
      const test = kind === 'viaduct' ? (j) => tr.isBridge(j) : (j) => tr.isTunnel(j);
      const comp = [i];
      done.add(i);
      for (let k = 0; k < comp.length; k++) {
        for (const d of [1, -1, W, -W]) {
          const j = comp[k] + d;
          if (!done.has(j) && tr.has(j) && test(j)) { done.add(j); comp.push(j); }
        }
      }
      if (comp.length < LONG) continue;
      let sx = 0, sy = 0;
      for (const j of comp) { sx += j % W; sy += (j / W) | 0; }
      const x = sx / comp.length, y = sy / comp.length;
      let town = null, bd = 1e9;
      for (const t of g.world.towns) { const dd = Math.hypot(t.x - x, t.y - y); if (dd < bd) { bd = dd; town = t; } }
      const name = `${town ? town.name : 'Valley'} ${kind === 'viaduct' ? 'Viaduct' : 'Tunnel'}`;
      list.push({ kind, name, x, y, n: comp.length });
      if (kind === 'viaduct') for (const j of comp) via.add(j);
    }
    // two landmarks near the same town: tell them apart
    const count = new Map();
    for (const l of list) count.set(l.name, (count.get(l.name) || 0) + 1);
    const used = new Map();
    for (const l of list) if (count.get(l.name) > 1) { const k = (used.get(l.name) || 0) + 1; used.set(l.name, k); if (k > 1) l.name = `${l.name} No. ${k}`; }
    this.list = list;
    this.viaduct = via;
    for (const l of list) {
      if (this.seen.has(l.name)) continue;
      this.seen.add(l.name);
      if (quiet) continue;
      g.ui.headline(`The ${l.name} opens`, l.kind === 'viaduct'
        ? `${l.n} stone arches carry the line across the water. Sightseers gather on the banks.`
        : `${l.n * TILE / 2 | 0} yards of bore through solid rock. The navvies cheer as daylight breaks through.`);
    }
  }

  drawLabels(ctx, v, plate, base, a, b) {
    if (v.scale < 1 / 2) return;
    for (const l of this.list) {
      const wx = l.x * TILE + 8, wy = l.y * TILE + 30;
      if (wx < a.x || wx > b.x || wy < a.y || wy > b.y) continue;
      const sc = v.toScreen(wx, wy);
      plate(ctx, l.name, sc.x * v.dpr, sc.y * v.dpr + base * 1.6, Math.round(base * 0.9), 'landmark');
    }
  }

  serialize() { return [...this.seen]; }
}
