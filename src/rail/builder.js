import { TILE, W, H, T, KINDS, BUILT } from '../world/world.js';
import { trackTile } from './trackart.js';
import { opp } from './track.js';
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
    if (w.tiles[i] === T.DEEP || (w.ocean[i] && w.depth[i] > 3)) { this.why = 'Too deep to bridge here: the sea floor drops away. Try a narrower strait'; return false; }
    const k = KINDS[w.objKind[i]];
    if (k && BUILT.has(k)) { this.why = 'Buildings are in the way: go round them, or along a street'; return false; }
    if (this.game.stations?.at[i]) { this.why = 'A station is in the way'; return false; }
    if (this.game.stations?.onRails(i)) { this.why = 'Those are a station’s rails: build around it, or remove the station first'; return false; }
    return true;
  }

  start(wx, wy, mode) {
    this.mode = mode;
    this.track.begin();
    this.removed = [];
    this.last = null;
    this.entry = -1; // edge the stroke entered the current tile by
    this.dir = -1;
    this.blocked = false;
    this.move(wx, wy);
  }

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
    for (const p of this.line(this.last, { x: tx, y: ty })) {
      if (!this.canBuild(p.x, p.y)) { this.blocked = true; break; }
      const d = p.y < this.last.y ? 0 : p.x > this.last.x ? 1 : p.y > this.last.y ? 2 : 3;
      const li = this.last.y * W + this.last.x, pi = p.y * W + p.x;
      // trees and rocks make way; inside a mountain the track runs in a tunnel
      if (!this.track.isTunnel(li)) this.clearObject(this.last.x, this.last.y);
      if (!this.track.isTunnel(pi)) this.clearObject(p.x, p.y);
      // the tile we leave joins only this stroke's way in and way out, so
      // crossing an existing line makes a crossing, not a tangle of turns
      if (this.entry >= 0) this.track.join(li, this.entry, d);
      else this.track.attach(li, d);
      this.track.sync(li);
      this.track.changed(li);
      if (this.track.isTunnel(li) !== this.track.isTunnel(pi)) this.cutting(this.last, p);
      this.entry = opp(d);
      this.last = p;
    }
  }

  // A tunnel mouth: clear a little cutting so the portal can be seen.
  cutting(a, b) {
    for (const m of [a, b]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.clearObject(m.x + dx, m.y + dy);
  }

  clearObject(x, y) {
    if (!this.world.inside(x, y)) return;
    const k = KINDS[this.world.objKind[y * W + x]];
    if ((k && BUILT.has(k)) || this.game.stations?.at[y * W + x]) return; // never demolish buildings
    const o = this.world.removeAt(x, y);
    if (o) { this.removed.push(o); this.game.cleared.add(y * W + x); }
  }

  // Tiles from a (exclusive) to b (inclusive). The stroke keeps its heading
  // until it drifts 3 tiles off line, so loose finger strokes make long
  // straights with a few bends instead of a zigzag.
  line(a, b) {
    const out = [];
    let x = a.x, y = a.y;
    while (x !== b.x || y !== b.y) {
      const dx = b.x - x, dy = b.y - y;
      let horiz;
      if (this.dir === 1 || this.dir === 3) horiz = dx !== 0 && Math.sign(dx) === (this.dir === 1 ? 1 : -1) && Math.abs(dy) < 3;
      else if (this.dir === 0 || this.dir === 2) horiz = !(dy !== 0 && Math.sign(dy) === (this.dir === 2 ? 1 : -1) && Math.abs(dx) < 3);
      else horiz = Math.abs(dx) >= Math.abs(dy);
      if (horiz && dx === 0) horiz = false;
      if (!horiz && dy === 0) horiz = true;
      if (horiz) { x += Math.sign(dx); this.dir = dx > 0 ? 1 : 3; } else { y += Math.sign(dy); this.dir = dy > 0 ? 2 : 0; }
      out.push({ x, y });
    }
    return out;
  }

  finish() {
    // the stroke's last tile gets its way in
    if (this.mode === 'track' && this.last && this.entry >= 0) {
      const li = this.last.y * W + this.last.x;
      this.track.attach(li, this.entry);
      this.track.sync(li);
      this.track.changed(li);
    }
    this.entry = -1;
    this.dir = -1;
    const rec = this.track.end();
    if (rec && (rec.size || this.removed.length)) {
      this.history.push({ rec, removed: this.removed });
      if (this.history.length > 50) this.history.shift();
      this.game.dirty = true;
    }
    if (this.blocked) this.game.ui.toast(this.why || 'Can’t build there');
    this.game.stations?.validate();
    this.blocked = false;
    this.last = null;
  }

  undo() {
    const h = this.history.pop();
    if (!h) return false;
    this.track.undo(h.rec);
    for (const o of h.removed) { this.world.place(o.kind, o.x, o.y, o.variant); this.game.cleared.delete(o.y * W + o.x); }
    this.game.stations?.validate();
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
