// Sample records. Every farmer, number and entry is invented; the outlines sit on real satellite images only so that the readings are real.
const Seed = (() => {
  const P = {"F":{"pt":[15.582935,76.62894],"ring":[[15.582479,76.629495],[15.582126,76.628467],[15.58222,76.627908],[15.583753,76.628387],[15.583651,76.629971],[15.582568,76.629776]]},"J":{"pt":[15.574627,76.615821],"ring":[[15.574357,76.615725],[15.57454,76.615354],[15.574993,76.615264],[15.575074,76.616477],[15.574081,76.616376],[15.574086,76.615723]]},"L":{"pt":[15.58929,76.612858],"ring":[[15.588018,76.613373],[15.590274,76.613594],[15.59038,76.612435],[15.588125,76.612214]]},"M":{"pt":[15.559677,76.620925],"ring":[[15.560316,76.620184],[15.560168,76.621768],[15.559039,76.621666],[15.559187,76.620082]]},"A1":[15.583322,76.613278],"A2":[15.583316,76.614024]};
  const who = (id, no, fname, father, gender, age, village, vcode, id4) => ({ id, code: `${vcode}-${no}`, prefix: gender === 'Male' ? 'Shri' : 'Smt', fname, father, last: 'Sample', gender, age, mobile: '', idType: 'Aadhaar', id4, pin: '', addr: '', reg: '2026-07-10', district: 'Demo District', tahsil: 'Demo Tahsil', village, consent: true, demo: true, pump: true, pType: 'Electric', pName: 'Sample make', pStat: 'Owned', hp: 10, outlets: 2, size: 4, pumpUp: '2026-07-12' });
  const plot = (id, fid, no, area, k, x) => ({ id, fid, no, area, ghg: false, crop: 'Paddy', cid: true, water: 'Dried more than once', practice: 'Transplanted, wet and dry', point: P[k].pt, ring: P[k].ring, ringBy: 'sample outline', confirmed: '2026-07-20', owned: area, leased: '', leaseP: 0, soil: 'Black clay', ph: '', soc: '', upload: '2026-07-12', night: 'done', ...x });
  const farmers = [who('f1', '001', 'Mallesh K', 'Kariyappa', 'Male', 46, 'Demo Village A', 'DVA', '0101'), who('f2', '002', 'Savitri B', 'Basappa', 'Female', 39, 'Demo Village A', 'DVA', '0202'), who('f3', '003', 'Yusuf M', 'Ibrahim', 'Male', 52, 'Demo Village B', 'DVB', '0303'), who('f4', '004', 'Lakshmi N', 'Narasappa', 'Female', 34, 'Demo Village A', 'DVA', '0404')];
  // Invented parcels: one the plot sits inside, one shifted sideways, so the land check has something to show.
  const near = (r, dy, dx, k) => { const c = r.reduce((a, q) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length], [0, 0]); return r.map(q => [+(c[0] + (q[0] - c[0]) * k + dy).toFixed(6), +(c[1] + (q[1] - c[1]) * k + dx).toFixed(6)]); };
  const plots = [
    plot('p1', 'f1', 1, 7, 'F', { survey: '101/A', landAcres: 10.5, parcel: { ring: near(P.F.ring, 0, 0, 1.2), by: 'invented sample parcel', at: '2026-07-20' } }), plot('p2', 'f1', 2, 3, 'J', { ph: 0 }),
    plot('p3', 'f2', 1, 5, 'L', { practice: 'Direct sown, wet', survey: '102' }), plot('p4', 'f3', 1, 6, 'M', { survey: '103', landAcres: 6, parcel: { ring: near(P.M.ring, 0, .0006, 1), by: 'invented sample parcel', at: '2026-07-20' } }),
    ...[['p5', 1, P.A1], ['p6', 2, P.A2]].map(([id, no, point]) => ({ id, fid: 'f4', no, area: 6, ghg: false, crop: 'Paddy', cid: true, water: 'Dried more than once', practice: 'Transplanted, wet and dry', point, owned: 6, leased: '', leaseP: 0, soil: 'Clay', ph: '', soc: '', upload: '2026-12-29' })),
  ];
  const tractor = { mach: true, mType: 'Tractor', mStat: 'Owned', mBrand: 'Sample make', mCost: 0, fuel: 24, lab: true, hm: 1, wm: 600 }, crew = c => ({ con: true, conCost: c }), hands = { lab: true, hm: 2, wm: 450, dm: 1 };
  const spray = a => ({ pKind: 'Herbicide', problem: 'Weeds', brand: 'Sample weed killer', ing: 'Sample ingredient', company: 'Sample maker', qty: a * 3, measure: 'Kilogram', sprayer: 'Hand sprayer', ...crew(500) });
  let n = 0; const e = (pid, kind, date, x = {}, upload = date) => ({ id: 'e' + ++n, pid, kind, date, upload, ...x });
  const full = (pid, a, d, big) => [
    e(pid, 'plough', d[0], { ...tractor, times: 2 }), e(pid, 'nursery', d[1], { variety: 'BPT 5204', qty: a * 22, ...hands }, big ? '2026-08-31' : d[1]), e(pid, 'puddle', d[2], { ...tractor, mType: 'Puddler', times: 2 }), e(pid, 'bund', d[3], crew(a * 450)), e(pid, 'level', d[4], tractor), e(pid, 'transplant', d[5], { seedAge: 26, ...crew(a * 4500) }),
    e(pid, 'protect', d[6], spray(a)), e(pid, 'fert', d[5], { place: 'Main field', iType: 'Chemical', ing: 'DAP', qty: big ? 350 : 50, measure: 'Kilogram', ...hands }), e(pid, 'fert', d[7], { place: 'Main field', iType: 'Chemical', ing: 'Urea', qty: 40, measure: 'Kilogram', ...hands }), e(pid, 'weed', d[8], crew(a * 1100)),
  ];
  const v = (pid, date, level, rain = 'None') => e(pid, 'visit', date, { rain, field: level > 0 ? 'Flooded' : level > -8 ? 'Moist' : 'Dry', level });
  const log = [
    ...full('p1', 7, ['2026-07-22', '2026-07-28', '2026-08-20', '2026-08-21', '2026-08-22', '2026-08-25', '2026-08-28', '2026-09-14', '2026-09-20'], true),
    ...['2026-08-24', '2026-09-08', '2026-09-22', '2026-10-06', '2026-10-24', '2026-11-08'].map((d, i) => e('p1', 'irrig', d, i % 3 === 2 ? { irType: 'Canal' } : { irType: 'Pump', hours: 8 })),
    e('p1', 'harvest', '2026-12-04', { method: 'Combine harvester', yield: 15900, sold: 15200, self: 700, soldTo: 'Trader', price: 2300, resStat: false, res: 'Mixed into the soil', next: 'Green gram', ...crew(16800) }),
    ...full('p2', 3, ['2026-07-14', '2026-07-16', '2026-08-06', '2026-08-07', '2026-08-08', '2026-08-11', '2026-08-14', '2026-09-01', '2026-09-08']),
    ...['2026-08-10', '2026-08-29', '2026-09-18', '2026-10-10'].map(d => e('p2', 'irrig', d, { irType: 'Pump', hours: 5 })),
    e('p3', 'plough', '2026-07-18', tractor), e('p3', 'puddle', '2026-07-25', tractor), e('p3', 'dsr', '2026-07-28', { variety: 'MTU 1010', qty: 62, mach: true, mType: 'Drum seeder', mStat: 'Hired', mCost: 1800, lab: true, hm: 2, wm: 450 }),
    e('p3', 'protect', '2026-08-02', spray(5)), e('p3', 'fert', '2026-08-20', { place: 'Main field', iType: 'Chemical', ing: 'Urea', qty: 40, measure: 'Kilogram', ...hands }),
    e('p3', 'irrig', '2026-08-15', { irType: 'Canal' }), e('p3', 'harvest', '2026-11-10', { method: 'Combine harvester', yield: 10900, sold: 10500, self: 400, soldTo: 'Mill', price: 2280, resStat: true, res: 'Used as fodder', ...crew(12000) }),
    e('p4', 'plough', '2026-08-01', tractor), e('p4', 'nursery', '2026-08-02', { variety: 'Sona Masuri', qty: 125, ...hands }), e('p4', 'puddle', '2026-08-24', tractor), e('p4', 'transplant', '2026-08-28', crew(25800)),
    v('p1', '2026-08-30', 5, 'Light'), v('p1', '2026-09-07', -16), v('p1', '2026-09-10', 6, 'Moderate'), v('p1', '2026-09-21', -17), v('p1', '2026-09-24', 5), v('p1', '2026-10-05', -15), v('p1', '2026-10-20', 4), v('p2', '2026-08-20', 5, 'Heavy'), v('p2', '2026-09-02', 2), v('p2', '2026-09-17', -8),
    e('p1', 'pipes', '2026-08-26', { put: 4, back: 2, broken: 1 }), e('p2', 'pipes', '2026-08-12', { put: 2 }),
  ];
  return () => JSON.parse(JSON.stringify({ v: 2, set: { partner: 'Sample Partner', state: 'Demo State', coord: 'Sample Coordinator', officer: 'Sample Officer', fy: '2026-27', season: 'Kharif' }, farmers, plots, log, photos: [], kept: {} }));
})();
if (typeof module !== 'undefined') module.exports = Seed;
