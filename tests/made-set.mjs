// Makes up drawing sets with title blocks of many kinds, for the tests of the set check. Everything in them is invented.
//   strip   along the right edge, the revision table growing upwards with its headings below it
//   foot    along the bottom, lettering as AutoCAD's SHX notes, the table growing downwards
//   turned  the strip read from the right hand side: all text turned by 90 degrees
//   under   along the bottom, each caption UNDER its value, no revision table: the date stands in the block
//   bare    along the bottom, not one caption: what is what shows only in the place and size on all the sheets
//   edge    along the right edge, MARK, DATE and DESCRIPTION above the block and no revision in the block itself
//   lines   along the right edge, drawn as lines: there is no text in it
// More of a sheet: `date` in the block, `count` "SHT 2 OF 7" beside the number, `noRev` the block has no place for a revision, `noNumber` none for a number,
// `coded` written with a font that says of a few letters only which they are, as some CAD programs leave it. On paper nothing can be seen of that.
const A1 = [2384, 1684], A3 = [1191, 842];

/** With `marks` the PDF has a bookmark for each sheet: "E101 - LEVEL 1 LIGHTING". sheets: [{ number, title, rev, table: [[rev, date, text], ...], scale, status, project, job, size, look, list: [[number, title, rev], ...], fold: lines in a column of the list, heads: 1 where the first of them has no revisions, view: ratio }] */
export async function makeSet(L, sheets, { marks = false } = {}) {
  const pdf = await L.PDFDocument.create(), font = await pdf.embedFont(L.StandardFonts.Helvetica), bold = await pdf.embedFont(L.StandardFonts.HelveticaBold);
  const grey = L.rgb(0.45, 0.45, 0.45), N = s => L.PDFName.of(s), ctx = pdf.context;
  const inCode = sheets.some(s => s.coded) && codedFont(L, ctx);
  for (const s of sheets) {
    const [W, H] = s.size || A1, k = W / A1[0], page = pdf.addPage([W, H]), notes = [];
    // Written in a frame of its own, u to the right and v down as it is read, whatever way the block is turned.
    const turned = s.look === 'turned', at = (u, v) => (turned ? [v, u] : [u, H - v]);
    if (s.coded) page.node.setFontDictionary(N('Coded'), inCode);
    const text = (t, u, v, size = 16, f = font) => { const [x, y] = at(u, v); if (s.coded) return page.pushOperators(L.beginText(), L.setFontAndSize(N('Coded'), size * k), L.moveText(x, y), L.showText(L.PDFHexString.of([...String(t).toUpperCase()].map(c => (c.charCodeAt(0) - 29).toString(16).padStart(4, '0')).join(''))), L.endText()); page.drawText(String(t), { x, y, size: size * k, font: f, ...(turned ? { rotate: L.degrees(90) } : {}) }); };
    const shx = (t, u, v, size = 16) => { const w = String(t).length * size * k * 0.62, y = H - v; notes.push(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Square', Rect: [u, y, u + w, y + size * k], T: L.PDFString.of('AutoCAD SHX Text'), Contents: L.PDFString.of(String(t)), F: 4, C: [], Border: [0, 0, 0] }))); page.drawText(String(t), { x: u, y, size: size * k, font, color: grey, opacity: 0.001 }); };
    const line = (u0, v0, u1, v1, w = 1.5) => { const [a, b] = at(u0, v0), [c, d] = at(u1, v1); page.drawLine({ start: { x: a, y: b }, end: { x: c, y: d }, thickness: w * k }); };
    const box = (u, v, w, h) => { line(u, v, u + w, v); line(u, v + h, u + w, v + h); line(u, v, u, v + h); line(u + w, v, u + w, v + h); };
    const UW = turned ? H : W, VH = turned ? W : H, m = 40 * k;
    box(m, m, UW - 2 * m, VH - 2 * m);
    // A long list goes on in the next column after `fold` lines, each column with its own heads.
    if (s.list && s.fold) s.list.forEach((r, i) => { const u = i => (160 + [0, 100, 510][i] + Math.floor(n / s.fold) * 570) * k, n = i, v = (170 + 25 * (i % s.fold)) * k; if (!i) text('DRAWING LIST', 160 * k, 100 * k, 26, bold); if (!(i % s.fold)) ['DRAWING No.', 'DRAWING TITLE', 'REV'].forEach((t, j) => (j < 2 || i || !s.heads) && text(t, u(j), 140 * k, 12, bold)); r.forEach((t, j) => (j < 2 || n >= s.fold || !s.heads) && text(t, u(j), v, 14)); });
    else if (s.list) s.list.reduce((v, r, i) => { if (!i) { text('DRAWING LIST', 200 * k, v - 50 * k, 26, bold); ['DRAWING No.', 'DRAWING TITLE', 'REV'].forEach((t, j) => text(t, (200 + [0, 260, 1000][j]) * k, v, 15, bold)); v += 40 * k; } r.forEach((t, j) => text(t, (200 + [0, 260, 1000][j]) * k, v, 18)); return v + 36 * k; }, 300 * k);
    else {                                                             // something of a plan
      const u0 = 220 * k, v0 = 240 * k;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { box(u0 + c * 300 * k, v0 + r * 260 * k, 300 * k, 260 * k); text(['OFFICE', 'STORE', 'LOBBY', 'PLANT'][(r + c) % 4], u0 + (c * 300 + 90) * k, v0 + (r * 260 + 60) * k, 14); }
      text(`${s.title}`, u0, v0 + 860 * k, 22, bold); text(`SCALE ${s.label || s.scale || '1:100'}`, u0, v0 + 890 * k, 14);
    }
    const table = s.table || [];
    if (s.look === 'foot') {
      const v = VH - 210 * k, put = shx;
      line(m, v, UW - m, v, 2);
      [['REV', 60], ['DATE', 130], ['DESCRIPTION', 270], ['BY', 610]].forEach(([t, u]) => put(t, u * k, v + 26 * k, 12));
      table.forEach((r, i) => [[r[0], 60], [r[1], 130], [r[2], 270], ['AB', 610]].forEach(([t, u]) => put(t, u * k, v + (52 + 24 * i) * k, 13)));
      [['PROJECT', s.project, 700], ['DRAWING TITLE', s.title, 1160], ['SCALE', s.scale, 1690], ['STATUS', s.status, 1840]].forEach(([c, t, u]) => { line((u - 14) * k, v, (u - 14) * k, VH - m); put(c, u * k, v + 26 * k, 11); if (t) put(t, u * k, v + 66 * k, 17); });
      [['PROJECT No.', s.job, 1690, 110], ['DRAWING No.', s.number, 1840, 110], ['REV', s.rev, 2240, 110]].forEach(([c, t, u, d]) => { put(c, u * k, v + d * k, 11); if (t) put(t, u * k, v + (d + 38) * k, 24); });
    } else if (s.look === 'under') {
      const v = VH - 120 * k;
      line(m, v, UW - m, v, 2);
      [['PROJECT', s.project, 60, 16], ['DRAWING TITLE', s.title, 620, 16], ['STATUS', s.status, 1120, 14], ['DATE', s.date, 1420, 15], ['SCALE', s.scale, 1580, 15], ['PROJECT No.', s.job, 1760, 15], ['DRAWING No.', s.number, 1920, 26], ['REV', s.rev, 2240, 26]].forEach(([c, t, u, size]) => { line((u - 14) * k, v, (u - 14) * k, VH - m); if (t) text(t, u * k, v + 42 * k, size, bold); text(c, u * k, v + 66 * k, 9); });
    } else if (s.look === 'bare') {
      const v = VH - 80 * k;
      text('SAMPLE ENGINEERS', 60 * k, v, 20, bold); text(s.project, 420 * k, v, 15); text(s.title, 960 * k, v, 17, bold); text(s.scale, 1500 * k, v, 15); if (s.date) text(s.date, 1720 * k, v, 15); text(s.number, 2060 * k, v, 30, bold); if (s.rev) text(s.rev, 2270 * k, v, 30, bold);
    } else if (s.look === 'edge') {
      const u = UW - 300 * k;
      line(u - 14 * k, m, u - 14 * k, VH - m, 2);
      text('SAMPLE ENGINEERS', u, 80 * k, 20, bold);
      ['MARK', 'DATE', 'DESCRIPTION'].forEach((t, i) => text(t, u + [0, 52, 128][i] * k, 700 * k, 9));
      table.forEach((r, i) => [r[0], r[1], r[2]].forEach((t, j) => text(t, u + [0, 52, 128][j] * k, (722 + 20 * i) * k, 11)));
      [['PROJECT NUMBER', s.job], ['DRAWN BY', 'AB'], ['CHECKED BY', 'CD']].forEach(([c, t], i) => { text(c, u, (1000 + 18 * i) * k, 8); text(t, u + 120 * k, (1000 + 18 * i) * k, 10); });
      text(s.project, u, 1120 * k, 13, bold); text(s.title, u, 1400 * k, 13, bold); text(`SCALE:  ${s.scale}`, u, 1460 * k, 9); text(s.number, u, 1600 * k, 46, bold);
    } else if (s.look === 'lines') {
      const u = UW - 430 * k;
      for (let i = 0; i < 60; i++) line(u + 14 * (i % 12) * k, VH - (600 - 60 * Math.floor(i / 12)) * k, u + (14 * (i % 12) + 8) * k, VH - (586 - 60 * Math.floor(i / 12)) * k);
    } else {
      const u = UW - 430 * k, n = 13, foot = VH - 640 * k;
      line(u - 16 * k, m, u - 16 * k, VH - m, 2);
      [['REV', 0], ['DESCRIPTION', 60], ['DATE', 270]].forEach(([t, d]) => text(t, u + d * k, foot, 12, bold));
      table.forEach((r, i) => [[r[0], 0], [r[2], 60], [r[1], 270]].forEach(([t, d]) => { if (t) text(t, u + d * k, foot - (28 + 26 * i) * k, n); }));
      const cell = (c, t, d, v, size) => { text(c, u + d * k, foot + v * k, 11, bold); if (t) text(t, u + d * k, foot + (v + size + 12) * k, size); };
      cell('PROJECT', s.project, 0, 60, 18); if (s.count) text(s.title, u, foot + 180 * k, 18); else cell('DRAWING TITLE', s.title, 0, 150, 18); cell('STATUS', s.status, 0, 240, 20);
      cell('SCALE', s.scale, 0, 330, 16); cell('PROJECT No.', s.job, 210, 330, 16);
      if (!s.noNumber) cell('DRAWING No.', s.number, 0, 420, 40);
      if (!s.noRev) cell('REV', s.rev, 290, 420, 40);
      if (s.count) text(s.count, u, foot + 520 * k, 14);
      for (const d of [40, 130, 220, 310, 400, 500]) line(u - 16 * k, foot + d * k, UW - m, foot + d * k);
    }
    if (notes.length) page.node.set(N('Annots'), ctx.obj(notes));
    if (s.view) page.node.set(N('VP'), ctx.obj([{ Type: 'Viewport', BBox: [100, 100, W * 0.7, H * 0.9], Measure: { Type: 'Measure', Subtype: 'RL', R: L.PDFString.of(`1:${s.view}`), X: [{ Type: 'NumberFormat', U: L.PDFString.of('mm'), C: (s.view * 25.4) / 72 }], D: [{ Type: 'NumberFormat', U: L.PDFString.of('mm'), C: 1 }], A: [{ Type: 'NumberFormat', U: L.PDFString.of('sq mm'), C: 1 }] } }]));
  }
  if (marks) {
    const root = ctx.nextRef(), refs = sheets.map(() => ctx.nextRef()), pages = pdf.getPages();
    refs.forEach((ref, i) => ctx.assign(ref, ctx.obj({ Title: L.PDFString.of(`${sheets[i].number} - ${sheets[i].title}`), Parent: root, Dest: [pages[i].ref, N('Fit')], ...(i ? { Prev: refs[i - 1] } : {}), ...(refs[i + 1] ? { Next: refs[i + 1] } : {}) })));
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
    pdf.catalog.set(N('Outlines'), root);
  }
  return pdf.save();
}

/** A font that gives each letter by its place in it, 29 less than its own number, with the names of A, B, E and L and no others: "E101" is read as "E", 20, 19, 20. */
function codedFont(L, ctx) {
  const cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange 4 beginbfchar <0024> <0041> <0025> <0042> <0028> <0045> <002F> <004C> endbfchar endcmap end end';
  const descriptor = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'SampleLetters', Flags: 4, FontBBox: [-200, -300, 1200, 1000], ItalicAngle: 0, Ascent: 905, Descent: -212, CapHeight: 716, StemV: 80 }));
  const inside = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'SampleLetters', CIDSystemInfo: { Registry: L.PDFString.of('Adobe'), Ordering: L.PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: descriptor, DW: 620, CIDToGIDMap: 'Identity' }));
  return ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'SampleLetters', Encoding: 'Identity-H', DescendantFonts: [inside], ToUnicode: ctx.register(ctx.stream(cmap)) }));
}

