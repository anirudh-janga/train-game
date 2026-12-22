import { el } from './ui.js';
import { settings } from '../settings.js';

const CHOICES = {
  season: [['real', 'Real calendar'], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']],
  time: [['real', 'Real clock'], ['day', 'Always day'], ['dusk', 'Golden hour'], ['night', 'Night']],
  weather: [['real', 'As it comes'], ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['rain', 'Rain'], ['snow', 'Snow']],
};

export function settingsPanel(game) {
  const root = el('div', 'designer');
  let armed = false, timer = 0;
  const render = () => {
    root.innerHTML = '';
    root.append(el('h2', '', 'Settings'));
    const sr = el('div', 'row');
    for (const [k, label] of [['music', 'Music'], ['sound', 'Sounds']]) {
      const b = el('button', 'pbtn' + (settings.get(k) ? ' on' : ''), `${label}: ${settings.get(k) ? 'on' : 'off'}`);
      b.onclick = () => { settings.set(k, !settings.get(k)); render(); };
      sr.append(b);
    }
    root.append(el('h3', '', 'Sound'), sr);
    const vol = el('input');
    vol.type = 'range'; vol.min = 0; vol.max = 1; vol.step = 0.05; vol.value = settings.get('volume');
    vol.className = 'volume';
    vol.oninput = () => settings.set('volume', +vol.value);
    root.append(vol);
    for (const [k, title] of [['season', 'Season'], ['time', 'Time of day'], ['weather', 'Weather']]) {
      root.append(el('h3', '', title));
      const r = el('div', 'row');
      for (const [v, label] of CHOICES[k]) {
        const b = el('button', 'pbtn small' + (settings.get(k) === v ? ' on' : ''), label);
        b.onclick = () => { settings.set(k, v); render(); };
        r.append(b);
      }
      root.append(r);
    }
    root.append(el('h3', '', 'Railway'));
    const cr = el('div', 'row');
    const n = game.track.tiles.size;
    const clear = el('button', 'pbtn small' + (armed ? ' danger' : ''), armed ? 'Tap again to clear everything' : 'Clear all track');
    clear.disabled = !n;
    clear.onclick = () => {
      if (!armed) { armed = true; render(); clearTimeout(timer); timer = setTimeout(() => { armed = false; render(); }, 4000); return; }
      armed = false;
      const tiles = game.clearAllTrack();
      game.ui.toast(`Cleared ${tiles} tiles of track, with their stations and trains`, 3500);
      render();
    };
    cr.append(clear);
    root.append(cr, el('p', 'muted', n ? 'Takes up every line, station and train so you can start the railway afresh. Your decorations stay.' : 'No track laid yet.'));
    const br = el('div', 'row end');
    const close = el('button', 'pbtn', 'Close');
    close.onclick = () => game.ui.showPanel(null);
    br.append(close);
    root.append(br);
  };
  render();
  return root;
}
