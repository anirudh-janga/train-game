import { World, TILE } from './world/world.js';
import { Ground } from './world/ground.js';
import { WorldRenderer } from './world/render.js';
import { View } from './engine/view.js';
import { Input } from './engine/input.js';
import { UI } from './ui/ui.js';
import { realSeason, isSouthern } from './art/palette.js';
import { load, save } from './save.js';

// The real calendar drives the valley: the season, the day and the hour.
function calendar(now = new Date()) {
  const season = realSeason(now);
  let startMonth = { spring: 2, summer: 5, autumn: 8, winter: 11 }[season];
  if (isSouthern()) startMonth = (startMonth + 6) % 12;
  let start = new Date(now.getFullYear(), startMonth, 1);
  if (start > now) start = new Date(now.getFullYear() - 1, startMonth, 1);
  let day = Math.floor((now - start) / 86400000) + 1;
  if (day > 92) day = now.getDate(); // a ?season= preview: just show the day of the month
  return { season, day, hh: now.getHours(), mm: now.getMinutes() };
}

export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    const qs = new URLSearchParams(location.search);
    const qseed = parseInt(qs.get('seed'), 10) || null;
    this.save = load(qseed);
    this.seed = this.save?.seed ?? (qseed || 1 + Math.floor(Math.random() * 999983));
    this.coins = this.save?.coins ?? 100;
    this.time = 0;
    this.tool = 'hand';
  }

  init() {
    this.world = new World(this.seed);
    this.ground = new Ground(this.world);
    this.cal = calendar();
    this.season = this.cal.season;
    this.ground.setSeason(this.season);
    this.renderer = new WorldRenderer(this.world, this.ground);
    this.view = new View(this.canvas);
    if (this.save?.camera) Object.assign(this.view, this.save.camera);
    else this.startCamera();
    this.view.clamp();

    this.ui = new UI(this.uiRoot, this);
    this.ui.setTools([{ id: 'hand', icon: 'hand', label: 'Look' }]);
    this.setTool('hand');

    this.input = new Input(this.canvas, this.view, {
      wantsDrag: () => this.tool !== 'hand',
      onTap: (x, y) => this.onTap(x, y),
    });

    setInterval(() => this.persist(), 10000);
    addEventListener('pagehide', () => this.persist());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.persist(); });
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // Open on a pleasant meadow near the middle of the valley.
  startCamera() {
    const w = this.world;
    let best = null;
    for (let i = 0; i < 400 && !best; i++) {
      const x = 40 + Math.floor(Math.random() * 80), y = 30 + Math.floor(Math.random() * 50);
      if (w.get(x, y) <= 1) best = { x, y };
    }
    best = best || { x: 80, y: 60 };
    this.view.cx = best.x * TILE;
    this.view.cy = best.y * TILE;
  }

  setTool(id) {
    this.tool = id;
    this.ui.setActive(id);
  }

  onTap(wx, wy) {
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    const o = this.world.objectAt(tx, ty);
    if (o) this.ui.toast(`${o.kind[0].toUpperCase() + o.kind.slice(1)}`);
  }

  persist() {
    save({ seed: this.seed, coins: this.coins, camera: { cx: this.view.cx, cy: this.view.cy, scale: this.view.scale } });
  }

  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    // follow the real calendar (and switch season at midnight if it turns)
    if ((this._calT = (this._calT || 0) - dt) <= 0) {
      this._calT = 10;
      this.cal = calendar();
      if (this.cal.season !== this.season) {
        this.season = this.cal.season;
        this.ground.setSeason(this.season);
      }
      this.ui.setClock(this.cal.season, this.cal.day, this.cal.hh, this.cal.mm);
      this.ui.setCoins(this.coins);
    }
    const v = this.view;
    v.step(dt);
    this.ground.work(this.ready ? 6 : 40);
    const ctx = v.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1f4f7a';
    ctx.fillRect(0, 0, v.w, v.h);
    v.apply();
    ctx.imageSmoothingEnabled = false;
    this.renderer.draw(v, this.time, this.season);
    requestAnimationFrame((t) => this.frame(t));
  }
}
