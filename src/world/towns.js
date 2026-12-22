import { Rng, hash2 } from '../core/rng.js';

// Settlements: a handful of cities, dozens of towns and many villages and
// hamlets, placed where real ones grow (flat land, rivers, harbours) and laid
// out with streets, houses, landmarks, markets and farmland.

// tile types (kept in sync with world.js; imported lazily to avoid a cycle)
const T = { GRASS: 0, MEADOW: 1, FOREST: 2, SAND: 3, WATER: 4, DIRT: 5, STONE: 6, FIELD: 7, DEEP: 8 };
const isWater = (t) => t === 4 || t === 8;

const TIERS = [
  { kind: 'city', n: 6, R: 13, gap: 260, pop: [12000, 60000] },
  { kind: 'town', n: 26, R: 8, gap: 110, pop: [2000, 9000] },
  { kind: 'village', n: 64, R: 5, gap: 48, pop: [180, 1500] },
  { kind: 'hamlet', n: 60, R: 3, gap: 30, pop: [20, 160] },
];

const PRE = ['Ash', 'Bram', 'Clay', 'Elder', 'Fern', 'Glen', 'Hazel', 'Holly', 'Kings', 'Lark', 'Marsh', 'Mill', 'Oak', 'Pine', 'Rose', 'Stone', 'Thorn', 'Wil', 'Wren', 'Bright', 'Cold', 'Deep', 'Fair', 'Green', 'High', 'Long', 'Red', 'White', 'Black', 'Brook', 'Fox', 'Hart', 'Ivy', 'Moss', 'Raven', 'Sand', 'Swan', 'Ember', 'Copper', 'Amber', 'Mead', 'Old', 'North', 'South', 'East', 'West', 'Bel', 'Cran', 'Dun', 'Har', 'Lin', 'Ock', 'Pen', 'Ros', 'Tam', 'Ux', 'Wyn', 'Yar', 'Bex', 'Crow', 'Dove', 'Elm', 'Finch', 'Gold', 'Heron', 'Kestrel', 'Lily', 'Maple', 'Otter', 'Poppy', 'Quill', 'Rook', 'Sorrel', 'Teal', 'Willow', 'Yew'];
const SUF = { any: ['field', 'wick', 'by', 'ton', 'ham', 'stead', 'wood', 'dale', 'worth', 'bury', 'well', 'combe', 'gate', 'hollow', 'minster', 'thorpe', 'ley', 'hurst', 'stow', 'cote'],
  coast: ['port', 'haven', 'mouth', 'sands', 'quay', 'bay', 'cove'],
  river: ['ford', 'bridge', 'mere', 'brook', 'wick', 'water', 'pool'],
  hill: ['fell', 'crag', 'ridge', 'moor', 'top', 'pike', 'scar'] };

function makeName(rng, env, used) {
  for (let k = 0; k < 50; k++) {
    const list = rng.next() < 0.75 ? SUF[env] : SUF.any;
    const a = rng.pick(PRE), b = rng.pick(list);
    let name = a.slice(-1).toLowerCase() === b[0] ? a + b.slice(1) : a + b;
    name = name[0] + name.slice(1).toLowerCase();
    if (rng.next() < 0.06) name = rng.pick(['Upper ', 'Lower ', 'Great ', 'Little ', 'Old ', 'New ']) + name;
    if (!used.has(name)) { used.add(name); return name; }
  }
  return 'Settlement ' + used.size;
}

