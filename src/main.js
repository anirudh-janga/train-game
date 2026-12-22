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
// longer from the Home Screen). Look for one, and when the player is idle
// (no drag, no panel open) save and move onto it, once per version.
function idle() {
  const g = window.__game;
  if (!g) return false;
  return g.input?.mode === 'idle' && !g.builder?.preview && !g.builder?.pending && (!g.ui?.panel || g.ui.panel.classList.contains('hidden'));
}

async function freshen() {
  try {
    const mine = [...document.scripts].map((x) => x.src).find((x) => /assets\/index-/.test(x));
    if (!mine) return;
    const html = await (await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' })).text();
    const live = html.match(/assets\/index-([^"']+)\.js/);
    if (!live || mine.endsWith(live[0])) return;
    if (sessionStorage.getItem('inkwell-tried') === live[1]) return; // already tried this one
    const go = () => {
      if (!idle()) { setTimeout(go, 3000); return; }
      sessionStorage.setItem('inkwell-tried', live[1]);
      window.__game?.persist?.();
      location.replace(location.pathname + '?v=' + live[1]);
    };
    go();
  } catch { /* offline: carry on */ }
}

boot();
setTimeout(freshen, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) freshen(); });
