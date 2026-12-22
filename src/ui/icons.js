import { fromRows } from '../art/pixel.js';
import { C } from '../art/palette.js';

// 16x16 hand-authored pixel icons for the toolbar and panels.
const PAL = {
  k: C.ink, w: C.white, c: C.cream, p: C.paper,
  '1': C.wood1, '2': C.wood2, '3': C.wood3, '4': C.wood4, '0': C.wood0,
  s: C.st2, S: C.st3, d: C.st1, D: C.st0,
  r: C.r2, R: C.r1, y: C.y2, Y: C.y1, o: C.o2,
  g: '#57a845', G: '#3f8a3c', h: '#a9dc72',
  b: C.b2, B: C.b1, l: C.w3, L: C.w2,
  m: '#f2c9a0', M: '#d9a274', // skin
};

const ICONS = {
  hand: [
    '................',
    '......kk........',
    '.....kmmk.kk....',
    '.....kmmkkmmk...',
    '..kk.kmmkkmmkkk.',
    '.kmmkkmmkkmmkmmk',
    '.kmmkkmmkkmmkmmk',
    '.kmmmkmmmmmmkmmk',
    '..kmmmmmmmmmmmmk',
    '..kmmmmmmmmmmmmk',
    '...kmmmmmmmmmmk.',
    '...kMmmmmmmmmMk.',
    '....kMmmmmmmMk..',
    '.....kMMMMMMk...',
    '.....kkkkkkkk...',
    '................',
  ],
  gear: [
    '................',
    '.......kk.......',
    '...kk.kSSk.kk...',
    '..kSSkkSSkkSSk..',
    '..kSSSSSSSSSSk..',
    '...kSSsssssSk...',
    '.kkSSsskkssSSkk.',
    'kSSSsskddksSSSSk',
    'kSSSsskddksSSSSk',
    '.kkSSsskkssSSkk.',
    '...kSsssssSSk...',
    '..kSSSSSSSSSSk..',
    '..kSSkkSSkkSSk..',
    '...kk.kSSk.kk...',
    '.......kk.......',
    '................',
  ],
  coin: [
    '................',
    '.....kkkkkk.....',
    '...kkyyyyyykk...',
    '..kyyywwyyyyYk..',
    '..kyywyyyyyyYk..',
    '.kyywyyYYyyyyYk.',
    '.kyyyyYyyYyyyYk.',
    '.kyyyyyYYyyyyYk.',
    '.kyyyyYyyYyyyYk.',
    '.kyyyyyYYyyyyYk.',
    '..kyyyyyyyyyYk..',
    '..kYyyyyyyyYYk..',
    '...kkYYYYYYkk...',
    '.....kkkkkk.....',
    '................',
    '................',
  ],
  track: [
    '..k........k....',
    '..ks.......ks...',
    'kkkkkkkkkkkkkkkk',
    'k11111111111111k',
    'kkkkkkkkkkkkkkkk',
    '..ks.......ks...',
    '..ks.......ks...',
    'kkkkkkkkkkkkkkkk',
    'k22222222222222k',
    'kkkkkkkkkkkkkkkk',
    '..ks.......ks...',
    '..ks.......ks...',
    'kkkkkkkkkkkkkkkk',
    'k11111111111111k',
    'kkkkkkkkkkkkkkkk',
    '..ks.......ks...',
  ],
  erase: [
    '................',
    '.........kkk....',
    '........kRRRk...',
    '.......kRrrRRk..',
    '......kRrrrRRRk.',
    '.....kRrrrRRRk..',
    '....kcRrrRRRk...',
    '...kcccRRRRk....',
    '..kcccccRRk.....',
    '.kccccccck......',
    '.kccccccck......',
    '..kcccccck......',
    '...kccccck......',
    '....kkkkk.......',
    '..kkkkkkkkkkkk..',
    '................',
  ],
  undo: [
    '................',
    '................',
    '....k...........',
    '...kgk..........',
    '..kggkkkkkkk....',
    '.kggggggggggk...',
    'kgggggggggggGk..',
    '.kgggkkkkkkgGGk.',
    '..kggk.....kgGk.',
    '...kgk......kgGk',
    '....k.......kgGk',
    '............kgGk',
    '...........kgGk.',
    '.......kkkkgGGk.',
    '.......kGGGGGk..',
    '.......kkkkkk...',
  ],
  station: [
    '................',
    '.......kk.......',
    '......kRRk......',
    '.....kRRRRk.....',
    '....kRRRRRRk....',
    '...kRRRRRRRRk...',
    '..kRRRRRRRRRRk..',
    '.kkkkkkkkkkkkkk.',
    '..kcccccccccck..',
    '..kcLLckkcLLck..',
    '..kcLLck1kcLLk..',
    '..kcccck1kccck..',
    '..kcccck1kccck..',
    'kkkkkkkkkkkkkkkk',
    'kssssssssssssssk',
    'kkkkkkkkkkkkkkkk',
  ],
  train: [
    '................',
    '..kkk...........',
    '..kdk...kkkkkk..',
    '..kdk...kGGGGk..',
    '.kkkkkkkkGLLGk..',
    '.kGGGGGGGGLLGk..',
    '.kGGGGGGGGGGGk..',
    '.kYYYYYYYYYYYk..',
    '.kGGGGGGGGGGGkk.',
    'kkkkkkkkkkkkkkkk',
    '.kRRk.kRRk.kRRk.',
    '.kRRk.kRRk.kRRk.',
    '..kk...kk...kk..',
    '................',
    'ssssssssssssssss',
    '................',
  ],
  camera: [
    '................',
    '................',
    '.....kkkk.......',
    '....k3333k......',
    '.kkkkkkkkkkkkkk.',
    'k22222222222222k',
    'k2kkk22kkkk222wk',
    'k22k2kkLLLLkk22k',
    'k222k2kLwlLLk22k',
    'k222k2kLlLLLk22k',
    'k222k2kLLLLLk22k',
    'k2222k2kLLLkk22k',
    'k22222kkkkk2222k',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
  ],
};

const cache = new Map();
export function icon(name, scale = 3) {
  const key = name + scale;
  let url = cache.get(key);
  if (!url) {
    const src = fromRows(ICONS[name], PAL).canvas();
    const c = document.createElement('canvas');
    c.width = src.width * scale;
    c.height = src.height * scale;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(src, 0, 0, c.width, c.height);
    url = c.toDataURL();
    cache.set(key, url);
  }
  return `<img class="px-icon" src="${url}" alt="" draggable="false">`;
}

export function registerIcon(name, rows) {
  ICONS[name] = rows;
}
