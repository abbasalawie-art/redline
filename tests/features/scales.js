const R = 0.0254 / 72, $ = id => document.getElementById(id), store = await import('/js/store.js');
const near = (a, b, what) => ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what} (${typeof a === 'number' ? Math.round(a * 1000) / 1000 : a})`);
const text = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' '));
const toastSays = () => ($('toast').hidden ? '' : $('toast').textContent);
const press = async label => { const b = [...$('sheet').querySelectorAll('button')].find(x => x.textContent.trim() === label); if (!b) return ok(false, `there is a button "${label}" in: ${text()}`); b.click(); await T.wait(60); };
const until = async (test, ms = 6000) => { for (let t = 0; t < ms; t += 50) { if (test()) return true; await T.wait(50); } return false; };
const pick = async tool => { app.setTool(tool); await T.wait(700); };
const shut = () => app.ui.closeSheet();
const length = m => Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y) * m.mpp;
const settle = () => T.wait(500);

// ---- a drawing with views, stored before scales were kept ----
await T.fresh('/tests/test-features.pdf');
await settle();
app.doc.vps = null;
ok(app.scales.label(0) === 'not set' && app.scaleOf(0) === null, 'nothing is known until the scales are read');
await app.scales.ensure();
ok(JSON.stringify(app.doc.vps.map(p => p.map(v => v.ratio))) === '[[100,20],[50],[200]]', `read once from the stored file: ${JSON.stringify(app.doc.vps.map(p => p.map(v => v.ratio)))}`);
await T.wait(150);
ok(((await store.getDoc(app.doc.id)).vps || []).length === 3, 'and kept with the drawing');
ok([0, 1, 2].map(app.scales.label).join(' | ') === '1:100 and 1:20 | 1:50 | 1:200', 'labels');
near(app.scaleOf(0), 100 * R, 'the page as a whole goes by its largest view');
near(app.scaleAt(0, [[700, 600]]), 100 * R, 'in the big view'); near(app.scaleAt(0, [[1900, 300], [2000, 500]]), 20 * R, 'in the detail');
ok(app.scaleAt(0, [[1530, 1400]]) === null, 'between the views there is no scale'); near(app.scaleAt(1, [[5, 5]]), 50 * R, 'one scale on the sheet goes for all of it');

// ---- measuring in each view ----
await pick('dim');
ok($('sheet').hidden && toastSays() === 'Scales 1:100 and 1:20, from the drawing', `all is well: only a short word (${toastSays()})`);
await shot('scales-ready');
T.drag(300, 600, 500, 600); await T.wait(80);
near(length(app.markups.at(-1)), 200 * 100 * R, 'a length in the 1:100 view');
app.setTool('dim'); await T.wait(50); T.drag(1700, 400, 1900, 400); await T.wait(80);
near(length(app.markups.at(-1)), 200 * 20 * R, 'the same length in the 1:20 view');
app.setProp('fontSize', 36);
app.setTool('sketch'); await T.wait(50); T.tap(800, 900); await T.wait(80);
let s = app.markups.at(-1);
near(s.rect.w, 0.6 / (100 * R), 'a 600 sketch at 1:100');
app.select(s.id); await T.wait(40);
T.drag(800, 900, 2100, 620, 12); await T.wait(100);
s = app.getMarkup(s.id);
ok(s.mm.w === 600 && s.mm.h === 600 && s.rect.x > 1560, 'moved into the detail it is still 600 x 600');
near(s.rect.w, 0.6 / (20 * R), 'and drawn five times as big');
await shot('scales-two-views');
T.drag(s.rect.x, 600, s.rect.x - 1300, 880, 12); await T.wait(100);          // taken by its edge
near(app.getMarkup(s.id).rect.w, 0.6 / (100 * R), 'back again');
app.select(null);

// ---- the scale sheet ----
app.ui.scaleSheet(); await until(() => /1:100 @ A1/.test(text()));
ok(/Read from the drawing/.test(text()) && /Matches the drawing/.test(text()) && /Paper A1/.test(text()), `the sheet says where the scale is from: ${text().slice(0, 190)}`);
ok($('sheet').querySelectorAll('.sc-plan span').length === 2, 'a small plan of the two views');
await shot('scales-sheet');
await press('1:50'); await press('Use on this page');
ok(/This sheet has views at 1:100 and 1:20\. With 1:50 set for this page/.test(text()) && app.scales.label(0) === '1:100 and 1:20', `a sheet with two scales: asked first: ${text()}`);
await shot('scales-one-for-all');
await press('Keep the drawing\'s scales');
ok($('sheet').hidden && app.scales.label(0) === '1:100 and 1:20' && !app.doc.scale.pages[0], 'and nothing is touched if that was not meant');
app.ui.scaleSheet(); await until(() => /1:100 @ A1/.test(text())); await press('1:50'); await press('Use on this page'); await press('Use 1:50');
near(app.scaleOf(0), 50 * R, 'set by hand'); ok(toastSays() === 'Scale 1:50 on this page', toastSays());
ok(app.markups.filter(m => m.type === 'dim').every(m => Math.abs(m.mpp - 50 * R) < 1e-12), 'every length on the page is measured again');
ok(!app.scales.warn(0), 'chosen with open eyes: no warning');
app.ui.scaleSheet(); await until(() => /Go back/.test(text())); await shot('scales-by-hand');
await press('Go back to the drawing\'s own scale');
ok(app.scales.label(0) === '1:100 and 1:20' && app.markups.filter(m => m.type === 'dim').map(m => Math.round(m.mpp / R)).join() === '100,20', 'back to what the drawing says, view by view');
near(app.getMarkup(s.id).rect.w, 0.6 / (100 * R), 'the sketch too');

// ---- undo takes the scale with it ----
const dims = () => app.markups.filter(m => m.type === 'dim').map(m => Math.round(m.mpp / R)).join();
app.undo(); ok(app.doc.scale.pages[0] === 50 * R && dims() === '50,50', `undo: by hand again, lengths and page alike (${dims()})`);
app.undo(); ok(!app.doc.scale.pages[0] && dims() === '100,20', `and once more: the drawing's own (${dims()})`);
app.redo(); ok(app.doc.scale.pages[0] === 50 * R && dims() === '50,50', 'redo sets it again');
app.redo(); ok(!app.doc.scale.pages[0] && dims() === '100,20', 'and drops it again');

