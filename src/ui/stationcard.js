import { el } from './ui.js';
import { icon } from './icons.js';
import { STYLES, stationSprite } from '../art/stationart.js';

const COIN = `<span class="coin-i">${icon('coin', 1)}</span>`;

const RESTYLE = 30, FLOWERS = 15;

// Tap a station: rename it, choose its building, give it flower boxes.
export function stationCard(game, s) {
  const root = el('div', 'designer');
  const render = () => {
    root.innerHTML = '';
    const town = game.world.towns[s.townId];
    const h = el('h2');
    h.textContent = s.name;
    root.append(h);
    root.append(el('p', '', town ? `Serves ${town.name}, a ${town.kind} of ${town.pop.toLocaleString()}` : 'A quiet country halt'));
    const calls = game.trains.list.filter((t) => t.target === s.id || t.lastStop === s.id).length;
    root.append(el('p', '', `${s.waiting || 0} waiting · ${calls} train${calls === 1 ? '' : 's'} calling here`));
    const name = el('input', 'name-input');
    name.value = s.name;
    name.maxLength = 28;
    name.onchange = () => { const v = name.value.trim(); if (v) { s.name = v; game.persist(); render(); } };
    root.append(el('h3', '', 'Name'), name);
    root.append(el('h3', '', `Building · ${COIN}${RESTYLE} to rebuild`));
    const row = el('div', 'row');
    for (const [k, st] of Object.entries(STYLES)) {
      if (st.lock && !game.requests.unlocked(st.lock)) continue;
      const b = el('button', 'pbtn card' + (s.style === k ? ' on' : ''));
      const spr = stationSprite(k, game.season);
      const c = document.createElement('canvas');
      c.width = spr.pix.w; c.height = spr.pix.h;
      c.getContext('2d').drawImage(spr.canvas, 0, 0);
      c.style.cssText = `width:${spr.pix.w * 1.4}px;image-rendering:pixelated`;
      const pic = el('div', 'pic'); pic.append(c);
      b.append(pic, el('div', 'cap', st.name));
      b.onclick = () => {
        if (s.style === k) return;
        if (game.coins < RESTYLE) { game.ui.toast(`Rebuilding costs ${RESTYLE} coins`); return; }
        game.coins -= RESTYLE; game.ui.setCoins(game.coins);
        s.style = k; game.persist(); render();
      };
      row.append(b);
    }
    root.append(row);
    root.append(el('h3', '', 'Platform'));
    const fr = el('div', 'row');
    const fl = el('button', 'pbtn' + (s.flowers ? ' on' : ''), s.flowers ? 'Flower boxes ✓' : `Add flower boxes · ${COIN}${FLOWERS}`);
    fl.onclick = () => {
      if (!s.flowers) {
        if (game.coins < FLOWERS) { game.ui.toast(`Flower boxes cost ${FLOWERS} coins`); return; }
        game.coins -= FLOWERS; game.ui.setCoins(game.coins);
      }
      s.flowers = !s.flowers; game.persist(); render();
    };
    fr.append(fl);
    root.append(fr);
    const br = el('div', 'row end');
    const close = el('button', 'pbtn', 'Close');
    close.onclick = () => game.ui.showPanel(null);
    br.append(close);
    root.append(br);
  };
  render();
  return root;
}