const PROJECT = '12-14 SAMPLE STREET, NEWTOWN', JOB = '24117', DATES = { A: '14.08.2026', B: '26.09.2026', C: '09.10.2026' }, SAID = { A: 'PRELIMINARY', B: 'FOR TENDER', C: 'FOR CONSTRUCTION' };
export const tableTo = rev => ['A', 'B', 'C'].slice(0, 'ABC'.indexOf(rev) + 1).map(r => [r, DATES[r], SAID[r]]);
export const sheet = (number, title, more = {}) => ({ number, title, rev: 'C', date: DATES.C, table: tableTo('C'), scale: '1:100 @ A1', status: 'FOR CONSTRUCTION', project: PROJECT, job: JOB, ...more });
const PLAN = [['E101', 'BASEMENT 1 LIGHTING LAYOUT'], ['E102', 'GROUND FLOOR LIGHTING LAYOUT'], ['E103', 'LEVEL 1 LIGHTING LAYOUT'], ['E104', 'LEVEL 2 LIGHTING LAYOUT'], ['E201', 'BASEMENT 1 POWER LAYOUT'], ['E202', 'GROUND FLOOR POWER LAYOUT'], ['E203', 'LEVEL 1 POWER LAYOUT'], ['E204', 'LEVEL 2 POWER LAYOUT'], ['E301', 'SINGLE LINE DIAGRAM']];
/** A set in order: a cover with the list of the drawings, and nine sheets. */
export const goodSet = (look = 'strip') => [
  sheet('E001', 'COVER SHEET AND DRAWING LIST', { look, scale: 'NTS', list: [['E001', 'COVER SHEET AND DRAWING LIST', 'C'], ...PLAN.map(p => [...p, 'C'])] }),
  ...PLAN.map(([n, t]) => sheet(n, t, { look, ...(n === 'E301' ? { scale: 'NTS' } : {}) }))];