// ---- through two views, and in none ----
app.setTool('dim'); await T.wait(50); app.ui.toast(''); T.drag(1200, 600, 1700, 600); await T.wait(80);
let cross = app.markups.at(-1);
ok(cross.type === 'dim' && toastSays() === `This crosses views at 1:100 and 1:20. Measured at ${Math.round(cross.mpp / R) === 100 ? '1:100' : '1:20'}.`, `a length through two views says so: ${toastSays()}`);
app.ui.toast('x'); app.nudge(0, 1); ok(toastSays() === 'x', 'once');
app.setTool('dim'); await T.wait(50); T.drag(1530, 1300, 1530, 1400); await T.wait(80);
ok(/^Outside the views on this sheet: measured at 1:100$/.test(toastSays()), `and one in no view: ${toastSays()}`);
app.undo(); app.undo(); app.undo(); app.select(null);

// ---- the title block differs ----
await app.goPage(1); await settle();
app.setTool('dim');
await until(() => !$('sheet').hidden);
ok(text().includes('The title block says 1:100 @ A1 but this sheet is plotted at 1:50. Measurements use 1:50.'), `says so: ${text()}`);
ok(app.scales.warn(1), 'and marks the page');
await shot('scales-differs');
shut(); await T.wait(100);
await shot('scales-warn-bar');
app.scales.open(); await T.wait(80); await shot('scales-sheet-differs');
ok(/Keep 1:50 Use 1:100/.test(text()) && /Differs from the drawing/.test(text()), 'the scale sheet says the same and offers the same');
shut();
app.setTool('select'); await pick('path');
ok($('sheet').hidden, 'asked once, not every time');
app.setTool('select'); app.setTool('dim'); T.drag(300, 700, 500, 700); await T.wait(80);
near(length(app.markups.at(-1)), 200 * 50 * R, 'measured as plotted');
[...document.querySelectorAll('#props .act')].find(b => /Check scale/.test(b.textContent)).click(); await T.wait(80);
await press('Use 1:100');
near(length(app.markups.at(-1)), 200 * 100 * R, 'using the printed scale instead'); ok(!app.scales.warn(1), 'settled');
app.ui.scaleSheet(); await T.wait(100); await press('Go back to the drawing\'s own scale');
ok(app.scales.warn(1) && app.scales.label(1) === '1:50', 'going back brings the question back');
[...document.querySelectorAll('#props .act')].length; app.setTool('dim'); await T.wait(60);
document.querySelector('#props .act.danger').click(); await T.wait(60); await press('Keep 1:50');
ok(!app.scales.warn(1) && app.scales.label(1) === '1:50', 'keeping it settles it');
const id = app.doc.id;
await T.wait(100); await app.openStored(id); await settle();
await app.scales.printed(1);
ok(!app.scales.warn(1), 'and it stays settled after a restart');

