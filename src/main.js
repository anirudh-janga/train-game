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

// A newer version deployed? Safari can keep the old page for a while (and
// longer from the Home Screen), so look once and reload onto the new one.
async function freshen() {
  try {
    const mine = [...document.scripts].map((x) => x.src).find((x) => /assets\/index-/.test(x));
    if (!mine || sessionStorage.getItem('inkwell-reloaded')) return;
    const html = await (await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' })).text();
    const live = html.match(/assets\/index-[^"']+\.js/)?.[0];
    if (live && !mine.endsWith(live)) {
      sessionStorage.setItem('inkwell-reloaded', '1');
      window.__game?.persist?.();
      location.reload();
    }
  } catch { /* offline: carry on */ }
}

boot();
setTimeout(freshen, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sessionStorage.removeItem('inkwell-reloaded'); freshen(); } });
