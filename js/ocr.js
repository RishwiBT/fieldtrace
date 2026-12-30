// Reads text and QR codes from a photo, on the phone. The picture is never sent anywhere and never saved.
const Ocr = (() => {
  const got = {}, script = u => got[u] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { delete got[u]; no(Error('load')); }; document.head.append(s); });
  let worker, tell = () => { };
  const ready = () => worker ||= script('js/ocr/tesseract.min.js').then(() => { const b = new URL('js/ocr/', document.baseURI).href; return Tesseract.createWorker('eng', 1, { workerPath: b + 'worker.min.js', corePath: b + 'tesseract-core-simd-lstm.wasm.js', langPath: b.slice(0, -1), workerBlobURL: false, logger: m => tell(m) }); }).catch(e => { worker = null; throw e; });
  async function bitmap(src, max) { // any picture -> a canvas no larger than max
    if (src instanceof HTMLCanvasElement) return src; const u = URL.createObjectURL(src); try { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }), k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); }
  }
  async function read(src, say = () => { }) {
    tell = m => { if (m.status === 'recognizing text') say(`Reading the picture, ${Math.round(m.progress * 100)}%`); else say('Getting the reader ready, about 6 MB the first time'); };
    const c = await bitmap(src, 2200), w = await ready(), r = await w.recognize(c); return r.data.text;
  }
  async function qr(src) {
    if (self.BarcodeDetector) try { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(await bitmap(src, 4000)); if (r[0]?.rawValue) return r[0].rawValue; } catch { }
    await script('js/ocr/jsqr.js'); for (const m of [1600, 2600, 1000]) { const c = await bitmap(src, m), d = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = jsQR(d.data, d.width, d.height); if (r?.data) return r.data; } return null;
  }
  return { read, qr };
})();
