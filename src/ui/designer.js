import { el, esc } from './ui.js';
import { icon } from './icons.js';
import { ENGINES, CAR_TYPES, PAINTS, carDef, carSprite } from '../art/trainart.js';

const COIN = `<span class="coin-i">${icon('coin', 1)}</span>`;

const MAX_CARS = 8;

// A side-on-ish preview of a whole train, drawn from the sprites heading east.
function preview(spec, cargo, scale = 3) {
  const types = [spec.engine, ...(carDef(spec.engine).tender ? ['tender'] : []), ...spec.cars];
  const sprites = types.map((t) => carSprite(t, spec.paint, 0, carDef(t).cargo ? cargo : ''));
  const lens = types.map((t) => carDef(t).L + 2);
  const total = lens.reduce((a, b) => a + b, 0) + 8;
  const h = 30;
  const c = document.createElement('canvas');
  c.width = total * scale;
  c.height = h * scale;
  c.className = 'train-preview';
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.scale(scale, scale);
  // a strip of track
  g.fillStyle = '#7f7c88'; g.fillRect(0, 21, total, 6);
  g.fillStyle = '#6e4128'; for (let x = 1; x < total; x += 4) g.fillRect(x, 21, 2, 6);
  g.fillStyle = '#3e3c47'; g.fillRect(0, 21, total, 1); g.fillRect(0, 26, total, 1);
  let x = total - 4;
  for (let k = 0; k < types.length; k++) {
    const s = sprites[k];
    const cx = x - lens[k] / 2;
    g.drawImage(s.canvas, Math.round(cx - s.ox), Math.round(24 - s.oy));
    x -= lens[k];
  }
  return c;
}

// The train designer: choose an engine, a paint job and the cars behind it.
// `opts`: { spec, title, cargo, coins, onDone(spec), onCancel(), editing }
export function trainDesigner(opts) {
  const spec = { engine: 'tank', paint: 'green', cars: ['coach', 'coach', 'guard'], ...(opts.spec || {}) };
  spec.cars = [...spec.cars];
  const owned = opts.owned || new Set(['tank']);
  const root = el('div', 'designer');
  const render = () => {
    root.innerHTML = '';
    root.append(el('h2', '', opts.title || 'New train'));
    const name = el('input', 'name-input');
    name.value = spec.name || '';
    name.placeholder = 'Name your train';
    name.maxLength = 24;
    name.oninput = () => { spec.name = name.value; };
    root.append(name);
    const pv = el('div', 'preview-wrap');
    pv.append(preview(spec, opts.cargo));
    root.append(pv);

    root.append(el('h3', '', 'Engine'));
    const er = el('div', 'row');
    for (const e of ENGINES) {
      const d = carDef(e);
      const have = owned.has(e);
      const later = have ? 0 : opts.arrives?.(e) || 0; // engines arrive with the eras
      const afford = !later; // coins never block: prices only nibble at the purse
      const b = el('button', 'pbtn card' + (spec.engine === e ? ' on' : '') + (afford ? '' : ' locked'));
      const pic = el('div', 'pic');
      pic.append(preview({ engine: e, paint: d.paintDefault || spec.paint, cars: [] }, '', 2));
      b.append(pic, el('div', 'cap', `${d.name}<small>${later ? `arrives ${later}` : have ? 'yours' : d.price ? COIN + d.price : 'free'}</small>`));
      b.title = d.blurb;
      b.onclick = () => {
        if (!afford) { opts.toast?.(`${d.name} arrives in ${later}: grow the railway (stations, trains, deliveries) to move the years on`); return; }
        spec.engine = e;
        if (d.paintDefault && !opts.editing) spec.paint = d.paintDefault;
        opts.toast?.(d.blurb);
        render();
      };
      er.append(b);
    }
    root.append(er);

    root.append(el('h3', '', 'Paint'));
    const pr = el('div', 'row');
    for (const [k, p] of Object.entries(PAINTS)) {
      if (p.lock && !(opts.unlocked?.(p.lock))) continue;
      const b = el('button', 'swatch' + (spec.paint === k ? ' on' : ''));
      b.style.background = `linear-gradient(180deg, ${p.light} 0 30%, ${p.body} 30% 75%, ${p.trim} 75% 88%, ${p.dark} 88%)`;
      b.title = p.name;
      b.onclick = () => { spec.paint = k; render(); };
      pr.append(b);
    }
    root.append(pr);

    root.append(el('h3', '', `Cars · ${spec.cars.length}/${MAX_CARS} · tap one to take it off`));
    const cr = el('div', 'row');
    spec.cars.forEach((c, k) => {
      const b = el('button', 'pbtn chip', carDef(c).name + ' ✕');
      b.onclick = () => { spec.cars.splice(k, 1); render(); };
      cr.append(b);
    });
    if (!spec.cars.length) cr.append(el('p', 'muted', 'Just the engine, running light.'));
    root.append(cr);
    const ar = el('div', 'row');
    for (const c of CAR_TYPES) {
      const b = el('button', 'pbtn small', '+ ' + carDef(c).name);
      b.title = carDef(c).blurb;
      b.disabled = spec.cars.length >= MAX_CARS;
      b.onclick = () => { if (spec.cars.length < MAX_CARS) { spec.cars.push(c); render(); } };
      ar.append(b);
    }
    root.append(ar);

    const cost = owned.has(spec.engine) ? 0 : carDef(spec.engine).price;
    const br = el('div', 'row end');
    const cancel = el('button', 'pbtn', 'Cancel');
    cancel.onclick = () => opts.onCancel();
    const go = el('button', 'pbtn on', opts.editing ? (cost ? `Save · ${COIN}${cost}` : 'Save') : cost ? `Run it · ${COIN}${cost}` : 'Run it!');
    go.onclick = () => opts.onDone({ ...spec, cars: [...spec.cars] }, cost);
    br.append(cancel, go);
    root.append(br);
  };
  render();
  return root;
}

