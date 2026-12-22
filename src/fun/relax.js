import { TILE, W } from '../world/world.js';

// Relax mode: the game takes the camera. It drifts from train to train,
// lingering where something lovely is happening (a bridge, a tunnel mouth,
// a busy station, two trains passing), eases the zoom in and out, and hides
// the interface. Any touch hands control back.
export class Relax {
  constructor(game) {
    this.game = game;
    this.on = false;
    this.t = 0;
    this.shot = 0;
  }

  toggle(on = !this.on) {
    const g = this.game;
    this.on = on;
    document.body.classList.toggle('relax', on);
    g.ui.showPanel(null);
    if (on) {
      g.setTool('hand');
      this.t = 0;
      g.ui.toast('Relax mode · touch anywhere to take over', 2500);
    } else {
      g.follow = null;
    }
  }

  // How good a shot a train makes right now.
  score(t) {
    const g = this.game, tr = g.track;
    let s = Math.random() * 2;
    const head = t.trail[t.trail.length - 1].i;
    for (let k = 0; k < 12; k++) {
      const P = g.trains.along(t, k * 16, {});
      const i = Math.floor(P.y / TILE) * W + Math.floor(P.x / TILE);
      if (tr.isBridge(i)) s += 0.6;
      if (tr.isTunnel(i)) s += 0.4;
    }
    if (g.stations.list.some((st) => Math.hypot(st.x - (head % W), st.y - ((head / W) | 0)) < 8)) s += 2;
    if (g.trains.list.some((o) => o !== t && o.trail.some((q) => Math.abs((q.i % W) - (head % W)) + Math.abs(((q.i / W) | 0) - ((head / W) | 0)) < 10))) s += 2.5;
    if (t === g.follow) s -= 3; // move on to something new
    return s;
  }

  update(dt) {
    if (!this.on) return;
    const g = this.game, v = g.view;
    if ((this.t -= dt) > 0) return;
    this.t = 11 + Math.random() * 6;
    const trains = g.trains.list;
    const zooms = [2, 3, 3, 4];
    const s = zooms[this.shot++ % zooms.length];
    if (trains.length) {
      let best = trains[0], bs = -1e9;
      for (const t of trains) { const q = this.score(t); if (q > bs) { bs = q; best = t; } }
      g.follow = best;
    } else {
      // no trains yet: drift between towns
      g.follow = null;
      const towns = g.world.towns.filter((t) => t.kind !== 'hamlet');
      const t = towns[Math.floor(Math.random() * towns.length)];
      v.glide = { x: t.x * TILE, y: t.y * TILE };
    }
    v.zoomTo = { s, sx: innerWidth / 2, sy: innerHeight / 2, rate: 0.8 };
  }
}
