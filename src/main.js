import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import './style.css';
import { Game } from './game.js';

const msg = document.getElementById('loading-msg');

async function boot() {
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  try {
    const game = new Game(document.getElementById('game'), document.getElementById('ui'));
    await game.init((label, f) => { if (msg) msg.textContent = `${label}… ${Math.round(f * 100)}%`; });
    if (msg) msg.textContent = 'painting the valley…';
    window.__game = game;
    // keep the loader up until the first view is painted
    const wait = () => (game.ground.busy ? requestAnimationFrame(wait) : (game.ready = true, document.getElementById('loading').classList.add('done')));
    requestAnimationFrame(() => requestAnimationFrame(wait));
  } catch (err) {
    console.error(err);
    if (msg) msg.textContent = 'Something went wrong: ' + (err?.message || err);
  }
}

boot();
