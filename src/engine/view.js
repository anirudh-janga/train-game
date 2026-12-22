import { TILE, W, H } from '../world/world.js';

// Device pixels per art pixel. Integer steps keep every pixel the same size;
// below 1 the game shows its map of the whole continent.
export const ZOOMS = [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 3, 4, 6, 8];
export const MAP_BELOW = 1;

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cx = (W * TILE) / 2; // camera centre in world pixels
    this.cy = (H * TILE) / 2;
    this.scale = 6; // device px per art px (may be fractional while pinching)
    this.target = null; // smooth glide { cx, cy, scale }
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.dpr = dpr;
    this.canvas.width = Math.round(innerWidth * dpr);
    this.canvas.height = Math.round(innerHeight * dpr);
    this.canvas.style.width = innerWidth + 'px';
    this.canvas.style.height = innerHeight + 'px';
    this.ctx.imageSmoothingEnabled = false;
    this.clamp();
  }

  get w() { return this.canvas.width; }
  get h() { return this.canvas.height; }

  // Keep the camera over the valley.
  clamp() {
    const halfW = this.w / 2 / this.scale, halfH = this.h / 2 / this.scale;
    const mw = W * TILE, mh = H * TILE;
    this.cx = halfW * 2 >= mw ? mw / 2 : Math.min(mw - halfW, Math.max(halfW, this.cx));
    this.cy = halfH * 2 >= mh ? mh / 2 : Math.min(mh - halfH, Math.max(halfH, this.cy));
  }

  // Screen (CSS px) → world pixels.
  toWorld(sx, sy) {
    return {
      x: (sx * this.dpr - this.w / 2) / this.scale + this.cx,
      y: (sy * this.dpr - this.h / 2) / this.scale + this.cy,
    };
  }

  toScreen(wx, wy) {
    return { x: ((wx - this.cx) * this.scale + this.w / 2) / this.dpr, y: ((wy - this.cy) * this.scale + this.h / 2) / this.dpr };
  }

  // World-to-device transform with whole-pixel offsets so art never shimmers.
  apply() {
    const s = this.scale;
    const ox = Math.round(this.w / 2 - this.cx * s);
    const oy = Math.round(this.h / 2 - this.cy * s);
    this.ctx.setTransform(s, 0, 0, s, ox, oy);
    this.ox = ox;
    this.oy = oy;
  }

  // Visible tile range (inclusive), padded for tall sprites.
  visible(pad = 2) {
    const a = this.toWorld(0, 0), b = this.toWorld(innerWidth, innerHeight);
    return {
      x0: Math.max(0, Math.floor(a.x / TILE) - pad),
      y0: Math.max(0, Math.floor(a.y / TILE) - pad),
      x1: Math.min(W - 1, Math.ceil(b.x / TILE) + pad),
      y1: Math.min(H - 1, Math.ceil(b.y / TILE) + pad + 2),
    };
  }

  // Zoom keeping the world point under (sx, sy) still.
  zoomAt(sx, sy, scale) {
    const before = this.toWorld(sx, sy);
    this.scale = Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], scale));
    const after = this.toWorld(sx, sy);
    this.cx += before.x - after.x;
    this.cy += before.y - after.y;
    this.clamp();
  }

  // After a pinch, settle on the nearest crisp zoom level.
  snapZoom(sx, sy) {
    let best = ZOOMS[0];
    for (const z of ZOOMS) if (Math.abs(Math.log(z / this.scale)) < Math.abs(Math.log(best / this.scale))) best = z;
    this.zoomTo = { s: best, sx, sy };
  }

  step(dt) {
    if (this.zoomTo) {
      const { s, sx, sy } = this.zoomTo;
      const k = 1 - Math.exp(-dt * (this.zoomTo.rate || 14));
      const next = this.scale + (s - this.scale) * k;
      this.zoomAt(sx, sy, Math.abs(next - s) < (this.zoomTo.rate ? 0.004 : 0.02) ? s : next);
      if (this.scale === s) this.zoomTo = null;
    }
    if (this.glide) {
      const k = 1 - Math.exp(-dt * 5);
      this.cx += (this.glide.x - this.cx) * k;
      this.cy += (this.glide.y - this.cy) * k;
      if (Math.hypot(this.glide.x - this.cx, this.glide.y - this.cy) < 0.5) this.glide = null;
      this.clamp();
    }
    if (this.vel && !this.glide) {
      this.cx += this.vel.x * dt;
      this.cy += this.vel.y * dt;
      this.vel.x *= Math.exp(-dt * 5);
      this.vel.y *= Math.exp(-dt * 5);
      if (Math.hypot(this.vel.x, this.vel.y) < 2) this.vel = null;
      this.clamp();
    }
  }
}
