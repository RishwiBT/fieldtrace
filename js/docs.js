// Does the ID agree with the land paper? Everything here runs on the phone. Only the last 4 digits of an ID are ever kept.
// This compares what two papers say. It does not prove who a person is or who owns the land.
const Docs = (() => {
  const TITLES = /\b(shri|sri|smt|kum|kumari|mr|mrs|ms|dr|late|s\/o|w\/o|d\/o|c\/o|so|wo|do|co)\b/g;
  const clean = s => String(s || '').toLowerCase().replace(/[.,()]/g, ' ').replace(TITLES, ' ').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  // Indian names are spelled many ways in English letters, so common pairs are folded together first.
  const fold = w => w.replace(/ph/g, 'f').replace(/([tdkgbcsj])h/g, '$1').replace(/ee|ii|ie|y/g, 'i').replace(/oo|uu|ou/g, 'u').replace(/aa/g, 'a').replace(/w/g, 'v').replace(/x/g, 'ks').replace(/z/g, 'j').replace(/ck|q/g, 'k').replace(/(.)\1+/g, '$1').replace(/(iah|aiah|ayya|aia)$/, 'aya');
  function lev(a, b) { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = t; } } return d[b.length]; }
  const like = (a, b) => { if (a === b) return 1; if (a.length === 1 || b.length === 1) return a[0] === b[0] ? .9 : 0; const m = Math.max(a.length, b.length); return 1 - lev(a, b) / m; };
  function name(a, b) { // -> match, close, differs, missing
    const x = clean(a), y = clean(b); if (!x || !y) return { v: 'missing' }; if (x === y) return { v: 'match', s: 1 };
    let p = x.split(' '), q = y.split(' '); if (p.length > q.length) [p, q] = [q, p]; const left = q.map(fold); let sum = 0, full = 0;
    if (fold(p.join('')) === fold(q.join(''))) return { v: 'match', s: 1, note: 'Same name, spaced or spelled a little differently.' };
    for (const w of p.map(fold)) { let bi = -1, bs = 0; left.forEach((t, i) => { const s = like(w, t); if (s > bs) { bs = s; bi = i; } }); sum += bs; if (bs > .74 && w.length > 1 && left[bi]?.length > 1) full++; if (bi >= 0) left.splice(bi, 1); }
    const s = sum / p.length, extra = left.filter(w => w.length > 1).length;
    if (s >= .97 && full && !extra) return { v: 'match', s, note: 'Same name. One paper uses initials or a different spelling.' };
    if (s >= .74 && full) return { v: 'close', s, note: extra ? 'One paper carries an extra name.' : 'The spelling differs. Ask the farmer if this is the same person.' };
    return { v: 'differs', s, note: 'These read as two different names.' };
  }
  const survey = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '/').replace(/^\/|\/$/g, '').replace(/(\d)([A-Z])/g, '$1/$2');
  function acres(s, unit) { // "2.5", "2-20" and "2 acres 20 guntas" (40 guntas make an acre), "1.2 ha"
    const t = String(s || '').toLowerCase().trim(); if (!t) return null; let m;
    if (m = /([\d.]+)\s*(ha\b|hect)/.exec(t)) return +(m[1] * 2.47105).toFixed(2); if (unit === 'ha' && +t) return +(t * 2.47105).toFixed(2);
    if (m = /(\d+)\s*(?:ac\w*\.?)?\s*[-– ,]\s*(\d+)\s*(?:g\w*)?/.exec(t)) return +(+m[1] + m[2] / 40).toFixed(2); if (m = /([\d.]+)\s*(g|gun)/.exec(t)) return +(m[1] / 40).toFixed(2); return m = /[\d.]+/.exec(t) ? parseFloat(t.replace(/[^\d.]/g, '')) || null : null;
  }
  function compare(id, land, f, plots) { // id, land: what the papers say. f, plots: what the app has.
    const r = [], add = (k, label, a, b, x) => r.push({ k, label, a: a || '', b: b || '', ...x });
    add('name', 'Name', id.name, land.owner, name(id.name, land.owner)); add('father', 'Father or husband', id.father, land.father, name(id.father, land.father)); { const v = name(id.village, land.village); add('village', 'Village', id.village, land.village, { ...v, note: v.v === 'differs' ? 'These read as two different places.' : v.note }); }
    if (f) { add('reg', 'ID against this app', id.name, [f.fname, f.last].filter(Boolean).join(' '), name(id.name, [f.fname, f.last].filter(Boolean).join(' '))); if (f.id4 && id.last4) add('last4', 'ID, last 4 digits', id.last4, f.id4, { v: id.last4 === f.id4 ? 'match' : 'differs', note: id.last4 === f.id4 ? '' : 'The app holds other digits for this farmer.' }); }
    const a = acres(land.acres); if (plots?.length && a) { const w = plots.reduce((s, p) => s + (+p.area || 0), 0), over = w > a * 1.05; add('area', 'Land on paper against plots', `${a} acres on paper`, `${+w.toFixed(2)} acres in the app`, { v: over ? 'differs' : 'match', note: over ? 'The plots add up to more land than the paper shows. There may be a second paper or a lease.' : '' }); }
    if (land.survey && plots?.some(p => p.survey)) { const s = survey(land.survey), l = plots.map(p => p.survey).filter(Boolean), ok = l.some(q => survey(q) === s); add('survey', 'Survey number', land.survey, l.join(', '), { v: ok ? 'match' : 'differs', note: ok ? '' : 'No plot of this farmer carries the survey number on the paper.' }); }
    const n = v => r.filter(x => x.v === v).length; return { rows: r, differs: n('differs'), close: n('close'), missing: n('missing'), v: n('differs') ? 'differs' : n('close') || n('missing') ? 'close' : 'match' };
  }
  // ---- turning recognised text into fields ----
  const after = (t, x) => { const m = x.exec(t); return m ? m[1].replace(/\s{2,}.*/, '').replace(/[|_]+/g, ' ').trim() : ''; };
  function idFrom(text) {
    const t = text.replace(/\r/g, ''), L = t.split('\n').map(s => s.trim()).filter(Boolean), num = /(?:\d{4}|[xX*]{4})[ -]?(?:\d{4}|[xX*]{4})[ -]?(\d{4})\b/.exec(t), di = L.findIndex(s => /\b(dob|birth|year)\b/i.test(s));
    let nm = after(t, /^\s*(?:full )?name\s*[:.\-]?\s*(.+)$/im); if (!nm && di > 0) nm = L[di - 1].replace(/[^A-Za-z .]/g, '').trim();
    return { name: nm, father: after(t, /(?:father|husband|guardian)(?:'?s)?(?: name)?\s*[:.\-]\s*(.+)/i) || after(t, /\b[SDWC]\s?\/\s?[O0]\s*[:.\-]?\s*([A-Za-z .]+)/i), village: after(t, /\b(?:village|vill|vtc)\s*[:.\-]\s*([A-Za-z0-9 ]+)/i), last4: num ? num[1] : '' };
  }
  function landFrom(text) {
    const t = text.replace(/\r/g, ''); return { owner: after(t, /(?:owner|pattadar|khatedar|holder)(?:'?s)?(?: name)?\s*[:.\-]\s*(.+)/i) || after(t, /^\s*name\s*[:.\-]?\s*(.+)$/im), father: after(t, /(?:father|husband)(?:'?s)?(?: name)?(?: or \w+)?\s*[:.\-]\s*(.+)/i) || after(t, /\b[SDWC]\s?\/\s?[O0]\s*[:.\-]?\s*([A-Za-z .]+)/i), village: after(t, /\bvillage\s*[:.\-]\s*([A-Za-z0-9 ]+)/i), survey: after(t, /(?:survey|sy)\.?\s*(?:no|number)?\.?\s*[:.\-]\s*([A-Za-z0-9\/\- ]+)/i), acres: after(t, /(?:extent|area)[^:\n]*[:.\-]\s*([^\n]+)/i) };
  }
  // The QR code on a printed Aadhaar holds the name and address, and only the last 4 digits of the number.
  async function fromQr(raw) {
    const s = String(raw).trim();
    if (/^\d{200,}$/.test(s)) {
      let n = BigInt(s), h = n.toString(16); if (h.length % 2) h = '0' + h; const b = Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), u = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), part = []; let at = 0;
      for (let i = 0; i < u.length && part.length < 18; i++) if (u[i] === 255) { part.push(new TextDecoder('latin1').decode(u.subarray(at, i))); at = i + 1; }
      const o = /^V\d/.test(part[0]) ? 1 : 0, q = part.slice(o); return { name: q[2], father: (q[5] || '').replace(/^[SDWC]\/O:?\s*/i, ''), village: q[15] || q[6 + 6] || '', last4: (q[1] || '').slice(0, 4), qr: true };
    }
    const d = new DOMParser().parseFromString(s, 'text/xml').documentElement, g = k => d?.getAttribute?.(k) || ''; if (g('name')) return { name: g('name'), father: (g('co') || g('gname')).replace(/^[SDWC]\/O:?\s*/i, ''), village: g('vtc'), last4: g('uid').slice(-4), qr: true };
    return null;
  }
  // Invented papers for trying the check. None of these people exist.
  const SAMPLES = [
    { t: 'Two papers that agree', id: { name: 'Mallesh K Sample', father: 'Kariyappa', village: 'Demo Village A', last4: '0101' }, land: { owner: 'K. Mallesh Sample', father: 'Kariyappa', village: 'Demo Village A', survey: '101/A', acres: '10-20' }, f: 'f1' },
    { t: 'A spelling difference', id: { name: 'Savitri B Sample', father: 'Basappa', village: 'Demo Village A', last4: '0202' }, land: { owner: 'Savithramma Sample', father: 'Basapa', village: 'Demo Village A', survey: '102', acres: '5-00' }, f: 'f2' },
    { t: 'Papers that do not agree', id: { name: 'Yusuf M Sample', father: 'Ibrahim', village: 'Demo Village B', last4: '0303' }, land: { owner: 'Raghava N Sample', father: 'Narayana', village: 'Demo Village C', survey: '877/2', acres: '3-10' }, f: 'f3' },
  ];
  return { name, acres, survey, compare, idFrom, landFrom, fromQr, SAMPLES, clean, fold };
})();
if (typeof module !== 'undefined') module.exports = Docs;
