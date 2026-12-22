import { icon } from './icons.js';
import './ui.css';

export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

// Escape text the player typed before it goes into HTML.
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SEASON_ICON = { spring: '🌸', summer: '☀️', autumn: '🍁', winter: '❄️' };

// The on-screen frame: title, date & coins, toolbar, toasts and a side panel.
export class UI {
  constructor(root, game) {
    this.root = root;
    this.game = game;
    this.slots = {};

    this.title = el('div', 'title frame', `Inkwell Railways<small>a pixel valley</small>`);
    root.append(this.title);

    const hud = el('div', 'hud');
    this.clock = el('div', 'clock frame');
    this.coins = el('div', 'coins frame', `${icon('coin', 2)}<span>0</span>`);
    hud.append(this.clock, this.coins);
    root.append(hud);

    const tb = el('div', 'top-buttons');
    this.board = el('button', 'pbtn gear-btn', icon('scroll', 3) + '<span class="badge"></span>');
    this.board.title = 'Town requests';
    this.board.onclick = () => game.openBoard();
    this.gear = el('button', 'pbtn gear-btn', icon('gear', 3));
    this.gear.title = 'Settings';
    this.gear.onclick = () => game.openSettings();
    this.film = el('button', 'pbtn gear-btn', icon('camera', 3));
    this.film.title = 'Relax: let the camera wander';
    this.film.onclick = (e) => { e.stopPropagation(); game.relax.toggle(true); };
    tb.append(this.film, this.board, this.gear);
    root.append(tb);

    this.toolbar = el('div', 'toolbar frame wood');
    root.append(this.toolbar);

    this.toastEl = el('div', 'toast frame');
    root.append(this.toastEl);
    this.panel = el('div', 'panel frame hidden scroll');
    root.append(this.panel);
  }

  setTools(tools) {
    this.toolbar.innerHTML = '';
    this.slots = {};
    for (const t of tools) {
      const b = el('button', 'slot', `${icon(t.icon, 3)}<span class="label">${t.label}</span>`);
      b.title = t.label;
      b.onclick = () => this.game.setTool(t.id);
      this.toolbar.append(b);
      this.slots[t.id] = b;
    }
  }

  setActive(id) {
    for (const [k, b] of Object.entries(this.slots)) b.classList.toggle('active', k === id);
  }

  setClock(season, day, hh, mm, year) {
    const name = season[0].toUpperCase() + season.slice(1);
    const pm = hh >= 12;
    const h12 = ((hh + 11) % 12) + 1;
    const txt = `<div class="day">${name} ${day} <span class="season-icon">${SEASON_ICON[season]}</span></div><div>${h12}:${String(mm).padStart(2, '0')} ${pm ? 'pm' : 'am'}${year ? ` · ${year}` : ''}</div>`;
    if (txt !== this._clock) { this._clock = txt; this.clock.innerHTML = txt; }
  }

  setCoins(n) {
    const s = String(n);
    if (s !== this._coins) { this._coins = s; this.coins.querySelector('span').textContent = s; }
  }

  toast(text, ms = 2200) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this._t);
    this._t = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  // A newspaper headline that unfolds at the top of the screen.
  headline(title, text, ms = 5200) {
    this.onHeadline?.(title, text);
    if (!this.paper) {
      this.paper = el('div', 'gazette frame');
      this.root.append(this.paper);
      this.paper.onclick = () => this.paper.classList.remove('show');
    }
    this.paper.innerHTML = `<div class="mast">The Valley Gazette</div><div class="head">${esc(title)}</div><div class="sub">${esc(text)}</div>`;
    this.paper.classList.remove('show');
    void this.paper.offsetWidth;
    this.paper.classList.add('show');
    clearTimeout(this._p);
    this._p = setTimeout(() => this.paper.classList.remove('show'), ms);
  }

  showPanel(node) {
    this.panel.innerHTML = '';
    if (node) { this.panel.append(node); this.panel.classList.remove('hidden'); }
    else this.panel.classList.add('hidden');
  }
}
