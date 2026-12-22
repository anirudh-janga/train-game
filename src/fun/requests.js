import { TILE, W, isWater, T } from '../world/world.js';
import { carDef } from '../art/trainart.js';
import { DECOR_NAME } from '../art/decor.js';
import { el, esc } from '../ui/ui.js';
import { icon } from '../ui/icons.js';

const COIN = `<span class="coin-i">${icon('coin', 1)}</span>`;

// Things unlocked by finishing requests.
export const UNLOCKS = [
  { at: 2, id: 'lantern', what: 'Festival lanterns in the general store' },
  { at: 4, id: 'gold', what: 'Gold leaf paint for your trains' },
  { at: 6, id: 'sakura', what: 'Cherry blossom station style' },
  { at: 9, id: 'royal', what: 'Royal purple paint for your trains' },
  { at: 12, id: 'aurora', what: 'Aurora paint for your trains' },
];

// Towns ask for things; doing them earns coins and, over time, unlocks.
export class Requests {
  constructor(game) {
    this.game = game;
    const o = game.save?.fun || {};
    this.active = Array.isArray(o.active) ? o.active.filter((r) => r && r.type) : [];
    this.done = o.done | 0;
    this.seq = o.seq | 0;
    this.flags = new Set(o.flags || []);
    this.t = 0;
  }

  unlocked(id) {
    const u = UNLOCKS.find((q) => q.id === id);
    return !u || this.done >= u.at;
  }

  // ---- making requests ----
  rand() {
    this.seq++;
    const x = Math.sin(this.seq * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // A town worth asking about: near the player's railway if there is one.
  nearTowns(n = 1) {
    const g = this.game, towns = g.world.towns.filter((t) => t.kind !== 'hamlet');
    const st = g.stations.list;
    let ax, ay;
    if (st.length) { const s = st[Math.floor(this.rand() * st.length)]; ax = s.x; ay = s.y; }
    else { ax = g.view.cx / TILE; ay = g.view.cy / TILE; }
    const sorted = towns.map((t) => ({ t, d: Math.hypot(t.x - ax, t.y - ay) })).sort((a, b) => a.d - b.d);
    const pool = sorted.slice(0, 8 + n * 2);
    const out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0].t);
    return out;
  }

  count(kind) {
    const tr = this.game.track;
    let n = 0;
    for (const i of tr.tiles) if (kind === 'bridge' ? tr.isBridge(i) : tr.isTunnel(i)) n++;
    return n;
  }

  decorNear(s) {
    let n = 0;
    for (const i of this.game.decorate.decor.keys()) if (Math.hypot((i % W) - s.x, ((i / W) | 0) - s.y) <= 7) n++;
    return n;
  }

  linkKey(a, b) { return 'link:' + Math.min(a, b) + '-' + Math.max(a, b); }

