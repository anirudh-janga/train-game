import { TILE, W, T } from '../world/world.js';
import { objectSprite } from '../art/objects.js';
import { hash2 } from '../core/rng.js';
import { isSouthern } from '../art/palette.js';

// Festivals follow the real calendar. While one is on, every town dresses up.
const FESTIVALS = [
  { id: 'blossom', name: 'Blossom Festival', from: [3, 28], to: [4, 14], blurb: 'Bunting in every town and petals on the wind' },
  { id: 'midsummer', name: 'Midsummer Fair', from: [6, 18], to: [6, 26], blurb: 'Fireworks over the cities at night' },
  { id: 'harvest', name: 'Harvest Fair', from: [9, 20], to: [10, 6], blurb: 'Pumpkins and hay piled in the town squares' },
  { id: 'lights', name: 'Winter Lights', from: [12, 12], to: [1, 6], blurb: 'Lights on the streets and a tree in every square' },
];

export function festivalOn(now = new Date()) {
  const q = new URLSearchParams(location.search).get('festival');
  if (q) return FESTIVALS.find((f) => f.id === q) || null;
  let m = now.getMonth() + 1;
  if (isSouthern()) m = ((m + 5) % 12) + 1; // the seasons are the other way round
  const md = m * 100 + now.getDate();
  for (const f of FESTIVALS) {
    const a = f.from[0] * 100 + f.from[1], b = f.to[0] * 100 + f.to[1];
    if (a <= b ? md >= a && md <= b : md >= a || md <= b) return f;
  }
  return null;
}

const trees = new Map();
function festiveTree(season) {
  if (trees.has(season)) return trees.get(season);
  const s = objectSprite('pine', season, 2);
  const c = document.createElement('canvas');
  c.width = s.pix.w; c.height = s.pix.h;
  const g = c.getContext('2d');
  g.drawImage(s.canvas, 0, 0);
  // baubles in a spiral, a star on top
  const cols = ['#d24a35', '#f7d04a', '#5f84d6', '#f29bb8', '#ffffff'];
  for (let k = 0; k < 26; k++) {
    const y = 9 + k * 1.2, half = 2 + (y - 6) * 0.33;
    const x = 15 + Math.sin(k * 1.9) * half;
    g.fillStyle = cols[k % cols.length];
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  g.fillStyle = '#f7d04a';
  g.fillRect(14, 1, 3, 3); g.fillRect(15, 0, 1, 5); g.fillRect(13, 2, 5, 1);
  const out = { canvas: c, ax: s.ax, ay: s.ay };
  trees.set(season, out);
  return out;
}

export class Festivals {
  constructor(game) {
    this.game = game;
    this.cur = festivalOn();
    this.sparks = [];
    this.fwT = 0;
  }

  check() { this.cur = festivalOn(); }

  // Festival dressing for towns on screen, depth-sorted with the world.
  collect(list, vis, season) {
    const f = this.cur;
    if (!f) return;
    for (const t of this.game.world.towns) {
      if (t.x < vis.x0 - 6 || t.x > vis.x1 + 6 || t.y < vis.y0 - 6 || t.y > vis.y1 + 8) continue;
      if (t.kind === 'hamlet') continue;
      const cx = t.x * TILE + 8, cy = t.y * TILE + 8;
      if (f.id === 'lights') {
        const tr = festiveTree(season);
        list.push({ y: cy + 14, draw: (ctx) => ctx.drawImage(tr.canvas, cx - tr.ax, cy + 14 - tr.ay) });
      } else if (f.id === 'blossom' || f.id === 'midsummer') {
        const b = objectSprite('bunting', season, 1);
        for (const [dx, dy] of [[-24, -10], [24, -10], [0, 18]]) list.push({ y: cy + dy + 14, draw: (ctx) => ctx.drawImage(b.canvas, cx + dx - b.ax, cy + dy + 14 - b.ay) });
      } else if (f.id === 'harvest') {
        const p = objectSprite('pumpkins', 'autumn', 1), h = objectSprite('haystack', season, 1);
        for (const [dx, dy, s] of [[-20, -6, p], [20, -6, p], [-8, 16, h], [12, 18, p]]) list.push({ y: cy + dy + 14, draw: (ctx) => ctx.drawImage(s.canvas, cx + dx - s.ax, cy + dy + 14 - s.ay) });
      }
    }
  }

  // At night: strings of coloured lights along town streets, a glowing star,
  // and fireworks at midsummer. Called inside the additive light pass.
  lights(ctx, view, k, glow) {
    const f = this.cur;
    if (!f || (f.id !== 'lights' && f.id !== 'midsummer')) return;
    const vis = view.visible(1), w = this.game.world, time = this.game.time;
    if (f.id === 'lights') {
      const cols = ['255,80,70', '255,210,80', '110,160,255', '120,255,140'];
      for (const t of w.towns) {
        if (t.x < vis.x0 - t.R || t.x > vis.x1 + t.R || t.y < vis.y0 - t.R || t.y > vis.y1 + t.R) continue;
        for (let y = Math.max(vis.y0, t.y - t.R); y <= Math.min(vis.y1, t.y + t.R); y++) for (let x = Math.max(vis.x0, t.x - t.R); x <= Math.min(vis.x1, t.x + t.R); x++) {
          if (w.tiles[y * W + x] !== T.DIRT) continue;
          for (let n = 0; n < 2; n++) {
            const h = hash2(x * 2 + n, y, 61);
            const tw = Math.sin(time * 2 + h * 20) > -0.3;
            if (!tw) continue;
            ctx.globalAlpha = k * 0.9;
            ctx.drawImage(glow(cols[Math.floor(h * 4)]), x * TILE + 2 + n * 8 + h * 4 - 3, y * TILE + 3 + ((h * 37) % 9) - 3);
          }
        }
        if (t.kind !== 'hamlet') { ctx.globalAlpha = k; ctx.drawImage(glow('255,230,120', 14), t.x * TILE + 8 - 14, t.y * TILE + 8 - 46 - 14); }
      }
    }
    if (f.id === 'midsummer') {
      ctx.globalAlpha = k;
      for (const s of this.sparks) {
        ctx.fillStyle = `rgba(${s.c},${Math.max(0, s.life)})`;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  update(dt, dark, view) {
    if (!this.cur || this.cur.id !== 'midsummer' || dark < 0.6 || view.scale < 1) { this.sparks.length = 0; return; }
    const a = view.toWorld(0, 0), b = view.toWorld(innerWidth, innerHeight);
    if ((this.fwT -= dt) <= 0) {
      this.fwT = 0.8 + Math.random() * 1.6;
      const x = a.x + Math.random() * (b.x - a.x), y = a.y + Math.random() * (b.y - a.y) * 0.6;
      const c = ['255,120,90', '255,220,100', '140,190,255', '200,140,255', '140,255,170'][Math.floor(Math.random() * 5)];
      for (let n = 0; n < 40; n++) { const an = (n / 40) * Math.PI * 2, sp = 30 + Math.random() * 30; this.sparks.push({ x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 1, c }); }
      this.game.audio?.pop?.();
    }
    for (const s of this.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 20 * dt; s.vx *= 0.98; s.life -= dt * 0.7; }
    this.sparks = this.sparks.filter((s) => s.life > 0);
  }
}
