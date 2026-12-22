import { TILE } from '../world/world.js';

// Name plates for towns and stations, drawn crisply in screen space. Which
// ones show depends on zoom: cities from afar, hamlets only up close.
const MIN = { city: 0, town: 1 / 8, village: 1 / 4, hamlet: 1 / 2 };

function plate(ctx, text, x, y, size, kind) {
  ctx.font = `${kind === 'city' ? 600 : 400} ${size}px "Pixelify Sans", monospace`;
  const w = Math.ceil(ctx.measureText(text).width) + size;
  const h = Math.round(size * 1.5);
  const px = Math.round(x - w / 2), py = Math.round(y - h);
  const u = Math.max(2, Math.round(size / 9));
  ctx.fillStyle = '#4a2c1f';
  ctx.fillRect(px - u, py, w + u * 2, h);
  ctx.fillRect(px, py - u, w, h + u * 2);
  ctx.fillStyle = kind === 'station' ? '#fff1c9' : kind === 'landmark' ? '#e4e0d6' : '#f4e2b4';
  ctx.fillRect(px, py, w, h);
  ctx.fillStyle = '#3d2a24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, Math.round(x), Math.round(py + h / 2 + u * 0.3));
}

export function drawLabels(game, ctx) {
  const v = game.view, s = v.scale, dpr = v.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const a = v.toWorld(-200, -100), b = v.toWorld(innerWidth + 200, innerHeight + 200);
  const base = Math.round((s < 1 ? 13 : 12) * dpr);
  for (const t of game.world.towns) {
    if (s < MIN[t.kind]) continue;
    const wx = t.x * TILE + 8, wy = (t.y - t.R - 1) * TILE;
    if (wx < a.x || wx > b.x || wy < a.y || wy > b.y) continue;
    const sc = v.toScreen(wx, wy);
    const size = base + (t.kind === 'city' ? 5 : t.kind === 'town' ? 2 : 0) * dpr;
    plate(ctx, t.name, sc.x * dpr, sc.y * dpr, size, t.kind);
  }
  if (s >= 1 / 2) {
    for (const st of game.stations.list) {
      // the plate goes on the far side of the rails from the building
      const below = st.vertical || st.side < 0;
      const wx = st.x * TILE + 8 + (st.vertical ? -st.side * 2.5 * TILE : 0), wy = (st.y + (below ? 1.6 : -0.6)) * TILE;
      if (wx < a.x || wx > b.x || wy < a.y || wy > b.y) continue;
      const sc = v.toScreen(wx, wy);
      plate(ctx, st.name, sc.x * dpr, sc.y * dpr + base * 1.6, base, 'station');
    }
  }
  game.landmarks?.drawLabels(ctx, v, plate, base, a, b);
  v.apply();
}
