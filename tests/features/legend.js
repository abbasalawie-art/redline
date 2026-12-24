// The legend: a table of what has been placed and counted.   node tests/drive.mjs tests/features/legend.js [--phone] [--dark]
const tag = `${innerWidth < 500 ? 'phone' : 'ipad'}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const sheet = document.getElementById('sheet'), props = document.getElementById('props');
await T.fresh('/tests/test-features.pdf');
await T.wait(600);

// ---- made-up symbols ----
const ring = (cx, cy, r) => [['M', cx + r, cy], ...[0, 1, 2, 3].flatMap(q => { const a = q * Math.PI / 2, b = a + Math.PI / 2, t = 0.5523 * r; return [['C', cx + r * Math.cos(a) - t * Math.sin(a), cy + r * Math.sin(a) + t * Math.cos(a), cx + r * Math.cos(b) + t * Math.sin(b), cy + r * Math.sin(b) - t * Math.cos(b), cx + r * Math.cos(b), cy + r * Math.sin(b)]]; }), ['Z']];
const vec = (id, w, h, items) => app.assets.put({ id, kind: 'vec', w, h, items });
await vec('tDOWN', 20, 20, [{ d: ring(10, 10, 9), stroke: '#1d4ed8', w: 1 }, { d: [['M', 3.6, 3.6], ['L', 16.4, 16.4], ['M', 16.4, 3.6], ['L', 3.6, 16.4]], stroke: '#1d4ed8', w: 1 }]);
await vec('tEXIT', 30, 22, [{ d: [['M', 1, 8], ['L', 29, 8], ['L', 29, 21], ['L', 1, 21], ['Z']], stroke: '#16a34a', fill: '#ffffff', w: 0.8 }, { d: [['M', 10, 18], ['L', 15, 11], ['L', 20, 18]], stroke: '#16a34a', w: 0.8 }, { t: 'text', s: 'EX1', x: 15, y: 3.4, size: 7, color: '#000000' }]);
await vec('tGPO', 24, 16, [{ d: [['M', 2, 14], ['C', 2, 4, 22, 4, 22, 14], ['Z']], stroke: '#111111', fill: '#ffffff', w: 1 }, { d: [['M', 12, 6], ['L', 12, 1]], stroke: '#111111', w: 1 }]);
await vec('tBATTEN', 60, 8, [{ d: [['M', 1, 1], ['L', 59, 1], ['L', 59, 7], ['L', 1, 7], ['Z']], stroke: '#1d4ed8', fill: '#dbeafe', w: 0.8 }]);
const cv = document.createElement('canvas'); cv.width = cv.height = 64;
{ const c = cv.getContext('2d'); c.fillStyle = '#143ca0'; c.beginPath(); c.arc(32, 32, 28, 0, 7); c.fill(); c.clearRect(26, 8, 12, 48); }
const pic = await app.assets.fromCanvas(cv);
const nid = () => Array.from({ length: 16 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
const stamp = (sym, name, x, y, tint = null, page = 0) => { const a = app.assets.get(sym); return { id: nid(), page, type: 'stamp', k: 2, sym, name, nw: a ? a.w : 20, nh: a ? a.h : 20, rect: { x: x - 15, y: y - 12, w: 30, h: 30 * (a ? a.h / a.w : 1) }, rot: 0, tint, opacity: 1 }; };
const tick = (label, color, n, x, y, page = 0) => ({ id: nid(), page, type: 'count', k: 2, color, size: 1, opacity: 1, label, pts: Array.from({ length: n }, (_, i) => [x + i * 40, y]) });
const place = (...ms) => { app.pushUndo(); app.markups.push(...ms); app.changed(); };
const legend = () => app.markups.find(m => m.type === 'legend');
const words = m => m.rows.map(r => `${r.label} ${r.n}`).join(', ');
const RED = '#e11d2a';

// ---- nothing to list ----
app.legend.add(); await T.wait(60);
ok(!sheet.hidden && /Nothing to list yet/.test(sheet.textContent) && !app.markups.length, 'with nothing placed it says what to do and adds nothing');
app.ui.closeSheet();
place(stamp('tDOWN', 'Downlight', 300, 300, null, 1));
app.legend.add(); await T.wait(60);
ok(legend() && legend().scope === 'all' && legend().page === 0, 'nothing on this sheet but some on another: the legend counts the whole drawing');
app.undo(); app.undo();
ok(!app.markups.length, 'two undos and it is all gone again');

// ---- placing one ----
place(stamp('tEXIT', 'Exit sign', 700, 260), ...[0, 1, 2, 3].map(i => stamp('tDOWN', 'Downlight', 300 + i * 60, 260, i === 0 ? RED : null)));
document.getElementById('btn-more').click(); await T.wait(60);
const line = [...sheet.querySelectorAll('.choice')].find(b => /Legend with counts/.test(b.textContent));
ok(!!line, 'the More list has it'); line.click(); await T.wait(100);
let m = legend(), box = app.shapesOf(m).bbox;
ok(sheet.hidden && m && app.sel === m.id && app.tool === 'select', 'added from the More list, and picked');
ok(words(m) === 'Downlight 4, Exit sign 1' && m.scope === 'page', `rows by name: ${words(m)}`);
ok(m.rows[0].tint === RED && !m.rows[1].tint && m.rows[0].sym === 'tDOWN', 'one symbol in two colours is one row, in the colour of the first');
const st = app.el.stage.getBoundingClientRect(), v = app.viewer.view, mid = [box.x * v.scale + v.tx + box.w * v.scale / 2, box.y * v.scale + v.ty + box.h * v.scale / 2];
ok(Math.abs(mid[0] - st.width / 2) < 3 && Math.abs(mid[1] - st.height / 2) < 3, 'in the middle of the screen');
ok(m.size >= 5 * m.k && m.size <= 14 * m.k, `letters ${m.size} pt on this sheet`);
ok(app.shapesOf(m).parts[0].text === 'Downlight 4, Exit sign 1', 'its plain words');
await shot(`legend-added-${tag}`);

// ---- keeping step ----
const depth = app.undoStack.length;
place(stamp('tGPO', 'Double GPO', 300, 420), tick('Smoke detectors', '#16a34a', 5, 300, 520), tick('', '#7c3aed', 3, 300, 580), tick('Smoke detectors', '#16a34a', 2, 600, 520));
m = legend();
ok(words(m) === 'Count 3, Double GPO 1, Downlight 4, Exit sign 1, Smoke detectors 7', `new things join the table: ${words(m)}`);
ok(app.undoStack.length === depth + 1, 'without an undo step of their own');
const rows = m.rows, asText = JSON.stringify(m);
app.pushUndo(); app.markups.find(x => x.type === 'stamp').rect.x += 5; app.changed(); app.legend.sync();
ok(legend().rows === rows && JSON.stringify(legend()) === asText, 'a change that alters no number leaves the record alone');
app.undo(); app.undo(); m = legend();
ok(words(m) === 'Downlight 4, Exit sign 1', 'undo takes the rows away again');
app.redo(); m = legend();
ok(/Smoke detectors 7/.test(words(m)), 'redo brings them back');
// Even an undo to a moment when the table was behind.
app.undoStack.push(JSON.stringify(app.markups.map(x => (x.type === 'legend' ? { ...x, rows: [] } : x)))); app.undo(); m = legend();
ok(/Downlight 4/.test(words(m)), 'an undo never leaves it out of step');
app.pushUndo(); app.markups = app.markups.filter(x => x.type !== 'count' || x.label); app.changed(); m = legend();
ok(!/Count 3/.test(words(m)), 'a deleted count leaves the table');
{ let told = 0; const on = () => told++; app.on('change', on); app.changed(); ok(told === 1, 'one change is one change: no loop'); }

// ---- moving, sizing, copying ----
app.select(m.id); await T.wait(60);
const at = { ...m.at };
if (tag.startsWith('ipad')) {
  T.drag(m.at.x + 20, m.at.y + 14, m.at.x - 280, m.at.y + 114); await T.wait(80); m = legend();
  ok(Math.abs(m.at.x - at.x + 300) < 4 && Math.abs(m.at.y - at.y - 100) < 4, `drags about (${(m.at.x - at.x).toFixed(1)}, ${(m.at.y - at.y).toFixed(1)})`);
  app.select(m.id); await T.wait(60);
  const was = { ...app.shapesOf(m).bbox }, s0 = m.size, h = app.el.sel.querySelector('[data-handle="se"]');
  ok(!!h && app.el.sel.querySelectorAll('[data-handle]').length === 1, 'one handle, at the corner');
  T.drag(was.x + was.w, was.y + was.h, was.x + was.w * 1.5, was.y + was.h * 1.5); await T.wait(80); m = legend();
  const now = app.shapesOf(m).bbox;
  ok(Math.abs(m.size / s0 - 1.5) < 0.03 && Math.abs(now.w / was.w - 1.5) < 0.03 && Math.abs(now.x - was.x) < 0.01, `the corner scales it: ${s0} to ${m.size} pt`);
  app.undo(); m = legend(); ok(m.size === s0, 'undo gives the size back'); app.select(m.id);
}
{
  const { dragLegend } = await import('/js/legend-shape.js'), c = JSON.parse(JSON.stringify(m));
  dragLegend(c, 'se', { x: c.at.x + 1, y: c.at.y + 1 }); ok(c.size === 4 * c.k, `never smaller than ${c.size} pt`);
  c.size = m.size; dragLegend(c, 'se', { x: c.at.x + 9000, y: c.at.y + 9000 });
  ok(c.size <= 40 * c.k && app.shapesOf(c).bbox.w <= c.paper.w, `never bigger than ${c.size} pt, nor wider than the sheet`);
}

// ---- this sheet, whole drawing ----
place(stamp('tDOWN', 'Downlight', 300, 300, null, 1), stamp('tBATTEN', 'Batten', 300, 340, null, 2));
app.select(legend().id); await T.wait(60);
await shot(`legend-bar-${tag}`);
[...props.querySelectorAll('.seg button')].find(b => b.textContent === 'Whole drawing').click(); await T.wait(60); m = legend();
ok(m.scope === 'all' && /Batten 1/.test(words(m)) && /Downlight 5/.test(words(m)), `whole drawing: ${words(m)}`);
ok(app.legend.rowsFor('page', 2).length === 1 && app.legend.rowsFor('all').length === m.rows.length, 'rowsFor counts a page or the lot');
app.setScale(0.0254 / 72 * 100, false);        // an unrelated change goes on working
const ask = window.prompt; window.prompt = () => 'Lighting legend';
props.querySelector('.leg-title').click(); window.prompt = ask; await T.wait(60);
ok(legend().title === 'Lighting legend', 'the title can be changed from the options bar');
[...props.querySelectorAll('.prop')].find(b => b.getAttribute('aria-label') === 'Size').click(); await T.wait(60);
const pop = document.getElementById('pop');
ok(!pop.hidden && pop.querySelectorAll('.chip').length === 9, 'Size opens');
[...pop.querySelectorAll('.chip')].find(b => b.textContent === '24').click(); await T.wait(60);
ok(legend().size === 24 && pop.hidden, 'and sets the letters to 24 pt');

// ---- the sheet: leave out a row, rename one ----
const open = async () => { [...props.querySelectorAll('.act')].find(b => b.getAttribute('aria-label') === 'Edit').click(); await T.wait(80); };
app.select(legend().id); await T.wait(40);
await open();
await shot(`legend-sheet-${tag}`);
const rowOf = name => [...sheet.querySelectorAll('.leg-row')].find(r => r.querySelector('.line-in').placeholder === name);
const type = (el, t) => { el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); };
for (const el of sheet.querySelectorAll('.leg-tick, .seg button, .switch, .line-in, .btn')) { const b = el.getBoundingClientRect(); if (b.height < 24 || b.width < 34) ok(false, `too small to tap: ${el.className} ${b.width}x${b.height}`); }
ok(sheet.querySelector('.sheet-body').scrollWidth <= sheet.querySelector('.sheet-body').clientWidth, 'nothing sticks out sideways');
rowOf('Exit sign').querySelector('input[type=checkbox]').click();
type(rowOf('Downlight').querySelector('.line-in'), 'Recessed LED downlight, 90 mm cut-out');
type(document.getElementById('leg-title'), 'Legend');
const steps = app.undoStack.length;
[...sheet.querySelectorAll('.btn')].find(b => b.textContent === 'Done').click(); await T.wait(80); m = legend();
ok(!/Exit sign/.test(words(m)) && /Recessed LED downlight, 90 mm cut-out 5/.test(words(m)), `left out and renamed: ${words(m)}`);
ok(app.undoStack.length === steps + 1 && m.title === 'Legend', 'all of it is one undo step');
ok(app.markups.filter(x => x.type === 'stamp' && x.name === 'Downlight').length === 5, 'the symbols keep their own names');
place(stamp('tEXIT', 'Exit sign', 800, 260), stamp('tDOWN', 'Downlight', 600, 300));
ok(!/Exit sign/.test(words(legend())) && /cut-out 6/.test(words(legend())), 'and it stays that way as more are placed');
await open(); const same = app.undoStack.length; app.ui.closeSheet(); await T.wait(40);
ok(app.undoStack.length === same, 'opening and closing the sheet changes nothing');
await open(); document.getElementById('leg-counts').click(); app.ui.closeSheet(); await T.wait(40); m = legend();
ok(m.show.counts === false && !/\d+$/.test(app.shapesOf(m).parts[0].text.split(', ')[0]), `without the numbers: ${app.shapesOf(m).parts[0].text}`);
app.undo();

// ---- one row, sixty rows, odd records ----
const try1 = extra => app.shapesOf({ ...JSON.parse(JSON.stringify(legend())), at: { x: 60, y: 60 }, size: 20, ...extra });
const inside = s => { const b = s.bbox, e = 0.02; for (const it of s.parts[0].items) { if (it.t === 'text') for (const l of it.lines) { const w = app.font.width(l.s, it.size); if (l.x < b.x - e || l.x + w > b.x + b.w + e || l.y > b.y + b.h || l.y - it.size * 0.8 < b.y) return `"${l.s}"`; } if (it.t === 'path') for (const c of it.d) for (let i = 1; i + 1 < c.length; i += 2) if (c[i] < b.x - e || c[i] > b.x + b.w + e || c[i + 1] < b.y - e || c[i + 1] > b.y + b.h + e) return 'a line'; } return ''; };
const texts = s => s.parts[0].items.filter(i => i.t === 'text').flatMap(i => i.lines.map(l => l.s));
const one = try1({ rows: [{ kind: 'stamp', sym: 'tDOWN', label: 'Downlight', n: 12 }] });
ok(!inside(one) && !texts(one).includes('Total'), `one row, no total (${one.bbox.w.toFixed(0)} x ${one.bbox.h.toFixed(0)})`);
const many = Array.from({ length: 60 }, (_, i) => ({ kind: i % 7 ? 'stamp' : 'count', sym: ['tDOWN', 'tEXIT', 'tGPO', 'tBATTEN'][i % 4], color: '#16a34a', label: i % 9 === 4 ? `Item ${i + 1} with a name so long that it has to go over two lines and then some more after that` : `Item ${i + 1}`, n: (i * 37) % 140 }));
const sixty = try1({ rows: many });
ok(!inside(sixty) && sixty.bbox.h <= app.doc.pageInfo.h * 0.9 && texts(sixty).filter(t => /^Item/.test(t)).length === 60, `sixty rows stay under the page height: ${sixty.bbox.w.toFixed(0)} x ${sixty.bbox.h.toFixed(0)}`);
ok(texts(sixty).some(t => t.endsWith('...')), 'a name too long for two lines ends in dots');
ok(!inside(try1({ rows: many, size: 60 })), 'large letters too');
for (const odd of [{ rows: undefined }, { rows: 'x' }, { rows: [null, {}, { kind: 'stamp', sym: 'gone', label: 'Not on this device', n: 2 }] }, { title: null }, { title: 'T'.repeat(300) }, { show: null, size: NaN, color: 'red', k: undefined, paper: 5 }, { rows: [{ kind: 'count', label: '\u4e2d\n\u6587', n: 1e9 }] }]) {
  const s = try1(odd); ok([s.bbox.x, s.bbox.y, s.bbox.w, s.bbox.h].every(Number.isFinite) && !inside(s), `copes with ${JSON.stringify(odd).slice(0, 60)}`);
}

// ---- off the edge ----
app.markups = app.markups.filter(x => x.type !== 'legend' && x.type !== 'count'); app.changed();
place({ ...JSON.parse(JSON.stringify(m)), id: nid(), rows: [], hide: [], names: {}, scope: 'page', size: 20, at: { x: 1600, y: 1684 - 230 } });
{ const b = app.shapesOf(legend()).bbox; ok(b.y + b.h <= 1684.01 && legend().rows.length > 1, 'a legend at the foot of the sheet grows upwards'); }

// ---- 5000 symbols ----
{
  const keep = app.markups;
  app.markups = [...keep, ...Array.from({ length: 5000 }, (_, i) => stamp('tDOWN', `Type ${i % 40}`, 100 + (i % 200) * 10, 200 + Math.floor(i / 200) * 20, null, i % 3))];
  app.legend.sync();
  const t0 = performance.now(); for (let i = 0; i < 10; i++) app.legend.sync();
  const ms = (performance.now() - t0) / 10;
  ok(ms < 40, `in step with 5000 symbols in ${ms.toFixed(1)} ms`);
  app.markups = keep; app.changed();
}

// ---- how it looks ----
app.markups = app.markups.filter(x => x.type !== 'legend'); app.changed();
place(tick('Smoke detectors', '#16a34a', 6, 300, 520), stamp('tBATTEN', 'Surface mounted LED batten, 1200 long, emergency', 500, 420, RED), stamp(pic.id, 'Card reader', 640, 420, '#7c3aed'), stamp(pic.id, 'Card reader', 700, 420), stamp('tGPO', 'Double GPO', 360, 420));
app.legend.add(); await T.wait(60); m = legend();
app.pushUndo(); m.size = 26; m.at = { x: 1500, y: 300 }; app.changed(); app.select(null); await T.wait(200);
app.viewer.setView({ scale: innerWidth < 500 ? 0.55 : 1, tx: -(1480 * (innerWidth < 500 ? 0.55 : 1)), ty: -(innerWidth < 500 ? 100 : 230) }, { settle: true }); await T.wait(500);
await shot(`legend-close-${tag}`);
app.viewer.fit();
{
  const big = { ...JSON.parse(JSON.stringify(m)), id: 'BIGLEGENDBIGLEGE', rows: many, at: { x: 120, y: 60 }, size: 20 };
  app.markups.push(big); app.renderAll(); await T.wait(300); await shot(`legend-sixty-${tag}`);
  app.markups.pop(); app.renderAll();
}

// ---- from the Symbols tray ----
{
  await app.kit.open(); await T.wait(80);
  const b = [...sheet.querySelectorAll('.kit-bar .btn')].find(x => /Add legend/.test(x.textContent)), n = app.markups.length;
  if (!b) { log('skip   kit.js has no Add legend button yet: see the wiring notes'); app.ui.closeSheet(); }
  else {
    await shot(`legend-tray-${tag}`);
    b.click(); await T.wait(80);
    ok(!app.ui.boxOpen() && app.markups.length === n + 1 && app.selected().type === 'legend', 'the Symbols tray adds one too');
    app.undo();
  }
}

// ---- turning the page ----
if (tag === 'ipad') {
  await app.pagesTool.turn(1); await T.wait(900); m = legend();
  const b = app.shapesOf(m).bbox, p = app.doc.pageInfo;
  ok(p.h > p.w && m.paper.w === p.w && m.paper.h === p.h && b.x >= 0 && b.y >= 0 && b.x + b.w <= p.w + 0.01 && b.y + b.h <= p.h + 0.01, 'the page is turned and the legend is still on it, upright');
  await shot('legend-turned');
  await app.pagesTool.turn(3); await T.wait(900);
}

// ---- into a PDF and back ----
const { importPdf, exportPdf } = await import('/js/pdf-export.js');
const wired = /'legend'/.test(await (await fetch('/js/pdf-export.js')).text());
if (!wired) log('skip   pdf-export.js does not know the legend yet: see the wiring notes');
else {
  m = legend();
  const only = [m], bytes = await app.buildPdf({ markups: only }), L = app.PDFLib, N = n => L.PDFName.of(n);
  const pdf = await L.PDFDocument.load(bytes, { updateMetadata: false }), an = pdf.getPage(m.page).node.Annots();
  let d = null; for (let i = 0; i < an.size(); i++) { const x = an.lookup(i); if (x.get(N('RedlineData'))) d = x; }
  ok(d && String(d.get(N('Subtype'))) === '/Stamp' && String(d.get(N('Name'))) === '/Legend', 'one Stamp annotation called Legend');
  ok(d.lookup(N('Subj')).decodeText() === 'Legend' && d.lookup(N('Contents')).decodeText() === app.shapesOf(m).parts[0].text, `says "${d.lookup(N('Contents')).decodeText()}"`);
  const back = await importPdf(L, bytes);
  ok(back.markups.length === 1 && JSON.stringify(back.markups[0].rows) === JSON.stringify(m.rows), 'comes back with its rows');
  const want = [...new Set(m.rows.map(r => r.sym).filter(Boolean))].sort().join(' ');
  ok(back.assets.map(a => a.id).sort().join(' ') === want, `and its symbols, though none of them was exported by itself (${back.assets.length})`);
  // What the PDF shows against what the screen shows.
  const seen = await app.loadPdfjs(await app.buildPdf({ markups: only, flatten: true }));
  const pg = await seen.getPage(m.page + 1), b = app.shapesOf(m).bbox, z = 2, c = document.createElement('canvas'); c.width = Math.ceil((b.w + 40) * z); c.height = Math.ceil((b.h + 40) * z);
  await pg.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: pg.getViewport({ scale: z, offsetX: -(b.x - 20) * z, offsetY: -(b.y - 20) * z }) }).promise;
  const cover = document.createElement('div'); cover.style.cssText = 'position:fixed;inset:0;z-index:99;background:#888;overflow:hidden;padding:12px'; c.style.cssText = 'max-width:100%;max-height:100%'; cover.append(c); document.body.append(cover);
  await shot(`legend-in-pdf-${tag}`); cover.remove(); app.closePdf(seen);
  // The whole drawing, opened again as a new file: the legend is as it was, and nothing counts as changed.
  const all = await app.buildPdf({}), was = JSON.stringify(m.rows), said = app.shapesOf(m).parts[0].text;
  await fetch('/__save?name=legend-export.pdf', { method: 'POST', body: all });
  await app.openBytes('legend-again.pdf', all); await T.wait(600); m = legend();
  ok(m && JSON.stringify(m.rows) === was && app.shapesOf(m).parts[0].text === said && !app.doc.dirty, 'opened again it is the same table, and the drawing does not count as changed');
  app.pushUndo(); app.markups = app.markups.filter(x => x.name !== 'Downlight'); app.changed();
  ok(!/Downlight/.test(words(legend())), 'and it is still alive');
}
if (window.__errs.length) ok(false, `errors: ${window.__errs.join(' | ')}`);
