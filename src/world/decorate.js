import { TILE, W, T, isWater, KINDS, BUILT } from './world.js';
import { SHOP, PAINT, PRICE, DECOR_NAME } from '../art/decor.js';
import { objectSprite } from '../art/objects.js';
import { icon } from '../ui/icons.js';
import { el } from '../ui/ui.js';

const COIN = `<span class="coin-i">${icon('coin', 1)}</span>`;

const PAINT_TYPE = { grass: T.GRASS, meadow: T.MEADOW, field: T.FIELD, dirt: T.DIRT, sand: T.SAND, pond: T.WATER };
const PAINT_PRICE = Object.fromEntries(PAINT.map(([k, , c]) => [k, c]));

// The player's own touches on the valley: decorations bought from the shop
// and terrain painted by hand. Both are saved on top of the generated world.
export class Decorate {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.decor = new Map(); // tile -> [kind, variant]
    this.paint = new Map(); // tile -> [type, original type, original depth]
    this.item = null; // { kind } or { paint }
    this.shelf = 0;
    this.n = 0;
    // track or a station cleared a decoration: it's gone for good
    this.world.on((ev) => {
      if (ev.type !== 'object') return;
      const i = ev.y * W + ev.x;
      if (this.decor.has(i) && !this.world.objKind[i]) this.decor.delete(i);
    });
  }

  // ---- placing ----
  why(i, kind) {
    const w = this.world, g = this.game;
    const t = w.tiles[i];
    if (isWater(t)) return 'That’s water: paint a little land first';
    if (t === T.STONE) return 'Too steep and rocky up here';
    if (w.objKind[i]) return 'Something is already here: remove it first';
    if (g.track.has(i)) return 'The railway runs here';
    if (g.stations.at[i]) return 'That’s part of a station';
    if (PRICE[kind] > g.coins) return `${DECOR_NAME[kind]} costs ${PRICE[kind]} coins: your trains will earn more`;
    return null;
  }

  placeAt(tx, ty, quiet) {
    if (!this.world.inside(tx, ty)) return false;
    const i = ty * W + tx;
    if (this.item.kind) {
      const k = this.item.kind;
      const why = this.why(i, k);
      if (why) { if (!quiet) this.game.ui.toast(why); return false; }
      const variant = (this.n++ * 7 + tx * 13 + ty * 3) & 255;
      this.world.place(k, tx, ty, variant);
      this.decor.set(i, [k, variant]);
      this.spend(PRICE[k]);
      return true;
    }
    return this.paintAt(tx, ty, this.item.paint, quiet);
  }

  paintAt(tx, ty, what, quiet) {
    const w = this.world, g = this.game, i = ty * W + tx;
    const type = PAINT_TYPE[what];
    const t = w.tiles[i];
    const fail = (m) => { if (!quiet) g.ui.toast(m); return false; };
    if (t === type) return false;
    if (t === T.STONE) return fail('Mountains can’t be painted');
    if (t === T.DEEP || (w.ocean[i] && !this.paint.has(i))) return fail('The sea is the sea: paint ponds inland');
    if (g.stations.at[i] || g.stations.onRails(i)) return fail('That’s part of a station');
    if (g.track.has(i)) return fail('The railway runs here: paint around it');
    if (type === T.WATER && w.objKind[i]) return fail('Clear the spot first: ponds need open ground');
    if (PAINT_PRICE[what] > g.coins) return fail('Not enough coins for more paint');
    if (!this.paint.has(i)) this.paint.set(i, [type, t, w.depth[i]]);
    else this.paint.get(i)[0] = type;
    if (type === T.WATER) w.depth[i] = 1;
    w.setTile(tx, ty, type);
    // back to how the world made it? then forget the paint
    const rec = this.paint.get(i);
    if (rec[1] === type) { w.depth[i] = rec[2]; this.paint.delete(i); }
    this.spend(PAINT_PRICE[what]);
    g.renderer.overviewDirty = true;
    return true;
  }

  spend(c) {
    this.game.coins -= c;
    this.game.ui.setCoins(this.game.coins);
  }

  // Remove a decoration (half the price back) or a natural object.
  removeAt(tx, ty) {
    const w = this.world, g = this.game, i = ty * W + tx;
    const o = w.objectAt(tx, ty);
    if (!o) return null;
    if (this.decor.has(i)) {
      const free = this.decor.get(i)[2];
      w.removeAt(tx, ty);
      this.decor.delete(i);
      const back = free ? 0 : Math.floor((PRICE[o.kind] || 0) / 2);
      if (back) { g.coins += back; g.ui.setCoins(g.coins); }
      return `${DECOR_NAME[o.kind] || o.kind} removed${back ? ` · ${back} coins back` : ''}`;
    }
    if (BUILT.has(o.kind) || ['lamp', 'fence', 'haystack'].includes(o.kind) && g.world.towns.some((t) => Math.hypot(t.x - tx, t.y - ty) <= t.R + 4)) {
      return 'That belongs to the townsfolk';
    }
    w.removeAt(tx, ty);
    g.cleared.add(i);
    return 'Cleared';
  }

  // Drag with the decorate tool: paint or plant along the stroke.
  start(wx, wy) { this.last = null; this.move(wx, wy); }
  move(wx, wy) {
    if (!this.item) return;
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    const key = tx + ',' + ty;
    if (key === this.last) return;
    // fill the gap between samples so fast strokes leave no holes
    if (this.last && this.item.paint) {
      const [lx, ly] = this.last.split(',').map(Number);
      const n = Math.max(Math.abs(tx - lx), Math.abs(ty - ly));
      for (let k = 1; k < n; k++) this.placeAt(Math.round(lx + ((tx - lx) * k) / n), Math.round(ly + ((ty - ly) * k) / n), true);
    }
    this.last = key;
    this.placeAt(tx, ty, !!this.item.paint);
  }
  finish() { this.last = null; this.game.persist(); }

  // ---- the shop panel ----
  shop() {
    const g = this.game;
    const root = el('div', 'shop');
    const render = () => {
      root.innerHTML = '';
      root.append(el('h2', '', 'General store'));
      const tabs = el('div', 'row tabs');
      [...SHOP.map((s) => s.shelf), 'Paint'].forEach((name, k) => {
        const b = el('button', 'pbtn small' + (this.shelf === k ? ' on' : ''), name);
        b.onclick = () => { this.shelf = k; render(); };
        tabs.append(b);
      });
      root.append(tabs);
      const grid = el('div', 'grid');
      const items = this.shelf < SHOP.length ? SHOP[this.shelf].items.map(([k, n, c]) => ({ kind: k, name: n, price: c })) : PAINT.map(([k, n, c]) => ({ paint: k, name: n, price: c }));
      for (const it of items) {
        if (it.kind && !g.requests.unlocked(it.kind)) continue;
        const on = this.item && (this.item.kind ? this.item.kind === it.kind : this.item.paint === it.paint);
        const b = el('button', 'pbtn item' + (on ? ' on' : '') + (it.price > g.coins ? ' locked' : ''));
        b.append(it.kind ? spriteIcon(it.kind, g.season) : paintIcon(it.paint), el('div', 'cap', `${it.name}<small>${COIN}${it.price}${it.paint ? ' a tile' : ''}</small>`));
        b.onclick = () => {
          this.item = on ? null : it.kind ? { kind: it.kind } : { paint: it.paint };
          if (this.item) g.ui.toast(it.paint ? `Painting ${it.name.toLowerCase()} · drag over the ground` : `Placing ${it.name.toLowerCase()} · tap or drag to plant`, 2500);
          render();
        };
        grid.append(b);
      }
      root.append(grid);
      const close = el('button', 'pbtn', 'Done');
      close.onclick = () => g.setTool('hand');
      const r = el('div', 'row end');
      r.append(close);
      root.append(r);
    };
    render();
    root.refresh = render;
    return root;
  }

  // ---- saving ----
  serialize() {
    return {
      decor: [...this.decor].map(([i, [k, v, f]]) => (f ? [i, k, v, 1] : [i, k, v])),
      paint: [...this.paint].map(([i, [t]]) => [i, t]),
    };
  }

  // Painted ground goes down first: track, stations and trains rest on it.
  loadPaint(o) {
    const w = this.world;
    for (const [i, t] of o?.paint || []) {
      if (!(i >= 0 && i < w.tiles.length) || w.tiles[i] === T.STONE || w.tiles[i] === T.DEEP) continue;
      this.paint.set(i, [t, w.tiles[i], w.depth[i]]);
      if (t === T.WATER) w.depth[i] = 1;
      w.tiles[i] = t;
    }
  }

  // Decorations go on last, only where nothing else has since been built.
  loadDecor(o) {
    const w = this.world, g = this.game;
    for (const [i, k, v, f] of o?.decor || []) {
      if (!(i >= 0 && i < w.tiles.length) || !PRICE[k] || isWater(w.tiles[i])) continue;
      if (g.track.has(i) || g.stations.at[i]) continue;
      w.setObject(i % W, (i / W) | 0, k, v);
      this.decor.set(i, f ? [k, v, 1] : [k, v]);
    }
  }
}

