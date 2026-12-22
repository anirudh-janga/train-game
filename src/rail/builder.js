import { TILE, W, H, T } from '../world/world.js';
import { trackTile } from './trackart.js';
import { C } from '../art/palette.js';
import { Pix } from '../art/pixel.js';

// Turns finger strokes into track, erases it, keeps an undo history and draws
// the rails in the valley and on the map.
export class Builder {
  constructor(game) {
    this.game = game;
    this.track = game.track;
    this.world = game.world;
    this.history = [];
  }

  canBuild(x, y) {
    if (!this.world.inside(x, y)) return false;
    const i = y * W + x;
    // bridges cross rivers, lakes and shallow straits, never the deep sea
    const w = this.world;
    return w.tiles[i] !== T.DEEP && !(w.ocean[i] && w.depth[i] > 3);
  }

  start(wx, wy, mode) {
    this.mode = mode;
    this.track.begin();
    this.removed = [];
    this.last = null;
    this.blocked = false;
    this.move(wx, wy);
  }

  // Step from the last tile to this one, one tile at a time (4-connected).
  move(wx, wy) {
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (this.mode === 'erase') {
      const steps = this.last ? this.line(this.last, { x: tx, y: ty }) : [{ x: tx, y: ty }];
      for (const p of steps) if (this.world.inside(p.x, p.y)) this.track.clear(p.y * W + p.x);
      this.last = { x: tx, y: ty };
      return;
    }
    if (!this.last) {
      if (!this.canBuild(tx, ty)) return;
      this.last = { x: tx, y: ty };
      return;
    }
    const steps = this.line(this.last, { x: tx, y: ty });
    for (const p of steps) {
      if (!this.canBuild(p.x, p.y)) { this.blocked = true; break; }
      // trees and rocks make way; inside a mountain the track runs in a tunnel
      if (!this.track.isTunnel(this.last.y * W + this.last.x)) this.clearObject(this.last.x, this.last.y);
      if (!this.track.isTunnel(p.y * W + p.x)) this.clearObject(p.x, p.y);
      this.track.lay([this.last.y * W + this.last.x, p.y * W + p.x]);
      // a tunnel mouth: clear a little cutting so the portal can be seen
      const a = this.track.isTunnel(this.last.y * W + this.last.x), b = this.track.isTunnel(p.y * W + p.x);
      if (a !== b) {
        const m = a ? this.last : p;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.clearObject(m.x + dx, m.y + dy);
        const o = a ? p : this.last;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.clearObject(o.x + dx, o.y + dy);
      }
      this.last = p;
    }
  }

  clearObject(x, y) {
    const o = this.world.removeAt(x, y);
    if (o) this.removed.push(o);
  }

  // Tiles from a (exclusive) to b (inclusive), moving along the longer axis first
  // so long strokes make long straights with one bend.
  line(a, b) {
    const out = [];
    let x = a.x, y = a.y;
    while (x !== b.x || y !== b.y) {
      const dx = b.x - x, dy = b.y - y;
      if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx); else y += Math.sign(dy);
      out.push({ x, y });
    }
    return out;
  }

  finish() {
    const rec = this.track.end();
    if (rec && (rec.size || this.removed.length)) {
      this.history.push({ rec, removed: this.removed });
      if (this.history.length > 50) this.history.shift();
      this.game.dirty = true;
    }
    if (this.blocked) this.game.ui.toast('Too deep to bridge here: the sea floor drops away. Try a narrower strait');
    this.last = null;
  }

  undo() {
    const h = this.history.pop();
    if (!h) return false;
    this.track.undo(h.rec);
    for (const o of h.removed) this.world.place(o.kind, o.x, o.y, o.variant);
    this.game.dirty = true;
    return true;
  }

  // Rails under trains and trees, over the ground.
  draw(ctx, vis, season) {
    const tr = this.track;
    if (!tr.tiles.size) return;
    for (let y = vis.y0; y <= vis.y1; y++) {
      for (let x = vis.x0; x <= vis.x1; x++) {
        const i = y * W + x;
        if (!tr.pairs[i] && !tr.stubs[i]) continue;
        if (tr.isTunnel(i)) { this.drawTunnel(ctx, x, y, i); continue; }
        const bridge = tr.isBridge(i);
        if (bridge) {
          ctx.fillStyle = 'rgba(20,40,60,0.35)'; // shadow on the water
          ctx.fillRect(x * TILE + 1, y * TILE + 3, TILE, TILE);
        }
        ctx.drawImage(trackTile(tr.pairs[i], tr.stubs[i], bridge, season), x * TILE, y * TILE);
      }
    }
  }

  // Underground the rails are hidden; where they meet open ground a stone
  // portal opens in the hillside.
  drawTunnel(ctx, x, y, i) {
    const tr = this.track, used = tr.edges(i);
    for (let e = 0; e < 4; e++) {
      if (!(used & (1 << e))) continue;
      const nx = x + [0, 1, 0, -1][e], ny = y + [-1, 0, 1, 0][e];
      if (!this.world.inside(nx, ny) || tr.isTunnel(ny * W + nx)) continue;
      ctx.drawImage(portal(e), x * TILE, y * TILE);
    }
  }

  // On the zoomed-out map: a dark line along every railway.
  drawMap(ctx) {
    ctx.fillStyle = C.wood0;
    for (const i of this.track.tiles) {
      const x = i % W, y = (i / W) | 0;
      ctx.globalAlpha = this.track.isTunnel(i) ? 0.35 : 1; // tunnels show faintly
      ctx.fillRect(x * TILE - 4, y * TILE - 4, TILE + 8, TILE + 8);
    }
    ctx.globalAlpha = 1;
  }
}

// A stone arch with a dark mouth, facing out of edge e (0 N, 1 E, 2 S, 3 W).
const portals = [];
function portal(e) {
  if (portals[e]) return portals[e];
  const p = new Pix(16, 16);
  // build facing south (track leaves through the bottom edge), then rotate
  const src = new Pix(16, 16);
  for (let y = 6; y < 16; y++) for (let x = 2; x < 14; x++) {
    const ring = x < 4 || x > 11 || y < 8;
    if (ring) src.set(x, y, (x + y) % 3 === 0 ? C.st1 : (y === 6 ? C.st4 : C.st3));
    else src.set(x, y, y < 10 ? C.ink : '#2a2630');
  }
  for (let x = 2; x < 14; x++) src.set(x, 6, C.st4);
  src.set(7, 6, C.st0); src.set(8, 6, C.st0); // keystone
  for (let y = 10; y < 16; y++) { src.set(5, y, C.st0); src.set(10, y, C.st0); } // rails into the dark
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = src.get(x, y);
    if (!v) continue;
    // rotate so the mouth faces edge e
    const [tx, ty] = e === 2 ? [x, y] : e === 0 ? [15 - x, 15 - y] : e === 1 ? [y, 15 - x] : [15 - y, x];
    p.data[ty * 16 + tx] = v;
  }
  portals[e] = p.canvas();
  return portals[e];
}

export { H };