// ---- a drawing that has been waiting with a scale typed from a wrong title block ----
app.setTool('select'); app.setScale(100 * R, true); await app.goPage(1); await settle();
ok(app.scales.warn(1) && app.scales.warn(0), 'a scale for every page is checked against each sheet, and against every view on it');
app.setScale(100 * R, true); ok(app.undoStack.length === 1, 'setting what is set already is no step');
app.setTool('dim'); await until(() => !$('sheet').hidden);
ok(text().includes('Every page is set to 1:100 but this sheet is plotted at 1:50. Measurements use 1:100.'), text());
await press('Use 1:50');
ok(app.scales.label(1) === '1:50' && app.scales.label(2) === '1:100', 'this page follows the drawing again, the others stay as set');
app.doc.scale.def = null; app.doc.scale.pages = {}; app.changed();

// ---- the turned page, in metres ----
await app.goPage(2); await settle();
await pick('dim');
ok($('sheet').hidden && toastSays() === 'Scale 1:200, from the drawing', `turned page: ${toastSays()}`);
T.drag(700, 500, 700, 800); await T.wait(80);
near(length(app.markups.at(-1)), 300 * 200 * R, 'a length on the turned page');
await app.goPage(0);
near(app.scaleAt(2, [[700, 650]]), 200 * R, 'and from another page');

// ---- every sheet ----
app.scales.check();
await until(() => /differ/.test($('sheet').querySelector('[role=status]')?.textContent || '') && !/Reading/.test(text()));
const lines = [...$('sheet').querySelectorAll('button.sc-line')].map(b => b.innerText.replace(/\s+/g, ' ').trim());
ok(lines.length === 3 && /OK$/.test(lines[0]) && /1:50 1:100 @ A1 Differs$/.test(lines[1]) && /1:200 1:200 @ A1 OK$/.test(lines[2]), `the table: ${JSON.stringify(lines)}`);
await shot('scales-check');
$('sheet').querySelectorAll('button.sc-line')[1].click(); await settle();
ok(app.doc.pageIndex === 1 && $('sheet').hidden, 'a tap goes to that sheet');
app.scales.check(); shut(); await T.wait(300); ok($('sheet').hidden, 'closed half way through, it stays closed');

// ---- saved and opened again ----
app.markups = app.markups.filter(m => m.page !== 1); await app.goPage(0);
const { scalesFrom, readScales } = await import('/js/scales.js');
const out = await app.buildPdf({});
const again = readScales(app.PDFLib, await app.PDFLib.PDFDocument.load(out));
ok(JSON.stringify(again.map(p => p.map(v => v.ratio))) === '[[100,20],[50],[200]]', 'the exported file still carries its scales');
ok(JSON.stringify(scalesFrom(app.markups.filter(m => m.mpp), again)) === '{"def":null,"pages":{}}', 'and nothing is taken for a scale set by hand');