/** The same with a mistake of every kind in it. */
export function badSet(look = 'strip') {
  const s = goodSet(look), by = n => s.find(x => x.number === n);
  s.splice(s.indexOf(by('E103')), 1);                                 // left out, and the list has it
  Object.assign(by('E104'), { rev: 'B' });                            // the block not brought up to the table
  Object.assign(by('E202'), { rev: 'B', table: tableTo('B'), status: 'PRELIMINARY' });    // the old sheet left in
  by('E204').number = 'E203';                                         // copied, the number not changed
  by('E201').project = '16-18 SAMPLE STREET, NEWTOWN';                // from the job next door
  Object.assign(by('E102'), { view: 50, label: '1:50 @ A1' });         // the plan was drawn at 1:50, the title block still says 1:100
  return s;
}
/** One PDF for each sheet: [{ name, sheets }], with a file name that says something else, and the old set once more in one PDF. */
export function badFiles() {
  const s = goodSet(), files = s.map(x => ({ name: `${x.number}[${x.rev}] - ${x.title}.pdf`, sheets: [x] })), of = n => files.find(f => f.sheets[0].number === n);
  of('E102').name = 'E105[C] - GROUND FLOOR LIGHTING LAYOUT.pdf';
  of('E203').name = 'E203[B] - LEVEL 1 POWER LAYOUT.pdf';
  files.push({ name: 'Combined set.pdf', sheets: goodSet().map(x => (x.number === 'E301' ? { ...x, rev: 'B', table: tableTo('B') } : x)) });
  return files;
}