export function foundTowns(w) {
  const W = w.W, H = w.H, t = w.tiles;
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? t[y * W + x] : T.DEEP);
  // score candidate sites
  const cands = [];
  for (let y = 12; y < H - 12; y += 5) for (let x = 12; x < W - 12; x += 5) {
    const i = y * W + x, ty = t[i];
    if (isWater(ty) || ty === T.STONE || w.elev[i] > 0.48) continue;
    let flat = 0, land = 0, river = 0, n = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const sx = Math.round(x + Math.cos(a) * 7), sy = Math.round(y + Math.sin(a) * 7);
      const st = at(sx, sy);
      n++;
      if (!isWater(st) && st !== T.STONE) land++;
      else if (st === T.WATER && !w.ocean[sy * W + sx]) river++;
      flat += Math.abs(w.shade[Math.max(0, Math.min(W * H - 1, sy * W + sx))] || 0);
    }
    if (land / n < 0.7) continue;
    const coast = w.seaDist[i] < 12 ? 1 : 0;
    const score = (1 - flat / n) * 1.0 + coast * 0.2 + Math.min(1, river / 3) * 0.45 + (0.5 - w.elev[i]) * 0.6 + hash2(x, y, w.seed + 77) * 0.35;
    cands.push({ x, y, score, env: coast ? 'coast' : river ? 'river' : w.elev[i] > 0.3 ? 'hill' : 'any' });
  }
  cands.sort((a, b) => b.score - a.score);
  const rng = new Rng(w.seed * 31 + 9);
  const used = new Set();
  const towns = [];
  for (const tier of TIERS) {
    let placed = 0;
    for (const c of cands) {
      if (placed >= tier.n) break;
      if (towns.some((q) => {
        const d = Math.hypot(q.x - c.x, q.y - c.y);
        return d < Math.max(tier.gap, q.gap) * 0.55 || d < (q.R + tier.R) * 2 + 10;
      })) continue;
      const pop = Math.round((tier.pop[0] + rng.next() ** 2 * (tier.pop[1] - tier.pop[0])) / 10) * 10;
      towns.push({ id: towns.length, name: makeName(rng, c.env, used), x: c.x, y: c.y, kind: tier.kind, R: tier.R, gap: tier.gap, pop, env: c.env });
      placed++;
    }
  }
  for (const town of towns) layout(w, town, new Rng(w.seed + town.id * 101 + 3));
  w.towns = towns;
}

