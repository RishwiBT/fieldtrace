// Excel layouts. "own" is this app's layout. "learn" reads the layout from a workbook the officer opens on the phone:
// it keeps sheet names, column names, cell types and pick-list words, and fills the same layout again on export.
const Format = (() => {
  const NAMES = { farmer: 'Farmers and plots', pump: 'Pumps', nursery: 'Nursery', plough: 'Ploughing', level: 'Levelling', bund: 'Bunds', puddle: 'Puddling', transplant: 'Transplanting', dsr: 'Direct sowing', fert: 'Fertilizer', irrig: 'Irrigation', protect: 'Crop protection', weed: 'Weeding', harvest: 'Harvest' };
  const EXTRA = { visit: 'Field visits', pipes: 'Water pipes' };
  const DATES = ['date', 'hDate', 'upload', 'reg', 'plotUp', 'pumpUp'], YES = ['ghg', 'cid', 'pump', 'mach', 'lab', 'con', 'irApp', 'resStat', 'oor'];
  const NUMS = 'age area owned leased leaseP total satArea nIrr nPhoto nPipe lat lon ph soc outlets qty mCost fuel hm hf dm df wm wf conCost hours irFuel yield sold self flooded irDays irAvg'.split(' ');
  const PICK = 'prefix gender idType crop soil water practice mType mStat pType pStat variety place iType ing measure irType problem sprayer method res'.split(' ');

  function own(KIND, COST, costLabel) {
    const who = [['Farmer ID', 'code'], ['Farmer', 'full'], ['Village', 'village'], ['Plot', 'no'], ['Plot acres', 'area:n']], wide = c => [c[0], c[1], Math.max(12, c[0].length + 3)];
    const t = f => ({ num: ':n', dose: ':n', yn: ':b', date: ':D' }[f.t] || ''), out = [];
    for (const k of [...Object.keys(NAMES), ...Object.keys(EXTRA)]) {
      let c;
      if (k === 'farmer') c = [['Farmer ID', 'code'], ['Title', 'prefix'], ['Name', 'fname'], ['Surname', 'last'], ['Father or husband', 'father'], ['Gender', 'gender'], ['Age', 'age:n'], ['Mobile', 'mobile'], ['ID kind', 'idType'], ['ID, last digits', 'idNo'], ['Village', 'village'], ['Tahsil', 'tahsil'], ['District', 'district'], ['Pincode', 'pin'], ['Agreed on', 'reg:D'], ['Plot', 'no'], ['Plot acres', 'area:n'], ['Crop', 'crop'], ['Grown by', 'practice'], ['Water plan', 'water'], ['Water can drain', 'cid:b'], ['Soil', 'soil'], ['Soil pH', 'ph:n'], ['Own land, acres', 'owned:n'], ['Leased land, acres', 'leased:n'], ['Survey number', 'survey'], ['Latitude', 'lat:n'], ['Longitude', 'lon:n'], ['Outline acres', 'satArea:n'], ['Outline file', 'kml'], ['Irrigations', 'nIrr:n'], ['Photos', 'nPhoto:n']];
      else if (k === 'pump') c = [['Farmer ID', 'code'], ['Farmer', 'full'], ['Village', 'village'], ['Uses a pump', 'pump:b'], ['Pump kind', 'pType'], ['Make', 'pName'], ['Owned or shared', 'pStat'], ['Horse power', 'hp:n'], ['Outlets', 'outlets:n'], ['Pipe, inches', 'size:n'], ['Noted on', 'pumpUp:D']];
      else c = [...who, ['Date of work', 'date:D'], ['Entered on', 'upload:D'], ...KIND[k].f.map(f => [f.label.replace('?', '') + (f.unit ? `, ${f.unit}` : f.t === 'dose' ? ', per acre' : ''), f.k + t(f)]), ...(KIND[k].nocost ? [] : COST.flatMap(([a, b, l]) => [[b, a + ':b'], ...l.map(q => [costLabel[q] || q, q + (NUMS.includes(q) ? ':n' : '')])])), ...(k === 'fert' ? [['Above the limit', 'oor:b']] : [])];
      out.push({ kind: k, title: NAMES[k] || EXTRA[k], cols: c.map(wide) });
    }
    return { own: true, sheets: out };
  }

  // ---- reading someone else's layout ----
  const WORDS = 'applicable application consumption contractual coordinator cultivation domestic drainage fertilizer financial harvest horsepower identity implementation ingredient irrigation labour latitude longitude machine management nursery partner practice quantity registration residue satellite transplanting'.split(' ');
  function near(a, b) { // true when two words differ by one letter
    if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }
  const norm = h => String(h ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => w.length > 6 ? WORDS.find(x => near(w, x)) || w : w).join(' ');
  const SHEET = [['pump', /pump/], ['nursery', /nursery/], ['plough', /plough|plow/], ['level', /level|lvl/], ['bund', /bund/], ['puddle', /puddl/], ['transplant', /transplant/], ['dsr', /\bdsr\b|direct|sowing/], ['fert', /fertili|nutrient/], ['irrig', /irrig/], ['protect', /protect|pestic|spray/], ['weed', /weed/], ['harvest', /harvest/], ['farmer', /farmer|plot|profile|grower/]];
  // [our key, words to look for, only on these tabs]. The first match wins.
  const RULE = [
    ['water', /water (regime|plan)/], ['father', /father|husband|guardian/], ['last', /(last|family) name|surname/], ['code', /(farmer|grower) (code|id)\b/], ['fname', /(farmer|first|grower) name|^name$/], ['prefix', /^(prefix|salutation|title)$/], ['gender', /gender|^sex$/], ['mobile', /mobile|phone/], ['idType', /(identity|\bid\b).*type/], ['idNo', /(identity|\bid\b).*(number|\bno\b)/], ['pin', /pin ?code/], ['addr', /address/], ['reg', /regist|enrol/], ['age', /^age$/], ['fy', /(financial|crop) year|^fy$/], ['season', /^season$/], ['ghg', /\bghg\b|gas/],
    ['nIrr', /irrigation/, ['farmer'], /number|count/], ['cid', /drainage/], ['nPipe', /pipe.*photo/], ['nPhoto', /photo/], ['practice', /practice/], ['lat', /^latitude|^lat$/], ['lon', /^longitude|^lon$|^lng$/], ['kml', /kml|polygon|boundary/], ['leaseP', /leas.*(period|year)/], ['owned', /land owned|owned land/], ['leased', /leas/], ['total', /^total (plot|land)/], ['satArea', /(satellite|measured) area/], ['area', /\barea\b|^acres$/], ['soil', /soil (type|kind)|^soil$/], ['ph', /\bph\b/], ['soc', /organic carbon/],
    ['plotCode', /^plot( code| id| no| number)?$/], ['crop', /^crop( name)?$/], ['district', /district/], ['tahsil', /tahsil|tehsil|taluk|mandal/], ['village', /village/], ['st', /^(state|center|centre)$/], ['partner', /partner/], ['coord', /coordinator/], ['officer', /officer/],
    ['plotUp', /upload|entered/, ['farmer']], ['pumpUp', /upload|entered/, ['pump']], ['upload', /upload|entered/],
    ['pump', /pump (applicable|used)/], ['pType', /pump (type|kind)/], ['pName', /pump (name|brand)/], ['pStat', /pump (status|is)/], ['hp', /^hp$|horsepower|horse power/], ['size', /outlet pipe|pipe size|pipe diameter/], ['outlets', /outlets?$/], ['s$1', /^size (\d+)$/],
    ['hDate', /harvest date/, ['harvest']], ['date', /\bdate\b/], ['op', /operation|activity/],
    ['mach', /machine.*(applicable|used)/], ['mType', /machine (type|kind)/], ['mBrand', /brand model|machine (brand|model)/], ['mCost', /^cost plot$|machine cost/], ['mStat', /^status$/], ['irFuel', /fuel/, ['irrig']], ['fuel', /fuel/],
    ['lab', /labour.*(applicable|used)/], ['hf', /hired (female|women)/], ['hm', /hired (male|men)/], ['df', /(domestic|family) (female|women)/], ['dm', /(domestic|family) (male|men)/], ['wf', /wage.*(female|women)/], ['wm', /wage/], ['con', /contract.*(applicable|used)/], ['conCost', /contract/],
    ['oor', /out of range/], ['variety', /variety/], ['place', /place/], ['iType', /(ingredient|fertilizer) type/], ['ing', /ingredient|product/], ['qty', /quantity|^qty/], ['measure', /measure|^unit$/],
    ['irType', /irrigation (type|source)/], ['irApp', /irrigation (applicable|used)/], ['flooded', /flooded/], ['irDays', /days/, ['irrig']], ['irAvg', /(avg|average) hours/], ['hours', /hours/],
    ['problem', /problem/], ['desc', /descri/], ['company', /company|manufacturer/], ['tank', /tank/], ['sprayer', /sprayer/], ['brand', /^brand/], ['method', /method/], ['yield', /yield/], ['sold', /\bsold\b/], ['self', /self|kept/], ['resStat', /residue.*status/], ['res', /residue/],
  ];
  function keyOf(head, kind) { const h = norm(head); for (const [k, x, on, also] of RULE) { const m = x.exec(h); if (m && (!on || on.includes(kind)) && (!also || also.test(h))) return k.replace('$1', m[1] || ''); } return ''; }
  function typeOf(key, vals) {
    const v = vals.filter(x => x !== null && x !== undefined && x !== '');
    if (!v.length) return DATES.includes(key) ? 'd' : YES.includes(key) ? 'b' : NUMS.includes(key) ? 'n' : '';
    if (v.every(x => typeof x === 'boolean')) return 't'; if (v.every(x => typeof x === 'number')) return DATES.includes(key) ? 'D' : 'n';
    if (v.every(x => /^\s*(yes|no)\s*$/i.test(x))) return 'b'; if (DATES.includes(key) && v.every(x => /^\s*\d{1,2}\/\d{1,2}\/\d{4}/.test(x))) return 'd'; return '';
  }
  function learn(wb) {
    const used = new Set(), values = {}, sheets = wb.filter(s => s.rows[0]?.some(c => c)).map(s => {
      const n = norm(s.title), kind = SHEET.find(([k, x]) => x.test(n) && !used.has(k))?.[0] || ''; used.add(kind); const body = s.rows.slice(1), head = Array.from(s.rows[0], c => c === null || c === undefined ? '' : String(c));
      return { kind, title: s.title, cols: head.map((h, i) => { const col = body.map(r => r[i]), key = kind ? keyOf(h, kind) : '', t = typeOf(key, col); if (PICK.includes(key)) for (const v of col) if (typeof v === 'string' && v.trim() && v.length < 60) { const l = values[key] ||= []; if (!l.includes(v) && l.length < 20) l.push(v); } return [h, key ? key + (t ? ':' + t : '') : '', Math.min(60, Math.max(9, h.length + 2))]; }) };
    });
    const cols = sheets.flatMap(s => s.cols.filter(c => c[0])), bracket = wb.some((s, i) => sheets.some(x => x.title === s.title && x.cols.some((c, j) => /^plotCode/.test(c[1]) && s.rows.slice(1).some(r => /^\s*\w+\s*\([\d.]+\)/.test(r[j] || '')))));
    return { own: false, sheets, values, bracket, n: cols.length, known: cols.filter(c => c[1]).length };
  }
  return { NAMES, EXTRA, own, learn, keyOf, norm };
})();
if (typeof module !== 'undefined') module.exports = Format;
