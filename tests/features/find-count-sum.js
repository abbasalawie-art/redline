// Count a symbol, three kinds on five sheets, in a hurry: does every number that leaves Redline agree with the ticks on the drawing, and
// say what nobody has looked at? The sheets are made here, and `plan` says how many there are of each.
//   node tests/drive.mjs tests/features/find-count-sum.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const { unzip } = await import('/js/office.js'), L = app.PDFLib, $ = id => document.getElementById(id), { pc, phone } = app.look, tag = `count-sum-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const t0 = performance.now(), part = async (what, fn) => { log(`--- ${what} (${Math.round((performance.now() - t0) / 1000)} s)`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } };
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? what : `${what}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`.slice(0, 900));

// ---- the sheets ------------------------------------------------------------------------------------
const W = 1191, H = 842, INK = '0.11 0.44 0.72 RG 0.7 w', f3 = v => String(Math.round(v * 100) / 100);
const line = pts => `${INK} ${pts.map(([x, y], i) => `${f3(x)} ${f3(H - y)} ${i ? 'l' : 'm'}`).join(' ')} S\n`, box = (x, y, a, b) => line([[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b], [x - a, y - b]]), word = (x, y, s, size = 6.5) => `BT /F1 ${size} Tf 0 g 1 0 0 1 ${f3(x)} ${f3(H - y)} Tm (${s}) Tj ET\n`;
const ring = (x, y, r = 3.6, k = 0.5523 * r) => `${INK} ${f3(x + r)} ${f3(H - y)} m ${[[r, k, k, r, 0, r], [-k, r, -r, k, -r, 0], [-r, -k, -k, -r, 0, -r], [k, -r, r, -k, r, 0]].map(c => `${c.map((v, i) => f3(i % 2 ? H - y + v : x + v)).join(' ')} c`).join(' ')} h S\n`;
const batten = (x, y) => box(x, y, 9, 2.2) + line([[x - 9, y], [x + 9, y]]), sign = (x, y) => box(x, y, 3, 3) + line([[x - 3, y - 3], [x + 3, y + 3]]);
const kinds = { D1: (x, y) => ring(x, y) + word(x + 5, y + 9, 'D1'), S1: (x, y) => batten(x, y) + word(x + 11, y + 2, 'S1'), EM1: (x, y) => sign(x, y) + word(x + 5, y + 9, 'EM1'), 'no code': (x, y) => ring(x, y), batten, sign };
/** { sheet: { kind: how many } } → the drawing, and where each of them stands: at[sheet][kind] = [[x, y], …]. */
async function drawing(plan) {
  const doc = await L.PDFDocument.create({ updateMetadata: false }), font = await doc.embedFont(L.StandardFonts.Helvetica), at = {}; let seed = 7;
  for (const [no, n] of Object.entries(plan)) {
    const page = doc.addPage([W, H]), list = Object.entries(n).flatMap(([k, m]) => Array(m).fill(k)); let s = '1 J 1 j\n'; at[no] = {};
    for (let i = list.length - 1; i > 0; i--) { seed = seed * 16807 % 2147483647; const j = seed % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
    list.forEach((k, i) => { const x = 90 + (i % 9) * 95, y = 90 + Math.floor(i / 9) * 80; s += kinds[k](x, y); (at[no][k] ||= []).push([x, y]); });
    s += word(1010, 770, `LIGHTING LAYOUT LEVEL ${no.at(-1)}`, 9) + word(1010, 800, 'DRAWING No', 5) + word(1010, 812, no, 12) + word(1090, 800, 'REVISION', 5) + word(1090, 812, 'A', 12);
    page.node.set(L.PDFName.of('Resources'), doc.context.obj({ Font: { F1: font.ref } })); page.node.set(L.PDFName.of('Contents'), doc.context.register(doc.context.flateStream(s)));
  }
  await app.openBytes('Tower lighting.pdf', new Uint8Array(await doc.save())); await ready(); app.ui.closeSheet({ soft: true }); $('toast').hidden = true;
  return at;
}

// ---- the panel, and what leaves Redline ------------------------------------------------------------
const panel = () => document.querySelector('.alike'), run = () => app.alike.run, key = k => panel().querySelector(`[data-k="${k}"]`), counts = () => app.markups.filter(m => m.type === 'count').sort((a, b) => a.page - b.page), toast = () => ($('toast').hidden ? '' : $('toast').textContent);
const press = async k => { const at = () => (typeof k === 'string' ? key(k) : k); let b = at(); if (!b) throw new Error(`no button "${k}"`); b.scrollIntoView({ block: 'center' }); await T.wait(20); b = at() || b; if (pc) await hand.click(b); else await hand.tap(b); if (k === 'make') await until(() => !run() || !run().making || app.ui.boxOpen()); await T.wait(60); };          // the next kind is begun when this one is on the drawing; and the button is looked for again after the wait, as the names of the sheets, read a second after opening, draw the panel anew
const go = async i => { if (app.doc.pageIndex !== i) { await app.goPage(i); await ready(); } }, inLine = (words, label) => { const li = [...panel().querySelectorAll('li')].find(l => l.textContent.includes(words)); return li && [...li.querySelectorAll('button')].find(b => b.textContent === label); };
async function pick(page, [x, y], [dx, dy]) { await go(page); app.alike.start(); const z = 1.6; app.viewer.setView({ scale: z, tx: 180 - x * z, ty: 180 - y * z }); await T.wait(60); $('toast').hidden = true; T[pc ? 'tap' : 'touch'](x + dx, y + dy); await until(() => app.alike.showing || toast()); await T.wait(80); }
const everySheet = async () => { await press('all'); await until(() => run().all && !run().busy, 20000); await T.wait(60); }, named = async v => { const e = panel().querySelector('.al-name input'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(40); };
let file = null; const deliver = app.ui.deliver; app.ui.deliver = async (bytes, name, mime, note) => { file = { bytes: bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes), name, note }; };
const dec = b => new TextDecoder().decode(b), sent = async kind => { file = null; app.report.build(kind); await until(() => file, 20000); app.ui.closeSheet({ soft: true }); return file.bytes; };
/** The Excel file: { sheet: [[cell, …], …] }. */
async function excel() {
  const all = unzip(await sent('xlsx')), names = [...dec(all.get('xl/workbook.xml')).matchAll(/<sheet name="([^"]+)"/g)].map(x => x[1]);
  return Object.fromEntries(names.map((n, i) => [n, [...dec(all.get(`xl/worksheets/sheet${i + 1}.xml`)).matchAll(/<row [^>]*>([^]*?)<\/row>/g)].map(r => { const out = []; for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"[^>]*>(?:<v>([^<]*)<\/v>|<is><t[^>]*>([^<]*)<\/t><\/is>)<\/c>/g)) out[c[1].charCodeAt(0) - 65] = c[2] !== undefined ? Number(c[2]) : c[3]; return Array.from(out, v => v ?? ''); })]));
}
async function report(kind) {
  const b = await sent(kind); if (kind === 'docx') return dec(unzip(b).get('word/document.xml')).replace(/<\/w:(tc|p)>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  const d = await app.loadPdfjs(b); let t = ''; for (let i = 1; i <= d.numPages; i++) t += ` ${(await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' ')}`; app.closePdf(d); return t.replace(/\s+/g, ' ');
}
/** A legend of one sheet or of the whole drawing: ["D1 14", …] and what stands small under it. It is taken away again. */
async function legend(scope, page = 0) {
  await go(page); const had = new Set(app.markups), steps = app.undoStack.length; app.legend.add(); await T.wait(100); const l = app.markups.find(m => m.type === 'legend' && !had.has(m)); l.scope = scope; app.changed(); app.legend.sync(); await T.wait(30);
  const out = { rows: l.rows.map(r => `${r.label} ${r.n}`), foot: l.foot || [] }; app.select(null); app.ui.closeSheet({ soft: true }); app.markups = app.markups.filter(m => m !== l); app.undoStack.length = steps; app.changed(); await T.wait(30); return out;
}
const ticks = (name, page) => counts().filter(m => m.label === name && (page === undefined || m.page === page)).reduce((n, m) => n + m.pts.length, 0);

const plan = { E101: { D1: 14, S1: 6, EM1: 4, 'no code': 2 }, E102: { D1: 9, EM1: 5 }, E103: { S1: 7, EM1: 3, 'no code': 3 }, E104: { D1: 11, S1: 4, 'no code': 1 }, E105: { D1: 5, S1: 3, EM1: 2 } }, sheets = Object.keys(plan), how = (k, i) => plan[sheets[i]][k] || 0, sumOf = k => sheets.reduce((n, _, i) => n + how(k, i), 0);

await part('three kinds, one after the other, on five sheets, and nothing looked at', async () => {
  const at = await drawing(plan);
  await pick(0, at.E101.S1[0], [0, 0]); ok(run().own === 'S1', 'the wrong one first'); await press('again');
  await pick(0, at.E101.D1[0], [3.6, 0]); await everySheet(); await press('make'); ok(toast() === '39 counted as D1 on 4 sheets, 6 not checked', `"${toast()}"`);
  await pick(2, at.E103.S1[1], [9, 0]); key('all').click(); await go(4); await go(1); await until(() => run().all && !run().busy, 20000); await press('make');                                              // the sheets are turned over while it searches
  await pick(4, at.E105.EM1[1], [3, 0]); await everySheet(); await press('make');
  for (const k of ['D1', 'S1', 'EM1']) same([ticks(k), ...sheets.map((_, i) => ticks(k, i))], [sumOf(k), ...sheets.map((_, i) => how(k, i))], `${k}: ${sumOf(k)}, on each sheet as many as are drawn there`);
  same(await legend('page', 0), { rows: ['D1 14', 'EM1 4', 'S1 6'], foot: ['D1: 2 not checked.'] }, 'the legend of the first sheet'); same(await legend('page', 2), { rows: ['EM1 3', 'S1 7'], foot: ['D1: 3 not checked.'] }, 'that of the third, where three may be D1 and none is sure'); same(await legend('all'), { rows: ['D1 39', 'EM1 14', 'S1 20'], foot: ['D1: 6 not checked.'] }, 'and that of the drawing');
  const x = await excel(); ok(/ · 0 symbols · 73 counted, 6 not checked · /.test(file.note), `and the box that hands it over says so: "${file.note}"`); same(x.Counts.slice(1), [['D1', 'Found by Redline, 6 not checked', 39, 14, 9, 0, 11, 5], ['EM1', 'Found by Redline', 14, 4, 5, 3, 0, 2], ['S1', 'Found by Redline', 20, 6, 0, 7, 4, 3]], 'Excel, Counts');
  same(x.Details.filter(r => /^Counted/.test(r[0])), [['Counted, D1', 39, '6 not checked'], ['Counted, EM1', 14, ''], ['Counted, S1', 20, '']].map(r => (r[2] ? r : r.slice(0, 2))), 'Excel, Details: the sums, and what is not in them');
  const rows = x['All markups'].slice(1), says = n => rows.filter(r => r[1] === 'Count' && String(r[2]).split(':')[0] === n).reduce((t, r) => t + r[6], 0);
  same([says('D1'), says('EM1'), says('S1')], [39, 14, 20], 'Excel, All markups: each line says of what it is the number, and they come to the same'); ok(rows.some(r => r[2] === 'D1: 14. Found by Redline, 5 not checked.'), `and what is open on it (${rows.map(r => r[2]).join(' | ')})`);
  for (const kind of ['docx', 'pdf']) { const t = await report(kind); ok(/73 counted, 6 not checked/.test(t) && /D1 Found by Redline, 6 not checked 39 /.test(t) && /EM1 Found by Redline 14 /.test(t) && /S1 Found by Redline 20 /.test(t), `the ${kind} report`); }
  same(app.report.totalsOf(app.markups).map(t => `${t.name} ${t.text}`), ['D1 39, 6 not checked', 'EM1 14', 'S1 20'], 'and what the table and the properties add up');
  // seen: the legend of the third sheet, where nothing was counted as D1, and the totals under the table
  await go(2); app.legend.add(); await T.wait(100); const l = app.markups.find(m => m.type === 'legend'); app.select(null); app.ui.closeSheet({ soft: true }); $('toast').hidden = true; const [z, tx] = phone ? [1.5, 10] : [2.2, 320]; app.viewer.setView({ scale: z, tx: tx - l.at.x * z, ty: 180 - l.at.y * z }); await T.wait(150); await shot(`${tag}-1-legend`);
  if (!phone) { const was = app.table.open; if (!was) app.table.toggle(); await T.wait(200); await shot(`${tag}-2-table`); if (!was) app.table.toggle(); }
});

await part('what was open is looked at on its own sheet, under the name', async () => {
  app.markups = []; app.changed(); const at = await drawing(plan); await pick(0, at.E101.D1[0], [3.6, 0]); await everySheet(); await press('make'); same((await legend('all')).foot, ['D1: 6 not checked.'], 'six without a code: two, three and one');
  await pick(2, at.E103['no code'][0], [3.6, 0]); await named('D1'); await press('make'); same([ticks('D1', 2), ticks('D1')], [3, 42], 'the three on E103 are counted as D1');
  same(await legend('all'), { rows: ['D1 42'], foot: ['D1: 3 not checked.'] }, 'and are not open any more'); ok(counts().every(m => !m.alike.open.some(o => o.page === 2)), 'nor will they be asked about again');
  app.undo(); await T.wait(80); same((await legend('all')).foot, ['D1: 6 not checked.'], 'undone, they are open again');
});

await part('the first of them is deleted', async () => {
  app.markups = []; app.changed(); const at = await drawing(plan); await pick(0, at.E101.D1[0], [3.6, 0]); await everySheet(); await press('make'); app.setTool('select'); await go(0);
  app.select(counts()[0].id); app.deleteSelected(); await T.wait(80); same(await legend('all'), { rows: ['D1 25'], foot: ['D1: 4 not checked.'] }, 'what it said of other sheets is still said: three on E103, one on E104');
  app.undo(); await T.wait(80); same(await legend('all'), { rows: ['D1 39'], foot: ['D1: 6 not checked.'] }, 'undone, all is as it was');
  const bytes = await app.buildPdf(); app.markups = []; app.changed(); await app.openBytes('Back again.pdf', bytes); await ready(); app.ui.closeSheet({ soft: true });
  same(await legend('all'), { rows: ['D1 39'], foot: ['D1: 6 not checked.'] }, 'and so it is in the PDF, opened by the next one'); same((await excel()).Counts.slice(1).map(r => r.slice(0, 3)), [['D1', 'Found by Redline, 6 not checked', 39]], 'his Excel file says it too');
});

await part('two kinds that nobody gave a name', async () => {
  const at = await drawing({ E201: { batten: 8, sign: 5 }, E202: { batten: 3, sign: 4 } });
  await pick(0, at.E201.batten[0], [9, 0]); same(key('all').textContent, 'Both sheets', 'of two sheets: both'); await go(1); app.viewer.setView({ scale: 1, tx: 0, ty: 0 }); await T.wait(60); $('toast').hidden = true; T[pc ? 'tap' : 'touch'](300, 200); await until(toast); ok(/Choose “Both sheets” to go on here\.$/.test(toast()), `a tap on the other one says so: ${toast()}`); await go(0); await everySheet(); ok(run().name === '' && /^11/.test(panel().querySelector('.al-n').textContent), 'eight and three battens'); await press('make'); await pick(0, at.E201.sign[0], [3, 0]); await everySheet(); await press('make');
  same((await legend('all')).rows, ['Count 9', 'Count 11'].sort(), 'the legend has a line for each, with its colour'); const x = await excel();
  same(x.Counts.slice(1).map(r => [r[2], r[3], r[4]]).sort((a, b) => a[0] - b[0]), [[9, 5, 4], [11, 8, 3]], `Excel too: they are not twenty of anything (${JSON.stringify(x.Counts.slice(1))})`); ok(x.Counts.slice(1).every(r => /^Counted, [a-z]+$/.test(r[0])) && new Set(x.Counts.map(r => r[0])).size === 3, 'told apart by the colour of the ticks');
  same(x.Details.filter(r => /^Counted/.test(r[0])).map(r => r[1]).sort((a, b) => a - b), [9, 11], 'and under Details');
});
// ---- what was not searched ---------------------------------------------------------------------------
/** Sheets with twelve D1 each, and on them: `lone` a code that has no symbol, `picture` a picture of the plan beneath, among six hundred short lines. */
let halls = 0;                   // each a drawing of its own: one of the same name would be asked about as a new issue
async function odd(...sheets) {
  const doc = await L.PDFDocument.create({ updateMetadata: false }), font = await doc.embedFont(L.StandardFonts.Helvetica), at = [], im = doc.context.register(doc.context.stream(new Uint8Array([235]), { Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));
  sheets.forEach((o, n) => {
    const page = doc.addPage([W, H]); let s = '1 J 1 j\n'; at.push([]);
    if (o.picture) { s += 'q 960 0 0 640 60 140 cm /Im0 Do Q\n'; for (let i = 0; i < 600; i++) s += `0.5 G 0.3 w ${f3(70 + (i * 37) % 900)} ${f3(150 + (i * 53) % 600)} m ${f3(75 + (i * 37) % 900)} ${f3(150 + (i * 53) % 600)} l S\n`; }
    for (let i = 0; i < 12; i++) { const x = 120 + (i % 6) * 120, y = 160 + Math.floor(i / 6) * 160; s += kinds.D1(x, y); at[n].push([x, y]); }
    if (o.lone) s += word(500, 560, 'D1');
    s += word(1010, 770, `LIGHTING LAYOUT LEVEL ${n + 1}`, 9) + word(1010, 800, 'DRAWING No', 5) + word(1010, 812, `E10${n + 1}`, 12) + word(1090, 800, 'REVISION', 5) + word(1090, 812, 'A', 12);
    page.node.set(L.PDFName.of('Resources'), doc.context.obj({ Font: { F1: font.ref }, XObject: { Im0: im } })); page.node.set(L.PDFName.of('Contents'), doc.context.register(doc.context.flateStream(s)));
  });
  app.markups = []; app.changed(); await app.openBytes(`Hall ${++halls} lighting.pdf`, new Uint8Array(await doc.save())); await ready(); app.ui.closeSheet({ soft: true }); $('toast').hidden = true;
  ok(await until(() => sheets.every((_, i) => app.sheets.label(i).number === `E10${i + 1}`), 4000), 'the numbers of the sheets are read');
  return at;
}
/** Whenever a search asks whether its time is up, it is: as on a sheet with half a million lines. */
async function inHurry(f) { const now = performance.now; let on = 0; performance.now = () => now.call(performance) + (/ at (late|stop) /.test(new Error().stack) ? on += 9000 : 0); try { await f(); } finally { delete performance.now; } }
/** What stands beside the number of D1 wherever it leaves Redline: legend of the sheet, legend of the drawing, Excel (Counts, Details, All markups), report, table. */
async function leaves(page) {
  const x = await excel(), t = await report('docx');
  return { sheet: (await legend('page', page)).foot, all: (await legend('all', page)).foot, how: x.Counts[1][1], sum: x.Details.find(r => /^Counted/.test(r[0]))[2] || '', each: x['All markups'].slice(1).filter(r => r[1] === 'Count').map(r => r[2]), report: (/D1 (Found by Redline.*?) \d+ p\d/.exec(t) || [])[1], table: app.report.totalsOf(app.markups).map(q => q.text)[0] };
}
await part('one sheet of three was searched', async () => {
  const at = await odd({}, {}, {}); await pick(0, at[0][1], [3.6, 0]); await press('make'); same(ticks('D1'), 12, 'twelve on the first sheet, and nobody pressed All');
  same(await leaves(0), { sheet: [], all: ['D1: other sheets not searched.'], how: 'Found by Redline, other sheets not searched', sum: 'other sheets not searched', each: ['D1'], report: 'Found by Redline, other sheets not searched', table: '12, other sheets not searched' }, 'wherever it is added up, it says so');
  for (const i of [1, 2]) { await pick(i, at[i][1], [3.6, 0]); await press('make'); if (i === 1) same((await legend('all')).foot, ['D1: other sheets not searched.'], 'two of three'); }
  same([ticks('D1'), (await leaves(0)).how, (await legend('all')).foot], [36, 'Found by Redline', []], 'one after the other, all three: there is nothing left to say');
  await pick(0, at[0][1], [3.6, 0]); await everySheet(); await press('make'); same([ticks('D1'), (await leaves(0)).how], [36, 'Found by Redline'], 'nor if all were searched at once');
});
await part('a sheet of which not all was searched', async () => {
  const at = await odd({}, { lone: true }, {}); await go(1); await inHurry(() => pick(1, at[1][1], [3.6, 0])); ok(/not all of it was searched/.test(panel().querySelector('.al-notes').textContent), 'the panel says it'); await press('make');
  same(counts()[0].alike.part, 'lines', 'and the count keeps it'); const l = await leaves(1);
  same([l.sheet, l.how, l.each], [['D1: 1 not checked. Not all of this sheet searched.'], 'Found by Redline, 1 not checked, not searched: E102 (not all of it), other sheets not searched', ['D1: 12. Found by Redline, 1 not checked, not all of E102 searched.']], 'the legend of that sheet too, and its line in the PDF');
  app.markups = []; app.changed(); await pick(0, at[0][1], [3.6, 0]); await inHurry(everySheet); await press('make'); same(counts().map(m => [m.page, m.alike.part || '', m.alike.missed || []]), [[0, '', ['E102 (not all of it)']], [1, 'lines', []], [2, '', []]], 'out of time on the second of three sheets');
  same([(await legend('page', 0)).foot, (await legend('page', 1)).foot, (await legend('all')).foot], [[], ['D1: 1 not checked. Not all of this sheet searched.'], ['D1: 1 not checked. Not all of E102 searched.']], 'each legend says what it has to');
});
await part('a sheet with a large picture among its lines', async () => {
  const at = await odd({}, { picture: true }, {}); await pick(0, at[0][1], [3.6, 0]); await everySheet(); ok(/picture was not searched/.test(panel().querySelector('.al-notes').textContent), 'the panel says it'); await press('make'); const l = await leaves(1);
  same(l, { sheet: ['D1: not all of this sheet searched.'], all: ['D1: not all of E102 searched.'], how: 'Found by Redline, not searched: E102 (its picture)', sum: 'not all of E102 searched', each: ['D1: 12. Found by Redline, not all of E102 searched.', 'D1: 12. Found by Redline, not all of this sheet searched.', 'D1'], report: 'Found by Redline, not searched: E102 (its picture)', table: '36, not all of E102 searched' }, 'and so does all that leaves it');
});
app.ui.deliver = deliver;