function layout(w, town, rng) {
  const W = w.W, H = w.H, t = w.tiles;
  const { x: cx, y: cy, R, kind } = town;
  const inside = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
  const ok = (x, y) => inside(x, y) && !isWater(t[y * W + x]) && t[y * W + x] !== T.STONE;
  const road = new Set();
  const setRoad = (x, y) => { if (ok(x, y)) { t[y * W + x] = T.DIRT; w.setObject(x, y, null); road.add(y * W + x); } };
  // clear the trees where the town stands
  for (let dy = -R - 2; dy <= R + 2; dy++) for (let dx = -R - 2; dx <= R + 2; dx++) {
    const x = cx + dx, y = cy + dy;
    if (!inside(x, y) || Math.hypot(dx, dy) > R + 1.5 + rng.next() * 1.5) continue;
    w.setObject(x, y, null);
    if (t[y * W + x] === T.FOREST) t[y * W + x] = T.GRASS;
  }
  // streets (a road stops at water)
  const street = (x0, y0, x1, y1) => {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    const fwd = [];
    for (let x = x0, y = y0; ; x += dx, y += dy) { fwd.push([x, y]); if (x === x1 && y === y1) break; }
    // walk out from the middle both ways so water cuts the far ends only
    const mid = fwd.findIndex(([x, y]) => x === Math.round((x0 + x1) / 2) && y === Math.round((y0 + y1) / 2));
    for (const dir of [1, -1]) for (let k = Math.max(0, mid); k >= 0 && k < fwd.length; k += dir) { const [x, y] = fwd[k]; if (!ok(x, y)) break; setRoad(x, y); }
  };
  const horizontal = rng.next() < 0.5;
  const main = (o, len) => (horizontal ? street(cx - len, cy + o, cx + len, cy + o) : street(cx + o, cy - len, cx + o, cy + len));
  const cross = (o, len) => (horizontal ? street(cx + o, cy - len, cx + o, cy + len) : street(cx - len, cy + o, cx + len, cy + o));
  if (kind === 'city') {
    main(0, R + 3); cross(0, R + 3);
    for (let o = -R + 4; o <= R - 4; o += 6) {
      if (o === 0) continue;
      const len = Math.round(Math.sqrt(Math.max(0, R * R - o * o)));
      if (rng.next() < 0.8) main(o, len);
      if (rng.next() < 0.8) cross(o, len);
    }
  } else if (kind === 'town') {
    main(0, R + 2);
    const n = 2 + Math.floor(rng.next() * 3);
    for (let k = 0; k < n; k++) cross((rng.next() < 0.5 ? -1 : 1) * (2 + Math.floor(rng.next() * (R - 2))), Math.round(R * (0.5 + rng.next() * 0.4)));
  } else if (kind === 'village') {
    main(0, R + 1);
    cross(Math.floor(rng.next() * 3) - 1, Math.round(R * 0.7));
  } else {
    main(0, R + 1);
  }
  // a square in the middle of cities and towns, with a market
  const sq = kind === 'city' ? 2 : kind === 'town' ? 1 : 0;
  if (sq) for (let dy = -sq; dy <= sq; dy++) for (let dx = -sq; dx <= sq; dx++) setRoad(cx + dx, cy + dy);
  const put = (x, y, k, v = rng.int(0, 255)) => { if (ok(x, y) && !road.has(y * W + x) && !w.objKind[y * W + x]) { w.setObject(x, y, k, v); return true; } return false; };
  const ringAround = (r) => {
    const out = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) out.push([cx + dx, cy + dy]);
    return out;
  };
  if (sq) {
    // stalls on the square's edge, landmarks facing it
    for (const [x, y] of ringAround(sq)) if ((x + y) % 2 === 0 && rng.next() < 0.8) { road.delete(y * W + x); put(x, y, 'stall'); road.add(y * W + x); }
    const ring = ringAround(sq + 1).filter(([x, y]) => ok(x, y) && !road.has(y * W + x));
    const north = ring.filter(([, y]) => y === cy - sq - 1);
    if (north.length) { const [x, y] = north[Math.floor(north.length / 2)]; put(x, y, 'church'); }
    if (kind === 'city') { const south = ring.filter(([, y]) => y === cy + sq + 1); if (south.length) { const [x, y] = south[Math.floor(south.length / 2)]; put(x, y, 'hall'); } }
  } else if (kind === 'village') {
    for (const [x, y] of ringAround(1)) if (put(x, y, 'well')) break;
  }
  // houses face the street: mostly on the north side of east-west streets
  // (doors onto the road), fewer along north-south ones; gardens behind
  for (const i of road) {
    const rx = i % W, ry = (i / W) | 0;
    const ew = road.has(i - 1) || road.has(i + 1);
    const ns = road.has(i - W) || road.has(i + W);
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const x = rx + dx, y = ry + dy;
      const d = Math.hypot(x - cx, y - cy) / R;
      if (d > 1.15 || road.has(y * W + x)) continue;
      let dens = kind === 'city' ? 0.9 - d * 0.25 : kind === 'town' ? 0.8 - d * 0.3 : 0.6 - d * 0.25;
      if (dy === -1 && ew) dens *= 1;
      else if (dy === 1 && ew) dens *= 0.3;
      else if (ns && !ew) dens *= 0.45;
      else dens *= 0.2;
      if (rng.next() > dens) continue;
      let k = 'cottage';
      const r = rng.next();
      if (kind === 'city') k = d < 0.55 ? (r < 0.55 ? 'townhouse' : r < 0.85 ? 'shop' : 'cottage') : (r < 0.4 ? 'townhouse' : 'cottage');
      else if (kind === 'town') k = d < 0.45 ? (r < 0.35 ? 'shop' : r < 0.55 ? 'townhouse' : 'cottage') : 'cottage';
      else if (d > 0.8 && r < 0.2) k = 'barn';
      put(x, y, k);
    }
  }
  // gardens: flowery lawns with fruit trees and bushes between the houses
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = cx + dx, y = cy + dy, i = y * W + x;
    if (!ok(x, y) || road.has(i) || w.objKind[i] || Math.hypot(dx, dy) > R) continue;
    t[i] = T.MEADOW;
    const r = rng.next();
    if (r < 0.07) put(x, y, rng.next() < 0.5 ? 'apple' : 'cherry');
    else if (r < 0.12) put(x, y, 'bush');
  }
  // street lamps in cities and towns
  if (kind === 'city' || kind === 'town') {
    for (const i of road) {
      const x = i % W, y = (i / W) | 0;
      if ((x * 7 + y * 3) % 9 !== 0) continue;
      for (const [dx, dy] of [[0, 1], [1, 0]]) if (put(x + dx, y + dy, 'lamp')) break;
    }
  }
  // farmland around villages, hamlets and towns
  if (kind !== 'city') {
    const fields = kind === 'town' ? 4 : kind === 'village' ? 3 : 2;
    for (let f = 0; f < fields; f++) {
      const a = rng.next() * Math.PI * 2, dist = R + 3 + rng.next() * 5;
      const fx = Math.round(cx + Math.cos(a) * dist), fy = Math.round(cy + Math.sin(a) * dist);
      const fw = 4 + Math.floor(rng.next() * 4), fh = 3 + Math.floor(rng.next() * 3);
      let good = 0;
      for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) if (ok(x, y) && (t[y * W + x] === T.GRASS || t[y * W + x] === T.MEADOW) && !w.objKind[y * W + x]) good++;
      if (good < fw * fh * 0.85) continue;
      for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) if (ok(x, y) && !road.has(y * W + x) && !w.objKind[y * W + x]) t[y * W + x] = T.FIELD;
      for (let x = fx; x < fx + fw; x++) put(x, fy + fh, 'fence', 0);
      if (rng.next() < 0.5) put(fx + fw, fy + fh - 1, 'haystack');
      if (rng.next() < 0.4) put(fx - 1, fy, 'barn');
    }
  }
}
