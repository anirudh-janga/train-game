import { TILE, W, H, T, KINDS, BUILT, isWater } from '../world/world.js';
import { trackTile, trackShadow, pier } from './trackart.js';
import { Planner } from './planner.js';
import { dress, undress } from './scenery.js';
import { carSprite, DIRS } from '../art/trainart.js';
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
    this.planner = new Planner(game);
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

  // Track is laid as a planned route: press where it starts, drag to where
  // it should go, and a ghost railway shows the tidy way between (long
  // straights, few bends, around buildings). Let go to build it.
  start(wx, wy, mode) {
    this.mode = mode;
    this.removed = [];
    this.last = null;
    this.blocked = false;
    this.preview = null;
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (mode === 'erase') { this.track.begin(); this.move(wx, wy); return; }
    if (!this.world.inside(tx, ty)) return;
    const i = ty * W + tx;
    // picking up the end of a route planned before a two-finger pan
    const pd = this.pending;
    this.pending = null;
    if (pd && pd.b >= 0 && Math.abs((pd.b % W) - tx) <= 2 && Math.abs(((pd.b / W) | 0) - ty) <= 2) {
      this.a = pd.a; this.b = -1; this.hint = pd.hint; this.preview = pd.preview;
      return;
    }
    // starting on a house or a station's rails: begin beside it instead
    this.a = -1;
    const start = this.snap(i);
    if (this.game.stations?.onRails(start)) { this.why = 'Those are a station’s rails: start beyond the platform'; this.blocked = true; return; }
    const why = this.planner.blocked(start);
    if (why && !this.track.has(start)) { this.why = why; this.blocked = true; return; }
    this.a = start;
    this.b = -1;
    this.hint = -1;
    this.preview = { path: [start], ok: true };
  }

  move(wx, wy) {
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (this.mode === 'erase') {
      const steps = this.last ? this.line(this.last, { x: tx, y: ty }) : [{ x: tx, y: ty }];
      for (const p of steps) if (this.world.inside(p.x, p.y)) this.track.clear(p.y * W + p.x);
      this.last = { x: tx, y: ty };
      return;
    }
    if (!this.preview || !this.world.inside(tx, ty)) return;
    const b = ty * W + tx;
    if (b === this.b) return;
    this.b = b;
    const ax = this.a % W, ay = (this.a / W) | 0;
    if (this.hint < 0 && b !== this.a) this.hint = Math.abs(tx - ax) >= Math.abs(ty - ay) ? (tx > ax ? 1 : 3) : (ty > ay ? 2 : 0);
    const r = this.planner.plan(this.a, this.snap(b), this.hint);
    if (r.path.length) { this.preview = { path: r.path, ok: true }; this.why = null; }
    else { this.preview = { path: this.preview.ok ? this.preview.path : [this.a], ok: false, end: b }; this.why = r.why; }
  }

  // A finger that ends on a house, a station or the deep sea: aim for the
  // nearest tile beside it that can take track, so letting go still builds.
  snap(b) {
    const P = this.planner, tr = this.track, st = this.game.stations;
    const fine = (i) => (tr.has(i) ? !st?.onRails(i) : !P.blocked(i));
    if (fine(b)) return b;
    const bx = b % W, by = (b / W) | 0;
    const ax = this.a >= 0 ? this.a % W : bx, ay = this.a >= 0 ? (this.a / W) | 0 : by;
    const reach = this.a >= 0 ? Math.hypot(bx - ax, by - ay) : Infinity;
    let best = b, bd = Infinity;
    for (let r = 1; r <= 4; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = bx + dx, y = by + dy;
        if (!this.world.inside(x, y)) continue;
        const i = y * W + x;
        if (i === this.a || !fine(i)) continue;
        // only on the near side, toward where the line comes from
        if (Math.hypot(x - ax, y - ay) > reach) continue;
        // free ground first; joining another line only if nothing else is close
        const d = Math.hypot(dx, dy) + (tr.has(i) ? 3 : 0);
        if (d < bd) { bd = d; best = i; }
      }
      if (bd <= r) break;
    }
    return best;
  }

  // Tiles from a (exclusive) to b (inclusive) in a straight-ish line (erasing).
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
    if (this.mode === 'erase') {
      const rec = this.track.end();
      if (rec && rec.size) { this.history.push({ rec, removed: [] }); this.game.dirty = true; }
      this.game.stations?.validate();
      this.last = null;
      return;
    }
    const pv = this.preview;
    this.preview = null;
    if (this.blocked || !pv) { if (this.blocked) this.game.ui.toast(this.why || 'Can’t build there'); this.blocked = false; return; }
    if (!pv.ok) { this.game.ui.toast(this.why || 'Can’t build there'); return; }
    const path = pv.path;
    if (path.length < 2) return;
    const fresh = new Set(path.filter((i) => !this.track.has(i)));
    this.track.begin();
    for (let k = 0; k < path.length; k++) {
      const i = path[k], x = i % W, y = (i / W) | 0;
      if (!this.isTunnelTile(i)) this.clearObject(x, y);
      if (k > 0) {
        const j = path[k - 1];
        if (this.isTunnelTile(i) !== this.isTunnelTile(j)) this.cutting({ x: j % W, y: (j / W) | 0 }, { x, y });
      }
    }
    this.track.lay(path);
    const rec = this.track.end();
    const added = this.game.decorate ? dress(this.game, path) : [];
    this.startAnim(path, fresh, added);
    if (rec && (rec.size || this.removed.length)) {
      this.history.push({ rec, removed: this.removed, added });
      if (this.history.length > 50) this.history.shift();
      this.game.dirty = true;
    }
    this.game.audio?.click();
    this.game.stations?.validate();
    this.game.onLineBuilt?.(path);
  }

  // A new line is laid before your eyes: survey pegs stake out the route,
  // and a little works train lays the rails behind it as it goes.
  startAnim(path, fresh, added) {
    const dur = Math.min(6, 0.8 + path.length * 0.045);
    (this.anims ||= []).push({ path, fresh, added, t0: this.game.time, dur, pos: new Map(path.map((i, k) => [i, k])) });
  }

  // Tiles of a line still to be laid (not drawn yet).
  hidden(i) {
    if (!this.anims?.length) return false;
    const t = this.game.time;
    for (const a of this.anims) {
      if (!a.fresh.has(i)) continue;
      const k = a.pos.get(i), head = ((t - a.t0) / a.dur) * a.path.length;
      if (k > head) return true;
    }
    return false;
  }

  drawBuild(ctx, view) {
    const now = this.game.time;
    this.anims = this.anims.filter((a) => now - a.t0 < a.dur + 0.6);
    if (!this.anims.length || view.scale < 1 / 4) return;
    ctx.save();
    view.apply();
    for (const a of this.anims) {
      const n = a.path.length, head = ((now - a.t0) / a.dur) * n;
      // survey pegs on the stretch still to come
      for (let k = Math.max(0, Math.ceil(head)); k < n; k += 2) {
        const i = a.path[k];
        if (!a.fresh.has(i)) continue;
        const x = (i % W) * TILE + 7, y = ((i / W) | 0) * TILE + 4;
        ctx.fillStyle = C.wood1; ctx.fillRect(x, y, 2, 8);
        ctx.fillStyle = C.r2; ctx.fillRect(x + 2, y, 3, 2);
      }
      // dust where the rails go down, and the works train at the head
      if (head < n) {
        const k = Math.max(1, Math.min(n - 1, Math.floor(head)));
        const i = a.path[k], j = a.path[k - 1];
        const x = (i % W) * TILE + 8, y = ((i / W) | 0) * TILE + 8;
        const ang = Math.atan2(((i / W) | 0) - ((j / W) | 0), (i % W) - (j % W));
        let d = Math.round((ang / (Math.PI * 2)) * DIRS);
        d = ((d % DIRS) + DIRS) % DIRS;
        const wagon = carSprite('wagon', 'yellow', d, 'logs'), eng = carSprite('tank', 'yellow', d, '');
        const bx = x - Math.cos(ang) * 18, by = y - Math.sin(ang) * 18;
        ctx.drawImage(wagon.canvas, Math.round(bx - wagon.ox), Math.round(by - wagon.oy));
        ctx.drawImage(eng.canvas, Math.round(x - eng.ox), Math.round(y - eng.oy));
        ctx.fillStyle = '#e8dcc0';
        for (let q = 0; q < 4; q++) {
          const p = (now * 2 + q / 4) % 1;
          ctx.globalAlpha = 0.7 * (1 - p);
          ctx.fillRect(Math.round(bx - Math.cos(ang) * (6 + p * 10) + (q - 2) * 3), Math.round(by + 4 - p * 6), 3, 3);
        }
        ctx.globalAlpha = 1;
      }
      // scenery twinkles as the train passes it
      for (const i of a.added) {
        const x = i % W, y = (i / W) | 0;
        let best = 0, bd = 1e9;
        for (const [j, k] of a.pos) { const dd = Math.abs((j % W) - x) + Math.abs(((j / W) | 0) - y); if (dd < bd) { bd = dd; best = k; } if (bd <= 1) break; }
        const age = head - best;
        if (age < 0 || age > 4) continue;
        ctx.globalAlpha = 1 - age / 4;
        ctx.fillStyle = '#fff8d0';
        const r = 1 + age * 2;
        ctx.fillRect(x * TILE + 8 - r, y * TILE + 4, 1, 1); ctx.fillRect(x * TILE + 8 + r, y * TILE + 4, 1, 1);
        ctx.fillRect(x * TILE + 8, y * TILE + 4 - r, 1, 1); ctx.fillRect(x * TILE + 8, y * TILE + 4 + r, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Lay an extra route the game planned itself (a second track). With merge,
  // it joins the last Undo step, so Undo takes the whole line away at once.
  layExtra(path, merge) {
    const keep = this.removed;
    this.removed = [];
    this.track.begin();
    for (let k = 0; k < path.length; k++) {
      const i = path[k], x = i % W, y = (i / W) | 0;
      if (!this.isTunnelTile(i)) this.clearObject(x, y);
      if (k > 0 && this.isTunnelTile(i) !== this.isTunnelTile(path[k - 1])) this.cutting({ x: path[k - 1] % W, y: (path[k - 1] / W) | 0 }, { x, y });
    }
    const fresh = new Set(path.filter((i) => !this.track.has(i)));
    this.track.lay(path);
    const rec = this.track.end();
    const added = this.game.decorate ? dress(this.game, path) : [];
    const h = this.history[this.history.length - 1];
    if (merge && h) {
      for (const [k, v] of rec) if (!h.rec.has(k)) h.rec.set(k, v);
      h.removed.push(...this.removed);
      h.added = (h.added || []).concat(added);
    }
    this.removed = keep;
    this.startAnim(path, fresh, added);
    this.game.landmarks?.scan();
    this.game.stations?.validate();
  }

  isTunnelTile(i) { return this.world.tiles[i] === T.STONE; }

  // A second finger came down: keep the planned route on screen while the
  // map moves; dragging from its end marker carries on planning it.
  cancel() {
    if (this.mode === 'erase') { this.finish(); return; }
    if (this.preview && this.preview.path.length > 1) this.pending = { a: this.a, b: this.b, hint: this.hint, preview: this.preview };
    this.preview = null;
    this.blocked = false;
  }

  dropPending() { this.pending = null; }

  // The ghost of the railway being planned, drawn over the world.
  drawPreview(ctx, view) {
    if (this.anims?.length) this.drawBuild(ctx, view);
    const pv = this.preview || (this.game.tool === 'track' ? this.pending?.preview : null);
    if (!pv || view.scale < 1 / 4) return;
    const tr = this.track, path = pv.path;
    const t = this.game.time;
    ctx.save();
    view.apply();
    ctx.imageSmoothingEnabled = false;
    for (let k = 0; k < path.length; k++) {
      const i = path[k], x = i % W, y = (i / W) | 0;
      const dirTo = (j) => { const dx = (j % W) - x, dy = ((j / W) | 0) - y; return dy < 0 ? 0 : dx > 0 ? 1 : dy > 0 ? 2 : 3; };
      let bits = 0;
      if (k > 0) bits |= 1 << dirTo(path[k - 1]);
      if (k < path.length - 1) bits |= 1 << dirTo(path[k + 1]);
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = pv.ok ? '#fff6d8' : '#ff8a70';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.globalAlpha = 0.85;
      // rails of the new line, as tiles would look once built
      const e = []; for (let d = 0; d < 4; d++) if (bits & (1 << d)) e.push(d);
      let pairs = 0, stubs = 0;
      if (e.length === 2) pairs = 1 << [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].findIndex(([p, q]) => p === e[0] && q === e[1]);
      else if (e.length === 1) stubs = 1 << e[0];
      ctx.drawImage(trackTile(pairs | (tr.has(i) ? tr.pairs[i] : 0), stubs, isWater(this.world.tiles[i]), this.game.season), x * TILE, y * TILE);
    }
    // ends: a bobbing marker at each end of the route
    for (const i of [path[0], path[path.length - 1]]) {
      const x = i % W, y = (i / W) | 0, bob = Math.round(Math.sin(t * 5) * 1.5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#2a1d1b';
      ctx.fillRect(x * TILE + 5, y * TILE - 9 + bob, 6, 6);
      ctx.fillStyle = pv.ok ? '#f7d04a' : '#d24a35';
      ctx.fillRect(x * TILE + 6, y * TILE - 8 + bob, 4, 4);
    }
    if (!pv.ok && pv.end >= 0) {
      const x = pv.end % W, y = (pv.end / W) | 0;
      ctx.globalAlpha = 0.9; ctx.strokeStyle = '#d24a35'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x * TILE + 3, y * TILE + 3); ctx.lineTo(x * TILE + 13, y * TILE + 13); ctx.moveTo(x * TILE + 13, y * TILE + 3); ctx.lineTo(x * TILE + 3, y * TILE + 13); ctx.stroke();
    }
    ctx.restore();
  }

  // A tunnel mouth: clear a little cutting so the portal can be seen.
  cutting(a, b) {
    for (const m of [a, b]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.clearObject(m.x + dx, m.y + dy);
  }

  clearObject(x, y) {
    if (!this.world.inside(x, y)) return;
    const k = KINDS[this.world.objKind[y * W + x]];
    if ((k && BUILT.has(k)) || this.game.stations?.at[y * W + x]) return; // never demolish buildings
    const dec = this.game.decorate?.decor.get(y * W + x);
    const o = this.world.removeAt(x, y);
    if (o && dec) o.decor = dec;
    if (o) { this.removed.push(o); this.game.cleared.add(y * W + x); }
  }

  undo() {
    const h = this.history.pop();
    if (!h) return false;
    if (h.added) undress(this.game, h.added);
    this.anims = [];
    this.track.undo(h.rec);
    for (const o of h.removed) {
      this.world.place(o.kind, o.x, o.y, o.variant);
      this.game.cleared.delete(o.y * W + o.x);
      if (o.decor) this.game.decorate.decor.set(o.y * W + o.x, o.decor);
    }
    this.game.stations?.validate();
    this.game.dirty = true;
    return true;
  }

  // Rails under trains and trees, over the ground.
  draw(ctx, vis, season) {
    const tr = this.track;
    if (!tr.tiles.size) return;
    // shadows first, then piers, then the rails over them
    for (let y = vis.y0; y <= vis.y1; y++) {
      for (let x = vis.x0; x <= vis.x1; x++) {
        const i = y * W + x;
        if ((!tr.pairs[i] && !tr.stubs[i]) || tr.isTunnel(i) || this.hidden(i)) continue;
        const bridge = tr.isBridge(i);
        const via = this.game.landmarks?.viaduct.has(i);
        if (via) { ctx.drawImage(pier(), x * TILE, y * TILE + 6); continue; }
        ctx.drawImage(trackShadow(tr.pairs[i], tr.stubs[i], bridge), x * TILE + (bridge ? 2 : 0), y * TILE + (bridge ? 5 : 2));
        if (bridge && (x + y) % 2 === 0) ctx.drawImage(pier(), x * TILE, y * TILE + 6);
      }
    }
    for (let y = vis.y0; y <= vis.y1; y++) {
      for (let x = vis.x0; x <= vis.x1; x++) {
        const i = y * W + x;
        if (!tr.pairs[i] && !tr.stubs[i]) continue;
        if (this.hidden(i)) continue;
        if (tr.isTunnel(i)) { this.drawTunnel(ctx, x, y, i); continue; }
        const bridge = tr.isBridge(i);
        ctx.drawImage(trackTile(tr.pairs[i], tr.stubs[i], bridge, season), x * TILE, y * TILE);
        if (bridge) { if (this.game.landmarks?.viaduct.has(i)) this.parapet(ctx, x, y, tr.pairs[i]); else this.truss(ctx, x, y, tr.pairs[i]); }
      }
    }
  }

  // A stone viaduct's parapets: light dressed stone with coping.
  parapet(ctx, x, y, pairs) {
    const X = x * TILE, Y = y * TILE;
    ctx.fillStyle = C.st3;
    if (pairs === 16) { ctx.fillRect(X, Y, TILE, 2); ctx.fillRect(X, Y + 14, TILE, 2); ctx.fillStyle = C.st1; for (let k = 0; k < TILE; k += 4) { ctx.fillRect(X + k, Y + 1, 1, 1); ctx.fillRect(X + k + 2, Y + 15, 1, 1); } }
    else if (pairs === 2) { ctx.fillRect(X, Y, 2, TILE); ctx.fillRect(X + 14, Y, 2, TILE); ctx.fillStyle = C.st1; for (let k = 0; k < TILE; k += 4) { ctx.fillRect(X + 1, Y + k, 1, 1); ctx.fillRect(X + 15, Y + k + 2, 1, 1); } }
  }

  // A red iron lattice along a bridge's sides, the far one rising above the deck.
  truss(ctx, x, y, pairs) {
    const ew = pairs === 16, ns = pairs === 2;
    if (!ew && !ns) return;
    const X = x * TILE, Y = y * TILE;
    ctx.fillStyle = '#8a2a24';
    if (ew) {
      for (const [top, h] of [[Y - 3, 5], [Y + 14, 3]]) {
        ctx.fillRect(X, top, TILE, 1);
        ctx.fillRect(X, top + h - 1, TILE, 1);
        for (let k = 0; k < TILE; k++) { const t = (k % 8) / 7, yy = Math.round(top + (k % 16 < 8 ? t : 1 - t) * (h - 1)); ctx.fillRect(X + k, yy, 1, 1); }
      }
      ctx.fillStyle = '#c8473a';
      ctx.fillRect(X, Y - 3, TILE, 1);
    } else {
      for (const left of [X + 1, X + 13]) {
        ctx.fillRect(left, Y, 1, TILE); ctx.fillRect(left + 1, Y, 1, TILE);
        for (let k = 0; k < TILE; k += 4) ctx.fillRect(left - 1, Y + k, 4, 1);
      }
      ctx.fillStyle = '#c8473a';
      ctx.fillRect(X + 1, Y, 1, TILE); ctx.fillRect(X + 13, Y, 1, TILE);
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