  make() {
    const g = this.game, have = new Set(this.active.map((r) => r.type));
    const opts = [];
    if (!this.flags.has('first-line')) opts.push('firstline');
    else {
      opts.push('connect', 'connect', 'deliver', 'long');
      if (g.stations.list.length) opts.push('garden');
      if (!this.flags.has('bridge')) opts.push('bridge');
      if (!this.flags.has('tunnel')) opts.push('tunnel');
      if (g.trains.list.length < 6) opts.push('fleet');
      opts.push('visit');
    }
    // first lines and connections can be asked for more than once
    const choices = opts.filter((o) => o === 'connect' || o === 'firstline' || !have.has(o));
    const type = choices[Math.floor(this.rand() * choices.length)] || 'connect';
    let r;
    if (type === 'firstline') {
      const taken = new Set(this.active.filter((q) => q.type === 'firstline').map((q) => q.town));
      for (const st of g.stations.list) taken.add(st.townId);
      const a = this.nearTowns(4).find((t) => !taken.has(t.id));
      if (!a) return null;
      r = { type, town: a.id, text: `${a.name} would love a railway: build a station there and run a train to it`, reward: 60 };
    } else if (type === 'connect') {
      let a, b;
      for (let k = 0; k < 8; k++) {
        [a, b] = this.nearTowns(2);
        if (!a || !b) return null;
        const key = this.linkKey(a.id, b.id);
        const dup = this.active.some((q) => q.type === 'connect' && this.linkKey(q.a, q.b) === key);
        if (!dup && !this.flags.has(key)) break;
        a = b = null;
      }
      if (!a || !b) return null;
      const d = Math.round(Math.hypot(a.x - b.x, a.y - b.y));
      r = { type, a: a.id, b: b.id, text: `Connect ${a.name} and ${b.name}: run a train between their stations`, reward: 60 + Math.round(d * 0.8) };
    } else if (type === 'deliver') {
      const big = g.world.towns.filter((t) => t.kind === 'city' || t.kind === 'town');
      const [near] = this.nearTowns(1);
      const to = big.sort((p, q) => Math.hypot(p.x - near.x, p.y - near.y) - Math.hypot(q.x - near.x, q.y - near.y))[0];
      r = { type, to: to.id, text: `${to.name} market wants produce: bring a goods wagon from a village or farm`, reward: 120 };
    } else if (type === 'garden') {
      const s = g.stations.list[Math.floor(this.rand() * g.stations.list.length)];
      r = { type, station: s.id, n: 8, base: this.decorNear(s), text: `Make ${s.name} station lovely: 8 flowers, trees or ornaments nearby`, reward: 70 };
    } else if (type === 'long') {
      r = { type, n: 120, text: 'A grand journey: a train travelling 120 tiles between two stops', reward: 140 };
    } else if (type === 'bridge') {
      r = { type, base: this.count('bridge'), text: 'Bridge a river or lake', reward: 50 };
    } else if (type === 'tunnel') {
      r = { type, base: this.count('tunnel'), text: 'Dig a railway tunnel through a mountain', reward: 80 };
    } else if (type === 'fleet') {
      const n = g.trains.list.length + 1;
      r = { type, n, text: `Run ${n} trains at once`, reward: 60 + n * 15 };
    } else if (type === 'visit') {
      const served = new Set(g.stations.list.map((q) => q.townId));
      const big = g.world.towns.filter((t) => t.kind === 'city' && !served.has(t.id) && !this.active.some((q) => q.type === 'visit' && q.town === t.id));
      if (!big.length) return null;
      const c = big[Math.floor(this.rand() * big.length)];
      r = { type, town: c.id, text: `The city of ${c.name} awaits: open a station there`, reward: 150 };
    }
    return r;
  }

  fill() {
    while (this.active.length < 3) {
      const r = this.make();
      if (!r) break;
      r.id = this.seq;
      this.active.push(r);
    }
  }

  // ---- checking them ----
  // A train was paid at station `st` having come from `from`.
  onArrive(t, st, from) {
    const towns = this.game.world.towns;
    this.flags.add('first-line');
    if (from && from.townId >= 0 && st.townId >= 0 && from.townId !== st.townId) this.flags.add(this.linkKey(from.townId, st.townId));
    for (const r of [...this.active]) {
      if (r.type === 'firstline' && st.townId === r.town) this.complete(r);
      if (r.type === 'connect' && from && ((st.townId === r.a && from.townId === r.b) || (st.townId === r.b && from.townId === r.a))) this.complete(r);
      if (r.type === 'deliver' && st.townId === r.to && from && t.cars.some((c) => carDef(c.type).goods)) {
        const ft = towns[from.townId];
        if (!ft || ft.kind === 'village' || ft.kind === 'hamlet') this.complete(r);
      }
      if (r.type === 'long' && t.odo / TILE >= r.n) this.complete(r);
    }
  }

