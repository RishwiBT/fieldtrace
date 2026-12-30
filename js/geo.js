// Map maths: GPS degrees <-> UTM metres, areas, outlines and KML. No outside services.
const Geo = (() => {
  const A = 6378137, F = 1 / 298.257223563, K0 = 0.9996, N = F / (2 - F);
  const R = A / (1 + N) * (1 + N ** 2 / 4 + N ** 4 / 64);
  const AL = [N / 2 - 2 / 3 * N ** 2 + 5 / 16 * N ** 3, 13 / 48 * N ** 2 - 3 / 5 * N ** 3, 61 / 240 * N ** 3];
  const BE = [N / 2 - 2 / 3 * N ** 2 + 37 / 96 * N ** 3, 1 / 48 * N ** 2 + 1 / 15 * N ** 3, 17 / 480 * N ** 3];
  const DE = [2 * N - 2 / 3 * N ** 2 - 2 * N ** 3, 7 / 3 * N ** 2 - 8 / 5 * N ** 3, 56 / 15 * N ** 3];
  const rad = Math.PI / 180, ACRE = 4046.8564224;
  const zoneOf = lon => Math.floor((lon + 180) / 6) + 1;

  function toUtm(lat, lon, zone = zoneOf(lon)) {
    const p = lat * rad, l = (lon - (zone * 6 - 183)) * rad, e = 2 * Math.sqrt(N) / (1 + N);
    const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)));
    const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
    let x = eta, y = xi;
    AL.forEach((a, i) => { const j = 2 * (i + 1); x += a * Math.cos(j * xi) * Math.sinh(j * eta); y += a * Math.sin(j * xi) * Math.cosh(j * eta); });
    return [500000 + K0 * R * x, K0 * R * y + (lat < 0 ? 1e7 : 0)];
  }
  function toLl(E, No, zone) {
    const xi0 = No / (K0 * R), eta0 = (E - 500000) / (K0 * R);
    let xi = xi0, eta = eta0;
    BE.forEach((b, i) => { const j = 2 * (i + 1); xi -= b * Math.sin(j * xi0) * Math.cosh(j * eta0); eta -= b * Math.cos(j * xi0) * Math.sinh(j * eta0); });
    const chi = Math.asin(Math.sin(xi) / Math.cosh(eta));
    let p = chi; DE.forEach((d, i) => p += d * Math.sin(2 * (i + 1) * chi));
    return [p / rad, zone * 6 - 183 + Math.atan2(Math.sinh(eta), Math.cos(xi)) / rad];
  }
  const scaleAt = E => K0 * (1 + ((E - 500000) / (A * K0)) ** 2 / 2);

  // All polygons below are open rings of [east, north] in metres.
  function area(r) {
    let s = 0; for (let i = 0; i < r.length; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % r.length]; s += a * d - c * b; }
    return r.length < 3 ? 0 : Math.abs(s / 2) / scaleAt(r[0][0]) ** 2;
  }
  function centroid(r) {
    let s = 0, x = 0, y = 0; const [ox, oy] = r[0];
    for (let i = 0; i < r.length; i++) {
      const a = r[i][0] - ox, b = r[i][1] - oy, n = r[(i + 1) % r.length], c = n[0] - ox, d = n[1] - oy, k = a * d - c * b;
      s += k; x += (a + c) * k; y += (b + d) * k;
    }
    if (Math.abs(s) < 1e-6) return [r.reduce((q, p) => q + p[0], 0) / r.length, r.reduce((q, p) => q + p[1], 0) / r.length];
    return [ox + x / (3 * s), oy + y / (3 * s)];
  }
  function inside([x, y], r) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  }
  const bbox = r => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))];
  function overlap(a, b) { // shared area in square metres, counted on a fine grid
    const p = bbox(a), q = bbox(b), x0 = Math.max(p[0], q[0]), y0 = Math.max(p[1], q[1]), x1 = Math.min(p[2], q[2]), y1 = Math.min(p[3], q[3]);
    if (x1 <= x0 || y1 <= y0) return 0;
    const n = 70, dx = (x1 - x0) / n, dy = (y1 - y0) / n; let k = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = [x0 + (i + .5) * dx, y0 + (j + .5) * dy]; if (inside(t, a) && inside(t, b)) k++; }
    return k * dx * dy;
  }
  function crosses(r) { // does the outline cross itself
    const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    for (let i = 0; i < r.length; i++) for (let j = i + 2; j < r.length; j++) {
      if (i === 0 && j === r.length - 1) continue;
      const a = r[i], b = r[i + 1], c = r[j], d = r[(j + 1) % r.length];
      if (o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)) return true;
    }
    return false;
  }
  function segDist(p, a, b) {
    const vx = b[0] - a[0], vy = b[1] - a[1], l = vx * vx + vy * vy;
    const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l)) : 0;
    return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
  }
  function thin(line, tol) {
    if (line.length < 3) return line;
    let m = 0, k = 0; for (let i = 1; i < line.length - 1; i++) { const d = segDist(line[i], line[0], line[line.length - 1]); if (d > m) { m = d; k = i; } }
    return m > tol ? [...thin(line.slice(0, k + 1), tol).slice(0, -1), ...thin(line.slice(k), tol)] : [line[0], line[line.length - 1]];
  }
  function simplify(r, tol) {
    if (r.length < 5) return r;
    let far = 0, m = 0; r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > m) { m = d; far = i; } });
    const out = [...thin(r.slice(0, far + 1), tol).slice(0, -1), ...thin([...r.slice(far), r[0]], tol).slice(0, -1)];
    return out.length < 3 ? r : out;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  function kml(items, name) { // items: {name, note, data:{}, ring:[[lat,lon]], point:[lat,lon], color}
    const pm = items.map(i => {
      const ring = i.ring?.length > 2 ? [...i.ring, i.ring[0]].map(([a, b]) => `${b.toFixed(7)},${a.toFixed(7)},0`).join(' ') : '';
      return `<Placemark><name>${esc(i.name)}</name><description>${esc(i.note)}</description><Style><LineStyle><color>ff2fd0ff</color><width>2</width></LineStyle><PolyStyle><color>402fd0ff</color></PolyStyle></Style><ExtendedData>${Object.entries(i.data || {}).map(([k, v]) => `<Data name="${esc(k)}"><value>${esc(v)}</value></Data>`).join('')}</ExtendedData>${ring ? `<Polygon><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon>` : `<Point><coordinates>${i.point[1].toFixed(7)},${i.point[0].toFixed(7)},0</coordinates></Point>`}</Placemark>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(name)}</name>\n${pm}\n</Document></kml>\n`;
  }
  function readKml(text) { // first polygon in the file, as [[lat, lon]]
    const d = new DOMParser().parseFromString(text, 'text/xml');
    const c = [...d.getElementsByTagName('*')].filter(e => e.localName === 'coordinates').map(e => e.textContent.trim().split(/\s+/).map(t => t.split(',').map(Number)).filter(t => isFinite(t[0]) && isFinite(t[1]))).find(l => l.length > 3);
    if (!c) return null;
    const r = c.map(([lon, lat]) => [lat, lon]), e = r.length - 1;
    if (r[0][0] === r[e][0] && r[0][1] === r[e][1]) r.pop();
    return r;
  }
  return { ACRE, toUtm, toLl, zoneOf, area, centroid, inside, bbox, overlap, crosses, simplify, segDist, dist, kml, readKml };
})();
if (typeof module !== 'undefined') module.exports = Geo;
