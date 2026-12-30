// Reads and writes Excel and zip files in the browser, with no library and no upload.
const Xlsx = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());

  async function zip(files) { // [{name, data: string | Uint8Array}]
    const parts = [], dir = []; let at = 0; const now = new Date();
    const tm = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, dt = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
    for (const f of files) {
      const raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data, name = enc.encode(f.name);
      const z = await pipe(raw, new CompressionStream('deflate-raw')), m = z.length < raw.length ? 8 : 0, body = m ? z : raw;
      const h = new DataView(new ArrayBuffer(30)); [[0, 0x04034b50, 4], [4, 20], [6, 0x800], [8, m], [10, tm], [12, dt], [14, crc(raw), 4], [18, body.length, 4], [22, raw.length, 4], [26, name.length], [28, 0]].forEach(([o, v, n]) => n ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); new Uint8Array(c.buffer).set(new Uint8Array(h.buffer, 4, 26), 6); c.setUint32(42, at, true);
      parts.push(new Uint8Array(h.buffer), name, body); dir.push(new Uint8Array(c.buffer), name); at += 30 + name.length + body.length;
    }
    const size = dir.reduce((s, d) => s + d.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    return new Uint8Array(await new Blob([...parts, ...dir, e]).arrayBuffer());
  }
  async function unzip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.length); let e = u8.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('This is not an Excel file.');
    const out = {}; let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i--;) {
      const m = v.getUint16(p + 10, true), z = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)), s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), b = u8.slice(s, s + z);
      out[name] = () => m ? pipe(b, new DecompressionStream('deflate-raw')) : Promise.resolve(b);
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const serial = iso => Date.parse(iso + 'T00:00:00Z') / 864e5 + 25569;
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', M = `xmlns="${NS}spreadsheetml/2006/main"`, RR = `xmlns:r="${NS}officeDocument/2006/relationships"`;

  // sheets: [{title, head: [..], width: [..], rows: [[cell]]}]; a cell is null, text, number, true/false or {date: 'yyyy-mm-dd'}
  function book(sheets) {
    const files = [], n = sheets.length;
    sheets.forEach((s, k) => {
      const all = [s.head, ...s.rows], ref = `A1:${col(s.head.length - 1)}${Math.max(2, all.length)}`;
      const rows = all.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => {
        const a = `r="${col(j)}${i + 1}"`;
        if (c === null || c === undefined || c === '') return '';
        if (typeof c === 'number') return isFinite(c) ? `<c ${a}><v>${c}</v></c>` : '';
        if (typeof c === 'boolean') return `<c ${a} t="b"><v>${+c}</v></c>`;
        if (c.date) return `<c ${a} s="1"><v>${serial(c.date)}</v></c>`;
        return `<c ${a} t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
      }).join('')}</row>`).join('');
      files.push({ name: `xl/worksheets/sheet${k + 1}.xml`, data: `${X}<worksheet ${M} ${RR}><dimension ref="${ref}"/><sheetViews><sheetView workbookViewId="0"${k ? '' : ' tabSelected="1"'}/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${s.head.map((_, j) => `<col min="${j + 1}" max="${j + 1}" width="${s.width?.[j] || 14}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>` });
      files.push({ name: `xl/worksheets/_rels/sheet${k + 1}.xml.rels`, data: `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/table" Target="../tables/table${k + 1}.xml"/></Relationships>` });
      files.push({ name: `xl/tables/table${k + 1}.xml`, data: `${X}<table ${M} id="${k + 1}" name="Table${k + 1}" displayName="Table${k + 1}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${s.head.length}">${s.head.map((h, j) => `<tableColumn id="${j + 1}" name="${esc(h)}"/>`).join('')}</tableColumns><tableStyleInfo name="TableStyleLight9" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>` });
    });
    const ct = (p, t) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${t}+xml"/>`;
    files.unshift(
      { name: '[Content_Types].xml', data: `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ct('/xl/workbook.xml', 'sheet.main')}${ct('/xl/styles.xml', 'styles')}${sheets.map((_, k) => ct(`/xl/worksheets/sheet${k + 1}.xml`, 'worksheet') + ct(`/xl/tables/table${k + 1}.xml`, 'table')).join('')}</Types>` },
      { name: '_rels/.rels', data: `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', data: `${X}<workbook ${M} ${RR}><sheets>${sheets.map((s, k) => `<sheet name="${esc(s.title)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join('')}</sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `${X}<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_, k) => `<Relationship Id="rId${k + 1}" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: `${X}<styleSheet ${M}><fonts count="1"><font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` });
    return zip(files);
  }

  async function read(u8) { // -> [{title, rows: [[value]]}]
    const f = await unzip(u8), xml = async n => new DOMParser().parseFromString(dec.decode(await f[n]()), 'text/xml'), tag = (n, t) => [...n.getElementsByTagName('*')].filter(e => e.localName === t);
    if (!f['xl/workbook.xml']) throw Error('This is not an Excel file.');
    const ss = f['xl/sharedStrings.xml'] ? tag(await xml('xl/sharedStrings.xml'), 'si').map(s => tag(s, 't').map(t => t.textContent).join('')) : [];
    const rel = Object.fromEntries(tag(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')])), out = [];
    for (const s of tag(await xml('xl/workbook.xml'), 'sheet')) {
      const t = rel[s.getAttribute('r:id')], path = t.startsWith('/') ? t.slice(1) : 'xl/' + t, rows = [];
      for (const r of tag(await xml(path), 'row')) {
        const row = [];
        for (const c of tag(r, 'c')) {
          const a = c.getAttribute('r').replace(/\d/g, ''), j = [...a].reduce((x, y) => x * 26 + y.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), v = tag(c, 'v')[0]?.textContent;
          row[j] = t === 'inlineStr' ? tag(c, 't').map(x => x.textContent).join('') : v === undefined ? null : t === 's' ? ss[+v] : t === 'b' ? v === '1' : t === 'str' || t === 'e' ? v : +v;
        }
        rows.push(row);
      }
      out.push({ title: s.getAttribute('name'), rows });
    }
    return out;
  }
  const isoOf = n => new Date((n - 25569) * 864e5).toISOString().slice(0, 10);
  return { zip, unzip, book, read, isoOf };
})();
if (typeof module !== 'undefined') module.exports = Xlsx;
