import { W, T, isWater } from '../world/world.js';
import { hash2 } from '../core/rng.js';
import { DX, DY } from './track.js';

// When a line is built, the railway dresses itself: signals along the
// straights, lamps at bridge ends, hedges beside farmland and wildflowers,
// bushes and the odd bench in the meadows. Everything it adds is free, can be
// removed like any decoration, and goes away again with Undo.
export function dress(game, path) {
  const w = game.world, tr = game.track, added = [];
  const dirTo = (a, b) => { const dx = (b % W) - (a % W), dy = ((b / W) | 0) - ((a / W) | 0); return dy < 0 ? 0 : dx > 0 ? 1 : dy > 0 ? 2 : 3; };
  const ok = (i) => {
    if (i < 0 || i >= w.tiles.length || w.objKind[i] || tr.has(i)) return false;
    const t = w.tiles[i];
    if (isWater(t) || t === T.STONE || t === T.DIRT || t === T.DEEP) return false;
    if (game.stations?.at[i] || game.stations?.onRails(i)) return false;
    return true;
  };
  const put = (i, kind) => {
    if (!ok(i)) return false;
    const x = i % W, y = (i / W) | 0, v = Math.floor(hash2(x, y, 5) * 255);
    if (!w.place(kind, x, y, v)) return false;
    game.decorate.decor.set(i, [kind, v, 1]);
    added.push(i);
    return true;
  };
  const side = (i, d, s, n) => { const e = (d + s) & 3; return i + (DX[e] + DY[e] * W) * n; };
  const season = game.season;
  const flowers = season === 'summer' ? ['sunflowers', 'lavender', 'flowerbed'] : season === 'autumn' ? ['pumpkins', 'flowerbed', 'bush'] : season === 'winter' ? ['bush', 'hedge'] : ['tulips', 'flowerbed', 'lavender'];
  let run = 0;
  for (let k = 1; k < path.length - 1; k++) {
    const i = path[k], x = i % W, y = (i / W) | 0;
    const d = dirTo(path[k - 1], i), straight = dirTo(i, path[k + 1]) === d;
    run = straight ? run + 1 : 0;
    const water = isWater(w.tiles[i]), wasWater = isWater(w.tiles[path[k - 1]]), nextWater = isWater(w.tiles[path[k + 1]]);
    // lamps where a bridge meets land
    if (!water && (wasWater || nextWater)) { put(side(i, d, 1, 1), 'lamp'); put(side(i, d, 3, 1), 'lamp'); continue; }
    if (water || w.tiles[i] === T.STONE) continue;
    // a signal every dozen tiles of straight
    if (straight && run % 12 === 6) { put(side(i, d, 1, 1), 'signal'); continue; }
    for (const s of [1, 3]) {
      const h = hash2(x * 3 + s, y, 17);
      const n1 = side(i, d, s, 1), n2 = side(i, d, s, 2);
      if (!ok(n1)) continue;
      const near = w.tiles[n2];
      if (near === T.FIELD) { if (h < 0.55) put(n1, 'hedge'); continue; }
      if (w.tiles[n1] === T.FOREST) continue;
      if (h < 0.2) put(n1, flowers[Math.floor(h * 100) % flowers.length]);
      else if (h < 0.3) put(n2, flowers[Math.floor(h * 37) % flowers.length]);
      else if (h < 0.37) put(n2, 'bush');
      else if (h < 0.385 && straight) put(n2, 'bench');
    }
  }
  return added;
}

export function undress(game, added) {
  for (const i of added) {
    const e = game.decorate.decor.get(i);
    if (!e || !e[2]) continue;
    game.world.removeAt(i % W, (i / W) | 0);
    game.decorate.decor.delete(i);
  }
}
