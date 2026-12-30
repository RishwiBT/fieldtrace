// Satellite readings. Every number comes from Sentinel-2 images; nothing here invents a value.
// A "block" is a square of ground: greenness (NDVI, 10 m) and wetness (LSWI, 20 m) for each date.
const Sat = (() => {
  const G = typeof Geo !== 'undefined' ? Geo : require('./geo.js');
  const MISS = 255, day = d => Date.parse(d + 'T00:00:00Z') / 864e5;

  async function inflate(b64) {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  function unpack(j, raw) {
    const a = j.n * j.n, b = a / 4; let o = 0;
    j.nd = []; j.lw = [];
    for (let i = 0; i < j.dates.length; i++) { j.nd.push(raw.subarray(o, o += a)); j.lw.push(raw.subarray(o, o += b)); }
    delete j.z; return j;
  }
  const covers = (bl, ll) => { const [x, y] = G.toUtm(ll[0], ll[1], bl.zone), s = bl.n * bl.px; return x > bl.x0 + 30 && x < bl.x0 + s - 30 && y < bl.y0 - 30 && y > bl.y0 - s + 30; };
  const ringUtm = (ring, z) => ring.map(p => G.toUtm(p[0], p[1], z));

  function pixels(bl, ring, inset) {
    const [a, b, c, d] = G.bbox(ring), out = [];
    for (let r = Math.max(0, Math.floor((bl.y0 - d) / bl.px)); r <= Math.min(bl.n - 1, (bl.y0 - b) / bl.px); r++)
      for (let k = Math.max(0, Math.floor((a - bl.x0) / bl.px)); k <= Math.min(bl.n - 1, (c - bl.x0) / bl.px); k++) {
        const p = [bl.x0 + (k + .5) * bl.px, bl.y0 - (r + .5) * bl.px];
        if (G.inside(p, ring) && (!inset || ring.every((q, i) => G.segDist(p, q, ring[(i + 1) % ring.length]) >= inset))) out.push(r * bl.n + k);
      }
    return out;
  }
  const median = v => { v.sort((x, y) => x - y); return v[v.length >> 1]; };

  function series(bl, ringLl) {
    const ring = ringUtm(ringLl, bl.zone);
    let px = pixels(bl, ring, 8); if (px.length < 12) px = pixels(bl, ring, 0);
    const h = bl.n / 2, px2 = [...new Set(px.map(i => (Math.floor(i / bl.n) >> 1) * h + ((i % bl.n) >> 1)))];
    const pts = bl.dates.map((date, i) => {
      const v = [], w = [];
      for (const p of px) if (bl.nd[i][p] !== MISS) v.push(bl.nd[i][p] / 100 - .2);
      for (const p of px2) if (bl.lw[i][p] !== MISS) w.push(bl.lw[i][p] / 100 - 1);
      const ok = px.length && v.length / px.length >= .7;
      return { date, ok, ndvi: ok ? +median(v).toFixed(3) : null, lswi: ok && w.length ? +median(w).toFixed(3) : null };
    });
    return { px: px.length, pts };
  }

  // What the curve shows: a wet stage before green-up, the peak, and the drop when the crop is cut.
  function read(s) {
    const p = s.pts.filter(q => q.ok); if (p.length < 5) return { ok: false };
    let pk = p.reduce((a, q) => q.ndvi > a.ndvi ? q : a);
    const before = p.filter(q => q.date < pk.date), low = before.length ? Math.min(...before.map(q => q.ndvi)) : pk.ndvi;
    const crop = pk.ndvi >= .55 && pk.ndvi - low >= .3;
    const out = { ok: true, crop, peak: pk, last: p[p.length - 1], n: p.length };
    if (!crop) return out;
    const start = [...before].reverse().find(q => q.ndvi < .3), iu = start ? p.indexOf(start) : -1;
    if (start) out.green = { after: start.date, by: p[iu + 1].date };
    const wet = p.filter(q => start && q.date <= p[iu + 1].date && day(q.date) > day(start.date) - 45 && q.lswi !== null && q.lswi + .05 >= q.ndvi && q.lswi > .05);
    if (wet.length) out.wet = { first: wet[0].date, last: wet[wet.length - 1].date };
    const cut = p.find((q, i) => q.date > pk.date && q.ndvi < .4 && (p[i + 1] === undefined || p[i + 1].ndvi < .5));
    if (cut) { const prev = p[p.indexOf(cut) - 1]; out.cut = { after: prev.date, by: cut.date }; }
    return out;
  }

  // First guess of an outline from one point: grow outwards over pixels whose whole season looks alike.
  function suggest(bl, ll, acres) {
    const [E, N] = G.toUtm(ll[0], ll[1], bl.zone), n = bl.n, c0 = Math.floor((E - bl.x0) / bl.px), r0 = Math.floor((bl.y0 - N) / bl.px);
    if (c0 < 3 || r0 < 3 || c0 > n - 4 || r0 > n - 4) return null;
    const use = bl.dates.map((d, i) => i).filter(i => { let m = 0; for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) if (bl.nd[i][(r0 + r) * n + c0 + c] === MISS) m++; return m < 5; });
    const seed = use.map(i => { const v = []; for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) { const q = bl.nd[i][(r0 + r) * n + c0 + c]; if (q !== MISS) v.push(q); } return median(v); });
    const cost = p => { let s = 0, k = 0; use.forEach((i, j) => { const q = bl.nd[i][p]; if (q !== MISS) { s += Math.min(35, Math.abs(q - seed[j])) ** 2; k++; } }); return k > use.length * .5 ? Math.sqrt(s / k) : 99; };
    const want = acres * G.ACRE / 100, max = Math.min(2500, Math.round(want * 1.7)), min = Math.max(8, Math.round(want * .5));
    const seen = new Map(), open = [], add = p => { if (!seen.has(p)) { seen.set(p, 0); open.push([cost(p) + .12 * Math.hypot(Math.floor(p / n) - r0, p % n - c0), p]); } };
    add(r0 * n + c0); const got = [], costs = []; let level = 0;
    while (open.length && got.length < max) {
      let b = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[b][0]) b = i;
      const [v, p] = open.splice(b, 1)[0]; level = Math.max(level, v); got.push(p); costs.push(level);
      const r = Math.floor(p / n), c = p % n; if (r < 1 || c < 1 || r > n - 2 || c > n - 2) continue;
      add(p - 1); add(p + 1); add(p - n); add(p + n);
    }
    let best = Math.min(got.length, Math.round(want)), jump = 0; // stop where the next pixels stop looking alike
    for (let k = min; k < got.length - 6; k++) { const j = (costs[k + 6] - costs[k]) / (1 + Math.abs(Math.log(k / want)) * 1.5); if (j > jump) { jump = j; best = k; } }
    const inIt = new Set(got.slice(0, best)), near = p => [-n - 1, -n, -n + 1, -1, 1, n - 1, n, n + 1].filter(d => inIt.has(p + d)).length;
    for (let t = 0; t < 3; t++) { const add2 = [], del = []; got.forEach(p => { if (!inIt.has(p) && near(p) >= 5) add2.push(p); if (inIt.has(p) && near(p) <= 2) del.push(p); }); add2.forEach(p => inIt.add(p)); del.forEach(p => inIt.delete(p)); }
    const ring = trace(inIt, n); if (!ring) return null;
    const m = ring.map(([c, r]) => [bl.x0 + c * bl.px, bl.y0 - r * bl.px]), box = tightBox(m), full = inIt.size * 100 / Math.abs(G.area(box));
    let out = full > .78 ? shrink(box, inIt.size * 100) : G.simplify(m, 14);
    return { ring: out.map(([x, y]) => G.toLl(x, y, bl.zone)), sure: jump >= 1.1 ? 'clear edges' : jump >= .55 ? 'fair edges' : 'faint edges, so expect to move the corners', jump: +jump.toFixed(2), dates: use.length };
  }
  function trace(set, n) { // outer edge of a pixel patch, as corner points
    if (set.size < 4) return null;
    const next = new Map(), put = (a, b) => { const k = a.join(); (next.get(k) || next.set(k, []).get(k)).push(b); };
    for (const p of set) { const r = Math.floor(p / n), c = p % n; if (!set.has(p - n)) put([c, r], [c + 1, r]); if (!set.has(p + 1)) put([c + 1, r], [c + 1, r + 1]); if (!set.has(p + n)) put([c + 1, r + 1], [c, r + 1]); if (!set.has(p - 1)) put([c, r + 1], [c, r]); }
    let best = null;
    while (next.size) { const k = next.keys().next().value; let cur = k.split(',').map(Number); const ring = [];
      while (next.has(cur.join())) { ring.push(cur); const l = next.get(cur.join()), t = l.pop(); if (!l.length) next.delete(cur.join()); cur = t; }
      const a = Math.abs(ring.reduce((s, q, i) => { const w = ring[(i + 1) % ring.length]; return s + q[0] * w[1] - w[0] * q[1]; }, 0)); if (!best || a > best.a) best = { a, ring }; }
    return best.ring;
  }
  function tightBox(m) {
    let best = null;
    for (let d = 0; d < 90; d += 1) { const t = d * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), q = m.map(([x, y]) => [x * c + y * s, -x * s + y * c]), [a, b, e, f] = G.bbox(q), ar = (e - a) * (f - b);
      if (!best || ar < best.ar) best = { ar, r: [[a, b], [e, b], [e, f], [a, f]].map(([x, y]) => [x * c - y * s, x * s + y * c]) }; }
    return best.r;
  }
  function shrink(r, want) { const k = Math.min(1, Math.sqrt(want / Math.abs(G.area(r)))), c = G.centroid(r); return r.map(p => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]); }

  return { MISS, inflate, unpack, covers, series, read, suggest, pixels, ringUtm, day };
})();
if (typeof module !== 'undefined') module.exports = Sat;
