import { TILE, W, H } from '../world/world.js';
import { DX, DY, opp } from './track.js';
import { carDef, carSprite, puffSprite, personSprite, DIRS } from '../art/trainart.js';
import { hash2 } from '../core/rng.js';

// --- track geometry ---------------------------------------------------------
// A segment is one tile crossed from edge `from` to edge `to` (or to the tile's
// middle, to = -1, at a buffer stop). Straights are 16 px, curves are quarter
// circles of radius 8 (about 12.6 px).
const MID = [[8, 0], [16, 8], [8, 16], [0, 8]];
const CURVE = Math.PI * 4;

export function segLen(s) {
  if (s.to < 0 || s.from < 0) return 8;
  return opp(s.from) === s.to ? 16 : CURVE;
}

// Position and heading (radians, screen space) at distance d along a segment.
export function segPos(s, d, out) {
  const tx = (s.i % W) * TILE, ty = ((s.i / W) | 0) * TILE;
  const A = s.from < 0 ? [8, 8] : MID[s.from];
  const B = s.to < 0 ? [8, 8] : MID[s.to];
  const len = segLen(s);
  const f = Math.max(0, Math.min(1, d / len));
  if (s.to < 0 || s.from < 0 || opp(s.from) === s.to) {
    out.x = tx + A[0] + (B[0] - A[0]) * f;
    out.y = ty + A[1] + (B[1] - A[1]) * f;
    out.a = Math.atan2(B[1] - A[1], B[0] - A[0]);
    return out;
  }
  const cx = A[0] + B[0] - 8, cy = A[1] + B[1] - 8;
  const a0 = Math.atan2(A[1] - cy, A[0] - cx);
  let da = Math.atan2(B[1] - cy, B[0] - cx) - a0;
  if (da > Math.PI) da -= Math.PI * 2;
  if (da < -Math.PI) da += Math.PI * 2;
  const a = a0 + da * f;
  out.x = tx + cx + Math.cos(a) * 8;
  out.y = ty + cy + Math.sin(a) * 8;
  out.a = a + Math.sign(da) * Math.PI / 2;
  return out;
}

const NAMES = ['Meadowlark', 'Bramble Belle', 'Morning Star', 'Little Wren', 'Hazel', 'Old Faithful', 'Puffin', 'Thistle', 'Clementine', 'Skylark', 'Juniper', 'Marigold', 'Dormouse', 'Saffron', 'Blue Heron', 'Kestrel', 'Bluebell', 'Honeybee', 'Pippin', 'Wanderer', 'Starling', 'Foxglove', 'Mistral', 'Teacup'];

const GAP = 2;
const ACCEL = 14, BRAKE = 22;
const DWELL = 5;

// --- trains -----------------------------------------------------------------
export class Trains {
  constructor(game) {
    this.game = game;
    this.track = game.track;
    this.list = [];
    this.puffs = [];
    this.pops = []; // floating "+coins"
    this.nextId = 1;
    this.tmp = { x: 0, y: 0, a: 0 };
    this.track.on((i) => this.onTrack(i));
  }

  // ---- building trains ----
  length(cars) {
    let L = 0;
    for (const c of cars) L += carDef(c.type).L + GAP;
    return L;
  }

  consist(spec) {
    const cars = [{ type: spec.engine, paint: spec.paint }];
    if (carDef(spec.engine).tender) cars.push({ type: 'tender', paint: spec.paint });
    for (const t of spec.cars) cars.push({ type: t, paint: spec.paint });
    return cars;
  }