// Info card for a running train.
export function trainCard(game, t) {
  const root = el('div', 'designer');
  const render = () => {
    root.innerHTML = '';
    const h = el('h2');
    h.textContent = t.name; // typed by the player: never parsed as HTML
    root.append(h);
    const pv = el('div', 'preview-wrap');
    pv.append(preview({ engine: t.engine, paint: t.paint, cars: t.carTypes }, t.cargo));
    root.append(pv);
    const st = game.stations.list.find((s) => s.id === t.target);
    const at = game.stations.list.find((s) => s.id === t.lastStop);
    const doing = t.state === 'dwell' && at ? `Standing at ${esc(at.name)}` : st ? `Heading for ${esc(st.name)}` : game.stations.list.length ? 'Wandering the line: no station it can reach' : 'Wandering the line: build stations to give it somewhere to go';
    root.append(el('p', '', `${carDef(t.engine).name} engine · ${t.carTypes.length} car${t.carTypes.length === 1 ? '' : 's'}`));
    root.append(el('p', '', doing));
    root.append(el('p', '', `Earned so far: ${COIN}${t.earned}`));
    const br = el('div', 'row');
    const follow = el('button', 'pbtn' + (game.follow === t ? ' on' : ''), game.follow === t ? 'Following' : 'Follow');
    follow.onclick = () => { game.follow = game.follow === t ? null : t; render(); };
    const edit = el('button', 'pbtn', 'Repaint & cars');
    edit.onclick = () => game.editTrain(t);
    const lift = el('button', 'pbtn', 'Retire');
    lift.onclick = () => { game.trains.remove(t); game.ui.showPanel(null); game.ui.toast(`${t.name} retired to the shed`); };
    const close = el('button', 'pbtn', 'Close');
    close.onclick = () => game.ui.showPanel(null);
    br.append(follow, edit, lift, close);
    root.append(br);
  };
  render();
  root.refresh = render;
  return root;
}
