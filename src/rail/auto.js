import { W } from '../world/world.js';
import { pairBit } from './track.js';
import { ENGINES, carDef } from '../art/trainart.js';

// The railway runs itself. The player only draws lines; the manager puts
// stations at every town and industry a line reaches, doubles the track
// between big towns and on busy lines (with crossovers so trains can pass),
// sends out trains as the network grows, and retires old engines for new
// ones as the eras turn.

const NS = pairBit(0, 2), EW = pairBit(1, 3);
const RANK = { tank: 0, express: 1, diesel: 2, railcar: 3 };
const PAINTS = ['green', 'red', 'blue', 'maroon', 'teal', 'black', 'yellow', 'cream'];

export class Manager {
  constructor(game) {
    this.game = game;
    const o = game.save?.auto || {};
    this.lines = (o.lines || []).filter((l) => Array.isArray(l.path) && l.path.length > 1);
    this.t = 4;
  }

  // ---- when the player draws a line ----
  onLine(path, ends) {
    const g = this.game, st = g.stations, towns = g.world.towns;
    // a station at every town the line passes through on the way
    const made = [];
    for (const town of towns) {
      if (town.kind === 'hamlet') continue;
      let bestK = -1, bd = town.R + 3;
      for (let k = 6; k < path.length - 6; k++) {
        const i = path[k], d = Math.hypot((i % W) - town.x, ((i / W) | 0) - town.y);
        if (d < bd) { bd = d; bestK = k; }
      }
      if (bestK < 0 || st.list.some((s) => Math.hypot(s.x - town.x, s.y - town.y) < town.R + 6)) continue;
      for (const k of [bestK, bestK + 1, bestK - 1, bestK + 2, bestK - 2, bestK + 3, bestK - 3]) {
        const i = path[k];
        if (i === undefined) continue;
        const plan = st.plan(i % W, (i / W) | 0);
        if (!plan.why) { made.push(st.add(plan, true)); break; }
      }
    }
    const line = { path, double: false };
    this.lines.push(line);
    // big towns at both ends: build it double from the start
    const big = (s) => s && towns[s.townId] && (towns[s.townId].kind === 'city' || towns[s.townId].kind === 'town') && Math.hypot(towns[s.townId].x - s.x, towns[s.townId].y - s.y) < towns[s.townId].R + 10;
    if (ends.length === 2 && big(ends[0]) && big(ends[1])) this.double(line, true);
    return made;
  }