function spriteIcon(kind, season) {
  const s = objectSprite(kind, season, 1);
  const c = document.createElement('canvas');
  c.width = 40; c.height = 40;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const sc = Math.min(2, Math.floor(38 / Math.max(s.pix.w, s.pix.h)) || 1);
  const w = s.pix.w * sc, h = s.pix.h * sc;
  g.drawImage(s.canvas, Math.round((40 - w) / 2), Math.round(40 - h - 1), w, h);
  c.className = 'pic';
  return c;
}

const PAINT_COL = { grass: ['#4f9a3b', '#6cb547'], meadow: ['#6cb547', '#f29bb8'], field: ['#e0a52b', '#f7d04a'], dirt: ['#9b6a3e', '#bb8a52'], sand: ['#ead08f', '#f6e4ae'], pond: ['#3d8cbf', '#6cb4d9'] };
function paintIcon(k) {
  const c = document.createElement('canvas');
  c.width = 40; c.height = 40;
  const g = c.getContext('2d');
  const [a, b] = PAINT_COL[k];
  for (let y = 0; y < 40; y += 4) for (let x = 0; x < 40; x += 4) { g.fillStyle = (x * 3 + y * 7) % 5 ? a : b; g.fillRect(x, y, 4, 4); }
  g.strokeStyle = '#2a1d1b'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 37, 37);
  c.className = 'pic';
  return c;
}

export { KINDS };