  // The tile's first way through, as a segment heading `dir`-wards.
  segAt(i, preferTo = -1) {
    const pairs = this.track.pairs[i];
    for (let k = 0; k < 6; k++) {
      if (!(pairs & (1 << k))) continue;
      const [a, b] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]][k];
      if (preferTo === a) return { i, from: b, to: a };
      if (preferTo < 0 || preferTo === b) return { i, from: a, to: b };
    }
    return null;
  }

  // Next segment after leaving `s` through its exit (or null at a dead end).
  next(s, pick) {
    if (s.to < 0) return null;
    const x = (s.i % W) + DX[s.to], y = ((s.i / W) | 0) + DY[s.to];
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    const j = y * W + x, e = opp(s.to);
    const ex = this.track.exits(j, e);
    if (ex.length) return { i: j, from: e, to: ex.length > 1 && pick ? pick(j, e, ex) : ex[0] };
    if (this.track.stubs[j] & (1 << e)) return { i: j, from: e, to: -1 };
    return null;
  }

  // Previous segment behind `s` (walking backwards).
  prev(s) {
    if (s.from < 0) return null;
    const r = this.next({ i: s.i, from: s.to, to: s.from });
    return r && r.to >= 0 ? { i: r.i, from: r.to, to: r.from } : r ? { i: r.i, from: -1, to: r.from } : null;
  }

  // Place a new train with its engine on tile i. Returns the train or a reason.
  place(i, spec) {
    const cars = this.consist(spec);
    const need = this.length(cars) + 4;
    for (const dir of [-1, 0, 1, 2, 3]) {
      const head = this.segAt(i, dir);
      if (!head) continue;
      // walk back to fit the train behind the engine, else walk the head forward
      const trail = [head];
      let behind = segLen(head) / 2;
      let s = head;
      while (behind < need) { const p = this.prev(s); if (!p || p.from < 0) break; trail.unshift(p); behind += segLen(p); s = p; }
      let hs = segLen(head) / 2;
      let h = head;
      while (behind < need) {
        const n = this.next(h);
        if (!n || n.to < 0) break;
        trail.push(n); behind += segLen(n); h = n; hs = segLen(n);
        behind -= 0;
      }
      if (behind < need) continue;
      if (trail.some((q) => this.occupied(q.i))) return { why: 'Another train is in the way here' };
      const t = {
        id: this.nextId++, name: spec.name || this.freshName(), engine: spec.engine, paint: spec.paint, carTypes: [...spec.cars],
        cars, trail, s: hs, v: 0, route: [], stopSeg: null, state: 'run', dwell: 0, wait: 0, odo: 0, earned: 0,
        lastStop: -1, visits: {}, target: -1, puffT: 0, beat: 0, flipped: false, cargo: spec.cargo || this.cargoFor(i),
      };
      this.list.push(t);
      this.plan(t);
      return t;
    }
    return { why: 'This stretch of line is too short for that train: lay a little more track' };
  }

  freshName() {
    const taken = new Set(this.list.map((t) => t.name));
    for (let k = 0; k < 400; k++) {
      const n = NAMES[(k + this.nextId * 7) % NAMES.length] + (k >= NAMES.length ? ' ' + (1 + Math.floor(k / NAMES.length)) : '');
      if (!taken.has(n)) return n;
    }
    return 'Train ' + this.nextId;
  }

  cargoFor(i) {
    const season = this.game.season;
    const w = this.game.world, x = i % W, y = (i / W) | 0;
    if (w.elev[i] > 0.4) return 'coal';
    const r = hash2(x, y, 77);
    if (season === 'autumn') return r < 0.5 ? 'pumpkins' : 'apples';
    if (season === 'summer') return r < 0.6 ? 'hay' : 'logs';
    if (season === 'winter') return r < 0.5 ? 'coal' : 'logs';
    return r < 0.5 ? 'logs' : 'hay';
  }

  remove(t) {
    this.list = this.list.filter((q) => q !== t);
    if (this.game.follow === t) this.game.follow = null;
  }

  // ---- occupancy & track changes ----
  occupied(i, except) {
    for (const t of this.list) if (t !== except && t.trail.some((s) => s.i === i)) return t;
    return null;
  }

  valid(s) {
    const tr = this.track;
    if (s.from >= 0 && s.to >= 0) return tr.exits(s.i, s.from).includes(s.to);
    const e = s.from >= 0 ? s.from : s.to;
    return !!(tr.stubs[s.i] & (1 << e)) || tr.exits(s.i, e).length > 0;
  }

  onTrack() {
    this._dirty = true;
  }

  // Segments the train actually stands on, newest last.
  under(t) {
    const L = this.length(t.cars);
    let k = t.trail.length - 1, d = t.s;
    while (k > 0 && d < L) { k--; d += segLen(t.trail[k]); }
    return t.trail.slice(k);
  }

  revalidate() {
    for (const t of [...this.list]) {
      if (!this.under(t).every((q) => this.valid(q))) {
        this.remove(t);
        this.game.ui.toast(`${t.name} was lifted off the line: its track was taken up`);
        continue;
      }
      // keep moving the way it was going; replan a little later
      t.route = [];
      t.stopSeg = null;
      t.needPlan = true;
    }
  }

  // Stations were built or closed: every train looks again.
  stationsChanged() {
    for (const t of this.list) t.needPlan = true;
  }

  // ---- routing ----
  // One breadth-first search over (tile, exit edge) states from the head,
  // allowing reversals at buffer stops, that finds the first way into every
  // station it can reach. Returns Map station id -> path of segments.
  // Every reachable station from a train's position, by the quickest way.
  // Tiles under other trains count as a long way round, so on double track
  // and passing loops a train takes the free line.
  search(start, limit = 30000, self = null) {
    const key = (q) => q.i * 5 + (q.to + 1);
    const tileSt = new Map();
    for (const st of this.game.stations.list) for (const i of st.tiles) tileSt.set(i, st.id);
    const busy = new Set();
    for (const t of this.list) if (t !== self) for (const q of t.trail) busy.add(q.i);
    const seen = new Map();
    seen.set(key(start), null);
    const found = new Map();
    const buckets = [[start]];
    let n = 0;
    for (let lv = 0; lv < buckets.length && n < limit && found.size < tileSt.size; lv++) {
      const frontier = buckets[lv];
      if (!frontier) continue;
      for (const q of frontier) {
        n++;
        const sid = q !== start ? tileSt.get(q.i) : undefined;
        if (sid !== undefined && !found.has(sid)) {
          const path = [];
          for (let c = q; c && c !== start; c = seen.get(key(c))) path.push(c);
          found.set(sid, path.reverse());
        }
        const outs = [];
        if (q.to < 0) outs.push({ i: q.i, from: -1, to: q.from, rev: true });
        else {
          const x = (q.i % W) + DX[q.to], y = ((q.i / W) | 0) + DY[q.to];
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const j = y * W + x, e = opp(q.to);
          for (const o of this.track.exits(j, e)) outs.push({ i: j, from: e, to: o });
          if (this.track.stubs[j] & (1 << e)) outs.push({ i: j, from: e, to: -1 });
        }
        for (const o of outs) {
          const k = key(o);
          if (seen.has(k)) continue;
          seen.set(k, q);
          const at = lv + 1 + (busy.has(o.i) ? 25 : 0) + (o.rev ? 12 : 0);
          (buckets[at] ||= []).push(o);
        }
      }
    }
    return found;
  }

  // Choose where to go next: the reachable station visited least recently.
  plan(t) {
    const st = this.game.stations.list;
    t.route = [];
    t.stopSeg = null;
    t.needPlan = false;
    t.target = -1;
    if (!st.length) return;
    const found = this.search(t.trail[t.trail.length - 1], 30000, t);
    let best = null;
    for (const s of st) {
      if (!found.has(s.id) || (s.id === t.lastStop && st.length > 1 && found.size > 1)) continue;
      if (!best || (t.visits[s.id] || 0) < (t.visits[best.id] || 0)) best = s;
    }
    if (!best) return;
    const path = found.get(best.id);
    t.target = best.id;
    // cut at the first reversal: the train reverses there and plans again
    const r = path.findIndex((q) => q.rev);
    if (r >= 0) { t.route = path.slice(0, r); return; }
    // run on through the platform to its far end
    let last = path[path.length - 1];
    let route = path;
    for (let k = 0; k < 2; k++) {
      const n = this.next(last);
      if (!n || !best.tiles.includes(n.i)) break;
      route = route.concat([n]);
      last = n;
    }
    t.route = route;
    t.stopSeg = route[route.length - 1];
  }

  // ---- reversing ----
  reverse(t) {
    const L = this.length(t.cars);
    // find the tail: L px behind the head
    let k = t.trail.length - 1, d = t.s;
    while (k > 0 && d < L) { k--; d += segLen(t.trail[k]); }
    const off = d - L; // tail is `off` px into trail[k]
    const segs = t.trail.slice(k).reverse().map((q) => ({ i: q.i, from: q.to, to: q.from }));
    t.trail = segs;
    t.s = segLen(segs[segs.length - 1]) - off;
    t.cars.reverse();
    t.flipped = !t.flipped;
    t.v = 0;
    t.route = [];
    t.stopSeg = null;
  }

  // ---- simulation ----
  update(dt) {
    if (this._dirty) { this._dirty = false; this.revalidate(); }
    for (const s of this.game.stations.list) s.boarding = false;
    // at most one route search per frame keeps drawing track smooth
    this._wander = (this._wander || 0) + dt;
    if (this._wander > 5) { this._wander = 0; for (const t of this.list) if (t.target < 0) t.needPlan = true; }
    const due = this.list.find((t) => t.needPlan && t.state === 'run');
    if (due) this.plan(due);
    for (const t of this.list) this.step(t, dt);
    for (const p of this.puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz *= 0.98; }
    if (this.puffs.length && this.puffs[0].life <= 0) this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const p of this.pops) p.t += dt;
    if (this.pops.length && this.pops[0].t > 2.2) this.pops = this.pops.filter((p) => p.t <= 2.2);
    for (const s of this.game.stations.list) {
      s.waitT = (s.waitT || 0) + dt;
      const cap = s.style === 'grand' ? 9 : s.style === 'station' ? 6 : 3;
      if (s.waitT > 3 && (s.waiting || 0) < cap && !s.boarding) { s.waitT = 0; s.waiting = (s.waiting || 0) + 1; }
    }
  }

  step(t, dt) {
    const def = carDef(t.cars.find((c) => carDef(c.type).kind === 'engine')?.type || 'tank');
    if (t.state === 'dwell') {
      t.dwell -= dt;
      const st = this.game.stations.list.find((s) => s.id === t.lastStop);
      if (st) { st.boarding = true; if (st.waiting > 0 && t.dwell < DWELL - 1 && (t.board = (t.board || 0) + dt) > 0.45) { t.board = 0; st.waiting--; } }
      if (t.dwell <= 0) {
        t.state = 'run';
        // a terminus? leave the way we came
        this.plan(t);
        if (!t.route.length && t.target < 0) { /* nowhere to go: wander */ }
        else if (!t.route.length) { this.reverse(t); this.plan(t); }
        this.whistle?.(t);
      }
      return;
    }
    // distance we can run before having to stop
    let ahead = segLen(t.trail[t.trail.length - 1]) - t.s;
    let stopDist = Infinity;
    let blocked = false;
    const head = t.trail[t.trail.length - 1];
    if (t.stopSeg) {
      if (head === t.stopSeg) stopDist = segLen(head) / 2 - t.s;
      else {
        const k = t.route.indexOf(t.stopSeg);
        for (let q = 0; q < k; q++) ahead += segLen(t.route[q]);
        stopDist = k < 0 ? 0 : ahead + segLen(t.stopSeg) / 2;
      }
      stopDist = Math.max(0, stopDist);
    } else {
      // look along the route (or the line) for the end
      let d = segLen(head) - t.s, q = head, k = 0;
      while (d < 120) {
        const n = k < t.route.length ? t.route[k] : t.route.length ? null : this.next(q, (j, e, ex) => this.pick(t, j, ex));
        k++;
        if (!n) { stopDist = d; break; }
        if (n.to < 0) { stopDist = d + 6; break; }
        if (k > t.route.length && t.route.length) { stopDist = d; break; }
        d += segLen(n);
        q = n;
      }
    }
    // keep two tiles clear ahead of other trains
    {
      let d = segLen(head) - t.s, q = head;
      for (let k = 0; k < 3; k++) {
        const n = k < t.route.length ? t.route[k] : this.next(q, (j, e, ex) => this.pick(t, j, ex));
        if (!n) break;
        const o = this.occupied(n.i, t);
        if (o) { stopDist = Math.min(stopDist, Math.max(0, d - 6)); blocked = true; break; }
        d += segLen(n);
        q = n;
      }
    }
    const vmax = def.speed * (this.game.speed || 1);
    const brakeV = Math.sqrt(Math.max(0, 2 * BRAKE * stopDist));
    const want = Math.min(vmax, brakeV);
    if (t.v < want) t.v = Math.min(want, t.v + ACCEL * dt);
    else t.v = Math.max(want, t.v - BRAKE * 1.6 * dt);
    if (stopDist < 0.6 && t.v < 2) t.v = 0;
    let move = Math.min(t.v * dt, Math.max(0, stopDist));
    t.odo += move;
    t.beat += move;
    // advance along segments
    t.s += move;
    while (t.s >= segLen(t.trail[t.trail.length - 1])) {
      const cur = t.trail[t.trail.length - 1];
      const n = t.route.length ? t.route.shift() : this.next(cur, (j, e, ex) => this.pick(t, j, ex));
      if (!n) { t.s = segLen(cur); break; }
      t.s -= segLen(cur);
      t.trail.push(n);
    }
    // forget trail far behind the last car
    const L = this.length(t.cars) + 20;
    let d = t.s, k = t.trail.length - 1;
    while (k > 0 && d < L) { k--; d += segLen(t.trail[k]); }
    if (k > 0) t.trail.splice(0, k);
    // arrived?
    if (t.v === 0 && stopDist < 0.8) {
      if (t.stopSeg) this.arrive(t);
      else if (blocked) {
        t.wait += dt;
        if (t.wait > 6) { t.wait = 0; this.reverse(t); this.plan(t); }
      } else {
        // a buffer stop, or the end of a planned run: turn back
        t.wait += dt;
        if (t.wait > 1.2) { t.wait = 0; this.reverse(t); this.plan(t); }
      }
    } else t.wait = 0;
    // steam
    if (def.steam && t.v > 0.5) {
      t.puffT -= dt * (0.6 + t.v / 18);
      if (t.puffT <= 0) { t.puffT = 0.55; this.puff(t); }
    } else if (def.steam && Math.random() < dt * 0.6) this.puff(t, true);
  }

  atStation(t) {
    const head = t.trail[t.trail.length - 1];
    return this.game.stations.list.find((s) => s.tiles.includes(head.i));
  }

  pick(t, j, ex) {
    // a planned route decides; otherwise wander, varying by train
    return ex[Math.floor(hash2(j, t.id, (t.odo / 400) | 0) * ex.length)];
  }

  arrive(t) {
    const st = this.atStation(t);
    t.route = [];
    t.stopSeg = null;
    if (!st) return;
    t.state = 'dwell';
    t.dwell = DWELL;
    t.visits[st.id] = this.game.time;
    if (t.lastStop !== st.id) this.pay(t, st);
    t.lastStop = st.id;
    t.odo = 0;
    this.game.onArrive?.(t, st);
  }

  pay(t, st) {
    if (t.lastStop < 0) return;
    const towns = this.game.world.towns;
    const town = towns[st.townId];
    const from = this.game.stations.list.find((s) => s.id === t.lastStop);
    const fromTown = from ? towns[from.townId] : null;
    const size = { city: 2.4, town: 1.7, village: 1.3, hamlet: 1.1 };
    const tiles = t.odo / TILE;
    let coins = 0;
    for (const c of t.cars) {
      const d = carDef(c.type);
      if (d.passengers) coins += (2 + tiles / 9) * d.passengers * (town ? size[town.kind] : 1);
      if (d.goods) {
        // produce from the country to the towns pays best
        const rural = !fromTown || fromTown.kind === 'village' || fromTown.kind === 'hamlet';
        const urban = town && (town.kind === 'city' || town.kind === 'town');
        coins += (2 + tiles / 10) * (rural && urban ? 1.6 : 0.8);
      }
    }
    coins = Math.max(1, Math.round(coins));
    this.game.coins += coins;
    t.earned += coins;
    this.game.ui.setCoins(this.game.coins);
    const pos = segPos(t.trail[t.trail.length - 1], t.s, this.tmp);
    this.pops.push({ x: pos.x, y: pos.y - 18, text: `+${coins}`, t: 0 });
    this.game.onEarn?.(coins, t, st, from);
  }

  puff(t, idle = false) {
    const e = t.cars.findIndex((c) => carDef(c.type).steam);
    if (e < 0) return;
    const P = this.carPose(t, e);
    if (!P || this.track.isTunnel(P.tile)) return;
    const def = carDef(t.cars[e].type);
    const dir = t.flipped ? -1 : 1;
    const x = P.x + Math.cos(P.a) * def.chimney * dir, y = P.y + Math.sin(P.a) * def.chimney * dir;
    if (this.puffs.length > 400) return;
    const wind = this.game.wind || 4;
    this.puffs.push({ x, y, z: 11, vx: wind + (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 2, vz: idle ? 4 : 9 + t.v * 0.1, life: idle ? 1.6 : 2.4, max: idle ? 1.6 : 2.4 });
  }

  // Pose of car k: centre, heading and tile under it.
  carPose(t, k, out = {}) {
    let back = 0;
    for (let c = 0; c < k; c++) back += carDef(t.cars[c].type).L + GAP;
    const L = carDef(t.cars[k].type).L;
    const f = this.along(t, back + 1, {});
    const b = this.along(t, back + L - 1, {});
    if (!f || !b) return null;
    out.x = (f.x + b.x) / 2;
    out.y = (f.y + b.y) / 2;
    out.a = Math.atan2(f.y - b.y, f.x - b.x);
    out.tile = Math.floor(out.y / TILE) * W + Math.floor(out.x / TILE);
    return out;
  }

  // Point d px behind the head along the trail.
  along(t, d, out) {
    let k = t.trail.length - 1, s = t.s - d;
    while (s < 0 && k > 0) { k--; s += segLen(t.trail[k]); }
    return segPos(t.trail[k], Math.max(0, s), out);
  }

  // ---- drawing ----
  collect(list, vis, season) {
    const x0 = vis.x0 * TILE - 40, x1 = (vis.x1 + 1) * TILE + 40, y0 = vis.y0 * TILE - 40, y1 = (vis.y1 + 1) * TILE + 40;
    for (const t of this.list) {
      for (let k = 0; k < t.cars.length; k++) {
        const P = this.carPose(t, k);
        if (!P || P.x < x0 || P.x > x1 || P.y < y0 || P.y > y1) continue;
        if (this.track.isTunnel(P.tile)) continue;
        const c = t.cars[k];
        let a = P.a + (t.flipped ? Math.PI : 0);
        let d = Math.round((a / (Math.PI * 2)) * DIRS);
        d = ((d % DIRS) + DIRS) % DIRS;
        const cargo = carDef(c.type).cargo ? t.cargo : '';
        const spr = carSprite(c.type, c.paint, d, cargo);
        const x = Math.round(P.x - spr.ox), y = Math.round(P.y - spr.oy);
        list.push({ y: P.y + 5, draw: (ctx) => ctx.drawImage(spr.canvas, x, y) });
      }
    }
    // people waiting on platforms
    for (const s of this.game.stations.list) {
      if (!s.waiting) continue;
      if (s.x < vis.x0 - 3 || s.x > vis.x1 + 3 || s.y < vis.y0 - 3 || s.y > vis.y1 + 3) continue;
      for (let k = 0; k < s.waiting; k++) {
        const along = (hash2(s.id, k, 5) - 0.5) * 40;
        const across = 2 + hash2(s.id, k, 6) * 3;
        let px, py;
        if (s.vertical) { px = (s.x + s.side) * TILE + 8 + (s.side > 0 ? -across + 1 : across - 1); py = s.y * TILE + 8 + along; }
        else { px = s.x * TILE + 8 + along; py = (s.y + s.side) * TILE + 8 + (s.side > 0 ? -across + 1 : across - 1); }
        const spr = personSprite(Math.floor(hash2(s.id, k, 7) * 64), season);
        list.push({ y: py + 1, draw: (ctx) => ctx.drawImage(spr, Math.round(px - 2), Math.round(py - 8)) });
      }
    }
    // steam floats above everything
    if (this.puffs.length) {
      list.push({ y: 1e9, draw: (ctx) => {
        for (const p of this.puffs) {
          const f = 1 - p.life / p.max;
          const spr = puffSprite(Math.min(4, Math.floor(f * 5)));
          ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6) * 0.85;
          ctx.drawImage(spr, Math.round(p.x - spr.width / 2), Math.round(p.y - p.z - spr.height / 2));
        }
        ctx.globalAlpha = 1;
      } });
    }
  }

  drawMap(ctx) {
    for (const t of this.list) {
      const P = this.along(t, 0, this.tmp);
      ctx.fillStyle = '#2a1d1b';
      ctx.fillRect(P.x - 40, P.y - 40, 80, 80);
      ctx.fillStyle = '#f7d04a';
      ctx.fillRect(P.x - 24, P.y - 24, 48, 48);
    }
  }

  // Screen-space overlay: floating coin pops.
  drawOverlay(ctx, view) {
    if (!this.pops.length || view.scale < 1) return;
    const dpr = view.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = `600 ${Math.round(18 * dpr)}px "Pixelify Sans", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.pops) {
      const sc = view.toScreen(p.x, p.y);
      const y = (sc.y - p.t * 22) * dpr, x = sc.x * dpr;
      ctx.globalAlpha = Math.min(1, (2.2 - p.t) * 1.5);
      ctx.fillStyle = '#2a1d1b';
      for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) ctx.fillText(p.text, x + ox * dpr, y + oy * dpr);
      ctx.fillStyle = '#f7d04a';
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
    view.apply();
  }

  // Which train (if any) is at a world point.
  trainAt(wx, wy) {
    for (const t of this.list) {
      for (let k = 0; k < t.cars.length; k++) {
        const P = this.carPose(t, k);
        if (P && Math.hypot(P.x - wx, P.y - 4 - wy) < 11) return t;
      }
    }
    return null;
  }

  // ---- saving ----
  serialize() {
    return this.list.map((t) => ({
      name: t.name, engine: t.engine, paint: t.paint, cars: t.carTypes, cargo: t.cargo, earned: t.earned, load: t.load || null, loadFrom: t.loadFrom ?? -1,
      trail: this.under(t).flatMap((q) => [q.i, q.from, q.to]), s: t.s, flipped: t.flipped,
    }));
  }

  load(arr) {
    for (const o of arr || []) {
      try {
        if (!carDef(o.engine) || carDef(o.engine).kind !== 'engine') continue;
        const spec = { name: o.name, engine: o.engine, paint: o.paint, cars: (o.cars || []).filter((c) => carDef(c)?.kind === 'car').slice(0, 8), cargo: o.cargo };
        const trail = [];
        for (let k = 0; k + 2 < (o.trail || []).length; k += 3) trail.push({ i: o.trail[k], from: o.trail[k + 1], to: o.trail[k + 2] });
        let t;
        if (trail.length && trail.every((q) => q.i >= 0 && q.i < W * H && this.valid(q))) {
          const cars = this.consist(spec);
          if (o.flipped) cars.reverse();
          t = {
            id: this.nextId++, name: spec.name, engine: spec.engine, paint: spec.paint, carTypes: spec.cars, cars, trail,
            s: Math.min(o.s || 0, segLen(trail[trail.length - 1])), v: 0, route: [], stopSeg: null, state: 'run', dwell: 0, wait: 0, odo: 0,
            earned: o.earned || 0, lastStop: -1, visits: {}, target: -1, puffT: 0, beat: 0, flipped: !!o.flipped, cargo: spec.cargo || 'logs',
          };
          if (o.load) { t.load = o.load; t.loadFrom = o.loadFrom; }
          this.list.push(t);
          this.plan(t);
        } else if (trail.length) {
          t = this.place(trail[trail.length - 1].i, spec);
          if (t && !t.why) { t.earned = o.earned || 0; if (o.load) { t.load = o.load; t.loadFrom = o.loadFrom; t.cargo = o.cargo; } }
          else this.lost = (this.lost || []).concat(o.name);
        }
      } catch (e) { /* skip a damaged train */ }
    }
  }
}