  // ---- double track ----
  // A second track alongside the line between its stations, joined to it at
  // both ends, so trains can pass one another.
  double(line, merge = false) {
    const g = this.game, tr = g.track, st = g.stations, path = line.path;
    if (line.double || path.length < 16) return false;
    const ok = (k) => {
      const i = path[k];
      if (i === undefined || !(tr.pairs[i] === NS || tr.pairs[i] === EW) || tr.stubs[i]) return false;
      if (tr.isBridge(i) || tr.isTunnel(i)) return false;
      for (let d = -2; d <= 2; d++) { const j = path[k + d]; if (j === undefined || st.onRails(j) || tr.pairs[j] !== tr.pairs[i]) return false; }
      return true;
    };
    // junctions just beyond the stations at each end
    let ka = -1, kb = -1;
    for (let k = 3; k < path.length - 3; k++) {
      const near = st.list.some((s) => Math.hypot(s.x - (path[k] % W), s.y - ((path[k] / W) | 0)) < 4);
      if (!near && ok(k)) { ka = k; break; }
    }
    for (let k = path.length - 4; k > 2; k--) {
      const near = st.list.some((s) => Math.hypot(s.x - (path[k] % W), s.y - ((path[k] / W) | 0)) < 4);
      if (!near && ok(k)) { kb = k; break; }
    }
    if (ka < 0 || kb < 0 || kb - ka < 10) return false;
    const hug = new Set(path), near = new Set();
    for (const i of path) for (const d of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1]) near.add(i + d);
    const r = g.builder.planner.plan(path[ka], path[kb], -1, { hug, near });
    if (!r.path.length || r.path.length > (kb - ka) * 1.6 + 10) return false;
    g.builder.layExtra(r.path, merge);
    line.double = true;
    line.second = r.path;
    return true;
  }

  // ---- trains ----
  // Networks: groups of stations joined by track.
  networks() {
    const g = this.game, tr = g.track, st = g.stations.list;
    const nets = [], seen = new Set();
    for (const s of st) {
      if (seen.has(s.id)) continue;
      const tiles = new Set(), stack = [s.tiles[1]];
      tiles.add(s.tiles[1]);
      while (stack.length && tiles.size < 60000) {
        const i = stack.pop(), x = i % W, y = (i / W) | 0, e = tr.edges(i);
        for (let d = 0; d < 4; d++) {
          if (!(e & (1 << d))) continue;
          const j = (y + [-1, 0, 1, 0][d]) * W + x + [0, 1, 0, -1][d];
          if (!tiles.has(j) && tr.has(j)) { tiles.add(j); stack.push(j); }
        }
      }
      const stations = st.filter((q) => tiles.has(q.tiles[1]));
      for (const q of stations) seen.add(q.id);
      const trains = g.trains.list.filter((t) => t.trail.some((q) => tiles.has(q.i)));
      nets.push({ tiles, stations, trains });
    }
    return nets;
  }

  bestEngine() {
    let best = 'tank';
    for (const e of ENGINES) if (!this.game.gazette.arrives(e) && RANK[e] > RANK[best]) best = e;
    return best;
  }

  consist(net) {
    const g = this.game, towns = g.world.towns;
    const freight = net.stations.some((s) => g.cargo.industryFor(s));
    const city = net.stations.some((s) => towns[s.townId]?.kind === 'city');
    if (freight && net.trains.length % 2 === 0) return ['wagon', 'wagon', 'wagon', 'tanker', 'guard'];
    if (city) return ['coach', 'coach', 'diner', 'coach', 'van'];
    return ['coach', 'coach', 'wagon'];
  }

  update(dt) {
    if ((this.t -= dt) > 0) return;
    this.t = 6;
    const g = this.game, tr = g.track;
    // forget lines that Undo or Clear took away
    this.lines = this.lines.filter((l) => tr.has(l.path[0]) && tr.has(l.path[l.path.length - 1]));
    for (const net of this.networks()) {
      if (net.stations.length < 2) continue;
      const want = Math.min(8, Math.max(1, Math.round(net.tiles.size / 45) + Math.max(0, net.stations.length - 2)));
      if (net.trains.length < want) {
        // a second train on a single line: double the busiest line first
        if (net.trains.length >= 1) {
          const line = this.lines.find((l) => !l.double && l.path.length >= 16 && net.tiles.has(l.path[0]));
          if (line && this.double(line)) {
            g.ui.toast('The line is doubled so trains can pass each other', 3000);
            return;
          }
        }
        this.dispatch(net);
        return; // one change at a time: easy to watch
      }
      // a new era: swap the oldest engine for the newest kind
      const best = this.bestEngine();
      const old = net.trains.find((t) => RANK[t.engine] < RANK[best]);
      if (old) { this.upgrade(old, best); return; }
    }
  }

  dispatch(net) {
    const g = this.game, tr = g.trains;
    // start at the station with the fewest trains nearby
    const counts = net.stations.map((s) => [s, net.trains.filter((t) => t.trail.some((q) => s.tiles.includes(q.i))).length]);
    counts.sort((a, b) => a[1] - b[1]);
    const s = counts[0][0];
    if (tr.occupied(s.tiles[1])) return;
    const engine = this.bestEngine();
    const d = carDef(engine);
    const t = tr.place(s.tiles[1], { engine, paint: d.paintDefault || PAINTS[tr.list.length % PAINTS.length], cars: this.consist(net) });
    if (!t || t.why) return;
    g.owned.add(engine);
    g.ui.toast(`${t.name} enters service at ${s.name}`, 3000);
    g.persist();
  }

  upgrade(t, engine) {
    const g = this.game, tr = g.trains;
    const head = t.trail[t.trail.length - 1].i;
    const spec = { name: t.name, engine, paint: carDef(engine).paintDefault || t.paint, cars: t.carTypes };
    tr.remove(t);
    const n = tr.place(head, spec);
    if (!n || n.why) { tr.list.push(t); return; }
    n.earned = t.earned;
    g.owned.add(engine);
    g.ui.toast(`${t.name} gets a new ${carDef(engine).name} engine`, 3000);
    g.persist();
  }

  serialize() {
    return { lines: this.lines.map((l) => ({ path: l.path, double: l.double })) };
  }
}
