import { TILE, W, H, T, KINDS, BUILT, isWater } from '../world/world.js';
import { Pix } from '../art/pixel.js';
import { C } from '../art/palette.js';
import { hash2 } from '../core/rng.js';

// Industries and cargo, the heart of a railway tycoon. Sawmills, mines,
// fisheries, dairies and granaries dot the land; towns show what they want in
// a bubble. A train calling at a station by an industry loads its cargo (you
// can see it in the wagons) and when it reaches a town that wants it, the
// delivery pays handsomely and the town grows a new house.

export const CARGO = {
  timber: { name: 'Timber', vis: 'logs', made: 'Sawmill' },
  coal: { name: 'Coal', vis: 'coal', made: 'Coal mine' },
  grain: { name: 'Grain', vis: 'hay', made: 'Granary' },
  fish: { name: 'Fish', vis: 'fish', made: 'Fishery' },
  milk: { name: 'Milk', vis: 'milk', made: 'Dairy' },
  goods: { name: 'Goods', vis: 'crates', made: 'Works' },
};
const TYPES = Object.keys(CARGO).filter((k) => k !== 'goods');
const RAW = new Set(['timber', 'coal', 'grain']);

// ---- little pixel icons for each cargo (12 x 12) ----
const icons = {};
export function cargoIcon(type) {
  if (icons[type]) return icons[type];
  const p = new Pix(12, 12);
  if (type === 'timber') {
    for (const [y, x0] of [[3, 1], [6, 2], [9, 1]]) {
      p.rect(x0, y - 1, 9, 3, C.wood2); p.hline(x0, x0 + 8, y - 1, C.wood3);
      p.rect(x0 + 8, y - 1, 2, 3, C.wood4); p.set(x0 + 9, y, C.wood2);
    }
  } else if (type === 'coal') {
    for (const [x, y, r] of [[4, 7, 3], [8, 6, 3], [6, 3, 2.5]]) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j <= r * r) p.set(x + i, y + j, (i + j) < -1 ? '#6a6775' : C.ink);
  } else if (type === 'grain') {
    for (let x = 3; x <= 8; x++) for (let y = 1; y <= 6; y++) if ((x + y) % 2 === 0) p.set(x, y, y < 3 ? C.y3 : C.y2);
    p.rect(4, 6, 4, 2, C.o1); p.vline(5, 7, 11, C.y1); p.vline(6, 7, 11, C.y2); p.vline(4, 8, 11, C.y1); p.vline(7, 8, 11, C.y2);
  } else if (type === 'fish') {
    for (let x = 1; x <= 8; x++) { const h = Math.round(Math.sin(((x - 1) / 7) * Math.PI) * 3); for (let y = 6 - h; y <= 6 + h; y++) p.set(x, y, y < 6 ? '#bcd3e6' : '#7fa3c4'); }
    p.set(3, 5, C.ink); p.rect(9, 4, 2, 5, '#7fa3c4'); p.set(10, 3, '#7fa3c4'); p.set(10, 9, '#7fa3c4');
  } else if (type === 'goods') {
    for (const [x, y] of [[1, 5], [6, 5], [3, 1]]) { p.rect(x, y, 5, 5, C.wood3); p.hline(x, x + 4, y, C.wood4); p.set(x + 2, y + 2, C.wood1); p.vline(x + 4, y, y + 4, C.wood2); }
  } else if (type === 'milk') {
    p.rect(3, 3, 6, 8, '#f4f1ea'); p.rect(4, 1, 4, 2, '#d8d4cc'); p.vline(8, 3, 10, '#c9c4bb'); p.hline(3, 8, 6, '#9fb9d3');
  }
  p.outline(C.ink);
  icons[type] = p.canvas();
  return icons[type];
}

