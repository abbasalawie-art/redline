// What the sheets say and what is made of it: the scale of a measurement and where it comes from, sheet numbers, links,
// measurements and stamps made in Revu, and all of that again when pages are added or a new revision comes in.
// Every drawing in here is made on the spot and invented.
const phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `reading${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const store = await import('/js/store.js'), L = app.PDFLib, N = L.PDFName.of, S = s => L.PDFString.of(s), W = 2384, H = 1684, R = 0.0254 / 72;
const $ = id => document.getElementById(id), sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ')), toast = () => ($('toast').hidden ? '' : $('toast').textContent);
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (f()) return true; await T.wait(40); } return false; };
const press = async label => { const b = [...$('sheet').querySelectorAll('button')].find(x => x.textContent.trim().startsWith(label)); if (!b) return ok(false, `a button "${label}" in "${sheet().slice(0, 200)}"`); b.click(); await T.wait(80); };
const is = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}${JSON.stringify(got) === JSON.stringify(want) ? '' : `, not ${JSON.stringify(want)}`}`);
const near = (got, want, what, by = 0.02) => ok(Math.abs(got - want) <= by, `${what}: ${Number(got).toFixed(3)}${Math.abs(got - want) <= by ? '' : `, not ${want}`}`);
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.message}`); } app.carry.stop(); app.ui.closeSheet(); };

// ---- making drawings ----------------------------------------------------------
/** The words of an A1 sheet, [text, x, y, size] as seen on the screen: a title block bottom right, and eighteen rooms. */
const block = (no, says = '1:100 @ A1', title = 'GROUND FLOOR') => [['EXAMPLE ENGINEERS', 1990, 1300, 14], ['EXAMPLE APARTMENTS', 1990, 1400, 12], [title, 1990, 1472, 12], ['SCALE', 1990, 1530, 9], [says, 2036, 1530, 12], ['DRAWING No.', 2150, 1590, 6], [no, 2150, 1615, 14]];
const rooms = Array.from({ length: 18 }, (_, i) => [`ROOM ${i + 1}`, 200 + (i % 6) * 200, 300 + Math.floor(i / 6) * 160, 12]);
/** One sheet; `views` are [x0, y0, x1, y1, ratio], `links` [page or name, x], `dest` the name of the sheet itself. */
const page = (no, says, more = {}) => ({ ...more, words: [...block(no, says, more.title), ...rooms, ...(more.tags || [])] });
async function make(...sheets) {
  const pdf = await L.PDFDocument.create(), ctx = pdf.context, font = await pdf.embedFont('Helvetica'), pages = sheets.map(() => pdf.addPage([W, H]));
  const f = (U, C) => [{ U: S(U), C, D: 100 }], dests = [];
  sheets.forEach((s, i) => {
    const p = pages[i], refs = [];
    for (const [t, x, y, size] of s.words) p.drawText(t, { x, y: H - y, size, font });
    for (const [x, y, w, h] of s.walls || []) p.drawRectangle({ x, y: H - y - h, width: w, height: h, borderWidth: 2 });
    if (s.views) p.node.set(N('VP'), ctx.obj(s.views.map(([x0, y0, x1, y1, r]) => ({ Type: 'Viewport', BBox: [x0, H - y1, x1, H - y0], Measure: { Type: 'Measure', Subtype: 'RL', X: f('m', r * R), D: f('m', 1), A: f('sq m', 1) } }))));
    for (const [to, x] of s.links || []) refs.push(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0], Rect: [x, 70, x + 200, 110], Dest: typeof to === 'string' ? S(to) : [pages[to].ref, 'Fit'] })));
    for (const a of s.annots || []) refs.push(ctx.register(ctx.obj(typeof a === 'function' ? a(ctx, refs) : a)));
    if (refs.length) p.node.set(N('Annots'), ctx.obj(refs));
    if (s.dest) dests.push(S(s.dest), [p.ref, 'Fit']);
  });
  if (dests.length) pdf.catalog.set(N('Names'), ctx.obj({ Dests: { Names: dests } }));
  return new Uint8Array(await pdf.save());
}
/** A markup as Revu writes it. `id` is its name in the file; without one it has none. */
const revu = (Subtype, id, [x, y, w, h], more = {}) => ({ Type: 'Annot', Subtype, Rect: [x, H - y - h, x + w, H - y], F: 4, T: S('Someone'), C: [1, 0, 0], ...(id ? { NM: S(id.padEnd(16, 'A')) } : {}), ...more });
const revuLength = (x, y, long, ratio) => revu('Line', 'LENGTH', [x - 10, y - 10, long + 20, 20], { IT: 'LineDimension', Subj: S('Length Measurement'), L: [x, H - y, x + long, H - y], Contents: S(`${(long * ratio * R).toFixed(2)} m`),
  Measure: { Type: 'Measure', Subtype: 'RL', X: [{ U: S('m'), C: ratio * R, D: 100 }], D: [{ U: S('m'), C: 1, D: 100 }], A: [{ U: S('sq m'), C: 1, D: 100 }] } });

// ---- using the app ------------------------------------------------------------
const open = async (name, pdf) => { app.setTool('select'); app.ui.closeSheet(); await app.openBytes(name, pdf); await until(() => app.doc && app.doc.name === name && app.doc.pageInfo); await T.wait(120); };
const fresh = async (name, ...sheets) => { for (const d of await store.listDocs()) await app.removeStored(d.id); await open(name, await make(...sheets)); };
const exported = () => app.buildPdf({ photoPages: false });
const draw = async (tool, ...pts) => {
  app.setTool(tool); await T.wait(40);
  if (tool === 'path' || tool === 'area') { for (const p of pts) { T.tap(...p); await T.wait(30); } app.tools.polyDone(); } else T.drag(...pts[0], ...pts[1]);
  await T.wait(80); app.setTool('select');
  return app.markups.at(-1);
};
const { measureOf } = await import('/js/shapes.js'), long = m => measureOf(m).length, labels = () => Array.from({ length: app.doc.pageCount }, (_, i) => app.scales.label(i));
const give = (picker, pdf, name) => T.choose(picker, URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' })), name, 'application/pdf');
const idle = async () => { await until(() => $('busy').hidden); await T.wait(150); };
const added = async pdf => { const n = app.doc.pageCount; await give('file-merge', pdf, 'added.pdf'); await until(() => app.doc.pageCount > n); await idle(); };
/** Bring the markups to another PDF: the first thing the app asks. Then `over` answers it. */
const bring = async (name, pdf) => { await app.saveNow(); await give('carry-file', pdf, name); await until(() => sheet() && $('busy').hidden); return sheet(); };
const over = async () => { await press('Bring over'); await until(() => app.carry.active && $('busy').hidden); await T.wait(150); };
const noteOf = m => app.doc.carried.place[m.id].note || '';
window.confirm = () => true;

const PLAN = [80, 80, 1880, 1580], INSET = [[...PLAN, 100], [800, 600, 1200, 1000, 20]], TWO = [[80, 80, 1200, 1580, 100], [1250, 80, 1880, 1580, 20]], PRINTED = ['1:100 @ A1', '1:50 @ A1', '1:20 @ A1'];
const three = more => PRINTED.map((says, i) => page(`E10${i + 1}`, says, more));

await part('views in views', async () => {
  await fresh('inset.pdf', page('E101', '1:100 @ A1', { views: INSET }));
  near(long(await draw('path', [600, 400], [1400, 400], [1400, 1200], [600, 1200])), 84.67, 'a run round a 1:20 detail is at the 1:100 of the plan');
  near(long(await draw('dim', [700, 800], [1300, 800])), 21.17, 'so is a length right across the detail');
  near(measureOf(await draw('area', [300, 300], [1700, 300], [1700, 1400], [300, 1400])).area, 1916.6, 'and the area of the whole floor', 1);
  near(long(await draw('dim', [850, 800], [1150, 800])), 2.117, 'a length in the detail is at 1:20');
  ok(!/crosses/.test(toast()), `nothing crosses anything here: "${toast()}"`);
});

await part('from one view into the next', async () => {
  await fresh('two.pdf', page('E101', '1:100 @ A1', { views: TWO, annots: [revuLength(1000, 1300, 600, 100)] }));
  const run = await draw('path', [600, 700], [900, 700], [1400, 700]), theirs = app.markups.find(m => m.id !== run.id), quiet = () => { $('toast').hidden = true; };
  ok(/crosses views at 1:100 and 1:20\. Measured at 1:100\./.test(toast()), `a run through two views says so: "${toast()}"`);
  await shot(`${tag}-crossing`);
  quiet(); T.tap(750, 700); await T.wait(60); T.drag(750, 700, 750, 760); await T.wait(80);
  ok(app.markups.at(-1).pts[0][1] > 720 && !toast(), 'but only once: not again for moving it');
  app.rescale([theirs]); ok(!toast() && Math.abs(long(theirs) - 21.167) < 0.02, 'nor for a length made in Revu, which keeps its own scale');
  app.setScale(50 * R, false); quiet(); await draw('path', [600, 900], [900, 900], [1400, 900]);
  ok(!/crosses/.test(toast()), 'and with one scale set for the page there is nothing to cross');
});

await part('one page has a scale', async () => {
  await fresh('three.pdf', ...three());
  app.setScale(100 * R, false); await draw('dim', [600, 500], [1000, 500]);
  await open('three-out.pdf', await exported());
  is(labels(), ['1:100', 'not set', 'not set'], 'exported and opened again, one page has the scale that was set for one page');
  await app.goPage(2); app.setTool('dim'); await until(sheet);
  ok(/1:20 @ A1\. Use it\?/.test(sheet()), `and the last sheet offers its own: "${sheet().slice(0, 90)}"`);
});

await part('a scale on every page', async () => {
  await fresh('three.pdf', ...three());
  app.setScale(100 * R, true); app.scales.check(); await until(() => /Printed is/.test(sheet()) && !/Reading/.test(sheet()));
  ok(/2 of 3 sheets/.test(sheet()) && (sheet().match(/Differs/g) || []).length === 2, `"Check every sheet" finds the two that print another one: "${sheet().slice(0, 130)}"`);
  await shot(`${tag}-check`); app.ui.closeSheet();
  await app.goPage(1); app.setTool('dim'); await until(sheet);
  ok(/Every page is set to 1:100 but the title block says 1:50 @ A1/.test(sheet()), `and measuring there asks: "${sheet().slice(0, 110)}"`);
  await shot(`${tag}-hand`);
  await press('Use 1:50'); is(labels(), ['1:100', '1:50', '1:100'], 'the answer is for that page');
  await open('three-out.pdf', await exported()); is(labels(), ['1:100', '1:50', '1:100'], 'and all of it is still there in the exported file');
});

await part('a scale on every page, and a sheet with two views', async () => {
  await fresh('two.pdf', page('E101', '1:100 @ A1', { views: TWO }), page('E102', '1:100 @ A1', { views: [[...PLAN, 100]] }));
  const m = await draw('dim', [1300, 500], [1500, 500]); near(long(m), 1.411, 'a length in the detail');
  app.setScale(100 * R, true); ok(app.scales.warn(0) && !app.scales.warn(1), 'a scale that fits one view of two is questioned');
  app.undo(); await T.wait(60); near(long(app.markups[0]), 1.411, 'undo brings back the length'); is(labels(), ['1:100 and 1:20', '1:100'], 'and the scales it was measured at');
  app.redo(); await T.wait(60); near(long(app.markups[0]), 7.056, 'redo the other one'); is(labels(), ['1:100', '1:100'], 'with its scale');
});

await part('pages deleted, moved and put in', async () => {
  const views = [[...PLAN, 50]];
  await fresh('pages.pdf', ...['E101', 'E102', 'E103'].map(no => page(no, '1:100 @ A1', { views })));
  app.setTool('dim'); await until(sheet); await press('Keep 1:50'); app.setTool('select');
  ok(!app.scales.warn(0), 'the first sheet has been asked about and answered');
  await app.goPage(2); app.setScale(20 * R, false); await app.goPage(0);
  app.pagesTool.blank(); await until(() => app.doc.pageCount === 4); await idle();
  is([Object.keys(app.doc.scale.pages), Object.keys(app.doc.scale.settled)], [['3'], ['0']], 'a page put in after it: scale and answer are on the sheets they were given for');
  await app.goPage(0); $('btn-pages').click(); await T.wait(150); await press('Later'); await until(() => app.doc.pageIndex === 1); await idle();
  is([Object.keys(app.doc.scale.pages), Object.keys(app.doc.scale.settled)], [['3'], ['1']], 'the answer moves with its sheet');
  app.ui.closeSheet(); await app.goPage(0);
  for (const left of [3, 2]) { app.pagesTool.remove(); await until(() => app.doc.pageCount === left); await idle(); }
  await app.scales.printed(0);
  is([Object.keys(app.doc.scale.pages), app.scales.warn(0)], [['1'], true], 'and goes when its sheet does: the next one has not been asked about');
});

await part('a PDF added at the end', async () => {
  const set = a => [page(`${a}101`, '1:100 @ A1', { links: [[2, 100], ['Sheet2', 400]] }), page(`${a}102`, '1:50 @ A1', { dest: 'Sheet2' }), page(`${a}103`)];
  await fresh('theirs.pdf', ...set('H')); await app.goPage(1); app.setScale(50 * R, false); const m = await draw('dim', [600, 500], [1000, 500]), theirs = await exported();
  await fresh('ours.pdf', ...set('E')); app.setScale(100 * R, true); await added(theirs);
  is(labels(), ['1:100', '1:100', '1:100', 'not set', '1:50', 'not set'], 'our scale for every page is for our sheets, theirs have their own');
  const got = app.markups[0]; near(long(got), long(m), 'their length is what it was'); app.rescale([got]); near(long(got), 7.056, 'and stays so when it is touched');
  const goes = async from => {
    const to = [];
    for (const k of [0, 1]) { await app.goPage(from); await until(() => app.links.list().length === 2, 2000); await T.wait(550); app.links.tap(app.links.list().sort((a, b) => a.rect.x - b.rect.x)[k].id); await until(() => app.doc.pageIndex !== from, 1500); to.push(app.doc.pageIndex + 1); }
    return to;
  };
  is(await goes(0), [3, 2], 'our links go to our sheets'); is(await goes(3), [6, 5], 'and theirs to theirs, by page and by name');
  await open('joined.pdf', await exported()); is(await goes(3), [6, 5], 'in the exported file too');
  is(labels(), ['1:100', '1:100', '1:100', 'not set', '1:50', 'not set'], 'with the scales');
});

await part('a length made in Revu', async () => {
  const plotted = { views: [[...PLAN, 50]] };
  await fresh('revu.pdf', page('E101', '1:50 @ A1', { ...plotted, annots: [revuLength(300, 700, 400, 100)] }));
  near(long(app.markups[0]), 14.111, 'opens at the scale it was made at');
  app.setScale(20 * R, false); app.scales.open(); await until(() => /Go back/.test(sheet())); await press('Go back'); await T.wait(100);
  is(labels(), ['1:50'], 'back to the scale of the drawing'); near(long(app.markups[0]), 14.111, 'the length made in Revu has not changed');
  await fresh('len-a.pdf', page('E101', '1:100 @ A1', { annots: [revuLength(300, 700, 400, 100)] }));
  await bring('len-b.pdf', await make(page('E101', '1:50 @ A1', plotted))); await over();
  near(long(app.markups[0]), 7.056, 'on a new revision at 1:50 it is measured again');
  ok(/another scale/.test($('carrybar').textContent), `and the check says so: "${$('carrybar').textContent.slice(0, 160)}"`);
  await shot(`${tag}-carry-scale`);
});

await part('which floor is which', async () => {
  const floor = (no, title, board) => page(`2134-${no}`, '1:100 @ A1', { title, tags: board ? [[board, 1700, 260, 30]] : [] });
  const a = [floor('E001', 'LEGEND'), floor('E101', 'GROUND FLOOR', 'DB1'), floor('E102', 'LEVEL 1', 'DB2'), floor('E103', 'LEVEL 2', 'DB3'), floor('E104', 'ROOF', 'DB4'), floor('E201', 'SCHEMATIC')];
  const b = [floor('E001', 'LEGEND'), floor('E100', 'BASEMENT', 'DB1'), floor('E101', 'GROUND FLOOR', 'DB2'), floor('E102', 'LEVEL 1', 'DB3'), floor('E103', 'LEVEL 2', 'DB4'), floor('E104', 'ROOF', 'DB5'), floor('E201', 'SCHEMATIC')];
  await fresh('tower.pdf', ...a); await until(() => /E101/.test(app.sheets.nameOf(1)), 5000);
  is([1, 2, 4].map(i => app.sheets.nameOf(i).slice(0, 4)), ['E101', 'E102', 'E104'], 'sheets go by their number, not by the board on them');
  for (const i of [1, 2]) { await app.goPage(i); await draw('cloud', [600, 500], [800, 600]); }
  await bring('tower.pdf', await make(...b));
  is([...document.querySelectorAll('.carry-row select')].map(s => s.value), ['2', '3'], 'with a basement added, each floor is found one page on');
  await shot(`${tag}-floors`);
});

await part('only the title block has words', async () => {
  const lines = (dx, dy) => ({ words: block('E101'), walls: Array.from({ length: 12 }, (_, i) => [400 + (i % 4) * 300 + dx, 300 + Math.floor(i / 4) * 300 + dy, 300, 300]) });
  await fresh('lines-a.pdf', lines(0, 0));
  for (const [x, y, w, h] of [[1690, 1190, 140, 140], [1390, 890, 420, 320], [490, 290, 420, 320]]) await draw('cloud', [x, y], [x + w, y + h]);
  await bring('lines-b.pdf', await make(lines(-150, 60))); await over();
  is(app.markups.map(noteOf), ['lost', 'lost', 'lost'], 'nothing says where the plan is now, near the title block or far from it');
});

await part('symbols placed in Revu', async () => {
  const stamp = i => ctx => revu('Stamp', `STAMP${i}`, [400 + 200 * i, 500, 40, 40], { Subj: S('Downlight'), AP: { N: ctx.register(ctx.stream('1 0 0 rg 0 0 40 40 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 40] })) } });
  const rows = () => app.legend.rowsFor('page').map(r => [r.label, r.n]);
  await fresh('stamps-a.pdf', page('E101', '1:100 @ A1', { annots: [0, 1, 2, 3].map(stamp) }));
  is(rows(), [['Downlight', 4]], 'they are counted');
  app.legend.add(); await T.wait(100); await shot(`${tag}-legend`);
  await app.extPics.ready(app.markups); app.select(app.markups.find(m => m.type === 'ext').id); app.duplicateSelected(); await T.wait(80);
  is(rows(), [['Downlight', 5]], 'a copy is one more of the same'); app.undo(); await T.wait(60);
  await bring('stamps-b.pdf', await make(page('E101'))); await over(); is(rows(), [['Downlight', 4]], 'and on the new revision they are still one row of four');
});

await part('markups without a name', async () => {
  const box = (at, title) => page('E101', '1:100 @ A1', { title, annots: [revu('Square', '', at)] });
  await fresh('plain-a.pdf', box([400, 700, 120, 80])); const id = app.markups[0].id;
  await bring('plain-b.pdf', await make(box([1200, 1100, 120, 80], 'GROUND FLOOR LIGHTING'))); await over();
  is(app.markups.map(m => Math.round(m.rect.x / 100)).sort((a, b) => a - b), [4, 12], `two boxes that are both number ${id} in their file are two boxes`);
});

await part('brought over twice', async () => {
  const set = await make(page('E101'), page('E102'), page('E103'));
  await fresh('one.pdf', page('E101')); await draw('cloud', [600, 500], [800, 600]); await bring('SET.pdf', set); await over(); app.carry.stop(); await app.saveNow();
  await open('two.pdf', await make(page('E102'))); await draw('cloud', [600, 500], [800, 600]); await bring('SET.pdf', set); await over(); app.carry.stop(); is(app.markups.length, 2, 'two drawings on one set'); await app.saveNow();
  await app.openStored((await store.listDocs()).find(d => d.name === 'one.pdf').id); await T.wait(150);
  ok(/These were brought over before/.test(await bring('SET.pdf', set)), `the first of them again: "${sheet().slice(0, 100)}"`);
});

await part('a new revision that is marked and exported already', async () => {
  const set = await make(page('E101'), page('E102'), page('E103'));
  await fresh('one.pdf', page('E101')); await draw('cloud', [600, 500], [800, 600]); await app.saveNow();
  await open('SET.pdf', set); await draw('rect', [300, 900], [500, 1000]); const out = await exported(); app.doc.srcSize = out.length; app.markSaved(out); await app.saveNow(); await T.wait(150);
  await app.openStored((await store.listDocs()).find(d => d.name === 'one.pdf').id); await T.wait(150);
  ok(/already on this device/.test(await bring('SET.pdf', set)), `the file as it first came: "${sheet().slice(0, 100)}"`);
  await shot(`${tag}-copy`); await press('Put them on my copy'); await until(() => /Bring markups/.test(sheet())); await over();
  is([app.markups.map(m => m.type).sort(), (await store.listDocs()).filter(d => d.name === 'SET.pdf').length], [['cloud', 'rect'], 1], 'both markups are on one drawing');
});

await part('what stays behind', async () => {
  const reply = (ctx, refs) => revu('Text', 'REPLY', [400, 700, 20, 20], { IRT: refs[0], RT: 'R', F: 30, Contents: S('Agreed') });
  await fresh('locked.pdf', page('E101', '1:100 @ A1', { annots: [revu('Square', 'FREE', [400, 700, 120, 80]), reply, revu('Square', 'LOCKED', [900, 700, 120, 80], { F: 132 })] }));
  // Since 0.8 a reply goes along with its markup, so only what is locked is left to be told of.
  const said = await bring('locked-b.pdf', await make(page('E101'))); ok(/1 locked Revu markup not brought over/.test(said) && !/repl/.test(said), `is said before anything is brought: "${sheet().slice(-190)}"`);
  await shot(`${tag}-stays`);
});

await part('a scale that comes along', async () => {
  await fresh('scale-a.pdf', page('E101')); app.setScale(100 * R, false); await draw('cloud', [600, 500], [800, 600]);
  await bring('scale-b.pdf', await make(page('E101', '1:50 @ A1'))); await over(); app.carry.stop();
  app.setTool('dim'); await until(sheet); ok(app.scales.warn(0) && /set to 1:100 but the title block says 1:50 @ A1/.test(sheet()), `is questioned on a sheet that prints another: "${sheet().slice(0, 110)}"`);
});
app.setTool('select');
