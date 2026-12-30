// The records behind the app, and how they turn into Excel sheets and back.
const Model = (() => {
  const G = typeof Geo !== 'undefined' ? Geo : require('./geo.js');
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const dmy = s => s ? s.split('-').reverse().join('/') : null;
  const undmy = s => { const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : ''; };
  const num = v => v === '' || v === null || v === undefined || isNaN(+v) ? null : +v;
  const id = p => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);

  // Pick lists. A program's own words are added when its Excel layout is opened on the phone.
  const OPT = {
    prefix: ['Shri', 'Smt', 'Kum'], gender: ['Male', 'Female', 'Other'], idType: ['Aadhaar', 'Voter ID', 'Ration card', 'Driving licence'],
    crop: ['Paddy', 'Maize', 'Cotton', 'Other'], soil: ['Clay', 'Black clay', 'Clay loam', 'Loam', 'Sandy loam', 'Red soil'],
    water: ['Dried more than once', 'Dried once', 'Kept flooded'], practice: ['Transplanted, wet and dry', 'Transplanted, kept flooded', 'Direct sown, wet', 'Direct sown, dry'],
    mType: ['Tractor', 'Puddler', 'Drum seeder', 'Power tiller', 'Rotavator', 'Laser leveller', 'Transplanter', 'Seed drill', 'Harvester', 'Other'], mStat: ['Owned', 'Hired'],
    pType: ['Electric', 'Diesel', 'Solar'], pStat: ['Owned', 'Shared', 'Hired'],
    variety: ['BPT 5204', 'MTU 1010', 'Sona Masuri', 'IR 64', 'Other'], place: ['Main field', 'Nursery'], iType: ['Chemical', 'Organic'],
    ing: ['Urea', 'DAP', 'MOP', 'SSP', '20:20:0:13', '10:26:26', 'Zinc sulphate', 'Farmyard manure', 'Vermicompost'], measure: ['Kilogram', 'Gram', 'Litre', 'Millilitre'],
    irType: ['Pump', 'Canal', 'Tank', 'Rain'], problem: ['Weeds', 'Insects', 'Disease', 'Rodents'], pKind: ['Herbicide', 'Insecticide', 'Fungicide', 'Organic'], sprayer: ['Hand sprayer', 'Battery sprayer', 'Power sprayer', 'Drone'],
    method: ['Combine harvester', 'By hand', 'Reaper'], res: ['Mixed into the soil', 'Used as fodder', 'Taken off the field', 'Burned', 'None'], soldTo: ['Market yard', 'Trader', 'Cooperative', 'Mill', 'Not sold'],
    rain: ['None', 'Light', 'Moderate', 'Heavy'], field: ['Flooded', 'Moist', 'Dry'],
  };
  const more = {}; // words learned from the program's own file
  const opt = k => [...new Set([...(more[k] || []), ...(OPT[k] || [])])];
  // One reusable form drives every season record. f: fields; cost: the machine, labour and contract block.
  const F = (k, label, t, x = {}) => ({ k, label, t, ...x });
  const OPS = { plough: 'Ploughing', level: 'Levelling', bund: 'Bund preparation', puddle: 'Puddling', transplant: 'Transplanting', weed: 'Weeding' };
  const KIND = {
    nursery: { name: 'Nursery sowing', f: [F('variety', 'Variety', 'sel', { req: 1 }), F('qty', 'Seed for this plot', 'num', { unit: 'kg', req: 1 })] },
    plough: { name: 'Ploughing', f: [F('times', 'Passes over the field', 'num')] }, level: { name: 'Levelling', f: [F('laser', 'Laser levelled?', 'yn')] }, bund: { name: 'Bund work', f: [] }, puddle: { name: 'Puddling', f: [F('times', 'Passes over the field', 'num')] },
    transplant: { name: 'Transplanting', f: [F('seedAge', 'Age of seedlings', 'num', { unit: 'days' })] },
    dsr: { name: 'Direct sowing', f: [F('variety', 'Variety', 'sel', { req: 1 }), F('qty', 'Seed for this plot', 'num', { unit: 'kg', req: 1 })] },
    fert: { name: 'Fertilizer', f: [F('place', 'Where', 'sel', { def: 'Main field' }), F('iType', 'Type', 'sel', { def: 'Chemical' }), F('ing', 'Product', 'sel', { req: 1 }), F('qty', 'Quantity', 'dose', { req: 1 }), F('measure', 'Unit', 'sel', { def: 'Kilogram' })] },
    irrig: { name: 'Irrigation', nocost: 1, f: [F('irType', 'Water came from', 'sel', { req: 1 }), F('hours', 'Hours of pumping', 'num', { unit: 'hours', when: e => e.irType === 'Pump', req: 1 }), F('irFuel', 'Fuel for the pump', 'num', { when: e => e.irType === 'Pump' })] },
    protect: { name: 'Crop protection', f: [F('pKind', 'Kind', 'sel', { req: 1 }), F('problem', 'Used against', 'sel'), F('desc', 'Describe it', 'text'), F('brand', 'Product name', 'text', { req: 1 }), F('ing', 'What it contains', 'text'), F('company', 'Maker', 'text'), F('qty', 'Quantity for this plot', 'num', { req: 1 }), F('measure', 'Unit', 'sel', { def: 'Kilogram' }), F('sprayer', 'Sprayer', 'sel'), F('tank', 'Tank size', 'text', { unit: 'litres' })] },
    weed: { name: 'Weeding', f: [] },
    harvest: { name: 'Harvest', f: [F('method', 'How it was cut', 'sel', { req: 1 }), F('yield', 'Total yield', 'num', { unit: 'kg', req: 1 }), F('sold', 'Sold', 'num', { unit: 'kg' }), F('self', 'Kept at home', 'num', { unit: 'kg' }), F('soldTo', 'Sold to', 'sel', { when: e => +e.sold > 0 }), F('price', 'Price per 100 kg', 'num', { unit: 'rupees', when: e => +e.sold > 0 }), F('resStat', 'Was the straw managed?', 'yn'), F('res', 'What happened to the straw', 'sel'), F('next', 'Next crop here', 'text')] },
    visit: { name: 'Field visit', nocost: 1, extra: 1, f: [F('rain', 'Rain today', 'sel', { req: 1 }), F('field', 'The field is', 'sel', { req: 1 }), F('level', 'Water level in the pipe', 'signed', { unit: 'cm', ph: '5 or -15' }), F('note', 'Note', 'text')] },
    pipes: { name: 'Water pipes', nocost: 1, extra: 1, f: [F('put', 'Pipes put in', 'num', { req: 1 }), F('back', 'Taken out in good shape', 'num'), F('broken', 'Taken out damaged', 'num'), F('note', 'Note', 'text')] },
  };
  const COST = [['mach', 'Machine used', ['mType', 'mStat', 'mBrand', 'mCost', 'fuel']], ['lab', 'Labour used', ['hm', 'hf', 'dm', 'df', 'wm', 'wf']], ['con', 'Contract price paid', ['conCost']]];
  const COSTL = { mType: 'Machine', mStat: 'Machine is', mBrand: 'Make or model', mCost: 'Machine cost', fuel: 'Fuel, litres', hm: 'Men hired', hf: 'Women hired', dm: 'Men of the family', df: 'Women of the family', wm: 'Daily pay, men', wf: 'Daily pay, women', conCost: 'Contract price' };
  const FM = typeof Format !== 'undefined' ? Format : require('./format.js'), OWN = FM.own(KIND, COST, COSTL);
  const levels = (s, pid) => s.log.filter(e => e.pid === pid && e.kind === 'visit' && num(e.level) !== null && e.date).map(e => ({ date: e.date, cm: +e.level })).sort((a, b) => a.date < b.date ? -1 : 1);
  const isDsr = p => /dsr|direct/i.test(p.practice || ''), isWetDry = p => /awd|wet and dry/i.test(p.practice || ''), driesMore = p => /multiple|more than once/i.test(p.water || '');

  const plotCode = p => `${p.no}(${(+p.area || 0).toFixed(2)})`;
  const plotKey = (f, p) => `${f.code.replace(/[^\w]+/g, '_')}_${p.no}`;
  const fullName = f => [f.fname, f.last].filter(Boolean).join(' ');
  const farmerOf = (s, p) => s.farmers.find(f => f.id === p.fid);
  const ringArea = p => p.ring?.length > 2 ? G.area(p.ring.map(q => G.toUtm(q[0], q[1], G.zoneOf(p.ring[0][1])))) / G.ACRE : null;
  const center = p => { if (p.ring?.length > 2) { const z = G.zoneOf(p.ring[0][1]), c = G.centroid(p.ring.map(q => G.toUtm(q[0], q[1], z))); return G.toLl(c[0], c[1], z); } return p.point || null; };

  function rows(s, oor, fmt) { // flat records for every sheet
    const out = { farmer: [], pump: [] }; Object.keys(KIND).forEach(k => out[k] = []); const seen = new Set();
    for (const p of s.plots) {
      const f = farmerOf(s, p); if (!f) continue;
      const base = { st: s.set.state, partner: s.set.partner, coord: s.set.coord, officer: s.set.officer, fy: s.set.fy, season: s.set.season, ...f, ghg: !!p.ghg, full: fullName(f), no: String(p.no), plotCode: fmt?.bracket ? plotCode(p) : String(p.no), crop: p.crop, area: +p.area };
      const log = s.log.filter(e => e.pid === p.id), c = p.point || center(p), a = p.confirmed ? ringArea(p) : null;
      out.farmer.push({ ...base, idNo: f.id4 ? 'XXXXXXXX' + f.id4 : null, cid: p.cid, water: p.water, practice: p.practice, survey: p.survey, nIrr: Math.max(num(p.nIrr) || 0, log.filter(e => e.kind === 'irrig').length), nPhoto: (num(p.nPhoto) || 0) + s.photos.filter(x => x.pid === p.id).length, nPipe: (num(p.nPipe) || 0) + s.photos.filter(x => x.pid === p.id && x.type === 'pipe').length,
        lat: c ? +c[0].toFixed(6) : null, lon: c ? +c[1].toFixed(6) : null, kml: p.ring && p.confirmed ? plotKey(f, p) + '.kml' : p.kmlRef || null, owned: num(p.owned), leased: num(p.leased), total: (num(p.owned) || 0) + (num(p.leased) || 0) || null, satArea: a ? +a.toFixed(2) : null, leaseP: num(p.leaseP) ?? 0, soil: p.soil, ph: num(p.ph), soc: num(p.soc), plotUp: p.upload });
      if (f.pumpUp && !seen.has(f.id + (fmt?.own ? '' : p.id))) { seen.add(f.id + (fmt?.own ? '' : p.id)); out.pump.push({ ...base, hp: f.hp && String(f.hp), ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`s${i + 1}`, i < (+f.outlets || 0) ? String(f.size || '') : null])), outlets: num(f.outlets) }); }
      for (const e of log) {
        const r = { ...base, ...e, op: e.op || OPS[e.kind], practice: p.practice, oor: !!oor?.(e, p) };
        for (const [k, , l] of COST) { r[k] = !!e[k]; for (const q of l) r[q] = e[k] ? (q[0] === 'm' && q !== 'mCost' ? e[q] || null : num(e[q]) ?? 0) : q[0] === 'm' && q !== 'mCost' ? null : 0; }
        if (e.kind === 'irrig') { const w = e.irType === 'Pump'; Object.assign(r, { irApp: w, pType: w ? f.pType : null, pName: w ? f.pName : null, hp: w && f.hp ? String(f.hp) : null, size: w && f.size ? String(f.size) : null, hours: w ? num(e.hours) : null, irFuel: w ? num(e.irFuel) : null }); }
        if (e.kind === 'harvest') r.hDate = e.date;
        for (const k of ['qty', 'yield', 'sold', 'self']) if (k in r) r[k] = num(r[k]);
        out[e.kind].push(r);
      }
    }
    return out;
  }
  function cell(v, t) {
    if (t === 'b') return v ? 'Yes' : 'No';
    if (t === 't') return !!v;
    if (v === null || v === undefined || v === '') return null;
    return t === 'n' ? num(v) : t === 'd' ? dmy(v) : t === 'D' ? { date: v } : String(v);
  }
  function sheets(s, oor, fmt = OWN) {
    const r = rows(s, oor, fmt);
    return fmt.sheets.map(x => ({ kind: x.kind, title: x.title, head: x.cols.map(c => c[0]), width: x.cols.map(c => c[2]), rows: (r[x.kind] || []).map(o => x.cols.map(([, k]) => { if (!k) return null; const [a, t] = k.split(':'); return cell(o[a], t); })) }));
  }

  // The other way round: read a workbook in the same format into records, for checking only.
  function fromSheets(wb, isoOf, fmt = FM.learn(wb)) {
    const s = { v: 1, audit: true, set: {}, farmers: [], plots: [], log: [], photos: [], kept: {} }, miss = []; let n = 0;
    const plotFor = o => {
      let f = s.farmers.find(q => q.code === o.code); if (!f) s.farmers.push(f = { id: 'f' + s.farmers.length, code: o.code, fname: o.fname, last: o.last, stub: true });
      const m = /^\s*(\w+)\s*\(([\d.]+)\)/.exec(o.plotCode || ''), no = m ? m[1] : o.plotCode;
      let p = s.plots.find(q => q.fid === f.id && q.no === no); if (!p) s.plots.push(p = { id: 'p' + s.plots.length, fid: f.id, no, area: m ? +m[2] : +o.area, crop: o.crop, stub: true });
      return [f, p];
    };
    for (const k of Object.keys(FM.NAMES)) if (!fmt.sheets.some(x => x.kind === k)) miss.push(FM.NAMES[k]);
    for (const x of fmt.sheets) {
      const sh = wb.find(w => w.title === x.title); if (!sh || !x.kind) continue; const at = x.cols.map((c, i) => i);
      sh.rows.slice(1).forEach((r, ri) => {
        const o = {}; x.cols.forEach(([, k], i) => { if (!k) return; const [a, t] = k.split(':'); let v = r[at[i]] ?? null; if (v === null || v === '') return; if (typeof v === 'number' && (t === 'd' || t === 'D')) v = isoOf(v); else if (t === 'd' || t === 'D') v = undmy(v); else if (t === 'b') v = /^yes$/i.test(v); else if (t === 't') v = v === true || /^true$/i.test(v); else if (t === 'n') v = num(v); o[a] = v; });
        if (!o.code) return; n++;
        const [f, p] = plotFor(o), at2 = { sheet: sh.title, row: ri + 2 };
        if (x.kind === 'farmer') { const id4 = o.idNo ? String(o.idNo).slice(-4) : ''; delete o.idNo; Object.assign(f, { ...o, id: f.id, id4, stub: false }); Object.assign(p, { area: o.area ?? p.area, crop: o.crop, ghg: o.ghg, cid: o.cid, water: o.water, practice: o.practice, owned: o.owned, leased: o.leased, soil: o.soil, ph: o.ph, soc: o.soc, upload: o.plotUp, satArea: o.satArea, nIrr: o.nIrr, nPhoto: o.nPhoto, nPipe: o.nPipe, kmlRef: o.kml, survey: o.survey, point: o.lat && o.lon ? [o.lat, o.lon] : null, stub: false, at: at2 }); }
        else if (x.kind === 'pump') Object.assign(f, { pump: o.pump, pType: o.pType, pName: o.pName, pStat: o.pStat, hp: o.hp, outlets: o.outlets, size: o.s1, pumpUp: o.pumpUp });
        else { const e = { id: 'e' + s.log.length, pid: p.id, kind: x.kind, ...o, date: o.date || o.hDate, at: at2 }; ['code', 'fname', 'last', 'officer', 'partner', 'st', 'plotCode', 'area'].forEach(k => delete e[k]); s.log.push(e); if (!p.practice && o.practice) p.practice = o.practice; }
      });
    }
    return { state: s, missing: miss, rows: n, fmt };
  }
  return { OPT, opt, more, KIND, OPS, COST, OWN, levels, isDsr, isWetDry, driesMore, iso, today, dmy, undmy, num, id, plotCode, plotKey, fullName, farmerOf, ringArea, center, rows, sheets, fromSheets };
})();
if (typeof module !== 'undefined') module.exports = Model;