  update(dt) {
    if ((this.t -= dt) > 0) return;
    this.t = 2;
    const g = this.game, tr = g.track;
    this.fill();
    for (const r of [...this.active]) {
      if (r.type === 'bridge' && this.count('bridge') > (r.base || 0)) { this.flags.add('bridge'); this.complete(r); }
      if (r.type === 'tunnel' && this.count('tunnel') > (r.base || 0)) { this.flags.add('tunnel'); this.complete(r); }
      if (r.type === 'fleet' && g.trains.list.length >= r.n) this.complete(r);
      if (r.type === 'visit' && g.stations.list.some((s) => s.townId === r.town)) this.complete(r);
      if (r.type === 'garden') {
        const s = g.stations.list.find((q) => q.id === r.station);
        if (!s) { this.active = this.active.filter((q) => q !== r); continue; }
        const n = Math.max(0, this.decorNear(s) - (r.base || 0));
        r.have = n;
        if (n >= r.n) this.complete(r);
      }
    }
  }

  complete(r) {
    if (!this.active.includes(r)) return;
    const g = this.game;
    this.active = this.active.filter((q) => q !== r);
    this.done++;
    g.coins += r.reward;
    g.ui.setCoins(g.coins);
    const un = UNLOCKS.find((u) => u.at === this.done);
    g.ui.toast(`Request done! +${r.reward} coins${un ? ` · Unlocked: ${un.what}` : ''}`, 4000);
    g.audio?.fanfare?.();
    g.persist();
    this.fill();
    if (g.ui.panel.querySelector('.board')) g.ui.showPanel(this.board());
  }

  // ---- the request board ----
  board() {
    const g = this.game;
    this.fill();
    const root = el('div', 'designer board');
    root.append(el('h2', '', 'Town requests'));
    for (const r of this.active) {
      const card = el('div', 'req');
      card.append(el('p', '', esc(r.text) + (r.type === 'garden' ? ` (${r.have || 0}/${r.n})` : '')));
      const row = el('div', 'row');
      row.append(el('span', 'reward', `${COIN}${r.reward}`));
      const town = g.world.towns[r.town ?? r.a ?? r.to];
      const st = r.station ? g.stations.list.find((s) => s.id === r.station) : null;
      const where = st ? { x: st.x, y: st.y } : town;
      if (where) {
        const show = el('button', 'pbtn small', 'Show me');
        show.onclick = () => { g.view.glide = { x: where.x * TILE + 8, y: where.y * TILE + 8 }; g.view.zoomTo = { s: 2, sx: innerWidth / 2, sy: innerHeight / 2 }; g.ui.showPanel(null); };
        row.append(show);
      }
      const skip = el('button', 'pbtn small', 'Ask for another');
      skip.onclick = () => { this.active = this.active.filter((q) => q !== r); this.fill(); g.persist(); g.ui.showPanel(this.board()); };
      row.append(skip);
      card.append(row);
      root.append(card);
    }
    root.append(el('h3', '', `Done so far: ${this.done}`));
    const list = el('div', 'unlocks');
    for (const u of UNLOCKS) list.append(el('p', this.done >= u.at ? '' : 'muted', `${this.done >= u.at ? '✓' : '·'} ${u.at} requests: ${u.what}`));
    root.append(list);
    if (g.gazette.news.length) {
      root.append(el('h3', '', 'From the Valley Gazette'));
      const nl = el('div', 'unlocks');
      for (const n of g.gazette.news.slice(0, 6)) nl.append(el('p', '', `<b>${esc(n.title)}</b> · ${esc(n.text)}`));
      root.append(nl);
    }
    const f = g.festivals.cur;
    if (f) root.append(el('h3', '', 'Festival'), el('p', '', `${f.name} is on: ${f.blurb.toLowerCase()}.`));
    const br = el('div', 'row end');
    const close = el('button', 'pbtn', 'Close');
    close.onclick = () => g.ui.showPanel(null);
    br.append(close);
    root.append(br);
    return root;
  }

  serialize() {
    return { active: this.active, done: this.done, seq: this.seq, flags: [...this.flags] };
  }
}

export { DECOR_NAME, isWater, T };
