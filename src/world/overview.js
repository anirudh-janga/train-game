import { W, H, T } from './world.js';
import { SEASON, C } from '../art/palette.js';
import { KINDS, BUILT } from './world.js';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// The whole continent at one pixel per tile, hill-shaded like a printed map.
// Shown when zoomed out below the pixel-art levels.
export function buildOverview(world, season) {
  const s = SEASON[season];
  const winter = season === 'winter';
  const col = {
    [T.GRASS]: hex(s.grass[2]),
    [T.MEADOW]: hex(s.grass[3]),
    [T.FOREST]: hex(s.forest[1]),
    [T.SAND]: hex(winter ? C.snow2 : C.sa2),
    [T.WATER]: hex(winter ? '#a6d0e8' : C.w2),
    [T.DEEP]: hex(C.w0),
    [T.DIRT]: hex(C.d2),
    [T.STONE]: hex(winter ? C.snow2 : C.st2),
    [T.FIELD]: hex(C.d1),
  };
  const snowline = { winter: 0.56, spring: 0.76, autumn: 0.8, summer: 0.86 }[season];
  const snow = hex(C.snow3);
  const roofRed = hex('#b0452f'), roofSnow = hex('#d8d0d4');
  col[T.DIRT] = hex(winter ? C.snow0 : '#a77d52');
  col[T.FIELD] = hex(winter ? C.snow1 : season === 'summer' ? C.y1 : season === 'spring' ? '#8a6a3c' : C.y0);
  const tree = winter ? hex('#71889c') : hex(s.forest[0]);
  const ice = hex('#a6d0e8');
  const shallow = hex(C.w1);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data, t = world.tiles, el = world.elev;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const ty = t[i];
      let rgb = col[ty];
      if (ty === T.DEEP && world.depth[i] < 9) rgb = shallow;
      if (winter && ty === T.DEEP && !world.ocean[i]) rgb = ice;
      let shade = 1;
      const k = world.objKind[i];
      if (k && BUILT.has(KINDS[k])) {
        rgb = winter ? roofSnow : roofRed;
      } else if (ty !== T.WATER && ty !== T.DEEP) {
        // light from the north-west, stronger on the mountains
        const sh = world.shade[i];
        shade = 1 + sh * (ty === T.STONE ? 0.35 : 0.14);
        if (ty === T.STONE && el[i] > snowline) rgb = snow;
        if (world.objKind[i] && ty !== T.SAND && ty !== T.STONE) rgb = ty === T.FOREST || winter ? tree : [rgb[0] * 0.82, rgb[1] * 0.82, rgb[2] * 0.82];
      }
      const o = i * 4;
      d[o] = rgb[0] * shade;
      d[o + 1] = rgb[1] * shade;
      d[o + 2] = rgb[2] * shade;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