// ---- no views: the title block is all there is ----
const without = async (size, edit) => {
  const pdf = await app.PDFLib.PDFDocument.load(await (await fetch('/tests/test-features.pdf')).arrayBuffer());
  for (const p of pdf.getPages()) { p.node.delete(app.PDFLib.PDFName.of('VP')); if (size !== 1) p.scale(size, size); if (edit) edit(p); }
  for (const d of await store.listDocs()) await app.removeStored(d.id);
  await app.openBytes('plain.pdf', await pdf.save());
  await settle();
};
await without(1);
app.setTool('dim'); await until(() => !$('sheet').hidden);
ok(text().includes('The title block says 1:100 @ A1. Use it?'), `no scale in the drawing: ${text()}`);
await shot('scales-offer');
await press('Use 1:100');
near(app.scaleOf(0), 100 * R, 'the printed scale is used'); ok(app.tool === 'dim' && app.scaleOf(1) === null, 'on this page only, with the tool still in hand');
await app.goPage(1); await until(() => !$('sheet').hidden);
ok(/Use it\?/.test(text()), 'the next page asks for itself');
shut(); await app.goPage(0); await app.goPage(1); await T.wait(700);
ok($('sheet').hidden, 'but only once while leafing through');
app.setTool('dim'); await until(() => !$('sheet').hidden); ok(/Use it\?/.test(text()), 'picking the tool asks again');
await press('Measure something known');
ok(app.tool === 'dim' && /dimension you know/.test($('hint').textContent) && !$('hint').hidden, 'measuring something known');
T.drag(300, 700, 500, 700); await until(() => !$('sheet').hidden);
ok(/How long is this line/.test(text()), 'asks for its real length');
await shot('scales-calibrate');
$('cal-len').value = '5,0'; await press('Set for this page');
near(length(app.markups.at(-1)), 5, 'and sets the scale from it');

// ---- drawing before the answer is in ----
await T.fresh('/tests/test-features.pdf'); await app.goPage(1); await settle();
app.setTool('dim');
{
  const [a, b] = T.c(300, 700), [c, d] = T.c(500, 700);
  T.ev('pointerdown', a, b); T.ev('pointermove', c, d); await T.wait(900);
  ok($('sheet').hidden && app.markups.length === 0, 'nothing pops up while a line is being drawn');
  T.ev('pointerup', c, d); await until(() => !$('sheet').hidden);
  ok(app.markups.length === 1 && /plotted at 1:50/.test(text()), 'the question comes once the line is done');
  await press('Use 1:100'); near(length(app.markups[0]), 200 * 100 * R, 'and the answer counts for that line too');
}

// ---- half size, on A3 ----
await without(0.5);
app.setTool('path'); await until(() => !$('sheet').hidden);
ok(text().includes('The title block says 1:100 @ A1. This sheet is A3, so that is 1:200 here. Use it?'), text());
await press('Use 1:200'); near(app.scaleOf(0), 200 * R, 'the printed scale worked out for A3');

// ---- nothing at all to go by ----
await T.fresh('/tests/test-features-b.pdf'); await settle();
app.setTool('area'); await until(() => !$('sheet').hidden);
await until(() => /Not to scale/.test(text()));
ok(/Not set/.test(text()) && /Not to scale/.test(text()) && /Use on this page/.test(text()), `the scale sheet opens: ${text().slice(0, 160)}`);
shut();
// A drawing opened from a stored copy whose file has gone wrong must still work.
app.setTool('select'); app.doc.vps = null; app.doc.bytes = new Uint8Array([1, 2, 3]);
await app.scales.ensure(); ok(app.doc.vps && app.scales.label(0) === 'not set', 'a file that cannot be read has no scales, and no harm done');
