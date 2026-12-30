// Reads Sentinel-2 straight from the open AWS archive for any place outside the built-in area.
// Works where the page may reach the internet (a hosted copy). Inside Claude the network is closed and this fails cleanly.
const Live = (() => {
  const B = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/', N = 128, PX = 10; let lib;
  const load = () => lib ||= new Promise((ok, no) => { if (self.GeoTIFF) return ok(self.GeoTIFF); const s = document.createElement('script'); s.src = 'js/geotiff.js'; s.onload = () => self.GeoTIFF ? ok(self.GeoTIFF) : no(Error('reader')); s.onerror = () => no(Error('reader')); document.head.append(s); });
  function tile(lat, lon) { const z = Geo.zoneOf(lon), [e, n] = Geo.toUtm(lat, lon, z); return { z, e, n, band: 'CDEFGHJKLMNPQRSTUVWX'[Math.floor((lat + 80) / 8)], sq: ['STUVWXYZ', 'ABCDEFGH', 'JKLMNPQR'][z % 3][Math.floor(e / 1e5) - 1] + 'ABCDEFGHJKLMNPQRSTUV'[(Math.floor(n / 1e5) + (z % 2 ? 0 : 5)) % 20] }; }
  async function pool(list, n, f) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await f(list[k], k).catch(() => null); } })); return out; }
  async function scenes(t, days, now = new Date()) {
    const months = new Map(); for (let d = 0; d <= days; d += 25) { const x = new Date(now - d * 864e5); months.set(`${x.getUTCFullYear()}/${x.getUTCMonth() + 1}`, 1); }
    const l = await Promise.all([...months.keys()].map(async m => { const r = await fetch(`${B}?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/${t.z}/${t.band}/${t.sq}/${m}/`); if (!r.ok) throw Error('archive'); return [...(await r.text()).matchAll(/<Prefix>([^<]+_L2A)\/<\/Prefix>/g)].map(x => x[1]); }));
    return l.flat().map(p => { const id = p.split('/').pop(), d = id.split('_')[2]; return { p, id, date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` }; }).filter(s => now - Date.parse(s.date) < days * 864e5).sort((a, b) => a.date < b.date ? -1 : 1);
  }
  async function block(lat, lon, tell = () => { }, days = 240) {
    const T = tile(lat, lon), x0 = Math.round((T.e - N * PX / 2) / 20) * 20, y0 = Math.round((T.n + N * PX / 2) / 20) * 20;
    const list = await scenes(T, days); if (!list.length) throw Error('none');
    const G = await load(); tell({ step: 'list', n: list.length }); let done = 0;
    const win = async (s, b) => { const im = await (await G.fromUrl(`${B}${s.p}/${s.id.split('/').pop()}/${b}.tif`.replace(`${s.id}/${s.id}`, s.id))).getImage(), r = im.getResolution()[0], o = im.getOrigin(), c = Math.round((x0 - o[0]) / r), t = Math.round((o[1] - y0) / r), n = N * PX / r; return im.readRasters({ window: [c, t, c + n, t + n], fillValue: 0 }); };
    const got = (await pool(list, 6, async s => {
      try {
        const m = (await win(s, 'SCL'))[0], ok = Uint8Array.from(m, v => [2, 4, 5, 6, 7, 11].includes(v) ? 1 : 0), clear = ok.reduce((a, v) => a + v, 0) / ok.length; if (clear < .3) return null;
        const [red, nir, sw] = (await Promise.all(['B04', 'B08', 'B11'].map(b => win(s, b)))).map(a => a[0]), nd = new Uint8Array(N * N), lw = new Uint8Array(N * N / 4), h = N / 2;
        for (let i = 0; i < N * N; i++) { const q = (Math.floor(i / N) >> 1) * h + ((i % N) >> 1), a = nir[i], b = red[i]; nd[i] = ok[q] && a + b > 0 ? Math.max(0, Math.min(120, Math.round(((a - b) / (a + b) + .2) * 100))) : 255; }
        for (let q = 0; q < h * h; q++) { const i = Math.floor(q / h) * 2 * N + (q % h) * 2, a = (nir[i] + nir[i + 1] + nir[i + N] + nir[i + N + 1]) / 4, b = sw[q]; lw[q] = ok[q] && a + b > 0 ? Math.max(0, Math.min(200, Math.round(((a - b) / (a + b) + 1) * 100))) : 255; }
        return { s, nd, lw, clear };
      } finally { tell({ step: 'read', done: ++done, n: list.length }); }
    })).filter(Boolean);
    const by = new Map(); got.forEach(g => { if (!by.has(g.s.date) || by.get(g.s.date).clear < g.clear) by.set(g.s.date, g); }); const days2 = [...by.values()];
    if (days2.length < 3) throw Error('cloud');
    const best = days2.filter(g => g.clear > .97), pick = [0, .33, .66, 1].map(f => best[Math.round(f * (best.length - 1))]).filter((g, i, a) => g && a.indexOf(g) === i), imgs = {};
    await pool(pick, 4, async g => { imgs[g.s.date] = await win(g.s, 'TCI').then(a => { const d = new Uint8ClampedArray(N * N * 4); for (let i = 0; i < N * N; i++) { d[i * 4] = a[0][i]; d[i * 4 + 1] = a[1][i]; d[i * 4 + 2] = a[2][i]; d[i * 4 + 3] = 255; } return d; }); });
    return { id: 'b' + x0 + '_' + y0, zone: T.z, x0, y0, n: N, px: PX, dates: days2.map(g => g.s.date), scenes: days2.map(g => g.s.id), nd: days2.map(g => g.nd), lw: days2.map(g => g.lw), images: Object.keys(imgs).sort(), rgb: imgs, looked: list.length };
  }
  return { block, tile, scenes, load };
})();
if (typeof module !== 'undefined') module.exports = Live;
