// Writes Word (.docx) and Excel (.xlsx) files. Both are zip folders of small XML files.
// No DOM in here: it runs the same in the browser and in Node tests.

// ---- zip (stored, not compressed: the pictures inside already are) ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const enc = new TextEncoder();

/**
 * files: [{ name, data: string | Uint8Array }] → the pieces of a zip file, in order.
 * Hand them to `new Blob(parts)` for a big archive, so it is never copied into one block of memory.
 */
export function zipParts(files) {
  const parts = [], central = [];
  let offset = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
    head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true); head.setUint32(22, data.length, true); head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
    parts.push(new Uint8Array(head.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
    cen.setUint16(12, time, true); cen.setUint16(14, date, true); cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true); cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
  return [...parts, ...central, new Uint8Array(end.buffer)];
}

/** files: [{ name, data: string | Uint8Array }] → Uint8Array */
export function zip(files) {
  const all = zipParts(files);
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

/** Read back a zip written by zip(): Map of name → bytes (views into `bytes`, not copies). Stored entries only. */
export function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = new Map(), dec = new TextDecoder();
  let e = bytes.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const count = v.getUint16(e + 10, true);
  let at = v.getUint32(e + 16, true);
  for (let i = 0; i < count; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('damaged zip file');
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true);
    const extra = v.getUint16(at + 30, true), comment = v.getUint16(at + 32, true), local = v.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    if (method !== 0) throw new Error('this zip file is compressed: only Redline\'s own backups can be read');
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    out.set(name, bytes.subarray(start, start + size));
    at += 46 + nameLen + extra + comment;
  }
  return out;
}

const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// ---- Word -------------------------------------------------------------------
/**
 * blocks: a list of
 *   { h: 'Title', level: 0 | 1 | 2 }          heading (0 = document title)
 *   { p: 'text', bold, muted, red, size }     paragraph ('\n' makes line breaks)
 *   { img: { bytes, mime, w, h }, width }     picture; width in centimetres (height follows)
 *   { table: [[cell, …], …], header: true, widths: [cm, …], whole }     whole: no row goes over the end of a page, and the header is on each
 *       cell: a text, { p, bold, muted, red, size }, { img, width }, { imgs, width } side by side, or a list of these, one under the other
 *   { pageBreak: true }
 */