// ---- industry buildings (40 x 34, anchored at the bottom middle) ----
const bld = {};
function industrySprite(type, winter) {
  const key = type + winter;
  if (bld[key]) return bld[key];
  const p = new Pix(40, 34);
  const roofSnow = (x0, x1, y) => { if (winter) p.hline(x0, x1, y, C.snow3); };
  if (type === 'timber') {
    // timber shed with a big saw and a stack of logs
    p.rect(4, 14, 22, 16, C.wood2); for (let x = 5; x < 26; x += 3) p.vline(x, 14, 29, C.wood1);
    for (let k = 0; k < 8; k++) p.hline(2 + k, 27 - k, 13 - k, k % 2 ? C.r1 : C.r2);
    roofSnow(9, 20, 6);
    p.rect(12, 20, 6, 10, C.ink2);
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const d = Math.hypot(x, y); if (d <= 6) p.set(32 + x, 18 + y, d > 5 ? C.st1 : d < 1.5 ? C.st0 : C.st3); }
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; p.set(32 + Math.round(Math.cos(a) * 6.6), 18 + Math.round(Math.sin(a) * 6.6), C.st4); }
    for (const [y, x0] of [[30, 26], [27, 27], [30, 32]]) { p.rect(x0, y, 7, 3, C.wood2); p.hline(x0, x0 + 6, y, C.wood3); p.rect(x0 + 6, y, 1, 3, C.wood4); }
  } else if (type === 'coal') {
    // a rocky hillside with a timbered mouth, a headframe and a loaded cart
    for (let y = 8; y < 32; y++) for (let x = 0; x < 40; x++) { const top = 8 + Math.abs(x - 18) * 0.7 + Math.sin(x * 0.9) * 1.5; if (y >= top) p.set(x, y, (x * 7 + y * 3) % 11 < 2 ? C.st3 : y - top < 2 ? C.st3 : C.st2); }
    if (winter) for (let x = 6; x < 32; x++) p.set(x, Math.round(8 + Math.abs(x - 18) * 0.7 + Math.sin(x * 0.9) * 1.5), C.snow3);
    p.rect(12, 18, 12, 14, C.ink); p.rect(13, 19, 10, 13, '#1c1416');
    p.vline(11, 17, 31, C.wood1); p.vline(24, 17, 31, C.wood1); p.hline(11, 24, 17, C.wood2);
    p.vline(16, 26, 31, C.st1); p.vline(20, 26, 31, C.st1);
    p.rect(28, 25, 8, 5, C.st0); p.rect(29, 23, 6, 2, C.ink); p.set(30, 22, '#55525f'); p.set(33, 22, '#55525f');
    p.set(29, 30, C.ink); p.set(34, 30, C.ink);
    p.vline(30, 4, 21, C.wood1); p.vline(36, 4, 21, C.wood1); p.hline(30, 36, 4, C.wood2); p.hline(30, 36, 12, C.wood1);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.hypot(x, y) <= 2.3) p.set(33 + x, 4 + y, Math.hypot(x, y) > 1.4 ? C.st0 : C.st3);
  } else if (type === 'grain') {
    // a tall round silo, a granary barn and sacks
    p.rect(22, 6, 12, 25, C.st3); p.vline(22, 6, 30, C.st2); p.vline(33, 6, 30, C.st1);
    for (let y = 9; y < 30; y += 4) p.hline(22, 33, y, C.st2);
    for (let x = -6; x <= 6; x++) for (let y = -5; y <= 0; y++) if (x * x / 36 + y * y / 25 <= 1) p.set(28 + x, 6 + y, winter ? C.snow3 : y < -3 ? C.r3 : C.r2);
    p.rect(2, 17, 18, 14, C.y1); for (let x = 3; x < 20; x += 3) p.vline(x, 17, 30, C.o1);
    for (let k = 0; k < 7; k++) p.hline(1 + k, 20 - k, 16 - k, k % 2 ? C.r1 : C.r2);
    roofSnow(6, 15, 10);
    p.rect(8, 23, 6, 8, C.wood0);
    for (const x of [4, 15, 35]) { p.rect(x, 28, 4, 4, '#e6d3a3'); p.hline(x, x + 3, 28, '#c9b07a'); }
  } else if (type === 'fish') {
    // a fish hut on stilts, a blue roof, drying nets and barrels
    p.rect(6, 12, 20, 13, C.wood2); for (let x = 7; x < 26; x += 3) p.vline(x, 12, 24, C.wood1);
    for (let k = 0; k < 7; k++) p.hline(4 + k, 27 - k, 11 - k, k % 2 ? '#3b5f8c' : '#5f84d6');
    roofSnow(10, 21, 5);
    p.rect(13, 17, 5, 8, C.ink2); p.rect(20, 15, 3, 3, '#a6d4f2');
    for (const x of [7, 15, 24]) p.vline(x, 25, 32, C.wood0);
    p.hline(5, 26, 25, C.wood1);
    for (let y = 14; y < 28; y++) for (let x = 29; x < 38; x++) if ((x + y) % 3 === 0 || (x - y) % 3 === 0) p.set(x, y, '#8a7a5c');
    p.vline(28, 12, 29, C.wood1); p.vline(38, 12, 29, C.wood1);
    for (const x of [1, 30]) { p.rect(x, 28, 4, 4, C.wood2); p.hline(x, x + 3, 29, C.st1); }
  } else if (type === 'goods') {
    // a brick works with a sawtooth roof and a tall chimney
    p.rect(2, 14, 30, 17, C.r1);
    for (let y = 15; y < 31; y += 3) for (let x = 2 + (y % 2) * 2; x < 32; x += 4) p.set(x, y, C.r0);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) { p.hline(2 + k * 10, 2 + k * 10 + j, 13 - j, C.st1); p.vline(2 + k * 10 + 6, 8, 13, '#a6d4f2'); }
    if (winter) for (let k = 0; k < 3; k++) p.hline(2 + k * 10, 6 + k * 10, 10, C.snow3);
    for (const x of [6, 16, 26]) p.rect(x, 20, 4, 5, '#f7d77a');
    p.rect(13, 25, 6, 6, C.wood0);
    p.rect(33, 2, 5, 29, C.r0); p.hline(32, 38, 2, C.ink2); p.vline(33, 2, 30, C.r1);
  } else if (type === 'milk') {
    // a cream dairy with a blue roof, churns and a spotted cow
    p.rect(4, 13, 22, 17, '#efe6cf'); p.vline(4, 13, 29, '#d3c8ad');
    for (let k = 0; k < 8; k++) p.hline(2 + k, 27 - k, 12 - k, k % 2 ? '#3b5f8c' : '#5f84d6');
    roofSnow(9, 20, 5);
    p.rect(12, 20, 6, 10, C.r1); p.hline(12, 17, 24, C.r2);
    p.rect(6, 16, 4, 3, '#a6d4f2'); p.rect(20, 16, 4, 3, '#a6d4f2');
    for (const x of [28, 32]) { p.rect(x, 25, 3, 6, '#f4f1ea'); p.rect(x, 24, 3, 1, '#c9c4bb'); }
    if (!winter) { p.rect(26, 17, 10, 5, '#f7f4ee'); p.rect(35, 15, 3, 4, '#f7f4ee'); p.rect(28, 17, 3, 3, C.ink); p.rect(32, 19, 2, 2, C.ink); for (const x of [27, 29, 32, 34]) p.vline(x, 22, 24, '#d3c8ad'); }
  }
  p.outline(C.ink);
  bld[key] = { canvas: p.canvas(), ax: 20, ay: 33 };
  return bld[key];
}

