import { ZOOMS } from './view.js';

// Touch-first input. One finger pans (or uses the active tool), two fingers
// pan and pinch-zoom, a quick touch is a tap. Mouse: drag, wheel, right-drag pans.
export class Input {
  constructor(el, view, h) {
    this.el = el;
    this.view = view;
    this.h = h; // { wantsDrag(), onTap(wx, wy), onDragStart/Move/End(wx, wy), onHover(wx, wy) }
    this.ptrs = new Map();
    this.mode = 'idle';
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e, true));
    el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    }
    document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll')) e.preventDefault(); }, { passive: false });
  }

  down(e) {
    e.preventDefault();
    try { this.el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, btn: e.button });
    this.view.vel = null;
    this.view.glide = null;
    this.h.onAnyTouch?.();
    if (this.ptrs.size === 1) {
      const pan = e.button === 2 || e.button === 1 || !this.h.wantsDrag?.();
      this.mode = pan ? 'maybePan' : 'maybeDrag';
      this.samples = [];
    } else {
      if (this.mode === 'drag') this.h.onDragCancel?.();
      this.mode = 'pinch';
      this.pinch = this.metrics();
    }
  }

  metrics() {
    const ps = [...this.ptrs.values()];
    const cx = ps.reduce((a, p) => a + p.x, 0) / ps.length, cy = ps.reduce((a, p) => a + p.y, 0) / ps.length;
    const d = ps.length > 1 ? Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y) : 0;
    return { cx, cy, d };
  }

  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') { const w = this.view.toWorld(e.clientX, e.clientY); this.h.onHover?.(w.x, w.y); }
      return;
    }
    const px = p.x, py = p.y;
    p.x = e.clientX; p.y = e.clientY;
    const moved = Math.hypot(p.x - p.sx, p.y - p.sy);
    const v = this.view;
    if (this.mode === 'maybePan' && moved > 6) this.mode = 'pan';
    if (this.mode === 'maybeDrag' && moved > 6) {
      this.mode = 'drag';
      const a = v.toWorld(p.sx, p.sy);
      this.h.onDragStart?.(a.x, a.y);
    }
    if (this.mode === 'pan') {
      v.cx -= ((p.x - px) * v.dpr) / v.scale;
      v.cy -= ((p.y - py) * v.dpr) / v.scale;
      v.clamp();
      this.samples.push({ t: e.timeStamp, x: v.cx, y: v.cy });
      if (this.samples.length > 5) this.samples.shift();
    } else if (this.mode === 'drag') {
      const w = v.toWorld(p.x, p.y);
      this.h.onDragMove?.(w.x, w.y);
    } else if (this.mode === 'pinch' && this.ptrs.size >= 2) {
      const m = this.metrics();
      const a = this.pinch;
      if (a.d > 0 && m.d > 0) v.zoomAt(a.cx, a.cy, v.scale * (m.d / a.d));
      v.cx -= ((m.cx - a.cx) * v.dpr) / v.scale;
      v.cy -= ((m.cy - a.cy) * v.dpr) / v.scale;
      v.clamp();
      this.pinch = m;
    }
  }

  up(e, cancelled = false) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    this.ptrs.delete(e.pointerId);
    const v = this.view;
    if (this.ptrs.size === 0) {
      const tap = !cancelled && (this.mode === 'maybePan' || this.mode === 'maybeDrag') && e.timeStamp - p.t < 600;
      if (tap) {
        const w = v.toWorld(p.x, p.y);
        this.h.onTap?.(w.x, w.y);
      } else if (this.mode === 'drag') {
        const w = v.toWorld(p.x, p.y);
        if (cancelled) this.h.onDragCancel?.(); else this.h.onDragEnd?.(w.x, w.y);
      } else if (this.mode === 'pan' && this.samples.length > 1) {
        const a = this.samples[0], b = this.samples[this.samples.length - 1];
        const dt = (b.t - a.t) / 1000;
        if (dt > 0 && e.timeStamp - b.t < 80) v.vel = { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
      } else if (this.mode === 'pinch') {
        v.snapZoom(p.x, p.y);
      }
      this.mode = 'idle';
    } else if (this.mode === 'pinch') {
      if (this.ptrs.size === 1) {
        // one finger left: keep panning, never start a tool stroke mid-gesture
        v.snapZoom(p.x, p.y);
        this.mode = 'pan';
        this.samples = [];
      } else this.pinch = this.metrics();
    }
  }

  wheel(e) {
    e.preventDefault();
    const v = this.view;
    if (e.ctrlKey) {
      v.zoomAt(e.clientX, e.clientY, v.scale * Math.exp(-e.deltaY * 0.01));
      clearTimeout(this._wt);
      this._wt = setTimeout(() => v.snapZoom(e.clientX, e.clientY), 150);
      return;
    }
    // trackpad two-finger scroll pans; a mouse wheel notch steps the zoom
    const trackpad = e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 40);
    if (trackpad) {
      v.vel = null;
      v.cx += (e.deltaX * v.dpr) / v.scale;
      v.cy += (e.deltaY * v.dpr) / v.scale;
      v.clamp();
      return;
    }
    if (e.deltaY === 0) return;
    this._wheelAcc = (this._wheelAcc || 0) + e.deltaY;
    if (Math.abs(this._wheelAcc) < 40) return;
    const dir = this._wheelAcc > 0 ? -1 : 1;
    this._wheelAcc = 0;
    const cur = v.zoomTo ? v.zoomTo.s : v.scale;
    const i = ZOOMS.findIndex((z) => z >= cur - 0.01);
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? ZOOMS.length - 1 : i) + dir))];
    v.zoomTo = { s: next, sx: e.clientX, sy: e.clientY };
  }
}
