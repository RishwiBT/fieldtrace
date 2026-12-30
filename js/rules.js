// The checks. Each one says what is wrong in plain words and, where it can, offers the fix.
const Rules = (() => {
  const M = typeof Model !== 'undefined' ? Model : require('./model.js');
  const G = typeof Geo !== 'undefined' ? Geo : require('./geo.js');
  const S = typeof Sat !== 'undefined' ? Sat : require('./sat.js');
  // Starting limits. One dose, kilograms per acre. These are ours. Swap in the program's own table when it is shared.
  const DOSE = [[/urea/i, 75], [/\bdap\b/i, 100], [/\bmop\b|potash/i, 60], [/\bssp\b/i, 250], [/20:20/, 125], [/10:26/, 100], [/zinc/i, 15]];
  const LIM = { late: 7, veryLate: 14, area: .2, ph: [3.5, 10], yield: [600, 3200], seed: 45, hours: 24, nursery: [12, 50], season: [75, 190], pipe: -15 };
  const D = S.day, n = v => M.num(v), r1 = v => +(+v).toFixed(1), dm = s => { const [y, m, d] = s.split('-'); return `${+d} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1]}`; };
  const maxDose = e => DOSE.find(([x]) => x.test(e.ing || ''))?.[1];

  function out(e, p) { // true when a dose is above the limit
    if (e.kind === 'fert') { const m = maxDose(e); return !!m && kg(e) > m; }
    return false;
  }
  const kg = e => (n(e.qty) || 0) * ({ Gram: .001, Millilitre: .001 }[e.measure] || 1);

  // Checks on one record. Runs while the officer types and again over everything saved.
  function entry(e, p, s, today = M.today()) {
    const o = [], add = (rule, sev, title, why, fix) => o.push({ rule, sev, title, why, fix, pid: p.id, eid: e.id, at: e.at }), name = M.KIND[e.kind].name, log = s.log.filter(q => q.pid === p.id && q.id !== e.id);
    const when = k => log.filter(q => q.kind === k && q.date).map(q => q.date).sort()[0], acres = +p.area || 0;
    if (e.date) {
      if (e.date > today && !s.audit) add('future', 'bad', `${name} is dated in the future`, `The date is ${dm(e.date)}. Today is ${dm(today)}.`);
      const late = s.audit && !e.upload ? 0 : D(e.upload || today) - D(e.date); // some sheets carry no entry date
      if (late > LIM.late) add('late', late > LIM.veryLate ? 'bad' : 'warn', `${name} entered ${late} days after the work`, 'Late entries read as filled in from memory. Add a photo or a note that backs the date.');
      if (late < 0) add('early', 'bad', `${name} was uploaded before the work was done`, `Work ${dm(e.date)}, upload ${dm(e.upload)}.`);
      const tp = when('transplant') || when('dsr'), hv = when('harvest');
      if (e.kind === 'transplant') { const u = when('nursery'); if (u) { const a = D(e.date) - D(u); if (a < LIM.nursery[0] || a > LIM.nursery[1]) add('nursery', a < 0 ? 'bad' : 'warn', a < 0 ? 'Transplanted before the nursery was sown' : `Seedlings were ${a} days old at transplanting`, `Nursery ${dm(u)}, transplanting ${dm(e.date)}. The usual gap is ${LIM.nursery.join(' to ')} days.`); } const pd = when('puddle'); if (pd && e.date < pd) add('order', 'bad', 'Transplanted before puddling', `Puddling is dated ${dm(pd)}, transplanting ${dm(e.date)}.`); }
      if (e.kind === 'puddle') { const a = when('plough'); if (a && e.date < a) add('order', 'warn', 'Puddled before ploughing', `Ploughing is dated ${dm(a)}, puddling ${dm(e.date)}.`); }
      if (e.kind === 'weed' && tp && e.date < tp) add('order', 'warn', 'Weeded before the crop was planted', `Planting is dated ${dm(tp)}.`);
      if (e.kind === 'irrig' && hv && e.date > hv) add('order', 'warn', 'Irrigated after harvest', `Harvest is dated ${dm(hv)}.`);
      if (e.kind === 'harvest' && tp) { const a = D(e.date) - D(tp); if (a < LIM.season[0] || a > LIM.season[1]) add('season', a < 0 ? 'bad' : 'warn', a < 0 ? 'Harvested before planting' : `Harvested ${a} days after planting`, `The usual gap is ${LIM.season.join(' to ')} days.`); }
      if (log.some(q => q.kind === e.kind && q.date === e.date && (q.ing || '') === (e.ing || '') && !['irrig'].includes(e.kind))) add('twice', 'warn', `${name} is entered twice for ${dm(e.date)}`, 'Two records share the same plot, date and product.');
    }
    if (p.practice) {
      if (M.isDsr(p) && (e.kind === 'nursery' || e.kind === 'transplant')) add('practice', 'bad', `${name} on a direct-sown plot`, `This plot is registered as ${p.practice}.`);
      if (/transplant/i.test(p.practice) && e.kind === 'dsr') add('practice', 'bad', 'Direct sowing on a transplanted plot', `This plot is registered as ${p.practice}.`);
    }
    if (e.kind === 'fert' && n(e.qty)) {
      const m = maxDose(e), q = kg(e), whole = acres ? q / acres : 0;
      if (m && q > m) { const fits = acres > 1 && whole <= m && whole > 1; add('dose', 'bad', `${r1(q)} kg of ${e.ing} per acre is too much`, `That is ${r1(q / m)} times our limit of ${m} kg per acre for one dose.${fits ? ` If ${r1(n(e.qty))} was for the whole ${r1(acres)}-acre plot, it is ${r1(whole)} kg per acre.` : ''}${s.audit && e.oor === false ? ' The file marks it as in range.' : ''}`, fits ? { label: `Change to ${r1(whole)} per acre`, set: { qty: r1(n(e.qty) / acres) } } : null); }
    }
    if ((e.kind === 'nursery' || e.kind === 'dsr') && acres && n(e.qty) / acres > LIM.seed) add('seed', 'warn', `${r1(n(e.qty) / acres)} kg of seed per acre is high`, `Our limit is ${LIM.seed} kg per acre.`);
    if (e.kind === 'irrig' && n(e.hours) > LIM.hours) add('hours', 'bad', `${n(e.hours)} pumping hours in one day`, 'A day has 24. Split this into separate dates.');
    if (e.kind === 'harvest') {
      const y = n(e.yield), sum = (n(e.sold) || 0) + (n(e.self) || 0);
      if (y && acres) { const a = y / acres; if (a < LIM.yield[0] || a > LIM.yield[1]) add('yield', 'warn', `${Math.round(a).toLocaleString('en-IN')} kg per acre is ${a > LIM.yield[1] ? 'unusually high' : 'very low'}`, `We expect ${LIM.yield[0]} to ${LIM.yield[1].toLocaleString('en-IN')} kg per acre. Check the weighing slip or the plot size.`); }
      if (y && sum && Math.abs(sum - y) > 1) add('sum', 'warn', 'Sold and kept do not add up to the yield', `Sold plus kept is ${r1(sum)} kg. The yield says ${r1(y)} kg.`);
      const none = !e.res || /^none$/i.test(e.res);
      if (!e.resStat && !none) add('residue', 'bad', 'Straw answers disagree', `The straw is marked as not managed, but the record says: ${e.res}.`, { label: 'Change to Yes', set: { resStat: true } });
      if (e.resStat && none) add('residue', 'warn', 'Straw managed, but not how', 'Pick what happened to the straw.');
      if (/burn/i.test(e.res || '')) add('burn', 'warn', 'Straw was burned', 'Burning counts against the plot in most programs. Confirm it with the farmer.');
    }
    if (e.kind === 'transplant' && !s.audit && !log.some(q => q.kind === 'puddle')) add('before', 'warn', 'Puddling is not recorded yet', 'It normally comes before transplanting. Add it, or say why it was skipped.');
    if (e.kind === 'pipes') { const gone = (n(e.put) || 0) - (n(e.back) || 0) - (n(e.broken) || 0), done = n(e.back) !== null || n(e.broken) !== null; if (done && gone > 0) add('pipes', 'warn', `${gone} ${gone === 1 ? 'water pipe is' : 'water pipes are'} missing`, `${n(e.put)} put in, ${n(e.back) || 0} taken out in good shape, ${n(e.broken) || 0} damaged.`); if (gone < 0) add('pipes', 'bad', 'More pipes taken out than put in', 'Check the counts.'); }
    if (e.kind === 'visit' && n(e.level) !== null) { if (n(e.level) > 0 && e.field === 'Dry') add('visit', 'warn', 'Dry field, but water stands in the pipe', `The level says ${n(e.level)} cm above the soil.`); if (n(e.level) < 0 && e.field === 'Flooded') add('visit', 'warn', 'Flooded field, but the pipe reads below the soil', `The level says ${n(e.level)} cm.`); }
    if (e.lab) { const h = (n(e.hm) || 0) + (n(e.hf) || 0), d = (n(e.dm) || 0) + (n(e.df) || 0); if (!h && !d) add('labour', 'warn', 'Labour is ticked but nobody is counted', 'Enter the number of people, or turn labour off.'); if ((n(e.hm) && !n(e.wm)) || (n(e.hf) && !n(e.wf))) add('labour', 'warn', 'Hired labour has no wage', 'Enter the daily wage for the people hired.'); }
    if (e.con && !n(e.conCost)) add('contract', 'warn', 'Contract price is missing', 'Contract is ticked but the cost is 0.');
    return o;
  }

  function plot(p, s, today = M.today()) {
    const o = [], add = (rule, sev, title, why, x = {}) => o.push({ rule, sev, title, why, pid: p.id, at: p.at, ...x }), log = s.log.filter(e => e.pid === p.id), a = M.ringArea(p), acres = +p.area || 0;
    if (p.stub) return o;
    const ph = n(p.ph);
    if (ph !== null && (ph < LIM.ph[0] || ph > LIM.ph[1])) add('ph', 'bad', `Soil pH of ${ph} is not possible`, `Field soils sit between ${LIM.ph[0]} and ${LIM.ph[1]}. Leave it empty until there is a soil test.`, { fix: { label: 'Clear it', plot: { ph: '' } } });
    if (!acres) add('area', 'bad', 'Plot size is missing', 'Every dose and yield check needs it.');
    if (p.ring && a) {
      const z = G.zoneOf(p.ring[0][1]), me = p.ring.map(q => G.toUtm(q[0], q[1], z));
      if (p.confirmed && acres && Math.abs(a - acres) / acres > LIM.area) add('area', Math.abs(a - acres) / acres > .4 ? 'bad' : 'warn', `Outline is ${r1(a)} acres, the form says ${r1(acres)}`, `They differ by ${Math.round(Math.abs(a - acres) / acres * 100)}%. Walk the edge again or correct the area.`, { to: 'outline' });
      if (G.crosses(me)) add('cross', 'bad', 'The outline crosses itself', 'Two edges cut across each other. Move the corners apart.', { to: 'outline' });
      if (p.confirmed && p.point && !G.inside(G.toUtm(p.point[0], p.point[1], z), me)) add('point', 'warn', 'The GPS point is outside the outline', 'One of the two belongs to another field.', { to: 'outline' });
      for (const q of s.plots) if (q.id > p.id && q.ring?.length > 2 && G.zoneOf(q.ring[0][1]) === z) {
        const v = G.overlap(me, q.ring.map(k => G.toUtm(k[0], k[1], z))) / G.ACRE;
        if (v > .05 * Math.min(a, M.ringArea(q))) { const f = M.farmerOf(s, q); add('overlap', 'bad', `Overlaps ${q.fid === p.fid ? '' : f.code + ' '}plot ${q.no} by ${r1(v)} acres`, 'The same ground would be counted twice.', { other: q.id, to: 'outline' }); }
      }
    }
    for (const q of s.plots) if (q.id > p.id && p.point && q.point && !(p.ring && q.ring) && !q.stub && G.zoneOf(p.point[1]) === G.zoneOf(q.point[1])) {
      const z = G.zoneOf(p.point[1]), d = G.dist(G.toUtm(...p.point, z), G.toUtm(...q.point, z)), need = (Math.sqrt(acres * G.ACRE) + Math.sqrt(+q.area * G.ACRE)) / 2;
      if (d < need * .75) add('close', 'bad', `Only ${Math.round(d)} m from ${q.fid === p.fid ? 'plot ' + q.no : M.farmerOf(s, q).code + ' plot ' + q.no}`, `Plots of ${r1(acres)} and ${r1(q.area)} acres need about ${Math.round(need)} m between their middles, unless they are long and thin. They probably overlap.`, { other: q.id });
    }
    const w = M.levels(s, p.id), dry = dryings(w);
    if (M.driesMore(p) && w.length >= 3 && dry < 2) add('awd', 'warn', dry ? "Only one drying seen in the pipe readings" : "No full drying in the pipe readings", 'The plot is registered as drying more than once. Record more pipe readings or change the water plan.');
    if (p.parcel?.res) { const q = p.parcel.res; if (q.inside < .85) add('land', q.inside < .5 ? 'bad' : 'warn', `Only ${Math.round(q.inside * 100)}% of the plot lies inside survey number ${p.survey || 'not entered'}`, 'Compared with the parcel traced from the land map. That map is for planning, so check it on the ground.', { to: 'land' }); if (p.landAcres && Math.abs(q.acres - p.landAcres) / p.landAcres > .25) add('landarea', 'warn', `The parcel is ${r1(q.acres)} acres, the land paper says ${r1(p.landAcres)}`, 'One of the two may belong to another survey number.', { to: 'land' }); }
    const t = p.sat?.read, planted = log.filter(e => (e.kind === 'transplant' || e.kind === 'dsr') && e.date).map(e => e.date).sort()[0], hv = log.find(e => e.kind === 'harvest' && e.date);
    if (t?.ok && /paddy|rice/i.test(p.crop || '')) {
      const kinds = { from: 'satellite' };
      if (!t.crop && planted) add('nocrop', 'bad', 'Satellite saw no crop here', `Planting is recorded for ${dm(planted)}, but across ${t.n} clear images the ground stayed bare. The greenest reading was ${t.peak.ndvi.toFixed(2)}; paddy passes 0.55.`, kinds);
      if (t.crop && planted && t.green && planted > t.green.by) add('green', 'bad', 'The field was green before the planting date', `Planting says ${dm(planted)}. Satellite saw the crop by ${dm(t.green.by)}.`, kinds);
      if (t.crop && hv && t.cut && hv.date < t.cut.after && D(t.cut.after) - D(hv.date) > 3) add('still', 'bad', 'The crop was still standing after the harvest date', `Harvest says ${dm(hv.date)}. Satellite still saw a standing crop on ${dm(t.cut.after)}.`, kinds);
      if (t.crop && hv && !t.cut && D(t.last.date) - D(hv.date) > 5) add('still', 'bad', 'The crop was still standing after the harvest date', `Harvest says ${dm(hv.date)}. The field was still green on ${dm(t.last.date)}.`, kinds);
      if (t.crop && t.cut && !hv) add('cut', 'todo', 'Field looks harvested, no harvest recorded', `The green dropped away between ${dm(t.cut.after)} and ${dm(t.cut.by)}. Ask for the yield.`, { from: 'satellite', to: 'harvest' });
    }
    if (!s.audit) {
      if (!p.ring) add('noring', 'todo', p.night === 'faint' ? 'Edges do not show from space' : 'No outline yet', p.night === 'faint' ? 'This field looks the same as its neighbours in the images. Walk the edge.' : 'Run the overnight step for a first guess, or walk the edge.', { to: 'outline' });
      else if (!p.confirmed) add('confirm', 'todo', 'Suggested outline is waiting for you', 'Stand at the field, fix the corners and confirm.', { to: 'outline' });
      if (M.isWetDry(p) && !s.photos.some(x => x.pid === p.id && x.type === 'pipe')) add('pipe', 'todo', 'No photo of the water pipe', 'A photo of the pipe with its scale backs up the readings.', { to: 'water' });
    }
    return o;
  }
  function dryings(w) { let k = 0, wet = false; for (const x of w) { if (x.cm > 0) wet = true; else if (x.cm <= LIM.pipe && wet) { k++; wet = false; } } return k; }

  function farmer(f, s) {
    const o = [], add = (rule, sev, title, why) => o.push({ rule, sev, title, why, fid: f.id, at: s.plots.find(p => p.fid === f.id)?.at });
    if (f.stub) return o;
    if (f.mobile && !/^[6-9]\d{9}$/.test(String(f.mobile).trim())) add('mobile', 'warn', 'Mobile number does not look right', 'It should have 10 digits and start with 6, 7, 8 or 9.');
    if (f.mobile && s.farmers.some(q => q.id < f.id && q.mobile === f.mobile)) add('same', 'warn', 'Two farmers share a mobile number', 'Check that the same person is not registered twice.');
    if (f.papers?.v === 'differs' && !f.papers.note) add('papers', 'bad', 'ID and land paper do not agree', `${f.papers.differs} ${f.papers.differs === 1 ? 'detail differs' : 'details differ'}. A person has to look at the papers.`);
    if (f.papers?.v === 'close' && !f.papers.note) add('papers', 'warn', 'ID and land paper need a second look', 'Some spellings differ or a detail is missing.');
    if (n(f.age) !== null && (n(f.age) < 18 || n(f.age) > 100)) add('age', 'warn', `Age ${f.age} needs a second look`, 'Check it against the ID.');
    return o;
  }
  function all(s, today = M.today()) {
    const o = [...s.farmers.flatMap(f => farmer(f, s)), ...s.plots.flatMap(p => plot(p, s, today)), ...s.log.flatMap(e => { const p = s.plots.find(q => q.id === e.pid); return p ? entry(e, p, s, today) : []; })];
    o.forEach(c => { c.id = [c.rule, c.fid || c.pid, c.eid || c.other || ''].join('.'); c.kept = s.kept?.[c.id]; });
    const w = { bad: 0, warn: 1, todo: 2 }; return o.sort((a, b) => w[a.sev] - w[b.sev]);
  }
  return { entry, plot, farmer, all, out, dryings, LIM, DOSE, dm };
})();
if (typeof module !== 'undefined') module.exports = Rules;
