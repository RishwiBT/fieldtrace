// Sentinel-1 radar. Radar sees through cloud. Open water sends little back, a standing crop sends more.
// Values are backscatter (sigma nought) in decibels, averaged over the plot. Sample area: packed readings. Anywhere else: read live from the open archive.
const Radar = (() => {
  const B = 'https://sentinel-s1-l1c.s3.eu-central-1.amazonaws.com/'; let pack;
  const G = typeof Geo !== 'undefined' ? Geo : require('./geo.js'), S = typeof Sat !== 'undefined' ? Sat : require('./sat.js');
  const db = v => 10 * Math.log10(v);
  const load = () => pack ||= fetch('data/radar.json').then(r => { if (!r.ok) throw Error('radar'); return r.json(); }).then(async j => { const raw = await S.inflate(j.z), a = j.n * j.n; j.vv = []; j.vh = []; j.dates.forEach((_, i) => { j.vv.push(raw.subarray(i * 2 * a, (i * 2 + 1) * a)); j.vh.push(raw.subarray((i * 2 + 1) * a, (i * 2 + 2) * a)); }); delete j.z; return j; }).catch(e => { pack = null; throw e; });
  function stored(j, ringLl) {
    const ring = S.ringUtm(ringLl, j.zone); let px = S.pixels(j, ring, 14); if (px.length < 6) px = S.pixels(j, ring, 0); if (px.length < 3) return null;
    const mean = b => +db(px.reduce((s, p) => s + 10 ** ((b[p] / 8 - 32) / 10), 0) / px.length).toFixed(1);
    return { n: px.length, pts: j.dates.map((date, i) => ({ date, vv: mean(j.vv[i]), vh: mean(j.vh[i]) })) };
  }
  // ---- live reading ----
  async function names(day, sat, hour) { const [y, m, d] = day.split('-'), r = await fetch(`${B}?list-type=2&delimiter=/&prefix=GRD/${y}/${+m}/${+d}/IW/DV/${sat}_IW_GRDH_1SDV_${y}${m}${d}T${hour}`); if (!r.ok) throw Error('archive'); return [...(await r.text()).matchAll(/<Prefix>([^<]+\/)<\/Prefix><\/CommonPrefixes>/g)].map(x => x[1]); }
  const inside = (lon, lat, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > lat) !== (r[j][1] > lat) && lon < (r[j][0] - r[i][0]) * (lat - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  async function covers(p, lat, lon) { const r = await fetch(`${B}${p}productInfo.json`); if (!r.ok) return false; return (await r.json()).footprint.coordinates.some(g => inside(lon, lat, g[0])); }
  async function pool(list, n, f) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await f(list[k]).catch(() => null); } })); return out; }
  const back = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  // The satellite crosses a place at nearly the same local time, morning or evening, and comes back on the same track every 12 days.
  async function passes(lat, lon, from, want, tell) {
    const off = Math.asin(Math.tan(lat * Math.PI / 180) / 6.96) * 12 / Math.PI, utc = [5.7 + off, 18.32 - off].map(l => (l - lon / 15 + 24) % 24);
    for (let start = 0; start < 26; start += 13) {
      const ask = []; for (let d = start; d < start + 13; d++) for (const s of ['S1C', 'S1D', 'S1A']) for (const h of new Set(utc.flatMap(u => [Math.floor(u - .16), Math.floor(u + .16)]))) ask.push([back(from, d), s, String((h + 24) % 24).padStart(2, '0')]);
      tell?.(`Looking through ${ask.length} short lists of radar passes`);
      const l = (await pool(ask, 10, a => names(...a))).flat().filter(p => { if (!p) return false; const m = /T(\d\d)(\d\d)(\d\d)_/.exec(p), h = +m[1] + m[2] / 60 + m[3] / 3600; return utc.some(u => Math.abs(h - u) < .16); });
      const hit = (await pool(l, 10, async p => await covers(p, lat, lon) && p)).filter(Boolean).sort((a, b) => dateOf(a) < dateOf(b) ? 1 : -1); if (!hit.length) continue;
      const out = [hit[0]], m = /(S1.)_IW_GRDH_1SDV_\d{8}T(\d\d)(\d\d)/.exec(hit[0]);
      for (let k = 1; k < want + 4 && out.length < want; k++) { const d = back(dateOf(hit[0]), 12 * k), c = (await names(d, m[1], m[2]).catch(() => [])).filter(p => Math.abs(+/T\d\d(\d\d)\d\d_/.exec(p)[1] - +m[3]) <= 1); const ok = (await pool(c, 6, async p => await covers(p, lat, lon) && p)).filter(Boolean)[0]; if (ok) out.push(ok); }
      return out;
    }
    return [];
  }
  const dateOf = p => p.replace(/.*1SDV_(\d{4})(\d\d)(\d\d)T.*/, '$1-$2-$3');
  async function one(p, ringLl, pol) {
    const im = await (await (await Live.load()).fromUrl(`${B}${p}measurement/iw-${pol}.tiff`, { blockSize: 262144 })).getImage(), tp = im.getTiePoints(), cols = [...new Set(tp.map(t => t.i))].sort((a, b) => a - b), rows = [...new Set(tp.map(t => t.j))].sort((a, b) => a - b), at = (r, c) => { const t = tp[r * cols.length + c]; return [t.x, t.y]; };
    const ll = (i, j) => { let c = cols.findIndex((v, k) => i < cols[k + 1]), r = rows.findIndex((v, k) => j < rows[k + 1]); if (c < 0) c = i < cols[0] ? 0 : cols.length - 2; if (r < 0) r = j < rows[0] ? 0 : rows.length - 2; const u = (i - cols[c]) / (cols[c + 1] - cols[c]), v = (j - rows[r]) / (rows[r + 1] - rows[r]), a = at(r, c), b = at(r, c + 1), d = at(r + 1, c), e = at(r + 1, c + 1); return [0, 1].map(k => a[k] * (1 - u) * (1 - v) + b[k] * u * (1 - v) + d[k] * (1 - u) * v + e[k] * u * v); };
    let g = [im.getWidth() / 2, im.getHeight() / 2]; const inv = ([lat, lon]) => { let [i, j] = g; for (let t = 0; t < 15; t++) { const f = ll(i, j), a = ll(i + 10, j), b = ll(i, j + 10), A = (a[0] - f[0]) / 10, C = (a[1] - f[1]) / 10, H = (b[0] - f[0]) / 10, D = (b[1] - f[1]) / 10, x = lon - f[0], y = lat - f[1], q = A * D - H * C, di = (x * D - H * y) / q, dj = (A * y - C * x) / q; i += di; j += dj; if (Math.abs(di) + Math.abs(dj) < .02) break; } return g = [i, j]; };
    const r = ringLl.map(inv), bx = G.bbox(r), w = [Math.floor(bx[0]), Math.floor(bx[1]), Math.ceil(bx[2]) + 1, Math.ceil(bx[3]) + 1]; if (w[0] < 0 || w[1] < 0 || w[2] > im.getWidth() || w[3] > im.getHeight()) return null;
    const v = (await im.readRasters({ window: w }))[0], W = w[2] - w[0], x = await (await fetch(`${B}${p}annotation/calibration/calibration-iw-${pol}.xml`, { headers: { Range: 'bytes=0-60000' } })).text(), px = /<pixel[^>]*>([^<]+)/.exec(x)[1].trim().split(' ').map(Number), sg = /<sigmaNought[^>]*>([^<]+)/.exec(x)[1].trim().split(' ').map(Number), lut = i => { let k = px.findIndex((_, q) => i < px[q + 1]); if (k < 0) k = px.length - 2; const u = (i - px[k]) / (px[k + 1] - px[k]); return sg[k] * (1 - u) + sg[k + 1] * u; };
    let s = 0, n = 0; for (let j = w[1]; j < w[3]; j++) for (let i = w[0]; i < w[2]; i++) if (G.inside([i + .5, j + .5], r)) { const d = v[(j - w[1]) * W + i - w[0]]; if (d) { s += (d / lut(i)) ** 2; n++; } }
    return n > 20 ? { v: +db(s / n).toFixed(1), n } : null;
  }
  async function live(ringLl, tell, want = 4, from = new Date().toISOString().slice(0, 10)) { // newest passes over a plot, both polarisations
    const c = ringLl.reduce((a, q) => [a[0] + q[0] / ringLl.length, a[1] + q[1] / ringLl.length], [0, 0]), l = await passes(c[0], c[1], from, want, tell); if (!l.length) throw Error('none'); let k = 0;
    const pts = await pool(l, 2, async p => { const [vv, vh] = await Promise.all(['vv', 'vh'].map(q => one(p, ringLl, q))); tell?.(`Read ${++k} of ${l.length} radar passes`); return vv && vh && { date: dateOf(p), vv: vv.v, vh: vh.v, n: vv.n }; }), ok = pts.filter(Boolean).sort((a, b) => a.date < b.date ? -1 : 1);
    if (!ok.length) throw Error('small'); return { n: ok[0].n, live: true, pts: ok };
  }
  function read(r) { // the lowest reading that is followed by a clear rise
    const p = r.pts; let best = null; for (let i = 0; i < p.length - 1; i++) { const up = Math.max(...p.slice(i + 1).map(q => q.vh)) - p[i].vh; if (up >= 3.5 && (!best || p[i].vh < best.low.vh)) best = { low: p[i], up }; } return best;
  }
  return { load, stored, live, passes, read, dateOf };
})();
if (typeof module !== 'undefined') module.exports = Radar;
