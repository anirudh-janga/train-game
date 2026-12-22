// A tiny pixel-painting toolkit. Art is drawn into a 32-bit buffer and turned
// into a canvas once, then blitted with smoothing off so pixels stay crisp.

const cache = new Map();

// '#rrggbb' -> 0xAABBGGRR (little-endian ImageData word)
export function rgba(hex, a = 255) {
  const k = hex + a;
  let v = cache.get(k);
  if (v === undefined) {
    const n = parseInt(hex.slice(1), 16);
    v = ((a << 24) | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0;
    cache.set(k, v);
  }
  return v;
}

export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

// 4x4 Bayer matrix for ordered dithering between two shades.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

export class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint32Array(w * h);
  }

  set(x, y, hex, a = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = rgba(hex, a);
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[y * this.w + x];
  }

  filled(x, y) {
    return (this.get(x, y) >>> 24) > 0;
  }

  rect(x, y, w, h, hex) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, hex);
  }

  hline(x0, x1, y, hex) {
    for (let x = x0; x <= x1; x++) this.set(x, y, hex);
  }

  vline(x, y0, y1, hex) {
    for (let y = y0; y <= y1; y++) this.set(x, y, hex);
  }

  // Filled ellipse; shade(nx, ny, x, y) returns a colour (or null to skip)
  ellipse(cx, cy, rx, ry, shade) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        const c = typeof shade === 'function' ? shade(nx, ny, x, y) : shade;
        if (c) this.set(x, y, c);
      }
    }
  }

  // Dark outline around everything drawn so far (4-neighbour), classic pixel-art style.
  outline(hex, onlyBelow = false) {
    const w = this.w, h = this.h, src = this.data.slice();
    const c = rgba(hex);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (src[y * w + x] >>> 24) continue;
      const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && src[yy * w + xx] >>> 24;
      if ((!onlyBelow && (n(x - 1, y) || n(x + 1, y) || n(x, y + 1))) || n(x, y - 1)) this.data[y * w + x] = c;
    }
  }

  // Stamp another Pix (transparent pixels skipped).
  blit(src, ox, oy, flip = false) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const v = src.data[y * src.w + (flip ? src.w - 1 - x : x)];
      if (v >>> 24) {
        const tx = ox + x, ty = oy + y;
        if (tx >= 0 && ty >= 0 && tx < this.w && ty < this.h) this.data[ty * this.w + tx] = v;
      }
    }
  }

  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext('2d');
    const img = g.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data);
    g.putImageData(img, 0, 0);
    return c;
  }
}

// Hand-authored sprite from rows of characters; '.' is transparent.
export function fromRows(rows, pal) {
  const p = new Pix(rows[0].length, rows.length);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== '.' && ch !== ' ' && pal[ch]) p.set(x, y, pal[ch]);
    }
  });
  return p;
}