const WANT_FOR = { city: 3, town: 2, village: 1, hamlet: 0 };

export class Cargo {
  constructor(game) {
    this.game = game;
    const o = game.save?.cargo || {};
    this.wants = new Map(o.wants || []);
    this.grown = o.grown || [];
    this.done = o.done | 0;
    this.firsts = new Set(o.firsts || []);
    this.at = new Int16Array(W * H); // industry tiles: index + 1
    this.list = [];
    this.raw = new Map(o.raw || []);
    this.works = o.works || [];
    this.found();
    for (const [tid, x, y] of this.works) { const town = game.world.towns[tid]; if (town) this.addIndustry('goods', x, y, town); }
    for (const [i, k, v] of this.grown) {
      const x = i % W, y = (i / W) | 0;
      if (!game.world.objKind[i] && !game.track.has(i)) game.world.place(k, x, y, v);
    }
    for (const t of game.world.towns) if (WANT_FOR[t.kind] && !this.wants.has(t.id)) this.wants.set(t.id, this.pickWant(t, 0));
  }

  // Place industries near towns on the kind of land each needs.
  found() {
    const w = this.game.world, tr = this.game.track;
    const fits = (x, y) => {
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) {
        const xx = x + dx - 1, yy = y + dy;
        if (!w.inside(xx, yy)) return false;
        const i = yy * W + xx, t = w.tiles[i], k = KINDS[w.objKind[i]];
        if (isWater(t) || t === T.STONE || t === T.DIRT || t === T.DEEP || tr.has(i) || this.at[i] || this.game.stations.at[i] || this.game.stations.onRails(i) || this.game.decorate.decor.has(i) || (k && BUILT.has(k))) return false;
      }
      return true;
    };
    const near = (x, y, r, test) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (w.inside(x + dx, y + dy) && test(w.tiles[(y + dy) * W + x + dx], (y + dy) * W + x + dx)) return true; return false; };
    const kindOf = (x, y) => {
      const i = y * W + x, t = w.tiles[i];
      if (near(x, y, 3, (q) => q === T.STONE)) return 'coal';
      if (t === T.SAND || near(x, y, 2, (q, j) => isWater(q) && w.ocean[j])) return 'fish';
      if (t === T.FOREST || near(x, y, 2, (q) => q === T.FOREST)) return 'timber';
      if (t === T.FIELD || near(x, y, 2, (q) => q === T.FIELD)) return 'grain';
      if (t === T.MEADOW || t === T.GRASS) return 'milk';
      return null;
    };
    for (const town of w.towns) {
      if (town.kind === 'hamlet') continue;
      const n = town.kind === 'city' ? 2 : 1;
      let made = 0;
      for (let k = 0; k < 60 && made < n; k++) {
        const a = hash2(town.id, k, 401) * Math.PI * 2, r = town.R + 6 + hash2(town.id, k, 402) * 14;
        const x = Math.round(town.x + Math.cos(a) * r), y = Math.round(town.y + Math.sin(a) * r);
        if (!fits(x, y)) continue;
        const type = kindOf(x, y);
        if (!type || this.list.some((q) => q.type === type && Math.hypot(q.x - x, q.y - y) < 40)) continue;
        this.addIndustry(type, x, y, town);
        made++;
      }
    }
  }

  addIndustry(type, x, y, town) {
    const w = this.game.world, id = this.list.length;
    const q = { id, type, x, y, town: town.id, name: `${town.name} ${CARGO[type].made}`, stock: 1 };
    this.list.push(q);
    for (let dy = 0; dy < 2; dy++) for (let dx = -1; dx <= 1; dx++) {
      const i = (y + dy) * W + x + dx;
      this.at[i] = id + 1;
      if (w.objKind[i]) w.removeAt(x + dx, y + dy);
    }
    return q;
  }

  // A town fed with raw materials founds a Works that makes goods.
  foundWorks(town) {
    if (this.list.some((q) => q.type === 'goods' && q.town === town.id)) return null;
    const w = this.game.world, tr = this.game.track, g = this.game;
    for (let k = 0; k < 80; k++) {
      const a = hash2(town.id, k, 501) * Math.PI * 2, r = town.R + 3 + hash2(town.id, k, 502) * 8;
      const x = Math.round(town.x + Math.cos(a) * r), y = Math.round(town.y + Math.sin(a) * r);
      let ok = true;
      for (let dy = 0; dy < 2 && ok; dy++) for (let dx = -1; dx <= 1 && ok; dx++) {
        const xx = x + dx, yy = y + dy, i = yy * W + xx, t = w.tiles[i], kk = KINDS[w.objKind[i]];
        if (!w.inside(xx, yy) || isWater(t) || t === T.STONE || t === T.DIRT || tr.has(i) || this.at[i] || g.stations.at[i] || g.stations.onRails(i) || (kk && BUILT.has(kk))) ok = false;
      }
      if (!ok) continue;
      const q = this.addIndustry('goods', x, y, town);
      this.works.push([town.id, x, y]);
      g.ui.headline(`${town.name} opens a Works`, 'Fed by the railway, the new factory turns timber, coal and grain into goods that every town wants. Lay a line to it.');
      return q;
    }
    return null;
  }

  // What a town would like next: something not made right on its doorstep.
  pickWant(town, n) {
    const local = new Set(this.list.filter((q) => Math.hypot(q.x - town.x, q.y - town.y) < town.R + 24).map((q) => q.type));
    const all = this.list.some((q) => q.type === 'goods') ? [...TYPES, 'goods', 'goods'] : TYPES;
    const opts = all.filter((t) => !local.has(t));
    const pool = opts.length ? opts : all;
    return pool[Math.floor(hash2(town.id, n, 77) * pool.length)];
  }

  industryFor(st) {
    let best = null, bd = 9;
    for (const q of this.list) { const d = Math.hypot(q.x - st.x, q.y + 1 - st.y); if (d < bd) { bd = d; best = q; } }
    return best;
  }

  // Served industries (with a station by them) build up stock and smoke.
  update(dt) {
    if ((this.tick = (this.tick || 0) - dt) > 0) return;
    this.tick = 10;
    const st = this.game.stations.list;
    for (const q of this.list) {
      q.live = st.some((s) => Math.hypot(q.x - s.x, q.y + 1 - s.y) < 9);
      if (q.live) q.stock = Math.min(3, (q.stock || 0) + 1);
    }
  }

  // A train has stopped at station st.
  onArrive(t, st) {
    const g = this.game, town = g.world.towns[st.townId];
    // towns take any cargo from elsewhere; what they want pays far more
    if (t.load && town && st.id !== t.loadFrom) this.deliver(t, st, town, this.wants.get(town.id) === t.load);
    if (!t.load) {
      const q = this.industryFor(st);
      if (q) {
        q.stock = Math.max(0, (q.stock || 0) - 1);
        q.served = this.game.time;
        t.load = q.type;
        t.loadFrom = st.id;
        t.cargo = CARGO[q.type].vis;
        this.pop(t, `${CARGO[q.type].name} loaded`);
      }
    }
  }

  deliver(t, st, town, wanted) {
    const g = this.game, from = g.stations.list.find((s) => s.id === t.loadFrom);
    const dist = from ? Math.hypot(from.x - st.x, from.y - st.y) : 20;
    const type = t.load;
    const reward = Math.round(wanted ? 40 + dist * 1.5 : 12 + dist * 0.5);
    g.coins += reward;
    t.earned += reward;
    g.ui.setCoins(g.coins);
    this.pop(t, `${CARGO[type].name} ${wanted ? 'delivered!' : 'sold'} +${reward}`);
    if (RAW.has(type) && town.kind !== 'hamlet') {
      const n = (this.raw.get(town.id) || 0) + 1;
      this.raw.set(town.id, n);
      if (n >= 3) this.foundWorks(town);
    }
    t.load = null;
    t.cargo = 'empty';
    this.done++;
    // a wish granted grows the town at once; everyday trade every few loads
    const count = (this.trade ||= new Map()).get(town.id) || 0;
    this.trade.set(town.id, count + 1);
    const house = wanted || (count + 1) % 4 === 0 ? this.grow(town) : false;
    if (!wanted) { g.persist(); return; }
    this.wants.set(town.id, this.pickWant(town, this.done + count + 1));
    g.audio?.fanfare?.();
    if (!this.firsts.has(type)) {
      this.firsts.add(type);
      g.ui.headline(`First ${CARGO[type].name.toLowerCase()} reaches ${town.name}`, `${t.name} brings ${CARGO[type].name.toLowerCase()} by rail from ${from ? from.name : 'the country'}.${house ? ' The town is growing.' : ''}`);
    } else g.ui.toast(`${town.name} wanted ${CARGO[type].name.toLowerCase()}: +${reward} coins${house ? ' · a new house goes up' : ''} · now it wants ${CARGO[this.wants.get(town.id)].name.toLowerCase()}`, 3500);
    g.persist();
  }

  // A served town grows: a new house on free land at its edge.
  grow(town) {
    const w = this.game.world, tr = this.game.track;
    town.pop += Math.round(town.pop * 0.03) + 25;
    for (let k = 0; k < 80; k++) {
      const a = hash2(town.id, this.done * 7 + k, 91) * Math.PI * 2, r = town.R * 0.6 + hash2(town.id, k, 92) * (town.R * 0.7 + 3);
      const x = Math.round(town.x + Math.cos(a) * r), y = Math.round(town.y + Math.sin(a) * r);
      if (!w.inside(x, y)) continue;
      const i = y * W + x, t = w.tiles[i];
      if (w.objKind[i] || tr.has(i) || this.at[i] || this.game.stations.at[i] || isWater(t) || t === T.STONE || t === T.DIRT) continue;
      // next to a street, like the town's own houses
      let street = false;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (w.tiles[(y + dy) * W + x + dx] === T.DIRT) street = true;
      if (!street && k < 60) continue;
      const kind = town.kind === 'city' && hash2(x, y, 3) < 0.6 ? 'townhouse' : 'cottage';
      const v = Math.floor(hash2(x, y, 4) * 255);
      w.place(kind, x, y, v);
      this.grown.push([i, kind, v]);
      this.sparkle = { x: x * TILE + 8, y: y * TILE, t: this.game.time };
      return true;
    }
    return false;
  }

  pop(t, text) {
    const tr = this.game.trains, P = tr.carPose(t, 0);
    tr.pops.push({ x: P.x, y: P.y - 30, text, t: 0 });
  }

  // ---- drawing ----
  collect(list, vis, season) {
    const winter = season === 'winter', g = this.game, time = g.time;
    for (const q of this.list) {
      if (q.x < vis.x0 - 3 || q.x > vis.x1 + 3 || q.y < vis.y0 - 3 || q.y > vis.y1 + 3) continue;
      const s = industrySprite(q.type, winter), bx = q.x * TILE + 8, by = (q.y + 2) * TILE;
      list.push({ y: by, draw: (ctx) => {
        ctx.drawImage(s.canvas, bx - s.ax, by - s.ay);
        // stock piled up beside it, waiting for the train
        for (let k = 0; k < (q.stock || 0); k++) ctx.drawImage(cargoIcon(q.type), bx + 12 + (k % 2) * 9, by - 12 - Math.floor(k / 2) * 8 - (k % 2) * 3);
        // working industries smoke and steam; idle ones stand quiet
        if (q.live) {
          ctx.fillStyle = q.type === 'coal' || q.type === 'goods' ? '#8a8794' : '#e8e4ec';
          const cx = bx + (q.type === 'goods' ? 15 : q.type === 'coal' ? 13 : 0), cy = by - (q.type === 'goods' ? 34 : 30);
          for (let k = 0; k < 4; k++) {
            const p = (time * 0.35 + k / 4) % 1;
            ctx.globalAlpha = 0.75 * (1 - p);
            const r = 2 + p * 5;
            ctx.fillRect(Math.round(cx + Math.sin(time + k) * 2 + p * 10 - r / 2), Math.round(cy - p * 26 - r / 2), Math.round(r), Math.round(r));
          }
          ctx.globalAlpha = 1;
        }
        // a little sign with what it makes
        ctx.fillStyle = C.ink; ctx.fillRect(bx - 21, by - 12, 16, 15);
        ctx.fillStyle = '#f6ecd2'; ctx.fillRect(bx - 20, by - 11, 14, 13);
        ctx.drawImage(cargoIcon(q.type), bx - 19, by - 10);
      } });
    }
    // what each town wants, in a bobbing bubble over its middle
    for (const t of g.world.towns) {
      const want = this.wants.get(t.id);
      if (!want || t.x < vis.x0 - 4 || t.x > vis.x1 + 4 || t.y < vis.y0 - 4 || t.y > vis.y1 + 6) continue;
      const bx = t.x * TILE + 8, by = t.y * TILE - 34 + Math.round(Math.sin(time * 2 + t.id) * 2);
      list.push({ y: 1e8, draw: (ctx) => this.bubble(ctx, bx, by, want) });
    }
    if (this.sparkle && time - this.sparkle.t < 2) {
      const sp = this.sparkle, a = time - sp.t;
      list.push({ y: 1e8, draw: (ctx) => {
        ctx.fillStyle = '#fff8d0';
        ctx.globalAlpha = 1 - a / 2;
        for (let k = 0; k < 8; k++) { const an = k * 0.785 + a * 2, r = 4 + a * 14; ctx.fillRect(Math.round(sp.x + Math.cos(an) * r), Math.round(sp.y - 8 + Math.sin(an) * r), 2, 2); }
        ctx.globalAlpha = 1;
      } });
    }
  }

  bubble(ctx, x, y, type) {
    ctx.fillStyle = C.ink;
    ctx.fillRect(x - 10, y - 9, 20, 18); ctx.fillRect(x - 2, y + 9, 4, 3); ctx.fillRect(x - 1, y + 12, 2, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 9, y - 8, 18, 16); ctx.fillRect(x - 1, y + 8, 2, 3);
    ctx.drawImage(cargoIcon(type), x - 6, y - 6);
  }

  // On the zoomed-out map: industries and wants as icons.
  drawMap(ctx, view) {
    const s = Math.max(1, 1 / view.scale) * 1.6;
    for (const q of this.list) ctx.drawImage(cargoIcon(q.type), q.x * TILE - 6 * s, q.y * TILE - 6 * s, 12 * s, 12 * s);
  }

  serialize() {
    return { raw: [...this.raw], works: this.works, wants: [...this.wants], grown: this.grown, done: this.done, firsts: [...this.firsts] };
  }
}
