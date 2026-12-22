import { World, TILE, W, H, T } from './world/world.js';
import { Ground } from './world/ground.js';
import { WorldRenderer } from './world/render.js';
import { View } from './engine/view.js';
import { Input } from './engine/input.js';
import { UI } from './ui/ui.js';
import { realSeason, isSouthern } from './art/palette.js';
import { load, save } from './save.js';
import { Track } from './rail/track.js';
import { Builder } from './rail/builder.js';
import { Stations } from './rail/stations.js';
import { Trains } from './rail/trains.js';
import { Decorate } from './world/decorate.js';
import { DECOR_NAME } from './art/decor.js';
import { trainDesigner, trainCard } from './ui/designer.js';
import { stationCard } from './ui/stationcard.js';
import { drawLabels } from './ui/labels.js';
import { Life } from './world/life.js';
import { Audio } from './audio.js';
import { settings } from './settings.js';
import { settingsPanel } from './ui/settingspanel.js';
import { Requests } from './fun/requests.js';
import { Festivals } from './fun/festivals.js';
import { Cargo } from './fun/cargo.js';
import { Gazette } from './fun/gazette.js';
import { Manager } from './rail/auto.js';
import { Growth } from './fun/growth.js';
import { Relax } from './fun/relax.js';
import { Landmarks } from './fun/landmarks.js';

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
    this.save = load();
    this.coins = this.save?.coins ?? 100;
    this.time = 0;
    this.tool = 'hand';
  }

  async init(progress) {
    this.world = await new World().build(progress);
    this.ground = new Ground(this.world);
    this.cal = calendar();
    this.season = this.cal.season;
    this.ground.setSeason(this.season);
    this.renderer = new WorldRenderer(this.world, this.ground);
    // trees cleared for track stay cleared (the world itself regenerates)
    this.cleared = new Set(this.save?.cleared || []);
    this.decorate = new Decorate(this);
    this.decorate.loadPaint(this.save?.mine); // before track and stations: they stand on it
    this.track = new Track(this.world);
    if (this.save?.track) this.track.load(this.save.track);
    this.builder = new Builder(this);
    this.stations = new Stations(this);
    this.stations.load(this.save?.stations); // before clearing, so closing one can restore its plot
    for (const i of this.cleared) if (i >= 0 && i < W * H) this.world.objKind[i] = 0;
    this.decorate.loadDecor(this.save?.mine);
    this.cargo = new Cargo(this);
    this.gazette = new Gazette(this);
    this.manager = new Manager(this);
    this.growth = new Growth(this);
    this.relax = new Relax(this);
    this.landmarks = new Landmarks(this);
    this.renderer.underlays = [(ctx, vis) => { this.builder.draw(ctx, vis, this.season); this.stations.drawFlat(ctx, vis, this.season); }];
    this.trains = new Trains(this);
    this.owned = new Set(['tank', ...(this.save?.owned || [])]);
    this.trains.load(this.save?.trains);
    this.lostTrains = this.trains.lost;
    this.life = new Life(this);
    this.audio = new Audio(this);
    this.trains.whistle = (t) => this.audio.whistle(t);
    this.requests = new Requests(this);
    this.festivals = new Festivals(this);
    this.onArrive = (t, st) => { this.cargo.onArrive(t, st); this.growth.onCall(st); };
    this.onEarn = (c, t, st, from) => { this.audio.coins(t); this.requests.onArrive(t, st, from); };
    settings.on((k) => {
      if (k === 'season') this._calT = 0;
      if (k === 'weather') this.life._wT = 0;
    });
    this.renderer.extra = [
      { collect: (list, vis) => this.stations.collect(list, vis, this.season) },
      { collect: (list, vis) => this.trains.collect(list, vis, this.season) },
      { collect: (list) => this.life.collect(list) },
      { collect: (list, vis) => this.festivals.collect(list, vis, this.season) },
      { collect: (list, vis) => this.cargo.collect(list, vis, this.season) },
    ];
    this.renderer.mapLayers = [(ctx) => { this.builder.drawMap(ctx); this.stations.drawMap(ctx); this.trains.drawMap(ctx); this.cargo.drawMap(ctx, this.view); }];
    this.world.on((ev) => {
      if (ev.type === 'object') this.renderer.overviewDirty = true;
    });
    this.view = new View(this.canvas);
    if (this.save?.camera) Object.assign(this.view, this.save.camera);
    else this.startCamera();
    this.view.clamp();

    this.ui = new UI(this.uiRoot, this);
    this.ui.setTools([
      { id: 'hand', icon: 'hand', label: 'Look' },
      { id: 'track', icon: 'track', label: 'Build' },
      { id: 'undo', icon: 'undo', label: 'Undo', action: true },
    ]);
    this.setTool('hand');
    const fest = this.festivals.cur;
    if (fest) {
      this.ui.title.querySelector('small').textContent = `a pixel valley · ${fest.name}`;
      setTimeout(() => this.ui.toast(`${fest.name}! ${fest.blurb}`, 4500), 2500);
    }
        if (this.lostTrains?.length) setTimeout(() => this.ui.toast(`${this.lostTrains.join(', ')} couldn’t find room on the line and went back to the shed`, 4000), 1500);

    this.input = new Input(this.canvas, this.view, {
      wantsDrag: () => (this.tool === 'track' || this.tool === 'erase' || (this.tool === 'decor' && !!this.decorate.item)) && this.view.scale >= 1,
      onTap: (x, y) => this.onTap(x, y),
      onAnyTouch: () => { if (this.relax.on) this.relax.toggle(false); if (this.follow) { this.follow = null; } },
      onDragStart: (x, y) => (this.tool === 'decor' ? this.decorate.start(x, y) : this.builder.start(x, y, this.tool)),
      onDragMove: (x, y) => (this.tool === 'decor' ? this.decorate.move(x, y) : this.builder.move(x, y)),
      onDragEnd: () => (this.tool === 'decor' ? this.decorate.finish() : this.builder.finish()),
      onDragCancel: () => (this.tool === 'decor' ? this.decorate.finish() : this.builder.cancel()),
    });

    setInterval(() => this.persist(), 10000);
    addEventListener('pagehide', () => this.persist());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.persist(); });
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // Open on the open meadow nearest the middle of the continent.
  startCamera() {
    const w = this.world;
    let best = { x: W / 2, y: H / 2 };
    for (let r = 0; r < W / 2; r += 2) {
      const hit = [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]].find(([dx, dy]) => w.get(W / 2 + dx, H / 2 + dy) <= 1 && !w.objectAt(W / 2 + dx, H / 2 + dy));
      if (hit) { best = { x: W / 2 + hit[0], y: H / 2 + hit[1] }; break; }
    }
    this.view.cx = best.x * TILE;
    this.view.cy = best.y * TILE;
  }

  // Golden spike: a line drawn into a town gets a station there, and once a
  // line joins two stations a train sets off along it, with a headline.
  onLineBuilt(path) {
    const st = this.stations, made = [];
    for (const end of [path, [...path].reverse()]) {
      const e = end[0], ex = e % W, ey = (e / W) | 0;
      const town = st.nearestTown(ex, ey);
      const nearTown = town && Math.hypot(town.x - ex, town.y - ey) <= town.R + 8;
      const nearMill = this.cargo.list.some((q) => Math.hypot(q.x - ex, q.y + 1 - ey) < 7);
      if (!nearTown && !nearMill) continue;
      if (st.list.some((s) => Math.hypot(s.x - ex, s.y - ey) < 12)) continue;
      for (let k = 1; k < Math.min(30, Math.floor(end.length / 2)); k++) {
        const i = end[k], plan = st.plan(i % W, (i / W) | 0);
        if (plan.why) continue;
        made.push(st.add(plan, true));
        break;
      }
    }
    // the stations this line reaches at its ends (new ones and any already there)
    const ends = [];
    for (const end of [path, [...path].reverse()]) {
      const e = end[0], ex = e % W, ey = (e / W) | 0;
      const s = st.list.filter((q) => Math.hypot(q.x - ex, q.y - ey) < 16).sort((a, b) => Math.hypot(a.x - ex, a.y - ey) - Math.hypot(b.x - ex, b.y - ey))[0];
      if (s) ends.push(s);
    }
    const mids = this.manager.onLine(path, ends);
    this.landmarks.scan();
    const named = [...made, ...mids].map((s) => s.name);
    if (ends.length === 2 && ends[0] !== ends[1]) {
      const onLine = this.trains.list.some((t) => t.trail.some((sg) => path.includes(sg.i)));
      if (!onLine) {
        const mid = path[Math.floor(path.length / 2)];
        const engine = this.manager.bestEngine();
        const t = this.trains.place(mid, { engine, paint: ['green', 'red', 'blue', 'maroon'][this.trains.list.length % 4], cars: ['coach', 'wagon', 'wagon'] });
        if (t && !t.why) { this.owned.add(engine); this.ui.headline('Golden spike!', `${ends[0].name} and ${ends[1].name} are joined by rail${mids.length ? `, calling at ${mids.map((s) => s.name).join(', ')}` : ''}. ${t.name} makes the first run.`); }
      } else this.ui.headline('A new line opens', `${ends[0].name} and ${ends[1].name} are joined by rail.`);
    } else if (named.length) {
      this.ui.toast(`${named.join(' and ')} station opened · draw on to another town and trains will start running`, 3500);
    }
    this.persist();
  }

  // Take up every railway: trains, stations and track. Decorations stay.
  clearAllTrack() {
    for (const t of [...this.trains.list]) this.trains.remove(t);
    for (const st of [...this.stations.list]) this.stations.remove(st);
    const tiles = [...this.track.tiles];
    this.track.begin();
    for (const i of tiles) this.track.clear(i);
    this.track.end();
    this.builder.history = [];
    this.builder.dropPending();
    this.dirty = true;
    this.persist();
    return tiles.length;
    this.landmarks.scan(true);
  }

  openBoard() {
    this.audio?.click();
    this.ui.showPanel(this.requests.board());
  }

  openSettings() {
    this.audio?.click();
    this.ui.showPanel(settingsPanel(this));
  }

  setTool(id) {
    this.audio?.click();
    this.builder?.dropPending();
    if (id === 'undo') {
      if (!this.builder.undo()) this.ui.toast('Nothing to undo');
      else this.landmarks.scan(true);
      return;
    }
    if (this.tool === 'decor' && id !== 'decor') { this.decorate.item = null; this.ui.showPanel(null); }
    if (id === 'decor') this.ui.showPanel(this.decorate.shop());
    if ((id === 'track' || id === 'erase' || id === 'station' || id === 'train' || id === 'decor') && this.view.scale < 1) {
      // building happens up close: zoom in where the player is looking
      this.view.zoomTo = { s: 2, sx: innerWidth / 2, sy: innerHeight / 2 };
    }
    if (id === 'station' && this.tool !== 'station') this.ui.toast('Tap a straight stretch of track to build a station');
    if (id === 'train' && this.tool !== 'train') this.ui.toast('Tap the track where your new train should start');
    if (id === 'track' && this.tool !== 'track' && !this._trackHint) {
      this._trackHint = true;
      this.ui.toast('Drag from one town to another · stations, trains and scenery follow by themselves');
    }
    this.tool = id;
    this.ui.setActive(id);
  }

  onTap(wx, wy) {
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (this.view.scale >= 1 && (this.tool === 'hand' || this.tool === 'erase')) {
      const t = this.trains.trainAt(wx, wy);
      if (t) {
        if (this.tool === 'erase') { this.trains.remove(t); this.ui.toast(`${t.name} retired to the shed`); return; }
        this.ui.showPanel(trainCard(this, t));
        return;
      }
    }
    if (this.view.scale >= 1 && this.tool === 'hand' && this.world.inside(tx, ty)) {
      const st = this.stations.stationAt(ty * W + tx);
      if (st) { this.ui.showPanel(stationCard(this, st)); return; }
    }
    if (this.tool === 'train' && this.view.scale >= 1) {
      const i = ty * W + tx;
      if (!this.world.inside(tx, ty) || !this.track.pairs[i]) { this.ui.toast('Tap on a railway line to put a train on it'); return; }
      const last = this.lastSpec || { engine: 'tank', paint: 'green', cars: ['coach', 'coach', 'guard'] };
      this.ui.showPanel(trainDesigner({
        spec: { ...last, name: '' }, title: 'New train', cargo: this.trains.cargoFor(i), owned: this.owned, unlocked: (id) => this.requests.unlocked(id), arrives: (e) => this.gazette.arrives(e),
        coins: () => this.coins, toast: (m) => this.ui.toast(m, 3000),
        onCancel: () => this.ui.showPanel(null),
        onDone: (spec, cost) => {
                    const t = this.trains.place(i, spec);
          if (t.why) { this.ui.toast(t.why, 3000); return; }
          if (cost) { this.coins = Math.max(0, this.coins - cost); this.owned.add(spec.engine); this.ui.setCoins(this.coins); }
          this.lastSpec = { engine: spec.engine, paint: spec.paint, cars: spec.cars };
          this.ui.showPanel(null);
          this.setTool('hand');
          const st = this.stations.list.find((s) => s.id === t.target);
          this.ui.toast(`${t.name} is on the line${st ? ` · first stop ${st.name}` : this.stations.list.length ? '' : ' · build stations so it has somewhere to go'}`, 3500);
          this.persist();
        },
      }));
      return;
    }
    if (this.tool === 'decor' && this.view.scale >= 1) {
      if (!this.decorate.item) { this.ui.toast('Pick something from the store first'); return; }
      this.decorate.placeAt(tx, ty, false);
      return;
    }
    if (this.tool === 'station' && this.view.scale >= 1) {
      const plan = this.stations.plan(tx, ty);
      if (plan.why) { this.ui.toast(plan.why); return; }
      const st = this.stations.add(plan);
      const town = plan.town;
      this.ui.toast(`${st.name} station opened${town ? ` · serving ${town.name}, ${town.kind} of ${town.pop.toLocaleString()}` : ''}`);
      return;
    }
    if (this.tool === 'erase' && this.view.scale >= 1) {
      if (!this.world.inside(tx, ty)) return;
      const st = this.stations.stationAt(ty * W + tx);
      if (st && st.sideTiles.includes(ty * W + tx)) { this.stations.remove(st); this.ui.toast(`${st.name} station closed`); return; }
      if (!this.track.has(ty * W + tx)) {
        const msg = this.decorate.removeAt(tx, ty);
        if (msg) { this.ui.toast(msg); this.persist(); }
        return;
      }
      this.builder.mode = 'erase';
      this.track.begin();
      this.track.clear(ty * W + tx);
      this.builder.removed = [];
      this.builder.finish();
      return;
    }
    if (this.view.scale < 1) {
      // tap the map to fly there
      this.view.glide = { x: wx, y: wy };
      this.view.zoomTo = { s: 2, sx: innerWidth / 2, sy: innerHeight / 2 };
      return;
    }
    this.ui.toast(this.describe(tx, ty));
  }

  // A little field guide: what is here, how high or deep it is.
  describe(tx, ty) {
    const w = this.world;
    if (!w.inside(tx, ty)) return 'Open sea';
    const i = ty * W + tx, t = w.tiles[i], m = w.metres(tx, ty);
    const o = w.objectAt(tx, ty);
    const NAMES = { ...DECOR_NAME, cottage: 'Cottage', townhouse: 'Townhouse', shop: 'Shop', church: 'Church', hall: 'Town hall', barn: 'Barn', stall: 'Market stall', well: 'Village well', lamp: 'Street lamp', fence: 'Field fence', haystack: 'Haystack', oak: 'Oak tree', pine: 'Scots pine', maple: 'Maple', birch: 'Silver birch', cherry: 'Wild cherry', apple: 'Apple tree', bush: 'Hazel bush', rock: 'Rock', boulder: 'Glacial boulder', driftwood: 'Driftwood', shell: 'Seashell', stump: 'Old stump' };
    const st = this.stations.stationAt(i);
    if (st) {
      const town = w.towns[st.townId];
      return `${st.name} station${town ? ` · serves ${town.name}, ${town.kind} of ${town.pop.toLocaleString()}` : ' · a quiet country halt'}`;
    }
    if (this.track.has(i)) {
      const near = w.towns.find((tw) => Math.hypot(tw.x - tx, tw.y - ty) <= tw.R + 2);
      const where = (near ? near.name + ' · ' : '') + (this.track.isTunnel(i) ? `Railway tunnel · under a ${m.toLocaleString()} m mountainside` : this.track.isBridge(i) ? `Railway bridge · water ${-m} m deep` : `Railway · ${m} m above sea level`);
      return where;
    }
    for (const tw of w.towns) if (Math.hypot(tw.x - tx, tw.y - ty) <= tw.R) {
      const what = o ? NAMES[o.kind] : t === T.DIRT ? 'Street' : null;
      return `${what ? what + ' · ' : ''}${tw.name} · ${tw.kind} of ${tw.pop.toLocaleString()} · ${m} m`;
    }
    if (t === T.DEEP || (t === T.WATER && w.ocean[i])) return `Sea · ${-m} m deep`;
    if (t === T.WATER) return `${w.depth[i] <= 2 ? 'River or lake shallows' : 'Lake'} · ${-m} m deep`;
    const land = { [T.SAND]: 'Beach', [T.STONE]: m > 2400 ? 'Snowy summit' : 'Mountainside', [T.FOREST]: 'Woodland', [T.MEADOW]: 'Wildflower meadow', [T.GRASS]: 'Grassland', [T.DIRT]: 'Country road', [T.FIELD]: 'Farmland' }[t] || 'Land';
    return `${o ? NAMES[o.kind] + ' · ' : ''}${land} · ${m.toLocaleString()} m`;
  }

  // Repaint a running train or change its cars (the engine can change too).
  editTrain(t) {
    this.ui.showPanel(trainDesigner({
      spec: { name: t.name, engine: t.engine, paint: t.paint, cars: t.carTypes }, title: 'Repaint & cars', editing: true,
      cargo: t.cargo, owned: this.owned, unlocked: (id) => this.requests.unlocked(id), arrives: (e) => this.gazette.arrives(e), coins: () => this.coins, toast: (m) => this.ui.toast(m, 3000),
      onCancel: () => this.ui.showPanel(trainCard(this, t)),
      onDone: (spec, cost) => {
                // re-place the new consist where the old engine stands
        const head = t.trail[t.trail.length - 1];
        const idx = this.trains.list.indexOf(t);
        this.trains.remove(t);
        const n = this.trains.place(head.i, { ...spec, name: spec.name || t.name, cargo: t.cargo });
        if (n.why) {
          this.trains.list.splice(idx, 0, t); // put the old one back
          this.ui.toast(n.why, 3000);
          return;
        }
        n.earned = t.earned;
        if (cost) { this.coins = Math.max(0, this.coins - cost); this.owned.add(spec.engine); this.ui.setCoins(this.coins); }
        this.ui.showPanel(trainCard(this, n));
        this.persist();
      },
    }));
  }

  persist() {
    save({ coins: this.coins, camera: { cx: this.view.cx, cy: this.view.cy, scale: this.view.scale }, track: this.track.serialize(), cleared: [...this.cleared], stations: this.stations.serialize(), trains: this.trains.serialize(), owned: [...this.owned], mine: this.decorate.serialize(), fun: this.requests.serialize(), cargo: this.cargo.serialize(), gazette: this.gazette.serialize(), auto: this.manager.serialize(), growth: this.growth.serialize(), landmarks: this.landmarks.serialize() });
  }

  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    // follow the real calendar (and switch season at midnight if it turns)
    if ((this._calT = (this._calT || 0) - dt) <= 0) {
      this._calT = 10;
      this.cal = calendar();
      this.festivals?.check();
      if (this.cal.season !== this.season) {
        this.season = this.cal.season;
        this.ground.setSeason(this.season);
      }
      // the clock shows the valley's hour (it may be set to always-day or night)
      const hr = this.life ? this.life.hour() : this.cal.hh + this.cal.mm / 60;
      this.ui.setClock(this.cal.season, this.cal.day, Math.floor(hr) % 24, hr === this.cal.hh + this.cal.mm / 60 ? this.cal.mm : Math.round((hr % 1) * 60), this.gazette.year);
      this.ui.setCoins(this.coins);
    }
    const v = this.view;
    this.trains.update(dt);
    this.life.update(dt, v);
    this.requests.update(dt);
    this.gazette.update(dt);
    this.manager.update(dt);
    this.growth.update(dt);
    this.cargo.update(dt);
    this.relax.update(dt);
    if (this.follow) {
      if (!this.trains.list.includes(this.follow)) this.follow = null;
      else {
        const P = this.trains.along(this.follow, 30, {});
        const k = 1 - Math.exp(-dt * (this.relax.on ? 1.2 : 3));
        v.cx += (P.x - v.cx) * k;
        v.cy += (P.y - v.cy) * k;
        v.clamp();
      }
    }
    v.step(dt);
    this.ground.work(this.ready ? 6 : 40);
    const ctx = v.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1f4f7a';
    ctx.fillRect(0, 0, v.w, v.h);
    v.apply();
    ctx.imageSmoothingEnabled = false;
    this.renderer.draw(v, this.time, this.season);
    this.life.drawWorld(ctx, v);
    drawLabels(this, ctx);
    this.builder.drawPreview(ctx, v);
    this.trains.drawOverlay(ctx, v);
    this.life.drawScreen(ctx, v);
    requestAnimationFrame((t) => this.frame(t));
  }
}