// ---- what a check has to know that it does not know, and what is no mistake -------------------------------------------------------
/** Seven sheets whose block has no revision at all, and no date: nothing can be said about either. */
/** Twelve floors and three below them in ten trades: a set of 150 with a list in three columns, as it lies on the desk before it is issued. */
const FLOORS = ['BASEMENT 2', 'BASEMENT 1', 'GROUND FLOOR', ...Array.from({ length: 12 }, (_, i) => `LEVEL ${i + 1}`)];
const TRADES = ['LIGHTING', 'POWER', 'COMMUNICATIONS', 'DRY FIRE', 'CABLE TRAY', 'SECURITY', 'EMERGENCY LIGHTING', 'EARTHING', 'REFLECTED CEILING', 'LIGHTING CONTROL'];
export function largeSet() {
  const plans = TRADES.flatMap((t, a) => FLOORS.map((l, b) => sheet(`E${(a + 1) * 100 + b + 1}`, `${l} ${t} LAYOUT`))).slice(0, 149);
  return [sheet('E001', 'COVER SHEET AND DRAWING LIST', { scale: 'NTS', fold: 50, list: [['E001', 'COVER SHEET AND DRAWING LIST', 'C'], ...plans.map(s => [s.number, s.title, 'C'])] }), ...plans];
}
export const noRevisions = () => goodSet().slice(1, 8).map(s => ({ ...s, rev: null, date: null, table: [], noRev: true }));
/** The set in order without its cover: nobody can say whether a sheet is missing at the end. */
export const noList = (look = 'strip') => goodSet(look).slice(1);
/** The last row of the table waits for its date, written in four ways. The block is right. */
export function waiting() {
  const s = goodSet(), by = n => s.find(x => x.number === n);
  for (const [n, day] of Object.entries({ E101: 'XX.XX.XXXX', E102: 'XX/XX/26', E103: '00/00/0000', E104: 'TBC' })) by(n).table = [...tableTo('B'), ['C', day, 'FOR CONSTRUCTION']];
  return s;
}
/** The row of the revision that is shown has no date; the one before has. */
export const undated = () => goodSet().map(s => (s.number === 'E202' ? { ...s, rev: 'B', table: [['A', DATES.A, SAID.A], ['B', '', SAID.B], ['C', DATES.C, SAID.C]] } : s));
const OTHER = { project: '3 MILL LANE, OLDTOWN', job: '25003' };
/** A folder with two projects in it, one PDF for each sheet: seven of ours, four of the job next door with some of the same numbers. */
export const mixedFiles = () => [
  ...['E101', 'E102', 'E103', 'E104', 'E201', 'E202', 'E203'].map(n => sheet(n, PLAN.find(p => p[0] === n)[1])),
  ...[['E103', 'WORKSHOP LIGHTING'], ['E104', 'OFFICE LIGHTING'], ['E105', 'YARD LIGHTING'], ['E205', 'WORKSHOP POWER']].map(([n, t]) => sheet(n, t, OTHER)),
].map(s => ({ name: `${s.number}[C] - ${s.title}.pdf`, sheets: [s] }));
/** One sheet lies in two files; nothing about it differs. */
export const twinFiles = () => [...noList().map(s => ({ name: `${s.number}[C].pdf`, sheets: [s] })), { name: 'Level 1 power.pdf', sheets: [noList().find(s => s.number === 'E203')] }];
/** Titles in a block that has no caption for them, and "SHT 2 OF 7" beside the number. */
export const counted = () => noList().slice(0, 7).map((s, i) => ({ ...s, count: `SHT ${i + 1} OF 7` }));
/** E202 was copied from E201 and kept its title. A201 to A204 are elevations, all of them. */
export const sameTitles = () => [...noList().map(s => (s.number === 'E202' ? { ...s, title: 'BASEMENT 1 POWER LAYOUT' } : s)), ...['A201', 'A202', 'A203', 'A204'].map(n => sheet(n, 'ELEVATIONS', { scale: 'NTS' }))];
/** No number in the block: to be made with bookmarks, which have it. */
export const noNumbers = (look = 'strip') => noList(look).map(s => ({ ...s, noNumber: true }));
/** Drawn as lines: there is nothing to read. */
export const drawnAsLines = () => noList().slice(0, 7).map((s, i) => ({ ...s, look: 'lines', title: '', project: '', number: '', label: ' ' }));
export { A1, A3 };
