// The map: real satellite pictures with plot outlines on top. Drag, pinch, tap; no map service needed.
class MapView {
  constructor(box, o) {
    this.o = o; this.box = box; this.layer = o.layer; this.ptr = new Map(); this.pics = new Map();
    box.innerHTML = `<canvas role="img" aria-label="${o.label || 'Satellite map of the plots'}"></canvas><div class="ctl"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button></div><p class="cap"><span></span></p>`;
    this.cv = box.querySelector('canvas'); this.g = this.cv.getContext('2d'); this.cap = box.querySelector('.cap span');
    const [a, b] = box.querySelectorAll('button'); a.onclick = () => this.zoom(1.6); b.onclick = () => this.zoom(1 / 1.6);
    this.zone = o.zone; this.x = o.center[0]; this.y = o.center[1]; this.k = o.scale || .12; // pixels per metre
    for (const [t, f] of [['pointerdown', 'down'], ['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'up']]) this.cv.addEventListener(t, e => this[f](e));
    this.cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(box); this.draw();
  }
  get w() { return this.box.clientWidth || 360; } get h() { return this.box.clientHeight || 330; }
  toPx([e, n]) { return [this.w / 2 + (e - this.x) * this.k, this.h / 2 - (n - this.y) * this.k]; }
  toM(px, py) { return [this.x + (px - this.w / 2) / this.k, this.y - (py - this.h / 2) / this.k]; }
  zoom(f, px = this.w / 2, py = this.h / 2) { const a = this.toM(px, py); this.k = Math.max(.03, Math.min(4, this.k * f)); const b = this.toM(px, py); this.x += a[0] - b[0]; this.y += a[1] - b[1]; this.draw(); }
  fit(ring, pad = 1.7) { const b = Geo.bbox(ring); this.x = (b[0] + b[2]) / 2; this.y = (b[1] + b[3]) / 2; this.k = Math.min(2.5, Math.min(this.w / Math.max(60, b[2] - b[0]), this.h / Math.max(60, b[3] - b[1])) / pad); this.draw(); }
  pt(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e) {
    try { this.cv.setPointerCapture(e.pointerId); } catch { }
    const p = this.pt(e); this.ptr.set(e.pointerId, p); this.t0 = Date.now(); this.p0 = p; this.moved = this.ptr.size > 1;
    this.grab = -1; if (this.o.edit && this.ptr.size === 1) { let best = 26; this.o.edit().forEach((q, i) => { const d = Geo.dist(this.toPx(q), p); if (d < best) { best = d; this.grab = i; } }); }
  }
  move(e) {
    const was = this.ptr.get(e.pointerId); if (!was) return; const p = this.pt(e);
    if (this.ptr.size === 2) {
      const other = [...this.ptr.entries()].find(([k]) => k !== e.pointerId)[1], a = Geo.dist(was, other), b = Geo.dist(p, other);
      if (a > 10) this.zoom(b / a, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2); this.x -= (p[0] - was[0]) / 2 / this.k; this.y += (p[1] - was[1]) / 2 / this.k; this.moved = true;
    } else {
      if (Geo.dist(p, this.p0) > 7) this.moved = true;
      if (this.moved) { if (this.grab >= 0) this.o.drag(this.grab, this.toM(...p)); else { this.x -= (p[0] - was[0]) / this.k; this.y += (p[1] - was[1]) / this.k; } }
    }
    this.ptr.set(e.pointerId, p); this.draw();
  }
  up(e) {
    if (!this.ptr.delete(e.pointerId)) return;
    if (!this.moved && e.type === 'pointerup' && Date.now() - this.t0 < 700) this.o.tap?.(this.toM(...this.p0), this.p0);
    else if (this.grab >= 0) this.o.dropped?.();
    this.grab = -1; this.draw();
  }
  pic(bl) { // the picture for one block and the chosen layer
    const key = bl.id + this.layer; if (this.pics.has(key)) return this.pics.get(key); this.pics.set(key, null);
    if (this.layer === 'pattern') { const c = patternOf(bl); this.pics.set(key, c); return c; }
    const src = bl.src(bl.images.includes(this.layer) ? this.layer : bl.images[bl.images.length - 1]); if (!src) return null;
    if (typeof src !== 'string') { this.pics.set(key, src); return src; }
    const im = new Image(); im.onload = () => { this.pics.set(key, im); this.last = null; this.draw(); }; im.src = src; return null;
  }
  draw() { if (this.wait) return; this.wait = true; requestAnimationFrame(() => { this.wait = false; if (this.box.isConnected) this.paint(); }); }
  paint() {
    const { g, w, h } = this, d = Math.min(3, devicePixelRatio || 1); if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#15120f'; g.fillRect(0, 0, w, h);
    let any = false;
    for (const bl of this.o.blocks()) if (bl.zone === this.zone) {
      const im = this.pic(bl) || bl.lastPic, s = bl.n * bl.px * this.k, [x, y] = this.toPx([bl.x0, bl.y0]); if (x > w || y > h || x + s < 0 || y + s < 0) continue; any = true;
      if (im) { bl.lastPic = im; g.imageSmoothingEnabled = this.layer !== 'pattern'; g.drawImage(im, x, y, s, s); }
    }
    if (!any) { g.fillStyle = '#b8ad9d'; g.font = '15px Inter,system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('No satellite picture for this spot yet', w / 2, 30); }
    const ov = this.o.over?.(); if (ov) { const [p, q, X, Y] = ov.m, k = this.k; g.save(); g.globalAlpha = ov.alpha ?? .6; g.setTransform(d * p * k, -d * q * k, d * q * k, d * p * k, d * (w / 2 + (X - this.x) * k), d * (h / 2 - (Y - this.y) * k)); g.drawImage(ov.img, 0, 0); g.restore(); any = true; }
    for (const s of this.o.shapes()) this.shape(s);
    if (this.o.edit) this.editor(this.o.edit());
    const me = this.o.me?.(); if (me) { const [x, y] = this.toPx(me.at); g.beginPath(); g.arc(x, y, Math.max(9, me.acc * this.k), 0, 7); g.fillStyle = 'rgba(90,160,255,.25)'; g.fill(); g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = '#5aa0ff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
    const step = [10, 20, 50, 100, 200, 500, 1000, 2000].find(m => m * this.k > 55) || 5000; g.strokeStyle = '#fff'; g.lineWidth = 3; g.shadowColor = '#000'; g.shadowBlur = 4; g.beginPath(); const R = w - 14; g.moveTo(R - step * this.k, h - 14); g.lineTo(R, h - 14); g.stroke(); g.fillStyle = '#fff'; g.font = '600 13px Inter,system-ui,sans-serif'; g.textAlign = 'right'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(step >= 1000 ? step / 1000 + ' km' : step + ' m', R, h - 22); g.shadowBlur = 0;
    this.cap.textContent = this.o.caption?.(this.layer) || ''; this.cap.hidden = !this.cap.textContent;
  }
  shape(s) {
    const { g } = this;
    if (s.ring) {
      const p = s.ring.map(q => this.toPx(q)); g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath();
      g.setLineDash(s.dash ? [8, 6] : []); g.lineWidth = s.on ? 6 : 5; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.lineWidth = s.on ? 4 : 2.5; g.strokeStyle = s.color; g.stroke(); g.setLineDash([]);
    } else { const [x, y] = this.toPx(s.point); g.beginPath(); g.arc(x, y, 8, 0, 7); g.fillStyle = s.color; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#15120f'; g.stroke(); }
    if (s.label && this.k > .06) { const q = s.ring && s.ring.map(r => this.toPx(r)), [x, y] = s.ring ? [this.toPx(Geo.centroid(s.ring))[0], Math.min(...q.map(r => r[1]))] : this.toPx(s.point), t = s.label; g.font = '600 13px Inter,system-ui,sans-serif'; g.textAlign = 'center'; const m = g.measureText(t).width + 12, yy = y - (s.ring ? 16 : 22); g.fillStyle = 'rgba(20,17,14,.85)'; g.fillRect(x - m / 2, yy - 11, m, 22); g.fillStyle = '#fff'; g.fillText(t, x, yy + 5); }
  }
  editor(r) {
    const { g } = this; if (!r.length) return; const p = r.map(q => this.toPx(q));
    g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); if (r.length > 2) g.closePath(); const tint = this.o.tint || '#ffd34d'; g.globalAlpha = .16; g.fillStyle = tint; g.fill(); g.globalAlpha = 1; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.lineWidth = 3; g.strokeStyle = tint; g.stroke();
    const big = r.length < 40; p.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, big ? 9 : 4, 0, 7); g.fillStyle = tint; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#15120f'; g.stroke(); });
  }
  end() { this.ro.disconnect(); }
}
// "Field pattern": three late-season dates of greenness as red, green and blue. Fields cut on different days get different colours, so edges show.
function patternOf(bl) {
  if (bl.pat) return bl.pat;
  const ok = bl.dates.map((d, i) => i).filter(i => { let m = 0; for (let k = 0; k < bl.nd[i].length; k += 97) if (bl.nd[i][k] === 255) m++; return m * 97 < bl.nd[i].length * .06; });
  const vary = i => { let s = 0, q = 0, n = 0; for (let k = 0; k < bl.nd[i].length; k += 53) { const v = bl.nd[i][k]; if (v !== 255) { s += v; q += v * v; n++; } } return q / n - (s / n) ** 2; };
  const top = ok.sort((a, b) => vary(b) - vary(a)).reduce((l, i) => l.length < 3 && l.every(j => Math.abs(Sat.day(bl.dates[i]) - Sat.day(bl.dates[j])) >= 7) ? [...l, i] : l, []).sort((a, b) => a - b); if (top.length < 3) return null;
  const c = document.createElement('canvas'); c.width = c.height = bl.n; const g = c.getContext('2d'), im = g.createImageData(bl.n, bl.n);
  for (let p = 0; p < bl.n * bl.n; p++) { for (let j = 0; j < 3; j++) { const v = bl.nd[top[j]][p]; im.data[p * 4 + j] = v === 255 ? 60 : Math.max(0, Math.min(255, (v / 100 - .3) / .72 * 255)); } im.data[p * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return bl.pat = c;
}