export function docx(blocks, { title = 'Document', author = 'Redline' } = {}) {
  const media = [];
  const run = (text, { bold, muted, red, size } = {}) => {
    const pr = `${bold ? '<w:b/>' : ''}${muted || red ? `<w:color w:val="${red ? 'B3261E' : '667085'}"/>` : ''}${size ? `<w:sz w:val="${size * 2}"/>` : ''}`;
    return String(text ?? '').split('\n').map((t, i) => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(t)}</w:t></w:r>`).join('');
  };
  const para = (inner, style, extra = '') => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>` : ''}${inner}</w:p>`;
  const picture = (img, cm) => {
    const id = media.length + 1, ext = img.mime === 'image/png' ? 'png' : 'jpeg';
    media.push({ name: `word/media/image${id}.${ext}`, data: img.bytes, id, ext });
    const cx = Math.round(cm * 360000), cy = Math.round((cx * img.h) / img.w);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/>`
      + `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">`
      + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="image${id}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr>`
      + `<pic:blipFill><a:blip r:embed="rImg${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>`
      + `</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const cellBody = c => {
    if (Array.isArray(c)) return c.filter(v => v != null).map(cellBody).join('') || para('');          // a cell without a paragraph is a damaged file to Word
    if (c && typeof c === 'object' && c.imgs) return para(c.imgs.map(im => picture(im, c.width || 3)).join(run(' ')));
    if (c && typeof c === 'object' && c.img) return para(picture(c.img, c.width || 6));
    if (c && typeof c === 'object') return para(run(c.p, c));
    return para(run(c));
  };
  const table = b => {
    const cols = Math.max(...b.table.map(r => r.length));
    const widths = b.widths || Array(cols).fill(16.5 / cols);
    const grid = widths.map(w => `<w:gridCol w:w="${Math.round(w * 567)}"/>`).join('');
    const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="C8CDD5"/>`).join('');
    const rows = b.table.map((r, ri) => `<w:tr>${b.whole ? `<w:trPr><w:cantSplit/>${b.header && ri === 0 ? '<w:tblHeader/>' : ''}</w:trPr>` : ''}${r.map((c, ci) => {
      const head = b.header && ri === 0;
      return `<w:tc><w:tcPr><w:tcW w:w="${Math.round((widths[ci] || widths[0]) * 567)}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF1F5"/>' : ''}</w:tcPr>${head ? para(run(c, { bold: true })) : cellBody(c)}</w:tc>`;
    }).join('')}</w:tr>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${border}</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>${para('')}`;
  };

  let body = '';
  for (const b of blocks) {
    if (b.h != null) body += para(run(b.h), b.level === 0 ? 'Title' : `Heading${b.level || 1}`);
    else if (b.img) body += para(picture(b.img, b.width || 12));
    else if (b.table) body += b.table.length ? table(b) : '';
    else if (b.pageBreak) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    else body += para(run(b.p, b));
  }

  const document = `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const style = (id, name, size, opts = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${opts ? 320 : 0}" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  const styles = `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="en-AU"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>`
    + style('Title', 'Title', 44) + style('Heading1', 'heading 1', 30, 'gap') + style('Heading2', 'heading 2', 24, 'gap') + `</w:styles>`;
  const rels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media.map(m => `<Relationship Id="rImg${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${m.id}.${m.ext}"/>`).join('')}</Relationships>`;
  const types = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const root = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const core = `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>${x(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`;
  return zip([
    { name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: root }, { name: 'docProps/core.xml', data: core },
    { name: 'word/document.xml', data: document }, { name: 'word/styles.xml', data: styles }, { name: 'word/_rels/document.xml.rels', data: rels },
    ...media.map(m => ({ name: m.name, data: m.data })),
  ]);
}
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// ---- Excel ------------------------------------------------------------------
// What a cell can look like: its number in styles.xml, and the one for words that Excel would take for a formula. The first two are all that a list had
// before 0.8, and the others are only in a file that needs one of them.
const LOOKS = { '': [0, 2], header: [1, 3], wrap: [4, 5], flag: [6, 7], bold: [8, 9], title: [10, 11], day: [12, 12], head: [13, 13] };
const xf = (font, fill, align = '', num = 0) => ['', ' quotePrefix="1"'].map(q => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0"${num ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${fill ? ' applyFill="1"' : ''}${align ? ' applyAlignment="1"' : ''}${q}${align ? `><alignment ${align}/></xf>` : '/>'}`);
const MORE_LOOKS = [xf(0, 0, 'vertical="top" wrapText="1"'), xf(0, 3, 'vertical="top" wrapText="1"'), xf(1, 0, 'vertical="top"'), xf(2, 0), xf(0, 0, 'horizontal="left" vertical="top"', 14)[0], xf(1, 2, 'horizontal="left"', 14)[0]].flat();
/** What a cell can hold: Excel does not open a file with more than 32,767 characters in one. */
const CELL = 32767, held = s => (s.length > CELL ? `${s.slice(0, CELL - 1).replace(/[\ud800-\udbff]$/, '')}…` : s);
/** The number Excel has for a day, '2026-12-31'; NaN if it is none. */
const serial = day => (/^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T00:00:00Z`) / 864e5 + 25569 : NaN);

/**
 * sheets: [{ name, rows: [[cell, …], …], widths: [chars, …], wrap, filter, print, plain }]; the first row of each sheet is its header. Numbers stay numbers.
 *   wrap      long texts go on in the next line of their cell
 *   filter    the arrows on the header, to sort and filter by
 *   print     landscape A4, all columns on one page, the header on each
 *   plain     there is no header
 * It opens at the first sheet that has more than its header.
 *   cell: a text, a number, { t: either, s: 'flag' | 'bold' | 'title' }, or a real date { day: '2026-12-31' }, in a header { day, s: 'head' }
 */
export function xlsx(sheets) {
  const col = i => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  const filtered = sh => sh.filter && !sh.plain && sh.rows.length > 1, more = sheets.some(sh => sh.wrap || sh.rows.some(r => r.some(c => c && typeof c === 'object')));
  const front = Math.max(0, sheets.findIndex(sh => sh.plain || sh.rows.length > 1));
  const sheetXml = (sh, i) => {
    const cols = sh.widths ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
      const ref = `${col(ci)}${ri + 1}`, as = (look, q = 0) => { const n = LOOKS[look][q]; return n ? ` s="${n}"` : ''; };
      let look = ri === 0 && !sh.plain ? 'header' : sh.wrap ? 'wrap' : '', own = false;
      if (c && typeof c === 'object') {
        if ('day' in c) { const n = serial(c.day); if (n >= 0) return `<c r="${ref}"${as(c.s === 'head' ? 'head' : 'day')}><v>${n}</v></c>`; c = c.day; }          // what is no day is there in its words
        else { own = c.s in LOOKS; if (own) look = c.s; c = c.t; }
      }
      if (c == null || c === '') return own ? `<c r="${ref}"${as(look)}/>` : '';
      if (typeof c === 'number' && Number.isFinite(c)) return `<c r="${ref}"${as(look)}><v>${c}</v></c>`;
      // Words are never a formula here. Those that look like one are marked as words too, or Excel would make one of them when the cell is edited.
      return `<c r="${ref}"${as(look, /^[=+\-@\t\r]/.test(String(c)) ? 1 : 0)} t="inlineStr"><is><t xml:space="preserve">${x(held(String(c)))}</t></is></c>`;
    }).join('')}</row>`).join('');
    return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sh.print ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}<sheetViews><sheetView${front && i === front ? ' tabSelected="1"' : ''} workbookViewId="0">${sh.plain ? '' : '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'}</sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData>`
      + `${filtered(sh) ? `<autoFilter ref="A1:${col(sh.rows[0].length - 1)}${sh.rows.length}"/>` : ''}${sh.print ? '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;F&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter>' : ''}</worksheet>`;
  };
  const safe = n => String(n).replace(/[\\/?*[\]:\u0000-\u001f]/g, ' ').slice(0, 31).replace(/^'+|'+$/g, '') || 'Sheet';          // with a ' at either end Excel calls the file damaged
  const at = sh => `'${x(safe(sh.name).replace(/'/g, "''"))}'`;
  const names = sheets.map((sh, i) => (filtered(sh) ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${at(sh)}!$A$1:$${col(sh.rows[0].length - 1)}$${sh.rows.length}</definedName>` : '') + (sh.print && !sh.plain ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${at(sh)}!$1:$1</definedName>` : '')).join('');
  const workbook = `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${front ? `<bookViews><workbookView activeTab="${front}"/></bookViews>` : ''}<sheets>${sheets.map((s, i) => `<sheet name="${x(safe(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}</workbook>`;
  const wbRels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const styles = `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${more ? 3 : 2}"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>${more ? '<font><b/><sz val="14"/><name val="Calibri"/></font>' : ''}</fonts><fills count="${more ? 4 : 3}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF1F5"/><bgColor indexed="64"/></patternFill></fill>${more ? '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF0CC"/><bgColor indexed="64"/></patternFill></fill>' : ''}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${more ? 4 + MORE_LOOKS.length : 4}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" quotePrefix="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" quotePrefix="1"/>${more ? MORE_LOOKS.join('') : ''}</cellXfs></styleSheet>`;
  const types = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  const root = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  return zip([
    { name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: root },
    { name: 'xl/workbook.xml', data: workbook }, { name: 'xl/_rels/workbook.xml.rels', data: wbRels }, { name: 'xl/styles.xml', data: styles },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s, i) })),
  ]);
}
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
