import { W } from '../world/world.js';
import { carDef } from '../art/trainart.js';

// The Valley Gazette and the march of years. As the railway grows the years
// roll on from 1850, each era bringing a new locomotive, and the newspaper
// celebrates every milestone.

export const ERAS = [
  { year: 1850, engine: 'tank', name: 'the age of steam' },
  { year: 1862, engine: 'express', name: 'the express age' },
  { year: 1878, engine: 'diesel', name: 'the age of oil' },
  { year: 1895, engine: 'railcar', name: 'the streamline age' },
];

const MILESTONES = [
  ['bridge', (s) => s.bridges > 0, 'Iron over water', 'The first railway bridge opens. Crowds line the banks to watch the trains go over.'],
  ['tunnel', (s) => s.tunnels > 0, 'Through the mountain', 'Navvies break through: the first railway tunnel is open.'],
  ['junction', (s) => s.junctions > 0, 'Lines meet', 'The railway has its first junction. Signalmen take up their posts.'],
  ['st3', (s) => s.stations >= 3, 'A network grows', 'Three stations now ring with whistles.'],
  ['st6', (s) => s.stations >= 6, 'Six stations open', 'Market days are busier than anyone remembers.'],
  ['st12', (s) => s.stations >= 12, 'Twelve towns on the map', 'The railway reaches far across the valley.'],
  ['st24', (s) => s.stations >= 24, 'A railway empire', 'Two dozen stations and counting.'],
  ['tr3', (s) => s.trains >= 3, 'Three trains in steam', 'The timetable needs a second page.'],
  ['tr8', (s) => s.trains >= 8, 'A busy railway', 'Eight trains criss-cross the valley.'],
  ['d10', (s) => s.deliveries >= 10, 'Ten deliveries', 'Goods by rail: farmers and mill owners agree it is the only way.'],
  ['d25', (s) => s.deliveries >= 25, 'Trade is booming', 'Twenty-five cargoes delivered. New houses go up everywhere.'],
  ['d50', (s) => s.deliveries >= 50, 'Fifty cargoes', 'The valley has never been so prosperous.'],
  ['d100', (s) => s.deliveries >= 100, 'A hundred deliveries', 'The railway is the beating heart of the valley.'],
];

export class Gazette {
  constructor(game) {
    this.game = game;
    const o = game.save?.gazette || {};
    this.seen = new Set(o.seen || []);
    this.news = o.news || [];
    this.score = o.score || 0;
    this.t = 3;
  }

  // Keep a copy of every headline (the interface may not exist yet when we're made).
  hook() {
    if (this.hooked || !this.game.ui) return;
    this.hooked = true;
    this.game.ui.onHeadline = (title, text) => {
      this.news.unshift({ title, text, year: this.year });
      if (this.news.length > 12) this.news.length = 12;
    };
  }

  // Years pass with the railway's growth, never going backwards.
  get year() { return 1850 + Math.floor(this.score * 1.5); }

  era(year = this.year) { let e = ERAS[0]; for (const q of ERAS) if (year >= q.year) e = q; return e; }

  // When an engine becomes available (or 0 if it already is).
  arrives(engine) {
    const e = ERAS.find((q) => q.engine === engine);
    return e && e.year > this.year ? e.year : 0;
  }

  stats() {
    const g = this.game, tr = g.track;
    let bridges = 0, tunnels = 0, junctions = 0;
    for (const i of tr.tiles) {
      if (tr.isBridge(i)) bridges++;
      else if (tr.isTunnel(i)) tunnels++;
      const e = tr.edges(i);
      if (((e & 1) + ((e >> 1) & 1) + ((e >> 2) & 1) + ((e >> 3) & 1)) >= 3) junctions++;
    }
    return { bridges, tunnels, junctions, stations: g.stations.list.length, trains: g.trains.list.length, deliveries: g.cargo.done };
  }

  update(dt) {
    this.hook();
    if ((this.t -= dt) > 0) return;
    this.t = 2;
    const g = this.game, s = this.stats();
    const score = s.deliveries * 2 + s.stations * 2 + s.trains * 2 + (s.bridges ? 2 : 0) + (s.tunnels ? 2 : 0) + (s.junctions ? 2 : 0);
    const before = this.era();
    if (score > this.score) this.score = score;
    const after = this.era();
    if (after !== before) {
      const d = carDef(after.engine);
      g.ui.headline(`${after.year}: ${d.name} arrives!`, `The railway enters ${after.name}. ${d.blurb || ''} Find it in the train designer.`, 6500);
      g.audio?.fanfare?.();
      g.persist();
      return;
    }
    for (const [id, test, title, text] of MILESTONES) {
      if (this.seen.has(id) || !test(s)) continue;
      this.seen.add(id);
      g.ui.headline(title, text);
      g.persist();
      return; // one headline at a time
    }
  }

  serialize() {
    return { seen: [...this.seen], news: this.news, score: this.score };
  }
}

export { W };
