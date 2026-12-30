{
  // ---------- state ----------
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], M = Model, KEY = 'fieldtrace-v2';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = v => (+v).toLocaleString('en-IN', { maximumFractionDigits: 1 }), dm = Rules.dm;
  let S, blocks = [], areaErr = '', map = null, audit = null, layer = '2026-12-28', me = null, watch = null, dl;
  const app = $('#app');

  function saveNow() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('This phone is not keeping the records. Export before you close the page.'); } }
  let sv; const save = () => { clearTimeout(sv); sv = setTimeout(saveNow, 250); };
  addEventListener('pagehide', saveNow);
  function toast(t, ms = 4200) { const b = $('#toast'); b.innerHTML = `<div>${esc(t)}</div>`; clearTimeout(toast.t); toast.t = setTimeout(() => b.innerHTML = '', ms); }

  // Photos and downloaded map squares are too big for localStorage, so they sit in IndexedDB on this phone.
  const mem = new Map();
  const idb = new Promise(ok => { try { const r = indexedDB.open('fieldtrace', 1); r.onupgradeneeded = () => { r.result.createObjectStore('photos'); r.result.createObjectStore('blocks'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
  const store = { async put(t, k, v) { mem.set(t + k, v); const d = await idb; if (d) try { d.transaction(t, 'readwrite').objectStore(t).put(v, k); } catch { } }, async get(t, k) { if (mem.has(t + k)) return mem.get(t + k); const d = await idb; if (!d) return null; return new Promise(ok => { const r = d.transaction(t).objectStore(t).get(k); r.onsuccess = () => { if (r.result) mem.set(t + k, r.result); ok(r.result); }; r.onerror = () => ok(null); }); }, async all(t) { const d = await idb; if (!d) return [...mem].filter(([k]) => k.startsWith(t)).map(([, v]) => v); return new Promise(ok => { const r = d.transaction(t).objectStore(t).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ok([]); }); } };

  function hydrate(b) { // turn stored colour bytes into pictures the map can draw
    const c = {}; b.src = d => b.rgb ? (c[d] ||= (() => { const e = document.createElement('canvas'); e.width = e.height = b.n; e.getContext('2d').putImageData(new ImageData(b.rgb[d], b.n, b.n), 0, 0); return e; })()) : `data/img-${d}.jpg`; return b;
  }
  async function loadArea() {
    try {
      const r = await fetch('data/area.json'); if (!r.ok) throw 0; const rd = r.body.getReader(), parts = []; let got = 0;
      for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; const p = $('#loading'); if (p) p.textContent = `Loading satellite readings, ${(got / 1e6).toFixed(1)} MB`; }
      const j = JSON.parse(await new Blob(parts).text()); blocks.unshift(hydrate(Sat.unpack(j, await Sat.inflate(j.z))));
      (await store.all('blocks')).forEach(b => { if (!blocks.some(x => x.id === b.id)) blocks.push(hydrate(b)); });
      let ch = 0; S.plots.forEach(p => { if (p.confirmed && !p.sat && p.night === 'done') { readPlot(p); ch = 1; } }); if (ch) save();
    } catch { areaErr = 'The satellite readings did not load. Check the connection and reopen the page.'; }
  }
  const blockFor = p => { const c = M.center(p); return c && blocks.find(b => Sat.covers(b, c)); };
  function readPlot(p) { const b = blockFor(p); if (!b || !p.ring) return false; const s = Sat.series(b, p.ring); p.sat = { at: M.today(), dates: b.dates.length, px: s.px, pts: s.pts.filter(q => q.ok).map(({ date, ndvi, lswi }) => ({ date, ndvi, lswi })), read: Sat.read(s) }; return true; }

  const farmer = p => M.farmerOf(S, p), plotOf = id => S.plots.find(p => p.id === id), issues = () => Rules.all(S).filter(c => !c.kept), real = l => l.filter(c => c.sev !== 'todo');
  const worst = (id, l = issues()) => ['bad', 'warn', 'todo'].find(v => l.some(c => (c.pid === id || c.other === id) && c.sev === v)) || 'ok';
  const COL = { bad: '#f0907c', warn: '#e3b56c', todo: '#efe8de', ok: '#8cc48f' };
  const touch = () => { save(); badge(); };
  function badge() { const n = real(issues()).length; $('#badge').textContent = n; $('#badge').hidden = !n; }

  // ---------- small pieces ----------
  const I = { back: '<path d="M15 5l-7 7 7 7"/>', gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>', go: '<path d="M9 5l7 7-7 7"/>' };
  const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
  const dot = v => `<i class="dot ${v}"></i>`;
  const issue = (c, o = {}) => { const p = plotOf(c.pid), f = p ? farmer(p) : S.farmers.find(x => x.id === c.fid); return `<article class="issue ${c.sev}" data-id="${esc(c.id || '')}"><h3>${dot(c.sev)}<span>${esc(c.title)}</span></h3><p class="small dim">${esc(c.why)}</p>${o.where && f ? `<p class="tag">${esc(M.fullName(f))}${p ? `, plot ${esc(p.no)}` : ''}${c.from ? ' · <span class="sat">from satellite</span>' : ''}</p>` : ''}${o.act ? `<div class="row wrap">${c.fix ? `<button class="btn sm go" data-do="fix">${esc(c.fix.label)}</button>` : ''}${p || c.fid ? `<button class="btn sm" data-do="open">${c.eid ? 'Open record' : !p ? 'Open the papers' : c.to === 'land' ? 'Open the land check' : c.to === 'outline' ? 'Open outline' : c.to === 'harvest' ? 'Add harvest' : c.to === 'water' ? 'Add photo' : 'Open plot'}</button>` : ''}${c.sev !== 'todo' ? '<button class="btn sm" data-do="keep">Keep as is</button>' : ''}</div>` : ''}${o.live && c.fix ? `<button type="button" class="btn sm go" data-live='${esc(JSON.stringify(c.fix.set || {}))}'>${esc(c.fix.label)}</button>` : ''}</article>`; };

  // ---------- form engine ----------
  // def: {k, label, t: text|num|date|sel|yn|tel|dose, unit, opts, when, req}
  function control(d, o, pre) {
    const id = `${pre}-${d.k}`, v = o[d.k] ?? '', lab = `${esc(d.label)}${d.req ? '' : ' <span class="tag">optional</span>'}`;
    if (d.t === 'yn') return `<div class="gap"><span class="dim small">${esc(d.label)}</span><div class="seg" role="group" aria-label="${esc(d.label)}">${[['Yes', 1], ['No', 0]].map(([t, b]) => `<button type="button" data-yn="${d.k}" value="${b}" aria-pressed="${!!v === !!b}">${t}</button>`).join('')}</div></div>`;
    if (d.t === 'sel') { const l = d.opts || M.opt(d.k), has = v === '' || l.includes(v); return `<label class="f" for="${id}"><span>${lab}</span><select id="${id}" data-k="${d.k}"><option value="">Choose</option>${(has ? l : [v, ...l]).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`; }
    const unit = d.t === 'dose' ? (o.per === 'plot' ? 'whole plot' : 'per acre') : d.unit;
    const type = { num: 'inputmode="decimal"', dose: 'inputmode="decimal"', signed: 'inputmode="text"', date: 'type="date"', tel: 'inputmode="numeric" maxlength="' + (d.max || 10) + '"' }[d.t] || '';
    const f = `<label class="f" for="${id}"><span>${lab}</span><span class="u"><input id="${id}" data-k="${d.k}" ${type} value="${esc(v)}" autocomplete="off"${d.list ? ` list="${id}-l"` : ''}${d.ph ? ` placeholder="${esc(d.ph)}"` : ''}>${unit ? `<em>${esc(unit)}</em>` : ''}</span>${d.list ? `<datalist id="${id}-l">${d.list.map(x => `<option>${esc(x)}</option>`).join('')}</datalist>` : ''}</label>`;
    return d.t === 'dose' ? `<div class="gap">${f}<div class="seg" role="group" aria-label="Quantity is for">${[['acre', 'Per acre'], ['plot', 'Whole plot']].map(([b, t]) => `<button type="button" data-per="${b}" aria-pressed="${(o.per || 'acre') === b}">${t}</button>`).join('')}</div></div>` : f;
  }
  const fields = (l, o, pre, two) => { const a = l.filter(d => !d.when || d.when(o)); return two ? `<div class="two">${a.map(d => control(d, o, pre)).join('')}</div>` : a.map(d => control(d, o, pre)).join(''); };
  function wire(root, o, again, live) { // writes what is typed into o
    root.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; o[k] = e.target.value; live?.(k); });
    root.addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; o[k] = e.target.value; if (e.target.tagName === 'SELECT') again(k); live?.(k); });
    root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.yn) { o[b.dataset.yn] = b.value === '1'; again(b.dataset.yn); } else if (b.dataset.per) { o.per = b.dataset.per; again('per'); } else if (b.dataset.live) { Object.assign(o, JSON.parse(b.dataset.live)); o.per = 'acre'; again('fix'); } });
  }
  const D = (k, label, t = 'text', x = {}) => ({ k, label, t, ...x });
  const FARMER = [
    [D('prefix', 'Title', 'sel', { req: 1 }), D('gender', 'Gender', 'sel', { req: 1 })], [D('fname', 'Name', 'text', { req: 1 })], [D('last', 'Surname', 'text', { req: 1 })], [D('father', 'Father or husband name', 'text', { req: 1 })],
    [D('age', 'Age', 'num', { req: 1 }), D('mobile', 'Mobile', 'tel', { req: 1 })], [D('idType', 'ID proof', 'sel', { req: 1 }), D('id4', 'Last 4 digits of ID', 'tel', { max: 4, req: 1, ph: 'Only the last 4' })],
    [D('district', 'District', 'text', { req: 1 }), D('tahsil', 'Tahsil', 'text', { req: 1 })], [D('village', 'Village', 'text', { req: 1 }), D('pin', 'Pincode', 'tel', { max: 6 })], [D('addr', 'Address')]];
  const PLOT = [
    [D('area', 'Plot size in this program', 'num', { unit: 'acres', req: 1 })], [D('survey', 'Survey number', 'text'), D('landAcres', 'Acres on land paper', 'num')], [D('owned', 'Land owned', 'num', { unit: 'acres' }), D('leased', 'Land leased', 'num', { unit: 'acres' })], [D('leaseP', 'Lease period', 'num', { unit: 'years', when: o => +o.leased > 0 })],
    [D('practice', 'How the crop is grown', 'sel', { req: 1 })], [D('water', 'Water plan', 'sel', { req: 1 })], [D('soil', 'Soil', 'sel', { req: 1 }), D('ph', 'Soil pH, if tested', 'num')], [D('cid', 'Can water be let in and drained out?', 'yn')], [D('ghg', 'Are gases measured on this plot?', 'yn')]];
  const PUMP = [[D('pump', 'Does the farmer use a pump?', 'yn')], [D('pType', 'Kind of pump', 'sel', { req: 1, when: o => o.pump }), D('pStat', 'Pump is', 'sel', { req: 1, when: o => o.pump })], [D('pName', 'Make of pump', 'text', { when: o => o.pump }), D('hp', 'Horsepower', 'num', { req: 1, when: o => o.pump })], [D('outlets', 'Outlets', 'num', { req: 1, when: o => o.pump }), D('size', 'Pipe size', 'num', { unit: 'inches', req: 1, when: o => o.pump })]];
  const grid = (g, o, pre) => g.map(l => fields(l, o, pre, l.length > 1)).join('');
  const missing = (g, o) => g.flat().filter(d => d.req && (!d.when || d.when(o)) && (o[d.k] === '' || o[d.k] === undefined || o[d.k] === null)).map(d => d.label.toLowerCase());

  // ---------- map ----------
  function shapes(list = S.plots, on, labels = true) {
    const z = map?.zone || 43, l = issues();
    return list.filter(p => { const c = M.center(p); return c && Geo.zoneOf(c[1]) === z; }).map(p => { const w = worst(p.id, l), f = farmer(p), label = labels ? `${f.code.split('/').pop()} · ${p.no}` : ''; return p.ring?.length > 2 ? { ring: Sat.ringUtm(p.ring, z), color: p.confirmed ? COL[w] : '#ffd34d', dash: !p.confirmed, on: p.id === on, label } : { point: Geo.toUtm(p.point[0], p.point[1], z), color: COL[w], label }; });
  }
  function mount(box, o = {}) {
    map?.end?.(); const c = o.at || M.center(S.plots.find(p => p.ring) || {}) || [15.571, 76.631], z = Geo.zoneOf(c[1]);
    map = new MapView(box, { zone: z, center: Geo.toUtm(c[0], c[1], z), scale: o.scale, layer, blocks: () => blocks, shapes: () => shapes(o.list, o.on, o.labels !== false), caption: k => k === 'pattern' ? 'Field pattern: colours show fields that ripened on different days' : areaErr || (blocks.length ? '' : 'Loading satellite pictures'), me: () => me && Geo.zoneOf(me.ll[1]) === z ? { at: Geo.toUtm(...me.ll, z), acc: me.acc } : null, ...o });
    if (o.ring) map.fit(o.ring); else if (o.all) { const l = S.plots.flatMap(p => p.ring || (p.point ? [p.point] : [])).filter(q => Geo.zoneOf(q[1]) === z).map(q => Geo.toUtm(q[0], q[1], z)); if (l.length) map.fit(l, 1.3); map.k = Math.min(map.k, .4); }
    const bl = o.all && blocks.find(b => b.zone === z && map.x > b.x0 && map.x < b.x0 + b.n * b.px && map.y < b.y0 && map.y > b.y0 - b.n * b.px); if (bl) { const w = bl.n * bl.px, c = (v, lo, hi) => Math.max(lo, Math.min(hi, v)); map.k = Math.max(map.k, map.w / w, map.h / w); map.x = c(map.x, bl.x0 + map.w / 2 / map.k, bl.x0 + w - map.w / 2 / map.k); map.y = c(map.y, bl.y0 - w + map.h / 2 / map.k, bl.y0 - map.h / 2 / map.k); }
    return map;
  }
  function dates(where) { // picture picker under a map
    const b = where && blocks.find(q => Sat.covers(q, where)) || blocks[0]; if (!b) return '<p class="tag" id="loading">Loading satellite readings</p>';
    if (layer !== 'pattern' && !b.images.includes(layer)) layer = b.images[b.images.length - 1];
    return `<div class="scroll" id="dates">${[...[...b.images].reverse().map(d => [d, dm(d)]), ['pattern', 'Field pattern']].map(([d, t]) => `<button class="chip" data-layer="${d}" aria-pressed="${layer === d}">${t}</button>`).join('')}</div>`;
  }
  app.addEventListener('click', e => { const b = e.target.closest('[data-layer]'); if (b && map) { layer = map.layer = b.dataset.layer; $$('#dates .chip').forEach(x => x.setAttribute('aria-pressed', x === b)); map.draw(); } });
  const hit = (m) => [...S.plots].filter(p => p.ring?.length > 2 && Geo.zoneOf(p.ring[0][1]) === map.zone).find(p => Geo.inside(m, Sat.ringUtm(p.ring, map.zone))) || S.plots.filter(p => !p.ring && p.point).find(p => Geo.dist(Geo.toUtm(p.point[0], p.point[1], map.zone), m) * map.k < 24);

  // ---------- views ----------
  const V = {};
  V.today = () => {
    const l = issues(), t = l.filter(c => c.sev === 'todo'), byPlot = S.plots.map(p => ({ p, t: t.filter(c => c.pid === p.id) })).filter(x => x.t.length), wait = waiting();
    paint('FieldTrace', `<section class="stack"><div class="mapbox" id="map"></div>${dates()}</section>
      <div class="two"><a class="btn go" href="#new">New farmer</a><a class="btn go" href="#pick-visit">Field visit</a></div>
      <div class="nums"><div><b>${S.farmers.length}</b><span>farmers</span></div><div><b>${n1(S.plots.reduce((a, p) => a + (+p.area || 0), 0))}</b><span>acres</span></div><div><b class="${real(l).length ? 'bad' : 'ok'}">${real(l).length}</b><span>to check</span></div></div>
      ${wait.length ? `<section class="card"><h2>${wait.length} ${wait.length > 1 ? 'plots wait' : 'plot waits'} for the satellite step</h2><p class="small dim">It suggests an outline from the GPS point and reads the whole season for each plot.</p><a class="btn sm" href="#night">Run it now</a></section>` : ''}
      <a class="btn" href="#records">All records, one tab for each sheet</a>
      <section><h2>Next at these plots</h2><div class="list">${byPlot.map(({ p, t }) => `<a href="#plot-${p.id}">${dot('todo')}<span class="grow"><b>${esc(M.fullName(farmer(p)))}, plot ${esc(p.no)}</b><br><span class="small dim">${esc(t.map(c => c.title).join('. '))}</span></span></a>`).join('') || '<p>Nothing is waiting.</p>'}</div></section>
      <p class="tag">${S.farmers.some(f => f.demo) ? 'All farmers and records shown are invented samples. ' : ''}Satellite pictures and readings are real: contains modified Copernicus Sentinel data 2026. <a href="#sats" style="color:var(--go)">How the three satellites are used</a></p>`);
    mount($('#map'), { all: 1, scale: .115, tap: m => { const p = hit(m); if (p) go('plot-' + p.id); } });
  };
  V.map = () => {
    paint('Map', `<div class="mapbox tall" id="map"></div>${dates()}<div class="two"><button class="btn" id="gps">Find me</button><button class="btn" id="play">Play the season</button></div><p class="tag">Green outlines are clean, amber and red have checks, yellow dashes are suggestions. Tap a plot to open it.</p>`);
    mount($('#map'), { all: 1, scale: .115, tap: m => { const p = hit(m); if (p) go('plot-' + p.id); } });
    $('#gps').onclick = () => locate().then(q => { const z = Geo.zoneOf(q.ll[1]); map.zone = z;[map.x, map.y] = Geo.toUtm(...q.ll, z); map.k = .5; map.draw(); }).catch(gpsNo);
    $('#play').onclick = async () => { const b = blocks[0]; if (!b) return; for (const d of b.images) { if (!$('#play')) return; layer = map.layer = d; $$('#dates .chip').forEach(x => x.setAttribute('aria-pressed', x.dataset.layer === d)); map.draw(); await new Promise(r => setTimeout(r, 900)); } };
  };
  V.farmers = () => {
    paint('Farmers', `<label class="f" for="find"><span>Find a farmer, code or village</span><input id="find" autocomplete="off"></label><div class="list" id="fl"></div><a class="btn go" href="#new">New farmer visit</a>`);
    const l = issues(), show = () => { const q = $('#find').value.toLowerCase(), a = S.farmers.filter(f => `${M.fullName(f)} ${f.code} ${f.village}`.toLowerCase().includes(q)); $('#fl').innerHTML = a.map(f => { const ps = S.plots.filter(p => p.fid === f.id), w = ['bad', 'warn', 'todo'].find(v => ps.some(p => worst(p.id, l) === v)) || 'ok'; return `<a href="#farmer-${f.id}">${dot(w)}<span class="grow"><b>${esc(M.fullName(f))}</b><br><span class="small dim">${esc(f.code)} · ${esc(f.village)}</span></span><span class="small dim">${ps.length} ${ps.length === 1 ? 'plot' : 'plots'}</span></a>`; }).join('') || '<p>No farmer matches that.</p>'; };
    $('#find').oninput = show; show();
  };
  V.farmer = id => {
    const f = S.farmers.find(x => x.id === id); if (!f) return go('farmers'); const ps = S.plots.filter(p => p.fid === id);
    paint(M.fullName(f), `<p class="dim">${esc(f.code)}</p><div class="list">${ps.map(p => `<a href="#plot-${p.id}">${dot(worst(p.id))}<span class="grow"><b>Plot ${esc(p.no)}</b><br><span class="small dim">${n1(p.area)} acres, ${esc(p.practice || 'practice not set')}</span></span></a>`).join('')}</div>
      <a class="btn" href="#addplot-${id}">Add a plot</a>
      <div class="card small">${[['Father or husband', f.father], ['Age and gender', [f.age, f.gender].filter(Boolean).join(', ')], ['Mobile', f.mobile], [f.idType || 'ID', f.id4 ? 'XXXX XXXX ' + f.id4 : ''], ['Village', [f.village, f.tahsil, f.district].filter(Boolean).join(', ')], ['Pump', f.pump ? `${f.pType || ''}, ${f.hp || '?'} HP, ${f.outlets || '?'} outlets` : 'No pump'], ['Consent', f.consent ? 'Given' : 'Not recorded']].map(([a, b]) => `<div class="row"><span class="dim grow">${esc(a)}</span><span class="grow">${esc(b || 'Not entered')}</span></div>`).join('')}</div>
      ${more.papersCard(f)}<a class="btn" href="#editfarmer-${id}">Edit details and pump</a>`, 'farmers');
  };
  V.editfarmer = id => {
    const f = S.farmers.find(x => x.id === id); if (!f) return go('farmers'); const o = { ...f };
    const show = () => { paint('Edit farmer', `<form class="stack" id="fm">${grid(FARMER, o, 'f')}<h2>Pump</h2>${grid(PUMP, o, 'u')}<button class="btn go">Save changes</button></form>`, 'farmers'); wire($('#fm'), o, show); $('#fm').onsubmit = e => { e.preventDefault(); Object.assign(f, o, { id4: String(o.id4 || '').replace(/\D/g, '').slice(-4), pumpUp: M.today() }); touch(); toast('Saved'); go('farmer-' + id); }; }; show();
  };

  // New visit: farmer, plot, pump
  const blankPlot = () => ({ crop: 'Paddy', cid: true, ghg: false, leaseP: 0, area: '', ring: null, point: null });
  V.new = () => {
    const last = S.farmers[S.farmers.length - 1] || {}; S.draft ||= { step: 0, f: { prefix: 'Shri', gender: 'Male', idType: 'Aadhaar', district: last.district || '', tahsil: last.tahsil || '', village: '', pump: true, consent: false }, p: blankPlot() };
    const d = S.draft, step = d.step, show = () => V.new();
    const body = [
      () => `<h2>Who is the farmer?</h2>${grid(FARMER, d.f, 'f')}<label class="check"><input type="checkbox" id="consent" ${d.f.consent ? 'checked' : ''}><span>The farmer agrees that their plot and season records are collected for this program</span></label>`,
      () => `<h2>Which plot?</h2><div class="mapbox" id="map"></div>${dates(M.center(d.p))}<div class="two"><button type="button" class="btn" id="here">Mark where I stand</button><button type="button" class="btn" id="walk">Walk the edge</button></div><p class="small dim" id="pl"></p>${grid(PLOT, d.p, 'p')}`,
      () => `<h2>How is water brought in?</h2>${grid(PUMP, d.f, 'u')}<div id="live" class="stack"></div>`][step]();
    paint('New farmer visit', `<div class="steps" role="img" aria-label="Step ${step + 1} of 3">${[0, 1, 2].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div><form class="stack" id="fm">${body}<p class="small warn" id="need" role="status"></p><div class="two"><button type="button" class="btn" id="prev">${step ? 'Back' : 'Discard'}</button><button class="btn go">${step < 2 ? 'Next' : 'Save the visit'}</button></div></form>`, 'today');
    const o = step === 1 ? d.p : d.f; wire($('#fm'), o, k => { save(); if (k === 'prefix') { d.f.gender = d.f.prefix === 'Shri' ? 'Male' : 'Female'; } show(); }, save);
    if (step === 0) $('#consent').onchange = e => { d.f.consent = e.target.checked; save(); };
    if (step === 1) plotMap(d.p, show);
    $('#prev').onclick = () => { if (step) { d.step--; show(); scrollTo(0, 0); } else { S.draft = null; save(); go('today'); } };
    $('#fm').onsubmit = e => {
      e.preventDefault(); const m = missing([FARMER, PLOT, PUMP][step], o); if (step === 0 && !d.f.consent) m.push('the farmer’s agreement'); if (step === 1 && !d.p.point && !d.p.ring) m.push('the plot’s place on the map');
      if (m.length) { $('#need').textContent = `Still needed: ${m.join(', ')}.`; $('#need').scrollIntoView({ block: 'center' }); return; }
      if (step < 2) { d.step++; save(); show(); scrollTo(0, 0); return; }
      const f = { ...d.f, id: M.id('f'), code: nextCode(d.f.village), id4: String(d.f.id4).replace(/\D/g, '').slice(-4), reg: M.today(), pumpUp: M.today() }, p = newPlot(d.p, f, 1);
      S.farmers.push(f); S.plots.push(p); S.draft = null; touch(); toast('Saved on this phone'); go('plot-' + p.id);
    };
  };
  function nextCode(village) { // carries on the numbering already in use, so codes from an imported file keep their shape
    const l = [...S.farmers].reverse(), same = l.find(f => f.village === village) || (l[0] && !l[0].demo ? l[0] : null), all = l.map(f => +(/(\d+)\D*$/.exec(f.code)?.[1] || 0)), n = String(1 + Math.max(0, ...all));
    if (same) { const m = /^(.*?)(\d+)$/.exec(same.code); if (m) return m[1] + n.padStart(m[2].length, '0'); }
    return `${(village || 'XXX').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase().padEnd(3, 'X')}-${n.padStart(3, '0')}`;
  }
  const newPlot = (d, f, no) => ({ ...d, id: M.id('p'), fid: f.id, no, upload: M.today(), confirmed: d.ring ? M.today() : '', point: d.point || M.center(d), owned: d.owned === '' || d.owned === undefined ? '' : d.owned });
  V.addplot = id => {
    const f = S.farmers.find(x => x.id === id); if (!f) return go('farmers'); const d = V.addplot.d?.fid === id ? V.addplot.d : V.addplot.d = { fid: id, ...blankPlot() }, show = () => V.addplot(id);
    paint('Add a plot', `<form class="stack" id="fm"><div class="mapbox" id="map"></div>${dates(M.center(d))}<div class="two"><button type="button" class="btn" id="here">Mark where I stand</button><button type="button" class="btn" id="walk">Walk the edge</button></div><p class="small dim" id="pl"></p>${grid(PLOT, d, 'p')}<p class="small warn" id="need" role="status"></p><button class="btn go">Save the plot</button></form>`, 'farmers');
    wire($('#fm'), d, show); plotMap(d, show);
    $('#fm').onsubmit = e => { e.preventDefault(); const m = missing(PLOT, d); if (!d.point && !d.ring) m.push('the plot’s place on the map'); if (m.length) return $('#need').textContent = `Still needed: ${m.join(', ')}.`; const p = newPlot(d, f, 1 + Math.max(0, ...S.plots.filter(q => q.fid === id).map(q => +q.no || 0))); S.plots.push(p); V.addplot.d = null; touch(); go('plot-' + p.id); };
  };
  function plotMap(p, show) {
    const c = M.center(p) || me?.ll; mount($('#map'), { at: c || undefined, all: !c, scale: c ? .5 : .115, tap: m => { if (walking()) return; p.point = Geo.toLl(m[0], m[1], map.zone); p.ring = null; tell(); save(); map.draw(); }, shapes: () => [...shapes(), ...(p.ring ? [{ ring: Sat.ringUtm(p.ring, map.zone), color: '#ffd34d', on: true }] : p.point ? [{ point: Geo.toUtm(p.point[0], p.point[1], map.zone), color: '#ffd34d', label: 'New plot' }] : [])], edit: walking() ? () => ring(p) : undefined });
    const tell = () => $('#pl').textContent = p.ring ? `Outline walked: ${n1(M.ringArea(p))} acres.` : p.point ? 'Point marked. The satellite step will suggest the outline.' : 'Pinch to zoom, then tap the middle of the field. Or use the buttons above.';
    tell();
    $('#here').onclick = () => locate().then(q => { p.point = q.ll; p.ring = null; save(); show(); }).catch(gpsNo);
    if (walking()) $('#walk').textContent = 'Finish the walk'; $('#walk').onclick = () => walk(p, map, show, tell);
  }
  const ring = p => (walk.pts || []).map(q => Geo.toUtm(q[0], q[1], map.zone)), walking = () => watch !== null;

  // ---------- GPS ----------
  const gpsNo = e => toast(e?.code === 1 ? 'GPS is blocked here. Tap the field on the map instead. Allow location for this page in the browser to use GPS.' : 'No GPS fix yet. Step into the open and try again, or tap the field on the map.', 6500);
  const locate = () => new Promise((ok, no) => { if (!navigator.geolocation) return no({ code: 1 }); navigator.geolocation.getCurrentPosition(p => ok(me = { ll: [p.coords.latitude, p.coords.longitude], acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 12000, maximumAge: 2000 }); });
  function walk(p, mv, done, tell) {
    if (walking()) { navigator.geolocation.clearWatch(watch); watch = null; let r = walk.pts || []; walk.pts = null; if (r.length < 4) { toast('The walk was too short to make an outline.'); return done(); } const z = Geo.zoneOf(r[0][1]); r = Geo.simplify(r.map(q => Geo.toUtm(q[0], q[1], z)), 2.5).map(q => Geo.toLl(q[0], q[1], z)); p.ring = r; p.ringBy = 'walked with GPS'; p.point ||= M.center(p); save(); return done(); }
    if (!navigator.geolocation) return gpsNo({ code: 1 }); walk.pts = [];
    watch = navigator.geolocation.watchPosition(q => {
      me = { ll: [q.coords.latitude, q.coords.longitude], acc: q.coords.accuracy }; const z = Geo.zoneOf(me.ll[1]), at = Geo.toUtm(...me.ll, z), l = walk.pts[walk.pts.length - 1];
      if (map.zone !== z || walk.pts.length < 2) { map.zone = z;[map.x, map.y] = at; map.k = Math.max(map.k, .8); }
      if (q.coords.accuracy <= 20 && (!l || Geo.dist(Geo.toUtm(l[0], l[1], z), at) > 3)) walk.pts.push(me.ll);
      if ($('#pl')) $('#pl').textContent = `${walk.pts.length} points, GPS good to ${Math.round(q.coords.accuracy)} m. Walk back to where you began, then finish.`; map.o.edit = () => ring(p); map.draw();
    }, e => { navigator.geolocation.clearWatch(watch); watch = null; walk.pts = null; if ($('#walk')) $('#walk').textContent = 'Walk the edge'; gpsNo(e); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    $('#walk').textContent = 'Finish the walk';
  }

  // ---------- the overnight step ----------
  const waiting = () => S.plots.filter(p => (p.point || p.ring) && !(p.sat && p.confirmed) && !p.night);
  V.night = async one => {
    const list = one ? [plotOf(one)].filter(Boolean) : waiting();
    paint('Satellite step', `<p class="dim">In daily use this runs on a server at night. Here it runs on your phone now, on real Sentinel-2 images.</p><div class="run card" id="run"></div><div id="res" class="stack"></div>`, 'today');
    const steps = [], add = t => { const o = { t, s: 'now' }; steps.push(o); draw(); return o; }, draw = () => { const r = $('#run'); if (r) r.innerHTML = steps.map(o => `<div class="${o.s}"><i class="t"></i><span>${esc(o.t)}</span></div>`).join(''); }, beat = () => new Promise(r => setTimeout(r, 350));
    if (!list.length) { $('#run').innerHTML = '<p>No plot is waiting. Every plot with a location has been read.</p>'; return; }
    await ready; const res = [];
    for (const p of list) {
      const who = `${M.fullName(farmer(p))}, plot ${p.no}`, at = M.center(p); let b = blockFor(p);
      if (!b) {
        const o = add(`${who}: asking the open Sentinel-2 archive for this place`);
        try { b = await Live.block(at[0], at[1], m => { o.t = m.step === 'list' ? `${who}: ${m.n} satellite passes found` : `${who}: read ${m.done} of ${m.n} passes`; draw(); }); store.put('blocks', b.id, b); blocks.push(hydrate(b)); o.t = `${who}: ${b.dates.length} usable dates out of ${b.looked} passes, the rest were cloud`; o.s = 'done'; draw(); }
        catch (e) { o.t = `${who}: ${e.message === 'cloud' ? 'too much cloud to read this place yet' : e.message === 'none' ? 'no satellite passes found' : 'this copy only carries pictures of the sample area, so this place was not read'}`; o.s = 'done'; draw(); res.push([p, 'none']); continue; }
      } else { const o = add(`${who}: ${b.dates.length} image dates, ${dm(b.dates[0])} to ${dm(b.dates[b.dates.length - 1])}`); await beat(); o.s = 'done'; draw(); }
      if (!p.confirmed) {
        const o = add(`${who}: looking for the field’s edges around the GPS point`); await beat(); const g = Sat.suggest(b, at, +p.area || 3);
        if (g && g.jump >= .35) { p.ring = g.ring; p.ringBy = 'satellite suggestion'; p.sure = g.sure; p.night = 'done'; o.t = `${who}: suggested an outline of ${n1(M.ringArea(p))} acres, ${g.sure}`; readPlot(p); res.push([p, 'ring']); }
        else { p.ring = null; p.night = 'faint'; o.t = `${who}: this field looks like its neighbours, so no outline. Walk the edge.`; res.push([p, 'faint']); }
        o.s = 'done'; draw();
      } else { const o = add(`${who}: reading the season`); await beat(); readPlot(p); p.night = 'done'; o.t = `${who}: season read from ${p.sat.pts.length} clear dates`; o.s = 'done'; draw(); res.push([p, 'read']); }
    }
    touch(); if (!$('#res')) return;
    $('#res').innerHTML = res.map(([p, r]) => `<a class="btn ${r === 'ring' ? 'go' : ''}" href="#${r === 'ring' || r === 'faint' ? 'outline' : 'plot'}-${p.id}">${r === 'ring' ? 'Check the outline' : r === 'faint' ? 'Draw or walk the outline' : 'Open the plot'}: ${esc(M.fullName(farmer(p)))}, plot ${esc(p.no)}</a>`).join('');
  };

  // ---------- outline ----------
  V.outline = id => {
    const p = plotOf(id); if (!p) return go('today'); const at = M.center(p), z = at ? Geo.zoneOf(at[1]) : 43; let r = p.ring ? Sat.ringUtm(p.ring, z) : [], hist = [], by = p.ringBy || 'drawn on the map';
    paint(`Outline of plot ${p.no}`, `<div class="mapbox tall" id="map"></div>${dates(at)}<p id="ar" role="status"></p><div class="two"><button class="btn" id="undo">Undo</button><button class="btn" id="clear">Start again</button><button class="btn" id="walk">Walk the edge</button><label class="btn" for="kf" tabindex="0">Use a KML file</label></div><input type="file" id="kf" accept=".kml,.xml" hidden><p class="small dim" id="pl">Drag a corner to move it. Tap an edge to add a corner. With no outline, tap each corner in turn.</p><button class="btn go" id="ok">Confirm this outline</button>`, 'today');
    const keep = () => { hist.push(r.map(q => [...q])); if (hist.length > 40) hist.shift(); }, tell = () => { const a = r.length > 2 ? Geo.area(r) / Geo.ACRE : 0, d = +p.area ? Math.round((a / p.area - 1) * 100) : 0; $('#ar').innerHTML = a ? `<b>${n1(a)} acres</b> inside the outline. The form says ${n1(p.area)}${Math.abs(d) > 20 ? `, <span class="bad">${Math.abs(d)}% ${d > 0 ? 'less' : 'more'}</span>` : ''}.` : 'No outline yet.'; $('#ok').disabled = r.length < 3 || Geo.crosses(r); };
    let drag = false;
    mount($('#map'), { at: at || undefined, scale: .6, list: S.plots.filter(q => q.id !== id), edit: () => walking() ? ring(p) : r, drag: (i, m) => { if (walking()) return; if (!drag) { keep(); drag = true; } r[i] = m; by = by.includes('corrected') ? by : `${by}, corrected by hand`; tell(); }, dropped: () => drag = false,
      tap: m => { if (walking()) return; keep(); if (r.length > 2) { let b = 0, e = 1e9; r.forEach((q, i) => { const d = Geo.segDist(m, q, r[(i + 1) % r.length]); if (d < e) { e = d; b = i; } }); if (e * map.k > 40) { hist.pop(); return; } r.splice(b + 1, 0, m); } else { r.push(m); by = 'drawn on the map'; } tell(); }, ring: r.length > 2 ? r : null });
    tell();
    $('#undo').onclick = () => { if (hist.length) r = hist.pop(); tell(); map.draw(); }; $('#clear').onclick = () => { keep(); r = []; by = 'drawn on the map'; tell(); map.draw(); };
    if (walking()) $('#walk').textContent = 'Finish the walk'; $('#walk').onclick = () => { const w = { point: p.point }; walk(w, map, () => { if (w.ring) { keep(); r = Sat.ringUtm(w.ring, z); by = 'walked with GPS'; } $('#walk').textContent = 'Walk the edge'; tell(); map.o.edit = () => r; map.draw(); }); };
    $('#kf').onchange = async e => { const f = e.target.files[0]; if (!f) return; const k = Geo.readKml(await f.text()); if (!k) return toast('No outline was found in that file.'); keep(); map.zone = Geo.zoneOf(k[0][1]); r = Sat.ringUtm(k, map.zone); by = 'from a KML file'; map.fit(r); tell(); };
    $('#ok').onclick = () => { p.ring = r.map(q => Geo.toLl(q[0], q[1], map.zone)); p.ringBy = by; p.confirmed = M.today(); p.point ||= M.center(p); p.sat = null; p.night = readPlot(p) ? 'done' : ''; p.radar = null; more.parcelRes(p); touch(); toast('Outline confirmed'); go('plot-' + id); };
  };

  // ---------- plot ----------
  function chart(p) {
    const t = p.sat, W = 340, H = 210, L = 34, B = 26, T = 34, a = Sat.day(t.pts[0].date), z = Sat.day(t.pts[t.pts.length - 1].date), x = d => L + (Sat.day(d) - a) / (z - a) * (W - L - 8), y = v => T + (1 - Math.max(0, v)) * (H - T - B), log = S.log.filter(e => e.pid === p.id && e.date);
    const ms = []; for (let d = new Date(t.pts[0].date + 'T00:00:00Z'); Sat.day(d.toISOString().slice(0, 10)) <= z; d.setUTCMonth(d.getUTCMonth() + 1, 1)) ms.push(d.toISOString().slice(0, 10));
    const mk = [['transplant', 'planted'], ['dsr', 'sown'], ['harvest', 'harvest']].map(([k, w]) => [log.find(e => e.kind === k)?.date, w]).filter(([d]) => d && Sat.day(d) >= a && Sat.day(d) <= z), c = t.read;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Greenness of the plot through the season">${c.wet ? `<rect x="${x(c.wet.first) - 3}" y="${T}" width="${Math.max(6, x(c.wet.last) - x(c.wet.first) + 6)}" height="${H - T - B}" fill="var(--sat)" opacity=".25"/>` : ''}${[0, .5, 1].map(v => `<line x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}${ms.slice(1).map(d => `<text x="${x(d)}" y="${H - 6}" text-anchor="middle">${dm(d).split(' ')[1]}</text>`).join('')}<polyline points="${t.pts.map(q => `${x(q.date).toFixed(1)},${y(q.ndvi).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--go)" stroke-width="2.5" stroke-linejoin="round"/>${t.pts.map(q => `<circle cx="${x(q.date).toFixed(1)}" cy="${y(q.ndvi).toFixed(1)}" r="3" fill="var(--go)"><title>${dm(q.date)}: ${q.ndvi.toFixed(2)}</title></circle>`).join('')}${mk.map(([d, w]) => `<line x1="${x(d)}" x2="${x(d)}" y1="${T - 8}" y2="${H - B}" stroke="var(--ink)" stroke-dasharray="4 4"/><text x="${Math.min(W - 26, Math.max(L + 20, x(d)))}" y="${T - 14}" text-anchor="middle" style="fill:var(--ink)">${w}</text>`).join('')}</svg>`;
  }
  function story(t) {
    const r = t.read, l = []; if (!r.ok) return ['Too few clear images to read this plot yet.'];
    if (!r.crop) return [`No crop seen in ${r.n} clear images. The greenest reading was ${r.peak.ndvi.toFixed(2)}.`];
    if (r.wet) l.push(`Wet ground seen ${r.wet.first === r.wet.last ? 'on ' + dm(r.wet.first) : `from ${dm(r.wet.first)} to ${dm(r.wet.last)}`}, before the crop covered it.`);
    if (r.green) l.push(`Crop turned green between ${dm(r.green.after)} and ${dm(r.green.by)}.`); l.push(r.cut ? `Field was cleared between ${dm(r.cut.after)} and ${dm(r.cut.by)}.` : `Crop was still standing on ${dm(r.last.date)}.`); return l;
  }
  function shots(p) { // the plot itself, cut out of the real pictures
    const b = blockFor(p); if (!b || !p.ring) return; const ring = Sat.ringUtm(p.ring, b.zone), q = Geo.bbox(ring), s = Math.max(q[2] - q[0], q[3] - q[1]) * 1.5, cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, pick = b.images.length > 8 ? b.images.filter((_, i) => i % 1 === 0).slice(-8) : b.images;
    $('#shots').innerHTML = pick.map(d => `<figure><canvas width="160" height="160" data-d="${d}"></canvas>${dm(d)}</figure>`).join('');
    pick.forEach(d => { const c = $(`#shots [data-d="${d}"]`), g = c.getContext('2d'), put = im => { const u = im.width / (b.n * b.px); g.drawImage(im, (cx - s / 2 - b.x0) * u, (b.y0 - cy - s / 2) * u, s * u, s * u, 0, 0, 160, 160); g.beginPath(); ring.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x - cx + s / 2) / s * 160, (cy + s / 2 - y) / s * 160)); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#ffd34d'; g.stroke(); }, src = b.src(d); if (typeof src !== 'string') return put(src); const im = new Image(); im.onload = () => put(im); im.src = src; });
  }
  const unit = e => ({ Gram: 'g', Litre: 'litres', Millilitre: 'ml' }[e.measure] || 'kg');
  const line = e => { const k = M.KIND[e.kind], x = { fert: () => `${n1(e.qty)} ${unit(e)} ${e.ing} per acre`, irrig: () => e.irType === 'Pump' ? `Pump, ${n1(e.hours)} hours` : e.irType, harvest: () => `${n1(e.yield)} kg`, nursery: () => `${n1(e.qty)} kg ${e.variety}`, dsr: () => `${n1(e.qty)} kg ${e.variety}`, protect: () => `${n1(e.qty)} ${unit(e)} ${e.brand || e.ing}`, visit: () => [`Rain ${(e.rain || 'not noted').toLowerCase()}`, (e.field || '').toLowerCase(), M.num(e.level) !== null ? `water ${e.level} cm` : ''].filter(Boolean).join(', '), pipes: () => `${e.put || 0} in, ${e.back || 0} back, ${e.broken || 0} damaged` }[e.kind]?.() || (e.mach ? e.mType : e.con ? 'By contract' : e.lab ? 'By hand' : ''); return [k.name, x]; };
  V.plot = id => {
    const p = plotOf(id); if (!p) return go('today'); const f = farmer(p), l = issues().filter(c => c.pid === id || c.other === id), log = S.log.filter(e => e.pid === id).sort((a, b) => a.date < b.date ? 1 : -1), a = M.ringArea(p), w = M.levels(S, id), ph = S.photos.filter(x => x.pid === id);
    paint(`${M.fullName(f)}, plot ${p.no}`, `<p class="dim small">${esc(f.code)}${p.survey ? ' · survey number ' + esc(p.survey) : ''}</p><div class="mapbox" id="map"></div>${dates(M.center(p))}
      ${!p.ring ? `<a class="btn go" href="#${p.night === 'faint' ? 'outline-' + id : 'night-' + id}">${p.night === 'faint' ? 'Draw or walk the outline' : 'Run the satellite step for this plot'}</a>` : !p.confirmed ? `<a class="btn go" href="#outline-${id}">Check and confirm the outline</a>` : ''}
      <div class="nums"><div><b>${n1(p.area)}</b><span>acres on the form</span></div><div><b class="${a && Math.abs(a / p.area - 1) > .2 ? 'bad' : ''}">${a ? n1(a) : '–'}</b><span>acres ${p.confirmed ? 'in the outline' : 'suggested'}</span></div><div><b>${log.length}</b><span>records</span></div></div>
      ${l.filter(c => c.to !== 'outline' || c.sev !== 'todo').length ? `<section><h2>Check these</h2>${l.filter(c => c.to !== 'outline' || c.sev !== 'todo').map(c => issue(c, { act: 1 })).join('')}</section>` : ''}
      ${more.sky(p)}
      <section><h2>Season records</h2><a class="btn go" href="#add-${id}">Add a record</a><div class="list">${log.map(e => { const [t, x] = line(e), v = Rules.entry(e, p, S).filter(c => !S.kept[`${c.rule}.${id}.${e.id}`]); return `<a href="#edit-${e.id}">${dot(v.some(c => c.sev === 'bad') ? 'bad' : v.length ? 'warn' : 'ok')}<span class="grow"><b>${esc(t)}</b><br><span class="small dim">${esc(x || '')}</span></span><span class="small dim">${dm(e.date)}</span></a>`; }).join('') || '<p>No records yet.</p>'}</div></section>
      <section id="water"><h2>Water</h2><div class="card">${w.length ? pipeChart(w) : ''}<p>${w.length ? `${Rules.dryings(w)} full ${Rules.dryings(w) === 1 ? 'drying' : 'dryings'} so far. A drying counts when water falls 15 cm below the soil.` : 'No pipe readings yet. Read the water level in the field pipe at each visit.'}</p><p>${more.water(p)}</p><div class="two"><a class="btn" href="#log-${id}-visit">Add today’s visit</a><label class="btn" for="pp">Photo of the pipe</label></div><input type="file" id="pp" accept="image/*" capture="environment" hidden></div></section>
      ${more.landCard(p)}
      <section><h2>Photos</h2><div class="shots" id="ph">${ph.map(x => `<figure><img alt="${x.type === 'pipe' ? 'Water pipe' : 'Field'} photo" data-ph="${x.id}">${x.type === 'pipe' ? 'Pipe' : 'Field'}, ${dm(x.date)}</figure>`).join('')}</div><label class="btn" for="fp">Add a field photo</label><input type="file" id="fp" accept="image/*" capture="environment" hidden></section>
      <section><h2>Plot file</h2><div class="two">${p.confirmed ? `<button class="btn" id="kml">Save KML</button><a class="btn" href="#outline-${id}">Edit outline</a>` : ''}<a class="btn" href="#editplot-${id}">Edit plot details</a></div>${p.confirmed ? `<p class="tag">Where the outline came from: ${esc(p.ringBy || 'not noted')}. Confirmed ${dm(p.confirmed)}.</p>` : ''}</section>`, 'today');
    const c = M.center(p); if (c) mount($('#map'), { at: c, on: id, scale: .5, ring: p.ring ? Sat.ringUtm(p.ring, Geo.zoneOf(c[1])) : null, tap: m => { const q = hit(m); if (q && q.id !== id) go('plot-' + q.id); } });
    more.skyWire(p); if ($('#shots')) ready.then(() => $('#shots') && shots(p));
    ph.forEach(x => store.get('photos', x.id).then(u => { const i = $(`[data-ph="${x.id}"]`); if (i && u) i.src = u; }));
    $('#pp').onchange = e => snap(e.target.files[0], id, 'pipe'); $('#fp').onchange = e => snap(e.target.files[0], id, 'field');
    if ($('#kml')) $('#kml').onclick = () => give(M.plotKey(f, p) + '.kml', kmlOf([p]));
    act(id);
  };
  function pipeChart(w) { const W = 340, H = 120, a = Sat.day(w[0].date), z = Math.max(a + 1, Sat.day(w[w.length - 1].date)), x = d => 34 + (Sat.day(d) - a) / (z - a) * (W - 60), y = v => 12 + (12 - Math.max(-22, Math.min(12, v))) / 34 * (H - 36); return `<svg class="chart" style="height:120px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Water level in the pipe">${[[0, 'soil'], [-15, '-15']].map(([v, t]) => `<line x1="34" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? 'var(--warn)' : 'var(--dim)'}" ${v ? 'stroke-dasharray="5 4"' : ''}/><text x="30" y="${y(v) + 4}" text-anchor="end">${t}</text>`).join('')}<polyline points="${w.map(q => `${x(q.date)},${y(q.cm)}`).join(' ')}" fill="none" stroke="var(--sat)" stroke-width="2.5"/>${w.map(q => `<circle cx="${x(q.date)}" cy="${y(q.cm)}" r="4" fill="var(--sat)"/>`).join('')}<text x="34" y="${H - 3}">${dm(w[0].date)}</text><text x="${W - 26}" y="${H - 3}" text-anchor="end">${dm(w[w.length - 1].date)}</text></svg>`; }
  async function snap(file, pid, type) {
    if (!file) return; try {
      const u = URL.createObjectURL(file), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }), k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      const x = { id: M.id('h'), pid, type, date: M.today() }; await store.put('photos', x.id, c.toDataURL('image/jpeg', .72)); S.photos.push(x); touch(); toast('Photo saved'); if (location.hash === '#plot-' + pid) V.plot(pid);
    } catch { toast('That picture could not be read.'); }
  }
  V.shots = shots;
  V.editplot = id => {
    const p = plotOf(id); if (!p) return go('today'); const o = { ...p }, show = () => { paint(`Edit plot ${p.no}`, `<form class="stack" id="fm">${grid(PLOT, o, 'p')}<button class="btn go">Save changes</button></form>`, 'today'); wire($('#fm'), o, show); $('#fm').onsubmit = e => { e.preventDefault(); Object.assign(p, o); more.parcelRes(p); touch(); toast('Saved'); go('plot-' + id); }; }; show();
  };

  // ---------- season records ----------
  V.add = id => { const p = plotOf(id); if (!p) return go('today'); const have = S.log.filter(e => e.pid === id), dsr = M.isDsr(p), l = ['visit', ...Object.keys(M.KIND).filter(k => k !== 'visit' && (dsr ? !['nursery', 'transplant'].includes(k) : k !== 'dsr'))]; paint('What was done?', `<p class="dim">${esc(M.fullName(farmer(p)))}, plot ${esc(p.no)}, ${n1(p.area)} acres</p><div class="list">${l.map(k => { const n = have.filter(e => e.kind === k); return `<a href="#log-${id}-${k}"><span class="grow"><b>${M.KIND[k].name}</b></span><span class="small dim">${n.length ? `${n.length} recorded` : ''}</span></a>`; }).join('')}</div>`, 'today'); };
  const costF = { mType: D('mType', 'Machine', 'sel'), mStat: D('mStat', 'Owned or hired', 'sel'), mBrand: D('mBrand', 'Brand or model'), mCost: D('mCost', 'Machine cost', 'num', { unit: 'rupees' }), fuel: D('fuel', 'Fuel', 'num', { unit: 'litres' }), hm: D('hm', 'Hired men', 'num'), hf: D('hf', 'Hired women', 'num'), dm: D('dm', 'Family men', 'num'), df: D('df', 'Family women', 'num'), wm: D('wm', 'Daily wage, men', 'num', { unit: 'rupees' }), wf: D('wf', 'Daily wage, women', 'num', { unit: 'rupees' }), conCost: D('conCost', 'Contract price', 'num', { unit: 'rupees' }) };
  function record(p, kind, o, old) {
    const K = M.KIND[kind], prev = [...S.log].reverse().find(e => e.kind === kind && e.id !== old?.id), acres = +p.area || 1;
    const clean = () => { const e = { ...o, kind, pid: p.id, id: old?.id || 'new', upload: old?.upload || M.today() }; if (o.per === 'plot' && kind === 'fert') e.qty = +(o.qty / acres).toFixed(2); delete e.per; return e; };
    const live = () => { const l = Rules.entry(clean(), p, S); if (!$('#live')) return; $('#live').innerHTML = (kind === 'fert' && o.per === 'plot' && +o.qty ? `<p class="small dim">That is ${n1(o.qty / acres)} kg per acre.</p>` : '') + l.map(c => issue(c, { live: 1 })).join(''); };
    const show = () => {
      paint(old ? K.name : `Add ${K.name.toLowerCase()}`, `<p class="dim">${esc(M.fullName(farmer(p)))}, plot ${esc(p.no)}, ${n1(p.area)} acres</p>${prev && !old ? '<button class="btn sm" id="copy">Copy from the last one</button>' : ''}<form class="stack" id="fm">${control(D('date', 'Date of the work', 'date', { req: 1 }), o, 'e')}${fields(K.f, o, 'e')}${K.nocost ? '' : M.COST.map(([k, t, l]) => `${control(D(k, t, 'yn'), o, 'e')}${o[k] ? fields(l.map(q => costF[q]), o, 'e', 1) : ''}`).join('')}<div id="live" class="stack" role="status"></div><p class="small warn" id="need" role="status"></p><button class="btn go">Look it over</button></form>${old?.trail?.length ? `<section class="card"><h2>Corrected before</h2>${old.trail.map(t => `<p class="small"><b>${dm(t.on)}</b> ${esc(t.what)}</p>`).join('')}</section>` : ''}${old ? '<button class="btn" id="del">Remove this record</button>' : ''}`, 'today');
      wire($('#fm'), o, show, live); live();
      if ($('#copy')) $('#copy').onclick = () => { const { id, pid, date, upload, ...x } = prev; Object.assign(o, x); show(); toast(`Copied from ${dm(prev.date)}. The date is yours to set.`); };
      if ($('#del')) $('#del').onclick = e => { if (e.target.dataset.sure) { S.log = S.log.filter(q => q.id !== old.id); touch(); go('plot-' + p.id); } else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to remove it for good'; } };
      $('#fm').onsubmit = e => { e.preventDefault(); const m = missing([[D('date', 'Date', 'date', { req: 1 }), ...K.f]], o); if (m.length) return $('#need').textContent = `Still needed: ${m.join(', ')}.`; more.review(p, kind, clean(), old, show); };
    }; show();
  }
  V.log = (id, kind) => { const p = plotOf(id); if (!p || !M.KIND[kind]) return go('today'); const o = { date: M.today() }; M.KIND[kind].f.forEach(d => { if (d.def) o[d.k] = d.def; }); record(p, kind, o); };
  V.edit = id => { const e = S.log.find(x => x.id === id); if (!e) return go('today'); record(plotOf(e.pid), e.kind, { ...e }, e); };

  // ---------- checks ----------
  function act(back) {
    app.onclick = ev => {
      const b = ev.target.closest('[data-do]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, c = Rules.all(S).find(x => x.id === id); if (!c) return; const p = plotOf(c.pid);
      if (b.dataset.do === 'open') return go(c.eid ? 'edit-' + c.eid : !p && c.fid ? 'papers-' + c.fid : c.to === 'land' ? 'land-' + c.pid : c.to === 'outline' ? 'outline-' + c.pid : c.to === 'harvest' ? `log-${c.pid}-harvest` : 'plot-' + c.pid) || (c.to === 'water' && setTimeout(() => $('#water')?.scrollIntoView(), 60));
      if (b.dataset.do === 'fix') { if (c.fix.set) Object.assign(S.log.find(e => e.id === c.eid), c.fix.set); if (c.fix.plot) Object.assign(p, c.fix.plot); touch(); toast('Fixed'); }
      if (b.dataset.do === 'keep') { const a = b.closest('article'); if (!$('.why', a)) { a.insertAdjacentHTML('beforeend', '<form class="gap why"><label class="f"><span>Why is it right? This goes in the check report.</span><input class="in" required></label><button class="btn sm">Save the reason</button></form>'); $('.why input', a).focus(); $('.why', a).onsubmit = e => { e.preventDefault(); S.kept[id] = $('.why input', a).value.trim(); touch(); render(); }; } return; }
      const y = scrollY; render(); scrollTo(0, y);
    };
  }
  V.checks = () => {
    const l = issues(), a = real(l), k = Object.keys(S.kept).length;
    paint('Checks', `${a.length ? `<p class="dim">${a.length} ${a.length === 1 ? 'thing does' : 'things do'} not add up. Fix each one or say why it is right.</p>${a.map(c => issue(c, { where: 1, act: 1 })).join('')}` : '<div class="card"><h2 class="ok">Everything adds up</h2><p>The export is ready to hand over.</p></div>'}
      <a class="btn" href="#file">Open your program’s Excel file</a><a class="btn" href="#kmls">Check KML outlines</a>
      <details class="card"><summary>Limits used by these checks</summary><p class="small dim">Our starting limits. The program’s own table should replace them.</p><ul class="small" style="margin:0;padding-left:20px"><li>Fertilizer, one dose per acre: urea 75 kg, DAP 100 kg, MOP 60 kg, SSP 250 kg, zinc sulphate 15 kg</li><li>Yield: 600 to 3,200 kg per acre</li><li>Entries more than ${Rules.LIM.late} days after the work count as late</li><li>Outline and form may differ by up to 20%</li><li>A drying counts at 15 cm below the soil</li></ul></details>${k ? `<p class="tag">${k} kept as is, with a reason in the check report.</p>` : ''}`);
    act();
  };
  // ---------- export ----------
  const checkSheet = (s, l) => ({ title: 'Checks', head: ['Level', 'What', 'Why', 'Farmer', 'Plot', 'Sheet', 'Row', 'Reason kept'], width: [10, 48, 80, 26, 8, 30, 8, 40], rows: l.map(c => { const p = s.plots.find(q => q.id === c.pid), f = s.farmers.find(q => q.id === (c.fid || p?.fid)); return [{ bad: 'Fix', warn: 'Look', todo: 'To do' }[c.sev], c.title, c.why, f?.code || null, p ? String(p.no) : null, c.at?.sheet || null, c.at?.row || null, c.kept || null]; }) });
  function kmlOf(l) { return Geo.kml(l.map(p => { const f = farmer(p), a = M.ringArea(p); return { name: `${f.code} plot ${p.no}`, note: `${p.confirmed ? 'Confirmed ' + M.dmy(p.confirmed) : 'Suggested, not confirmed'}`, ring: p.ring, point: p.point, data: { Farmer: f.code, Plot: String(p.no), 'Survey number': p.survey || '', 'Acres on the form': p.area, 'Acres in the outline': a ? a.toFixed(2) : '', 'Outline from': p.ringBy || '', Season: `${S.set.season} ${S.set.fy}`, ...(f.demo ? { Note: 'Invented sample record' } : {}) } }; }), 'FieldTrace plots'); }
  const reportBook = () => Xlsx.book([checkSheet(S, Rules.all(S)), { title: 'Satellite readings', head: ['Farmer', 'Plot', 'Image date', 'Greenness (NDVI)', 'Wetness (LSWI)'], width: [26, 8, 14, 18, 18], rows: S.plots.flatMap(p => (p.sat?.pts || []).map(q => [farmer(p).code, String(p.no), { date: q.date }, q.ndvi, q.lswi])) }, { title: 'Pipe readings', head: ['Farmer', 'Plot', 'Date', 'Level from soil (cm)'], width: [26, 8, 14, 20], rows: S.plots.flatMap(p => M.levels(S, p.id).map(w => [farmer(p).code, String(p.no), { date: w.date }, w.cm])) }, ...more.reportSheets()]);
  async function give(name, data) {
    if (dl === undefined) dl = self.claude?.use ? await claude.use('downloads') : null;
    const inside = !!self.claude?.use;
    try {
      if (dl) { await dl.save({ filename: name, data }); toast(`${name} saved`); }
      else if (inside) toast('This view cannot save files. Open the page in a browser, signed in to your account.', 6500);
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4e4); toast(`${name} saved`); }
    } catch (e) { toast({ declined: 'Not saved.', rate_limited: 'Wait a moment and try again.', host_unavailable: 'This app cannot save files. Open the page in a browser to save it.' }[e.code] || 'The file could not be saved here. Try it in a browser.', 6500); }
  }
  // ---------- settings ----------
  V.settings = () => {
    const o = S.set, G = [[D('partner', 'Partner', 'text', { req: 1 })], [D('state', 'State', 'text', { req: 1 })], [D('coord', 'Team lead', 'text', { req: 1 })], [D('officer', 'Officer', 'text', { req: 1 })], [D('fy', 'Year', 'text', { req: 1 }), D('season', 'Season', 'sel', { opts: ['Kharif', 'Rabi'], req: 1 })]];
    paint('Settings', `<form class="stack" id="fm">${grid(G, o, 's')}</form><div class="gap"><span class="dim small">Screen</span><div class="seg">${[['', 'Dark'], ['bright', 'Bright, for sunlight']].map(([v, t]) => `<button data-look="${v}" aria-pressed="${(S.look || '') === v}">${t}</button>`).join('')}</div></div>
      ${more.real()}
      <button class="btn" id="empty">Clear the samples and start empty</button><button class="btn" id="reset">Put the sample records back</button><p class="tag">Records and photos stay on this phone. A RACE AI Labs concept.</p>`, 'today');
    wire($('#fm'), o, () => { touch(); V.settings(); }, touch); $$('[data-look]').forEach(b => b.onclick = () => { S.look = b.dataset.look; look(); save(); V.settings(); });
    const sure = (b, t, f) => b.onclick = () => { if (b.dataset.sure) { f(); touch(); go('today'); render(); } else { b.dataset.sure = 1; b.textContent = t; } };
    sure($('#empty'), 'Tap again: this removes every record on this phone', () => { S = { ...Seed(), set: S.set, look: S.look, farmers: [], plots: [], log: [], fmt: S.fmt }; });
    sure($('#reset'), 'Tap again: this replaces every record on this phone', () => { S = { ...Seed(), look: S.look, fmt: S.fmt }; S.plots.forEach(p => { if (p.confirmed) readPlot(p); }); more.fresh(); });
  };
  const look = () => { S.look ? document.documentElement.dataset.look = S.look : delete document.documentElement.dataset.look; };

  // ---------- frame ----------
  function paint(title, html, up) {
    const top = !up; map?.end?.(); map = null; app.onclick = null;
    app.innerHTML = `<header>${top ? '' : `<button class="icon" id="back" aria-label="Back">${svg('back')}</button>`}<div class="brand">${title === 'FieldTrace' ? '<h1 style="font-size:20px">FieldTrace<small>' + esc(S.set.officer) + ', ' + esc(S.set.season) + ' ' + esc(S.set.fy) + '</small></h1>' : `<h1 style="font-size:20px">${esc(title)}</h1>`}</div><a class="icon" href="#settings" aria-label="Settings">${svg('gear')}</a></header><main class="stack big" style="padding-top:16px">${html}</main>`;
    if (!top) $('#back').onclick = () => past.length > 1 ? (past.pop(), jump = true, location.hash = past[past.length - 1]) : go(up);
    const v = location.hash.slice(1).split('-')[0] || 'today', tab = { today: 'today', map: 'map', farmers: 'farmers', farmer: 'farmers', editfarmer: 'farmers', addplot: 'farmers', papers: 'farmers', checks: 'checks', file: 'records', kmls: 'checks', records: 'records', export: 'records' }[v] || 'today'; $$('nav a').forEach(a => a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); badge();
  }
  let past = [], jump = false; const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
  const more = More({ get S() { return S; }, set S(v) { S = v; }, get map() { return map; }, get layer() { return layer; }, get ready() { return ready; }, $, $$, V, M, esc, n1, dm, paint, go, toast, touch, save, issue, dot, plotOf, farmer, issues, real, worst, store, give, mount, dates, blockFor, readPlot, chart, story, kmlOf, checkSheet, reportBook, wire, fields, control, D, line, farmerPlots: id => S.plots.filter(p => p.fid === id), now: () => render() });
  function render() { const [v, a, b] = (location.hash.slice(1) || 'today').split('-'); (V[v] || V.today)(a, b); }
  addEventListener('hashchange', () => { if (watch !== null) { navigator.geolocation.clearWatch(watch); watch = null; walk.pts = null; } if (!jump) past.push(location.hash); if (past.length > 30) past.shift(); jump = false; render(); scrollTo(0, 0); });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label.btn')) { e.preventDefault(); e.target.click(); } });

  let ready;
  function start(hot) {
    try { S = JSON.parse(localStorage.getItem(KEY)); } catch { } S ||= hot?.S || Seed(); more.fresh(); past.push(location.hash || '#today'); look(); render();
    ready = loadArea().then(() => { if (/^#?(today|map|plot|)(-|$)/.test(location.hash) && !document.activeElement?.matches('input')) { const y = scrollY; render(); scrollTo(0, y); } else if (map) { const d = $('#loading'); if (d) d.outerHTML = dates(); map.draw(); } });
    self.claude?.hot?.snapshot?.(() => ({ S }));
  }
  self.claude?.hot?.ready ? claude.hot.ready(start) : start(self.claude?.hot?.data);
  if ('serviceWorker' in navigator && self.FT_HOSTED) navigator.serviceWorker.register('sw.js').catch(() => { });
  self.FT = { get S() { return S; }, get blocks() { return blocks; }, get map() { return map; }, get ready() { return ready; }, V, go };
}
